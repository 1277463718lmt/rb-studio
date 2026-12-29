<template>
  <label class="search-box editor-control">
    <AppIcon name="search" />
    <input
      ref="search"
      v-model="query"
      type="search"
      :placeholder="wild ? '地图、编号或宝可梦' : '搜索名称或编号'"
      :aria-label="wild ? '搜索遭遇' : '搜索地图'"
      @keydown.enter="selectFirst"
      @keydown.down.prevent="focusRow(0)"
    />
    <kbd>Ctrl+K</kbd>
  </label>
  <div v-if="wild" class="wild-filters">
    <select v-model="scope" aria-label="遭遇范围">
      <option value="existing">已有遭遇</option><option value="all">全部地图</option><option value="changed">已修改</option>
    </select>
    <select v-model="kind" aria-label="筛选遭遇类型">
      <option value="">全部类型</option><option v-for="field in wildKinds" :key="field" :value="field">{{ wildTypes[field].label }}</option>
    </select>
  </div>
  <div v-else class="wild-filters">
    <select v-model="mapFilter" aria-label="筛选地图" class="map-filter">
      <option v-for="(label, key) in filterLabels" :key="key" :value="key">{{ label }}</option>
    </select>
    <button class="icon-button" title="收藏地图" aria-label="收藏地图" :aria-pressed="mapFilter === 'favorite'" @click="mapFilter = mapFilter === 'favorite' ? 'all' : 'favorite'">
      <AppIcon name="star" />
    </button>
  </div>
  <ContextPopup ref="menu">
    <template v-if="contextMap">
      <button v-for="(label, page) in pages" :key="page" @click="emit('locate', { module: 'map', id: contextMap.id, mapPage: page })">{{ label }}</button>
      <button @click="toggleFavorite(contextMap.id)">{{ favorites.includes(contextMap.id) ? '取消收藏' : '收藏地图' }}</button>
    </template>
  </ContextPopup>
  <div class="tree-heading">
    <span>{{ keyword ? '搜索结果' : '地图区域' }}</span>
    <small>{{ groups.length }} 个区域 · {{ count }} 张</small>
  </div>
  <div v-if="count" ref="list" class="explorer-tree map-tree" aria-label="地图列表">
    <button
      v-for="(row, index) in rows"
      :key="row.key"
      type="button"
      class="tree-item"
      :class="{ 'map-group': !row.entry, 'explorer-resource': row.entry, active: row.entry?.id === selectedId }"
      :tabindex="index === tabIndex ? 0 : -1"
      :aria-expanded="row.entry ? undefined : expanded.has(row.group.id)"
      :aria-current="row.entry ? row.entry.id === selectedId : undefined"
      :title="row.title"
      @click="row.entry ? selectEntry(row.entry) : toggle(row.group.id)"
      @contextmenu.prevent="row.entry && !wild && openMenu(row.entry, $event)"
      @dblclick="row.entry && emit('keep', row.entry.id)"
      @keydown.down.prevent="focusRow(index + 1)"
      @keydown.up.prevent="focusRow(index - 1)"
      @keydown.left.prevent="collapse(row.group.id)"
      @keydown.right.prevent="expanded.add(row.group.id)"
    >
      <span v-if="row.entry" class="resource-id">{{ mapCode(row.entry) }}</span>
      <AppIcon v-else :name="expanded.has(row.group.id) ? 'chevron-down' : 'chevron-right'" />
      <span class="resource-name">{{ row.label }}</span>
      <span v-if="row.entry && changed.has(row.entry.id)" class="wild-modified" title="已修改">●</span>
      <AppIcon v-if="!wild && row.entry && favorites.includes(row.entry.id)" name="star" title="已收藏" />
      <AppIcon v-if="row.entry && tables.get(row.entry.id)?.length" name="wild" title="有野生遭遇" />
      <span v-if="!row.entry" class="resource-id">{{ row.group.entries.length }}</span>
    </button>
  </div>
  <p v-else class="explorer-empty" role="status">{{ wild ? '没有匹配的遭遇，可切换至「全部地图」新增。' : '没有匹配的地图' }}</p>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"
import ContextPopup from "@/components/context-popup/index.vue"
import { useMapHistory } from "@/composables/use-map-history"
import type { MapEntry, MapIndex } from "@/core/map/map-repository"
import { isMapChange } from "@/core/map/changes"
import type { ProjectSession } from "@/core/project/session"
import { isWildChange, wildKinds, wildTypes, type WildKind } from "@/core/wild/encounters"
import type { WildLocation } from "@/types/wild-location"
import { pokemonLabel, translatedPokemonName } from "@/utils/pokemon-name"
import { mapCode, mapName, regionName } from "@/utils/map-name"

const props = defineProps<{ session: ProjectSession; maps: MapIndex; selectedId: number; visible: boolean; wild: boolean }>()
const emit = defineEmits<{ select: [id: number]; keep: [id: number]; locate: [target: WildLocation] }>()
const search = ref<HTMLInputElement>()
const list = ref<HTMLDivElement>()
const query = ref("")
const keyword = computed(() => query.value.trim().toLowerCase())
const expanded = ref(new Set<number>())
const selected = computed(() => props.maps.byId.get(props.selectedId))
const scope = ref("existing")
const kind = ref<WildKind | "">("")
const tables = computed(() => new Map(Array.from(props.maps.byId.keys(), id => [id, props.session.wildTables(id)])))
const changed = computed(() => new Set(Array.from(props.session.changes.values()).flatMap(change =>
  isWildChange(change) ? [change.id & 65535] : !props.wild && isMapChange(change) ? props.session.mapTargets(change) : [])))
const species = computed(() => new Set(props.session.species.filter(({ id, name }) =>
  `${pokemonLabel(props.session, id)} ${name} ${translatedPokemonName(name, id)}`.toLowerCase().includes(keyword.value) || `@${id}` === keyword.value,
).map(entry => entry.id)))

function findTable(entry: MapEntry): WildLocation | undefined {
  for (const table of tables.value.get(entry.id) ?? []) {
    if (kind.value && kind.value !== table.field) continue
    const slot = keyword.value ? table.value.findIndex((value, index) => index > 0 && index % 3 === 0 && species.value.has(value)) : -1
    if (slot > 0 || matches(entry)) return { module: "wild", id: table.id, field: table.field, slot: slot > 0 ? slot / 3 : undefined }
  }
}

const pages = { map: "地图画面", wild: "野生遭遇", events: "地图事件", connections: "地图连接", region: "区域资料" }
const menu = ref<InstanceType<typeof ContextPopup>>()
const contextMap = ref<MapEntry>()
function openMenu(map: MapEntry, event: MouseEvent) {
  contextMap.value = map
  menu.value?.open(event)
}
const { favorites, recent, toggleFavorite, remember } = useMapHistory(() => "maps")
const filterLabels = {
  all: "全部地图", recent: "最近访问", favorite: "收藏地图", changed: "已修改", wild: "有野生遭遇", trainer: "有训练家",
  warp: "有传送点", links: "有地图连接", inside: "室内", outside: "室外", shared: "共用布局",
}
const mapFilter = ref<keyof typeof filterLabels>("all")
function inScope(entry: MapEntry) {
  switch (mapFilter.value) {
    case "recent": return recent.value.includes(entry.id)
    case "favorite": return favorites.value.includes(entry.id)
    case "changed": return changed.value.has(entry.id)
    case "wild": return !!tables.value.get(entry.id)?.length
    case "trainer": return entry.events.object.some(item => item.trainer)
    case "warp": return !!entry.events.warp.length
    case "links": return !!entry.connections.length
    case "inside": return entry.mapType === 8
    case "outside": return [1, 2, 3, 6].includes(entry.mapType)
    case "shared": return (props.maps.layouts.get(entry.blocksOffset)?.length ?? 0) > 1
    default: return true
  }
}
function visibleEntry(entry: MapEntry): boolean {
  if (!props.wild) return inScope(entry) && matches(entry)
  if (scope.value === "changed" && !changed.value.has(entry.id)) return false
  if (scope.value !== "existing" && !kind.value && matches(entry)) return true
  return !!findTable(entry)
}

function selectEntry(entry: MapEntry): void {
  const target = props.wild && findTable(entry)
  if (target && (kind.value || target.slot)) emit("locate", target)
  else emit("select", entry.id)
}

function matches(entry: MapEntry): boolean {
  const text = keyword.value
  if (!text) return true
  if (/^#?\d+[-:]\d+$/.test(text)) return mapCode(entry) === text.replace(/^#?/, "#").replace(":", "-")
  const region = entry.region
  if (text.startsWith("#")) return text === `#${region.id}`
  return `${mapCode(entry)} ${regionName(region)} ${region.name} ${mapName(entry)}`.toLowerCase().includes(text)
}

const groups = computed(() => Array.from(props.maps.byRegion, ([id, maps]) => ({
  id, region: maps[0]!.region, entries: maps.filter(visibleEntry),
})).filter(group => group.entries.length))
const count = computed(() => groups.value.reduce((total, group) => total + group.entries.length, 0))
const rows = computed(() => groups.value.flatMap(group => {
  const region = group.region
  const original = region.name || "无原名"
  const header = { key: `region-${group.id}`, group, entry: undefined, label: regionName(region), title: `区域 #${group.id} · ${original}` }
  const children = expanded.value.has(group.id) ? group.entries.map(entry => ({
    key: `map-${entry.id}`, group, entry, label: mapName(entry), title: `${mapCode(entry)} · ${mapName(entry)} · ${original}`,
  })) : []
  if (props.wild && group.entries.length === 1) {
    const entry = group.entries[0]!
    return [{ ...header, entry, label: mapName(entry) }]
  }
  return [header, ...children]
}))
const tabIndex = computed(() => Math.max(0, rows.value.findIndex(row => row.entry?.id === props.selectedId)))

function toggle(id: number): void {
  if (expanded.value.has(id)) expanded.value.delete(id)
  else expanded.value.add(id)
}

function focusRow(index: number): void {
  if (index < 0) return focusSearch()
  const target = list.value?.children.item(index)
  if (target instanceof HTMLButtonElement) target.focus()
}

function collapse(id: number): void {
  expanded.value.delete(id)
  focusRow(rows.value.findIndex(row => row.group.id === id))
}

function selectFirst(event: KeyboardEvent): void {
  const entry = groups.value[0]?.entries[0]
  if (!event.isComposing && entry) {
    expanded.value.add(entry.region.id)
    selectEntry(entry)
  }
}

function focusSearch(): void {
  search.value?.select()
}

watch([keyword, mapFilter], async ([text]) => {
  expanded.value = new Set(text || !props.wild && mapFilter.value !== "all" ? groups.value.map(group => group.id) : selected.value ? [selected.value.region.id] : [])
  await nextTick()
  if (text && list.value) list.value.scrollTop = 0
  else list.value?.children.item(tabIndex.value)?.scrollIntoView({ block: "nearest" })
})

watch(() => props.wild, () => { query.value = "" })
watch([selected, () => props.visible, () => props.wild, () => selected.value?.region.id], async ([entry, visible]) => {
  if (!entry || !visible) return
  if (!props.wild) {
    remember(entry.id)
    if (!inScope(entry)) mapFilter.value = "all"
  }
  if (!visibleEntry(entry)) query.value = ""
  if (props.wild && !visibleEntry(entry)) {
    kind.value = ""
    scope.value = tables.value.get(entry.id)?.length ? "existing" : "all"
  }
  expanded.value.add(entry.region.id)
  await nextTick()
  list.value?.children.item(tabIndex.value)?.scrollIntoView({ block: "nearest" })
}, { immediate: true })

defineExpose({ focusSearch })
</script>

<template>
  <label class="search-box editor-control">
    <AppIcon name="search" />
    <input
      ref="search" v-model="query" type="search" aria-label="搜索训练家"
      placeholder="区域、训练家或编号"
      @keydown.enter="selectFirst" @keydown.down.prevent="focusRow(0)"
    />
    <kbd>Ctrl+K</kbd>
  </label>
  <div class="tree-heading">
    <span>{{ keyword ? '搜索结果' : '区域分布' }}</span>
    <small>{{ count }} 位训练家</small>
  </div>
  <div v-if="count" ref="list" class="explorer-tree trainer-tree" aria-label="训练家列表">
    <button
      v-for="(row, index) in rows" :key="row.key" class="tree-item" type="button"
      :class="{ 'trainer-group': !row.trainer, 'explorer-resource': row.trainer, active: row.trainer && index === selectedIndex }"
      :aria-expanded="row.trainer ? undefined : expanded.has(row.group.id)"
      :aria-current="row.trainer ? index === selectedIndex : undefined"
      :tabindex="index === Math.max(0, selectedIndex) ? 0 : -1" :title="row.trainer?.title ?? row.group.title"
      @click="activate(row)" @dblclick="row.trainer && emit('keep', row.trainer.id)"
      @keydown.down.prevent="focusRow(index + 1)" @keydown.up.prevent="focusRow(index - 1)"
      @keydown.left.prevent="collapse(row.group.id)" @keydown.right.prevent="expanded.add(row.group.id)"
    >
      <template v-if="row.trainer">
        <span class="resource-id">{{ resourceCode(row.trainer.id) }}</span>
        <span class="resource-name">{{ row.trainer.label }}</span>
        <small v-if="row.trainer.hint" class="trainer-hint">参考</small>
        <span v-if="changedIds.has(row.trainer.id)" class="resource-modified" role="img" aria-label="与原始 ROM 不同" title="与原始 ROM 不同"></span>
      </template>
      <template v-else>
        <AppIcon :name="expanded.has(row.group.id) ? 'chevron-down' : 'chevron-right'" />
        <span class="resource-name">{{ row.group.label }}</span>
        <span class="resource-id">{{ row.group.entries.length }}</span>
      </template>
    </button>
  </div>
  <p v-else class="explorer-empty" role="status">没有匹配的训练家</p>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"
import { normalizeSearch } from "@/composables/use-resource-filters"
import { categories } from "@/core/profiles/trainer-groups"
import type { ProjectSession } from "@/core/project/session"
import { mapCode, mapName, regionName } from "@/utils/map-name"
import { resourceCode } from "@/utils/resource-code"

interface TrainerEntry {
  id: number
  label: string
  title: string
  keywords: string
  hint?: string
}

interface AreaGroup {
  id: number
  label: string
  title: string
  entries: TrainerEntry[]
}

const props = defineProps<{ session: ProjectSession; selectedId: number; visible: boolean; changedIds: Set<number> }>()
const emit = defineEmits<{ select: [id: number]; keep: [id: number] }>()
const search = ref<HTMLInputElement>()
const list = ref<HTMLDivElement>()
const query = ref("")
const keyword = computed(() => normalizeSearch(query.value.trim()))
const expanded = ref(new Set<number>())
const preferredRegion = ref<number>()
const links = computed(() => props.session.trainerLinks)
const areas = computed(() => {
  const { session } = props
  const groups = new Map<number, AreaGroup>()
  for (const [id, region] of session.maps.regions) {
    groups.set(id, { id, label: regionName(region), title: `区域 #${id} · ${region.name || "无原名"}`, entries: [] })
  }
  const unknown: AreaGroup = { id: -1, label: "未关联区域", title: "未发现直接战斗事件或参考地点", entries: [] }
  session.trainers.forEach((original, index) => {
    const id = index + 1
    const trainer = session.trainer(id)
    const label = `${trainer.name} · ${categories[trainer.category]}`
    const base = `${resourceCode(id)} ${label} ${original.name}`
    const locations = session.trainerAreas(id, links.value.get(id) ?? [])
    if (!locations.length) {
      unknown.entries.push({ id, label, title: label, keywords: normalizeSearch(`${base} ${unknown.label}`) })
    }
    for (const { region, maps, hint } of locations) {
      const group = groups.get(region.id)!
      const location = hint ? `参考地点：${hint}` : maps.map(entry => `${mapCode(entry)} ${mapName(entry)}`).join("、")
      const title = `${label} · ${group.label} · ${location}`
      const keywords = normalizeSearch(`${base} ${group.label} ${region.name} ${location}`)
      group.entries.push({ id, label, title, keywords, hint })
    }
  })
  return [...groups.values(), unknown].filter(group => group.entries.length)
})

const results = computed(() => {
  const text = keyword.value
  if (!text) return areas.value
  const trainerId = /^#\d+$/.test(text) ? Number(text.slice(1)) : undefined
  return areas.value.map(group => ({
    ...group, entries: group.entries.filter(entry => trainerId === undefined ? entry.keywords.includes(text) : entry.id === trainerId),
  })).filter(group => group.entries.length)
})
const count = computed(() => new Set(results.value.flatMap(group => group.entries.map(entry => entry.id))).size)
const rows = computed(() => results.value.flatMap(group => {
  const header = { key: `region-${group.id}`, group, trainer: undefined }
  if (!expanded.value.has(group.id)) return [header]
  return [header, ...group.entries.map(trainer => ({ key: `${group.id}-${trainer.id}`, group, trainer }))]
}))
const selectedIndex = computed(() => {
  const preferred = rows.value.findIndex(row => row.group.id === preferredRegion.value && row.trainer?.id === props.selectedId)
  return preferred >= 0 ? preferred : rows.value.findIndex(row => row.trainer?.id === props.selectedId)
})

function activate({ group, trainer }: typeof rows.value[number]): void {
  if (trainer) {
    preferredRegion.value = group.id
    emit("select", trainer.id)
  } else if (expanded.value.has(group.id)) expanded.value.delete(group.id)
  else expanded.value.add(group.id)
}

function selectFirst(event: KeyboardEvent): void {
  const group = results.value[0]
  const trainer = group?.entries[0]
  if (event.isComposing || !group || !trainer) return
  expanded.value.add(group.id)
  preferredRegion.value = group.id
  emit("select", trainer.id)
}

function focusSearch(): void {
  search.value?.select()
}

function focusRow(index: number): void {
  if (index < 0) return focusSearch()
  const target = list.value?.children.item(index)
  if (target instanceof HTMLButtonElement) target.focus()
}

function collapse(id: number): void {
  focusRow(rows.value.findIndex(row => row.group.id === id))
  expanded.value.delete(id)
}

async function revealSelection(): Promise<void> {
  if (!props.visible || props.selectedId < 0) return
  const matches = (group: AreaGroup) => group.entries.some(entry => entry.id === props.selectedId)
  if (!results.value.some(matches)) query.value = ""
  const current = results.value.filter(matches)
  const group = current.find(entry => entry.id === preferredRegion.value) ?? current[0]
  if (!group) return
  expanded.value.add(group.id)
  await nextTick()
  list.value?.children.item(selectedIndex.value)?.scrollIntoView({ block: "nearest" })
}

watch(keyword, async text => {
  expanded.value = new Set(text ? results.value.map(group => group.id) : [])
  if (!text) return revealSelection()
  await nextTick()
  if (list.value) list.value.scrollTop = 0
})
watch(() => props.session, () => {
  expanded.value.clear()
  preferredRegion.value = undefined
  query.value = ""
})
watch([() => props.visible, links], revealSelection, { immediate: true })

defineExpose({ focusSearch, revealSelection })
</script>

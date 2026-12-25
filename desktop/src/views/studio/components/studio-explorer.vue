<template>
  <aside class="explorer" aria-label="资源管理器">
    <div class="panel-heading">
      <span>{{ module.short }}</span>
      <button
        class="icon-button"
        type="button"
        title="关闭资源管理器"
        aria-label="关闭资源管理器"
        @click="$emit('close')"
      >
        <AppIcon name="close" />
      </button>
    </div>

    <p v-if="!session" class="explorer-empty">未打开工程</p>
    <TrainerExplorer
      v-else-if="module.id === 'trainer'" ref="trainerExplorer"
      :session="session" :selected-id="selectedId" :visible="visible" :changed-ids="changedIds"
      @select="emit('select', $event)" @keep="emit('keep', $event)"
    />
    <MapExplorer
      v-else-if="module.id === 'map' || module.id === 'wild'"
      ref="mapExplorer"
      :session="session"
      :wild="module.id === 'wild'"
      :maps="session.maps"
      :selected-id="selectedId"
      :visible="visible"
      @locate="emit('locate', $event)"
      @select="emit('select', $event)"
      @keep="emit('keep', $event)"
    />
    <template v-else>
      <label class="search-box editor-control">
        <AppIcon name="search" />
        <input
          ref="searchInput"
          v-model="searchQuery"
          type="search"
          :placeholder="module.id === 'type-chart' ? '攻击 防守，如 火 草' : '搜索名称或编号'"
          :aria-label="`搜索${module.short}`"
          @keydown.enter="selectFirst"
          @keydown.down.prevent="focusResource(0)"
        />
        <kbd>Ctrl+K</kbd>
      </label>
      <ResourceFilters v-if="resourceKind" :filters="filters" :kind="resourceKind" :counts="filtered" @change="updateFilters" />
      <div class="tree-heading">
        <span>{{ query ? '搜索结果' : hasFilters ? '筛选结果' : module.id === 'pokemon' ? '全部物种' : `${module.short}列表` }}</span>
        <small>{{ results.length }}</small>
      </div>
      <div v-if="results.length" ref="list" class="explorer-tree" :aria-label="`${module.short}列表`">
        <button
          v-for="(item, index) in results"
          :key="item.id"
          class="tree-item explorer-resource"
          :class="{ active: selectedIndex === index }"
          :aria-current="selectedIndex === index"
          :tabindex="index === focusIndex ? 0 : -1"
          :title="item.searchText"
          type="button"
          @click="$emit('select', selectionTarget(item))"
          @dblclick="$emit('keep', selectionTarget(item))"
          @keydown.down.prevent="focusResource(index + 1)"
          @keydown.up.prevent="focusResource(index - 1)"
        >
          <span class="resource-id">{{ resourceCode(item.id) }}</span>
          <PixelImage
            v-if="item.icon !== undefined"
            class="resource-icon"
            :pixels="item.icon"
            :size="module.id === 'pokemon' ? pokemonIconSize : itemIconSize"
            aria-hidden="true"
          />
          <span class="resource-name">{{ item.label }}</span>
          <span v-if="item.types?.length" class="resource-types">
            <TypeIcon v-for="typeId in item.types" :key="typeId" :type-id="typeId" />
          </span>
          <span v-if="changedIds.has(item.id)" class="resource-modified" role="img" aria-label="与原始 ROM 不同" title="与原始 ROM 不同"></span>
        </button>
      </div>
      <p v-else class="explorer-empty" role="status">没有匹配的{{ module.short }}</p>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"
import { translatedItemName } from "@/utils/item-name"
import { pokemonLabel, translatedPokemonName } from "@/utils/pokemon-name"
import { isDexField, isSpeciesChange } from "@/core/pokemon/details"
import { pokemonIconSize } from "@/core/pokemon/artwork"
import { typeCells } from "@/core/pokemon/type-chart"
import { fixedGroups } from "@/core/profiles/run-bun-world"
import { isWorldModule, worldResources } from "@/core/world/records"
import { translatedMoveName } from "@/utils/move-name"
import { resourceCode } from "@/utils/resource-code"
import ResourceFilters from "@/components/resource-filters/index.vue"
import PixelImage from "@/components/pixel-image/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { itemIconSize } from "@/core/item/icon"
import { normalizeSearch, resourceTraits, useResourceFilters, type FilterableResource } from "@/composables/use-resource-filters"
import type { EditorModule } from "@/types"
import type { ProjectSession } from "@/core/project/session"
import type { ProjectChange } from "@/core/project/document"
import type { WildLocation } from "@/types/wild-location"
import MapExplorer from "./map-explorer.vue"
import TrainerExplorer from "./trainer-explorer.vue"

defineOptions({
  name: "StudioExplorer",
})

const props = defineProps<{
  module: EditorModule
  session: ProjectSession | null
  selectedId: number
  changes: ProjectChange[]
  visible: boolean
}>()

const emit = defineEmits<{ select: [id: number]; keep: [id: number]; close: []; locate: [target: WildLocation] }>()

const searchInput = ref<HTMLInputElement | null>(null)
const mapExplorer = ref<InstanceType<typeof MapExplorer>>()
const trainerExplorer = ref<InstanceType<typeof TrainerExplorer>>()
const list = ref<HTMLDivElement | null>(null)
const fixedSources = fixedGroups.map(({ name }, index) => ({
  id: index + 1, label: name, slots: worldResources.fixed.filter(row => row.group === name),
}))
const tradeSources = [...new Set(worldResources.trade.map(row => row.group))].map((name, index) => ({
  id: index + 1, label: name, slots: worldResources.trade.filter(row => row.group === name),
}))

function explorerId(id: number): number {
  if (id < 1) return id
  if (props.module.id === "fixed") {
    return fixedSources.find(source => source.label === worldResources.fixed[id - 1]?.group)?.id ?? -1
  }
  if (props.module.id === "trade") {
    return tradeSources.find(source => source.label === worldResources.trade[id - 1]?.group)?.id ?? -1
  }
  return id
}

const selectedEntryId = computed(() => explorerId(props.selectedId))
const resourceKind = computed(() => {
  const { id } = props.module
  return id === "pokemon" || id === "move" || id === "item" ? id : null
})
const changedIds = computed(() => {
  const ids = new Set<number>()
  const dex = new Set<number>()
  for (const change of props.changes) {
    if (isSpeciesChange(change) && isDexField(change.field)) dex.add(change.id)
    else ids.add(explorerId(change.id))
  }
  const session = props.session
  if (dex.size && session) {
    for (const { id } of session.species) {
      if (dex.has(session.nationalId(id))) ids.add(id)
    }
  }
  return ids
})
interface ExplorerEntry extends FilterableResource {
  id: number
  label: string
  searchText: string
  slots?: { id: number; keywords: string }[]
  icon?: Uint8ClampedArray<ArrayBuffer> | null
}

const entries = computed<ExplorerEntry[]>(() => {
  const session = props.session
  if (!session) return []
  const module = props.module.id
  if (module === "map" || module === "wild" || module === "trainer") return []
  if (module === "type-chart") {
    return typeCells.map(({ id, attack, defense, label }) => ({
      id, label, searchText: `${attack} 攻击 ${defense}`,
      keywords: `${resourceCode(id)} | ${label} | ${attack} ${defense} | ${attack}${defense}`,
    }))
  }
  if (module === "fixed") {
    return fixedSources.map(({ id, label, slots }) => {
      const candidates = slots.map(slot => {
        const species = session.getSpecies(session.encounter(slot.id, "fixedSpecies"))
        const names = [pokemonLabel(session, species.id), species.name, translatedPokemonName(species.name, species.id)]
        return { id: slot.id, keywords: normalizeSearch(`${slot.label} ${[...new Set(names)].join(" ")}`) }
      })
      const searchText = `${label} · ${slots.length} 个槽位`
      const keywords = [resourceCode(id), label, ...candidates.map(slot => slot.keywords)].join(" ")
      return { id, label, searchText, keywords, slots: candidates }
    })
  }
  if (module === "trade") {
    return tradeSources.map(({ id, label, slots }) => {
      const candidates = slots.map(slot => {
        const species = slot.fields.map(field => session.getSpecies(session.encounter(slot.id, field)))
        const names = species.flatMap(entry => [pokemonLabel(session, entry.id), entry.name, translatedPokemonName(entry.name, entry.id)])
        return { id: slot.id, keywords: normalizeSearch(`${slot.label} ${[...new Set(names)].join(" ")}`) }
      })
      const searchText = `${label} · ${slots.length} 处交换`
      const keywords = [resourceCode(id), label, ...candidates.map(slot => slot.keywords)].join(" ")
      return { id, label, searchText, keywords, slots: candidates }
    })
  }
  if (isWorldModule(module)) {
    return worldResources[module].map(({ id, name, fields }) => {
      const species = fields.filter(field => field !== "roamingRate").map(field => session.getSpecies(session.encounter(id, field)))
      const label = species.length ? `${name} · ${species.map(entry => pokemonLabel(session, entry.id)).join(" → ")}` : name
      const searchText = [label, ...species.flatMap(entry => [entry.name, translatedPokemonName(entry.name, entry.id)])].join(" · ")
      const keywords = normalizeSearch(`${resourceCode(id)} ${searchText}`)
      return { id, label, searchText, keywords }
    })
  }
  const kind = resourceKind.value
  if (!kind) return []
  const resources = kind === "item" ? session.items : kind === "move" ? session.moves : session.species
  return resources.map(item => {
    const originalName = item.name
    const translated = "dex" in item ? translatedPokemonName(originalName, item.id) : "icon" in item ? translatedItemName(originalName) : translatedMoveName(originalName, item.id)
    const current = "dex" in item ? session.speciesValue(item.id, "speciesName") : "icon" in item ? session.itemText(item.id, "name") : session.moveName(item.id)
    const label = current === originalName ? translated : current
    const searchText = [...new Set([label, originalName, translated])].join(" · ")
    const keywords = normalizeSearch(`${resourceCode(item.id)} ${searchText}`)
    const icon = "icon" in item ? session.itemIcon(item.id) : "dex" in item ? session.pokemonIcon(item.id) ?? undefined : undefined
    return { id: item.id, label, searchText, keywords, icon, ...resourceTraits(session, kind, item.id) }
  })
})
const { searchQuery, query, filters, hasFilters, filtered, results, updateFilters, resetFilters } = useResourceFilters(() => entries.value)
const selectedIndex = computed(() => results.value.findIndex(item => item.id === selectedEntryId.value))
const focusIndex = computed(() => Math.max(0, selectedIndex.value))

watch([() => props.session, () => props.module.id], resetFilters)
watch([() => props.selectedId, () => props.session], revealSelection, { flush: "post" })
watch([() => props.visible, () => props.module.id, query, filters], () => {
  if (list.value && (query.value || hasFilters.value)) list.value.scrollTop = 0
  else scrollToSelection()
}, { flush: "post" })

function scrollToSelection() {
  list.value?.children.item(selectedIndex.value)?.scrollIntoView({ block: "nearest" })
}

async function revealSelection() {
  if (props.selectedId < 0) return
  if (trainerExplorer.value) return trainerExplorer.value.revealSelection()
  const entry = entries.value.find(item => item.id === selectedEntryId.value)
  if (filters.value.pocket && entry?.pocket !== filters.value.pocket) filters.value.pocket = 0
  if (entry) {
    if (filters.value.type !== null && !entry.types?.includes(filters.value.type)) filters.value.type = null
    if (entry.split !== filters.value.split) filters.value.split = null
  }
  if (selectedIndex.value < 0) searchQuery.value = ""
  await nextTick()
  scrollToSelection()
}

function selectionTarget(entry: ExplorerEntry): number {
  if (!entry.slots) return entry.id
  const match = query.value && entry.slots.find(slot => slot.keywords.includes(query.value))
  if (match) return match.id
  return entry.id === selectedEntryId.value ? props.selectedId : entry.slots[0]!.id
}

function selectFirst(event: KeyboardEvent): void {
  const first = results.value[0]
  if (!event.isComposing && first) emit("select", selectionTarget(first))
}

function focusResource(index: number): void {
  if (index < 0) return focusSearch()
  const resource = list.value?.children.item(index)
  if (resource instanceof HTMLButtonElement) resource.focus()
}

function focusSearch(): void {
  if (mapExplorer.value) return mapExplorer.value.focusSearch()
  if (trainerExplorer.value) return trainerExplorer.value.focusSearch()
  searchInput.value?.select()
}

defineExpose({ focusSearch, revealSelection })
</script>

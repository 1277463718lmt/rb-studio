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
    <p v-else-if="!isWorldModule(module.id) && !['pokemon', 'item', 'move', 'type-chart'].includes(module.id)" class="explorer-empty">当前模块待接入</p>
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
      <select v-if="module.id === 'item'" v-model="pocketFilter" class="explorer-pocket" aria-label="筛选背包分类">
        <option :value="0">全部道具 ({{ entries.length }})</option>
        <option v-for="pocket in pockets" :key="pocket.id" :value="pocket.id">
          {{ pocket.name }} ({{ pocketCounts.get(pocket.id) ?? 0 }})
        </option>
      </select>
      <div class="tree-heading">
        <span>{{ query ? '搜索结果' : module.id === 'pokemon' ? '全部物种' : `${module.short}列表` }}</span>
        <small>{{ results.length }}</small>
      </div>
      <div v-if="results.length" ref="list" class="explorer-tree" :aria-label="`${module.short}列表`">
        <button
          v-for="(item, index) in results"
          :key="item.id"
          class="tree-item explorer-resource"
          :class="{ active: selectedId === item.id }"
          :aria-current="selectedId === item.id"
          :tabindex="index === focusIndex ? 0 : -1"
          :title="item.searchText"
          type="button"
          @click="$emit('select', item.id)"
          @keydown.down.prevent="focusResource(index + 1)"
          @keydown.up.prevent="focusResource(index - 1)"
        >
          <span class="resource-id">{{ String(item.id).padStart(4, '0') }}</span>
          <PixelImage
            v-if="item.icon !== undefined"
            class="resource-icon"
            :pixels="item.icon"
            :size="module.id === 'pokemon' ? pokemonIconSize : itemIconSize"
            aria-hidden="true"
          />
          <span class="resource-name">{{ item.label }}</span>
          <span v-if="'types' in item && item.types.length" class="resource-types">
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
import { isWorldModule, worldResources } from "@/core/world/records"
import { translatedMoveName } from "@/utils/move-name"
import PixelImage from "@/components/pixel-image/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { itemIconSize } from "@/core/item/icon"
import { pockets } from "@/core/item/pocket"
import type { EditorModule } from "@/types"
import type { ProjectSession } from "@/core/project/session"
import type { ProjectChange } from "@/core/project/document"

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

const emit = defineEmits<{ select: [id: number]; close: [] }>()

const searchInput = ref<HTMLInputElement | null>(null)
const list = ref<HTMLDivElement | null>(null)
const searchQuery = ref("")
const pocketFilter = ref(0)
const normalize = (text: string) => text.toLowerCase().replaceAll("é", "e").replaceAll("’", "'")
const query = computed(() => normalize(searchQuery.value.trim()))
const changedIds = computed(() => {
  const ids = new Set<number>()
  const dex = new Set<number>()
  for (const change of props.changes) {
    if (isSpeciesChange(change) && isDexField(change.field)) dex.add(change.id)
    else ids.add(change.id)
  }
  const session = props.session
  if (dex.size && session) {
    for (const { id } of session.species) {
      if (dex.has(session.nationalId(id))) ids.add(id)
    }
  }
  return ids
})
const entries = computed(() => {
  const session = props.session
  if (!session) return []
  const module = props.module.id
  if (module === "type-chart") {
    return typeCells.map(({ id, attack, defense, label }) => ({
      id, label, searchText: `${attack} 攻击 ${defense}`, icon: undefined, pocket: undefined,
      keywords: `${String(id).padStart(4, "0")} | ${label} | ${attack} ${defense} | ${attack}${defense}`,
    }))
  }
  if (isWorldModule(module)) {
    return worldResources[module].map(({ id, name, fields }) => {
      const species = fields.filter(field => field !== "roamingRate").map(field => session.getSpecies(session.encounter(id, field)))
      const label = species.length ? `${name} · ${species.map(entry => pokemonLabel(session, entry.id)).join(" → ")}` : name
      const searchText = [label, ...species.flatMap(entry => [entry.name, translatedPokemonName(entry.name, entry.id)])].join(" · ")
      const keywords = normalize(`${String(id).padStart(4, "0")} ${searchText}`)
      return { id, label, searchText, keywords, icon: undefined, pocket: undefined }
    })
  }
  const resources = props.module.id === "item" ? session.items : props.module.id === "move" ? session.moves : session.species
  return resources.map(item => {
    const originalName = item.name
    const translated = "dex" in item ? translatedPokemonName(originalName, item.id) : "icon" in item ? translatedItemName(originalName) : translatedMoveName(originalName, item.id)
    const current = "dex" in item ? session.speciesValue(item.id, "speciesName") : "icon" in item ? session.itemText(item.id, "name") : session.moveName(item.id)
    const label = current === originalName ? translated : current
    const searchText = [...new Set([label, originalName, translated])].join(" · ")
    const keywords = normalize(`${String(item.id).padStart(4, "0")} ${searchText}`)
    const icon = "icon" in item ? session.itemIcon(item.id) : "dex" in item ? session.pokemonIcon(item.id) ?? undefined : undefined
    const pocket = "icon" in item ? session.itemValue(item.id, "pocket") : undefined
    const types = "dex" in item ? [...new Set([session.speciesValue(item.id, "type1"), session.speciesValue(item.id, "type2")])] :
      "icon" in item ? [] : [session.moveValue(item.id, "moveType")]
    return { id: item.id, label, searchText, keywords, icon, pocket, types }
  })
})
const pocketCounts = computed(() => {
  const counts = new Map<number, number>()
  for (const { pocket } of entries.value) {
    if (pocket !== undefined) counts.set(pocket, (counts.get(pocket) ?? 0) + 1)
  }
  return counts
})
const results = computed(() => entries.value.filter(item =>
  (!pocketFilter.value || item.pocket === pocketFilter.value) && item.keywords.includes(query.value),
))
const selectedIndex = computed(() => results.value.findIndex(item => item.id === props.selectedId))
const focusIndex = computed(() => Math.max(0, selectedIndex.value))

watch([() => props.session, () => props.module.id], () => {
  searchQuery.value = ""
  pocketFilter.value = 0
})
watch([() => props.selectedId, () => props.session], revealSelection, { flush: "post" })
watch([() => props.visible, () => props.module.id, query, pocketFilter], () => {
  if (list.value && (query.value || pocketFilter.value)) list.value.scrollTop = 0
  else scrollToSelection()
}, { flush: "post" })

function scrollToSelection() {
  list.value?.children.item(selectedIndex.value)?.scrollIntoView({ block: "nearest" })
}

async function revealSelection() {
  if (pocketFilter.value && props.session?.itemValue(props.selectedId, "pocket") !== pocketFilter.value) pocketFilter.value = 0
  if (selectedIndex.value < 0) searchQuery.value = ""
  await nextTick()
  scrollToSelection()
}

function selectFirst(event: KeyboardEvent): void {
  const first = results.value[0]
  if (!event.isComposing && first) emit("select", first.id)
}

function focusResource(index: number): void {
  if (index < 0) return focusSearch()
  const resource = list.value?.children.item(index)
  if (resource instanceof HTMLButtonElement) resource.focus()
}

function focusSearch(): void {
  searchInput.value?.select()
}

defineExpose({ focusSearch, revealSelection })
</script>

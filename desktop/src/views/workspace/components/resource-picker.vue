<template>
  <ElDialog v-model="visible" append-to-body :title="title" width="min(480px, 94vw)" @opened="onOpened">
    <div class="world-picker">
      <input
        ref="search" v-model="searchQuery" type="search" aria-label="搜索候选项"
        placeholder="搜索编号、中文或英文名称"
        @keydown.enter="chooseFirst"
        @keydown.down.prevent="focusOption(0)"
      />
      <ResourceFilters v-if="kind" :filters="filters" :kind="kind" :counts="filtered" @change="updateFilters">
        <FilterSelect v-if="subset" v-model="subsetSelection" label="技能" :choices="subsetChoices" :counts="subsetCounts" />
      </ResourceFilters>
      <div class="resource-picker-summary">
        <span role="status">{{ results.length }} 个结果</span>
        <button v-if="hasFilters || searchQuery || subsetSelection !== null" type="button" @click="resetAll">重置筛选</button>
        <label v-if="allowContinuous" class="picker-toggle" title="勾选后点击商品直接追加，不自动关闭窗口">
          <input v-model="continuous" type="checkbox" />
          连续添加
        </label>
      </div>
      <p v-if="allowContinuous && continuous && statusText" class="picker-status" role="status">{{ statusText }}</p>
      <div ref="list" class="world-options" @scroll="handleListScroll">
        <button
          v-for="(entry, index) in displayed" :key="entry.id" type="button" :disabled="busy || continuousDisabled"
          :aria-current="value === entry.id" :title="entry.label"
          @click="choose(entry.id)"
          @keydown.down.prevent="focusOption(index + 1)"
          @keydown.up.prevent="focusOption(index - 1)"
        >
          <small>{{ entry.code ?? resourceCode(entry.id) }}</small>
          <PixelImage v-if="entry.icon" :pixels="entry.icon()" :size="kind === 'item' ? itemIconSize : pokemonIconSize" aria-hidden="true" />
          <span>{{ entry.label }}</span>
          <small v-if="entry.name && entry.name !== entry.label">{{ entry.name }}</small>
          <TypeIcon v-for="type in entry.types" :key="type" :type-id="type" />
          <MoveSplitIcon v-if="entry.split !== undefined" :split="entry.split" />
        </button>
        <button v-if="results.length > limit" type="button" @click="limit += pageSize">显示更多（共 {{ results.length }} 项）</button>
        <p v-if="!results.length">没有匹配的结果</p>
      </div>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"
import MoveSplitIcon from "@/components/move-split-icon/index.vue"
import PixelImage from "@/components/pixel-image/index.vue"
import FilterSelect from "@/components/resource-filters/filter-select.vue"
import ResourceFilters from "@/components/resource-filters/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { useResourceFilters } from "@/composables/use-resource-filters"
import { itemIconSize } from "@/core/item/icon"
import { pokemonIconSize } from "@/core/pokemon/artwork"
import { resourceCode } from "@/utils/resource-code"
import type { PokemonOption } from "../composables/use-pokemon-options"

export interface PickerSubset {
  label: string
  ids: ReadonlySet<number>
}

const props = defineProps<{
  title: string
  options: (PokemonOption & { code?: string })[]
  busy: boolean
  skipZero?: boolean
  value?: number
  subset?: PickerSubset
  allowContinuous?: boolean
  continuousDisabled?: boolean
  statusText?: string
}>()
const visible = defineModel<boolean>({ required: true })
const emit = defineEmits<{ choose: [id: number, continuous: boolean] }>()
const search = ref<HTMLInputElement>()
const list = ref<HTMLDivElement>()
const pageSize = 80
const limit = ref(pageSize)
const subsetSelection = ref<number | null>(null)
const continuous = ref(false)
const kind = computed(() => props.options[0]?.kind)
const baseOptions = computed(() => props.skipZero ? props.options.filter(entry => entry.id !== 0) : props.options)
const subsetChoices = computed(() => new Map(props.subset ? [[1, props.subset.label]] : []))
const { searchQuery, filters, hasFilters, filtered, results, updateFilters, resetFilters, matchesFilters } = useResourceFilters(() => {
  const ids = subsetSelection.value !== null ? props.subset?.ids : undefined
  if (!ids) return baseOptions.value
  return baseOptions.value.filter(entry => entry.id === 0 || ids.has(entry.id))
})
const subsetCounts = computed(() => {
  const entries = baseOptions.value.filter(entry => entry.id !== 0 && matchesFilters(entry))
  const count = entries.filter(entry => props.subset?.ids.has(entry.id)).length
  return new Map([[null, entries.length], [1, count]])
})
const displayed = computed(() => results.value.slice(0, limit.value))

watch([searchQuery, filters, subsetSelection], () => {
  limit.value = pageSize
  if (list.value) list.value.scrollTop = 0
})

async function onOpened(): Promise<void> {
  search.value?.focus()
  if (props.value === undefined) return
  const index = results.value.findIndex(entry => entry.id === props.value)
  if (index >= limit.value) limit.value = Math.ceil((index + 1) / pageSize) * pageSize
  await nextTick()
  list.value?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: "nearest" })
}

function resetAll(): void {
  subsetSelection.value = null
  resetFilters()
}

function handleListScroll(): void {
  const container = list.value
  if (!container || results.value.length <= limit.value) return
  if (container.scrollTop + container.clientHeight >= container.scrollHeight - 48) {
    limit.value += pageSize
  }
}

function focusOption(index: number): void {
  if (index < 0) {
    search.value?.focus()
    return
  }
  if (index >= limit.value && results.value.length > limit.value) limit.value += pageSize
  nextTick(() => {
    const target = list.value?.children.item(index)
    if (target instanceof HTMLButtonElement) target.focus()
  })
}

function choose(id: number): void {
  if (props.busy || props.continuousDisabled) return
  const keepOpen = Boolean(props.allowContinuous && continuous.value)
  if (!keepOpen) visible.value = false
  emit("choose", id, keepOpen)
}

function chooseFirst(event: KeyboardEvent): void {
  if (!event.isComposing && results.value[0]) choose(results.value[0].id)
}
</script>

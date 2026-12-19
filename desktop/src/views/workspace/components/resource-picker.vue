<template>
  <ElDialog v-model="visible" :title="title" width="min(480px, 94vw)" @opened="search?.focus()">
    <div class="world-picker">
      <input
        ref="search" v-model="searchQuery" type="search" aria-label="搜索候选项"
        placeholder="搜索编号、中文或英文名称" @keydown.enter="chooseFirst"
      />
      <ResourceFilters v-if="kind" :filters="filters" :kind="kind" :counts="filtered" @change="updateFilters" />
      <div class="resource-picker-summary">
        <span role="status">{{ results.length }} 个结果</span>
        <button v-if="hasFilters || searchQuery" type="button" @click="resetFilters">重置筛选</button>
      </div>
      <div ref="list" class="world-options">
        <button
          v-for="entry in results.slice(0, limit)" :key="entry.id" type="button" :disabled="busy"
          :aria-current="value === entry.id" :title="entry.label" @click="choose(entry.id)"
        >
          <small>{{ resourceCode(entry.id) }}</small>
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
import { computed, ref, watch } from "vue"
import MoveSplitIcon from "@/components/move-split-icon/index.vue"
import PixelImage from "@/components/pixel-image/index.vue"
import ResourceFilters from "@/components/resource-filters/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { useResourceFilters } from "@/composables/use-resource-filters"
import { itemIconSize } from "@/core/item/icon"
import { pokemonIconSize } from "@/core/pokemon/artwork"
import { resourceCode } from "@/utils/resource-code"
import type { PokemonOption } from "../composables/use-pokemon-options"

const props = defineProps<{ title: string; options: PokemonOption[]; busy: boolean; skipZero?: boolean; value?: number }>()
const visible = defineModel<boolean>({ required: true })
const emit = defineEmits<{ choose: [id: number] }>()
const search = ref<HTMLInputElement>()
const list = ref<HTMLDivElement>()
const pageSize = 80
const limit = ref(pageSize)
const kind = computed(() => props.options[0]?.kind)
const { searchQuery, filters, hasFilters, filtered, results, updateFilters, resetFilters } = useResourceFilters(() =>
  props.skipZero ? props.options.filter(entry => entry.id !== 0) : props.options,
)

watch([searchQuery, filters], () => {
  limit.value = pageSize
  if (list.value) list.value.scrollTop = 0
})

function choose(id: number): void {
  if (props.busy) return
  visible.value = false
  emit("choose", id)
}

function chooseFirst(event: KeyboardEvent): void {
  if (!event.isComposing && results.value[0]) choose(results.value[0].id)
}
</script>

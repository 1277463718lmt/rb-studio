<template>
  <div class="resource-filters">
    <select v-if="kind === 'item'" :value="filters.pocket" aria-label="筛选背包分类" @change="changePocket">
      <option :value="0">全部道具 ({{ counts.total }})</option>
      <option v-for="pocket in pockets" :key="pocket.id" :value="pocket.id">
        {{ pocket.name }} ({{ counts.pocketCounts.get(pocket.id) ?? 0 }})
      </option>
    </select>
    <template v-else>
      <FilterSelect
        :model-value="filters.type" label="属性" :choices="moveTypes" :counts="counts.typeCounts"
        @update:model-value="emit('change', { type: $event })"
      >
        <template #default="{ id }"><TypeIcon :type-id="id" /></template>
      </FilterSelect>
      <FilterSelect
        v-if="kind === 'move'" :model-value="filters.split" label="分类" :choices="moveSplits" :counts="counts.splitCounts"
        @update:model-value="emit('change', { split: $event })"
      >
        <template #default="{ id }"><MoveSplitIcon :split="id" /></template>
      </FilterSelect>
    </template>
    <slot />
  </div>
</template>

<script setup lang="ts">
import MoveSplitIcon from "@/components/move-split-icon/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import type { ResourceFilters, ResourceKind } from "@/composables/use-resource-filters"
import { pockets } from "@/core/item/pocket"
import { moveSplits, moveTypes } from "@/core/move/moves"
import FilterSelect from "./filter-select.vue"

defineOptions({ name: "ResourceFilters" })
defineProps<{
  kind: ResourceKind
  filters: ResourceFilters
  counts: {
    total: number
    pocketCounts: ReadonlyMap<number | null, number>
    typeCounts: ReadonlyMap<number | null, number>
    splitCounts: ReadonlyMap<number | null, number>
  }
}>()
const emit = defineEmits<{ change: [changes: Partial<ResourceFilters>] }>()

function changePocket(event: Event): void {
  if (event.target instanceof HTMLSelectElement) emit("change", { pocket: Number(event.target.value) })
}
</script>

<style scoped lang="scss">
.resource-filters {
  display: flex;
  gap: var(--space-1);
  > select { width: 100%; }
}
</style>

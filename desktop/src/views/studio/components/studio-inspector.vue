<template>
  <aside class="inspector">
    <div class="panel-heading">
      <span>属性检查器</span>
      <button
        class="icon-button"
        type="button"
        title="关闭属性检查器"
        aria-label="关闭属性检查器"
        @click="$emit('close')"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <template v-if="session">
      <div class="studio-project-info">
        <strong>{{ session.name }}</strong>
        <span>原始 ROM · {{ profile.name }}</span>
      </div>
      <div class="tree-heading">
        <span>{{ module.short }}修改</span><small>{{ changes.length }}</small>
      </div>
      <p v-if="!changes.length" class="inspector-empty">当前模块与原始 ROM 一致</p>
      <button
        v-for="{ change, target } in entries"
        :key="`${change.id}:${change.field}`"
        class="tree-item studio-change"
        :title="target === undefined ? '当前没有物种关联此图鉴，点击还原此项修改' : changeTitle(change)"
        type="button"
        @click="target === undefined ? restore(change) : emit('select', target)"
      >
        <span>{{ resourceName(change) }} · {{ labels[change.field] }}</span>
        <span v-if="target === undefined">还原</span>
        <span v-else-if="change.field === 'mega'">{{ change.value ? '开启' : '关闭' }}</span>
        <span v-else-if="change.field === 'stock'">{{ change.value.length }} 件</span>
        <span v-else-if="Array.isArray(change.value)">已修改</span>
        <span v-else-if="change.field === 'roamingRate'">{{ roamingRates.get(change.value) }}</span>
        <span v-else-if="typeof change.value === 'string'">已修改</span>
        <span v-else>{{ session.original(change).value }} → {{ change.value }}</span>
      </button>
    </template>
    <p v-else class="inspector-empty">未选择对象</p>
  </aside>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { profile } from "@/core/profiles/run-bun.js"
import { stats } from "@/core/pokemon/stats.js"
import { isDexField, isSpeciesChange, speciesLabels } from "@/core/pokemon/details"
import { isArtworkField } from "@/core/pokemon/artwork"
import { pokemonLabel } from "@/utils/pokemon-name"
import { typeCells } from "@/core/pokemon/type-chart"
import { allItemFields } from "@/core/item/items.js"
import { moveFields, moveNameField } from "@/core/move/moves.js"
import { isWorldModule, roamingRates, worldLabels, worldResources } from "@/core/world/records"
import type { ProjectSession } from "@/core/project/session"
import type { ProjectChange } from "@/core/project/document"
import type { EditorModule } from "@/types"

defineOptions({
  name: "StudioInspector",
})

const props = defineProps<{ session: ProjectSession | null; changes: ProjectChange[]; module: EditorModule; selectedId: number }>()

const emit = defineEmits<{ close: []; select: [id: number]; edit: [change: ProjectChange] }>()
const entries = computed(() => props.changes.map(change => ({ change, target: props.session?.changeTarget(change, props.selectedId) })))
const labels: Record<string, string> = {
  ...Object.fromEntries([...stats, ...allItemFields, ...moveFields, moveNameField].map(field => [field.key, field.label])),
  ...worldLabels,
  ...speciesLabels,
  multiplier: "倍率",
}

function changeTitle(change: ProjectChange): string {
  if (change.field === "artwork" || isArtworkField(change.field) || Array.isArray(change.value)) return labels[change.field]!
  return `${props.session!.original(change).value} → ${change.value}`
}

function restore(change: ProjectChange): void {
  if (props.session && window.confirm(`还原全国图鉴 #${change.id} 的${labels[change.field]}？可按 Ctrl+Z 撤销。`)) {
    emit("edit", props.session.original(change))
  }
}

function resourceName(change: ProjectChange): string {
  const { id } = change
  if (isSpeciesChange(change) && isDexField(change.field)) return `全国图鉴 #${id}`
  if (props.module.id === "type-chart") return typeCells[id - 1]!.label
  if (isWorldModule(props.module.id)) return worldResources[props.module.id][id - 1]!.name
  if (props.module.id === "move") return props.session!.moveName(id)
  return props.module.id === "item" ? props.session!.itemText(id, "name") : pokemonLabel(props.session!, id)
}
</script>

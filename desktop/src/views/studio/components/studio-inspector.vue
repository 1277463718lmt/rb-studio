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
        v-for="change in changes"
        :key="`${change.id}:${change.field}`"
        class="tree-item studio-change"
        type="button"
        @click="$emit('select', change.id)"
      >
        <span>{{ resourceName(change.id) }} · {{ labels[change.field] }}</span>
        <span>{{ originalValue(change) }} → {{ change.value }}</span>
      </button>
    </template>
    <p v-else class="inspector-empty">未选择对象</p>
  </aside>
</template>

<script setup lang="ts">
import { profile } from "@/core/profiles/run-bun.js"
import { stats } from "@/core/pokemon/stats.js"
import { itemFields } from "@/core/item/items.js"
import type { ProjectSession } from "@/core/project/session"
import { isItemChange, type ProjectChange } from "@/core/project/document"
import type { EditorModule } from "@/types"

defineOptions({
  name: "StudioInspector",
})

const props = defineProps<{ session: ProjectSession | null; changes: ProjectChange[]; module: EditorModule }>()

defineEmits<{ close: []; select: [id: number] }>()
const labels = Object.fromEntries([...stats, ...itemFields].map(field => [field.key, field.label]))

function resourceName(id: number): string {
  return props.module.id === "item" ? props.session!.getItem(id).name : props.session!.getSpecies(id).name
}

function originalValue(change: ProjectChange): number {
  return isItemChange(change)
    ? props.session!.getItem(change.id).original[change.field]
    : props.session!.getSpecies(change.id).original[change.field]
}
</script>

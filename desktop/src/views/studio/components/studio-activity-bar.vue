<template>
  <aside class="activity-bar" aria-label="编辑模块">
    <div class="activity-main">
      <button
        v-for="module in modules"
        :key="module.id"
        class="activity-item"
        :class="{ active: activeModuleId === module.id }"
        type="button"
        :title="module.label"
        :aria-label="module.label"
        @click="$emit('select', module.id)"
      >
        <AppIcon :name="module.icon" />
        <span>{{ module.short }}</span>
      </button>
    </div>
    <div class="activity-footer">
      <button
        class="activity-item"
        type="button"
        title="关于"
        aria-label="关于"
        @click="$emit('about')"
      >
        <AppIcon name="info" />
        <span>关于</span>
      </button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import type { EditorModule } from "@/types"
defineOptions({
  name: "StudioActivityBar",
})

defineProps<{ modules: EditorModule[]; activeModuleId: string }>()

defineEmits<{ select: [moduleId: string]; about: [] }>()
</script>

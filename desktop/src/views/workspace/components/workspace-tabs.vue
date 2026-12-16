<template>
  <div class="tab-strip">
    <div :key="resource.id" class="editor-tab active">
      <AppIcon :name="resource.icon" />
      <span>{{ resource.label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { EditorResource } from "@/types"
defineOptions({
  name: "WorkspaceTabs",
})

defineProps<{ resource: EditorResource }>()
</script>

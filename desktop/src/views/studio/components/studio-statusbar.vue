<template>
  <footer class="statusbar">
    <AppIcon name="project" />
    <template v-if="session">
      <span class="studio-filename" :title="session.name">{{ session.name }}</span>
      <span>{{ session.dirty ? '未保存' : '已保存' }}</span>
      <span>{{ session.changes.size }} 处修改</span>
    </template>
    <span v-else>未打开工程</span>
    <span class="studio-notice" role="status" :title="notice">{{ notice }}</span>
  </footer>
</template>

<script setup lang="ts">
import type { ProjectSession } from "@/core/project/session"
defineOptions({
  name: "StudioStatusbar",
})

withDefaults(defineProps<{ session: ProjectSession | null; notice?: string }>(), { notice: "" })
</script>

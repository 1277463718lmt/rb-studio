<template>
  <div class="wild-actions">
    <button class="editor-action" :aria-pressed="active" @click="emit('batch', $event)">批量操作<AppIcon name="chevron-down" /></button>
    <button class="icon-button" aria-label="更多遭遇操作" title="更多遭遇操作" @click="emit('more', $event)"><AppIcon name="more" /></button>
    <button type="button" class="editor-action" @click="emit('jump')">{{ embedded ? '在遭遇编辑器打开' : '查看地图' }}</button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ active: boolean; embedded?: boolean }>()
const emit = defineEmits<{ batch: [event: MouseEvent]; more: [event: MouseEvent]; jump: [] }>()
</script>

<template>
  <component :is="advanced ? 'details' : 'section'" class="editor-group">
    <component :is="advanced ? 'summary' : 'h3'" class="editor-group-heading">
      <AppIcon v-if="advanced" name="chevron-right" />
      {{ title }}
      <small class="editor-modified">已修改</small>
      <small v-if="advanced" class="editor-group-hint">{{ advanced }}</small>
    </component>
    <div class="editor-grid"><slot /></div>
  </component>
</template>

<script setup lang="ts">
defineProps<{ title: string; advanced?: string }>()
</script>

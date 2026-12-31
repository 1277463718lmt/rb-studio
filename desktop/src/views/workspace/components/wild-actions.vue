<template>
  <div class="wild-actions">
    <slot />
    <RestoreButton
      v-if="modified" class="wild-restore-map" :disabled="busy"
      title="还原当前地图的全部遭遇" @click="emit('restore')"
    />
    <button
      type="button" class="icon-button" aria-label="更多遭遇操作" title="更多遭遇操作" aria-haspopup="true"
      @click="emit('more', $event)"
    >
      <AppIcon name="more" />
    </button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ modified: boolean; busy: boolean }>()
const emit = defineEmits<{ restore: []; more: [event: MouseEvent] }>()
</script>

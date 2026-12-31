<template>
  <button
    type="button" class="restore-button" :class="{ 'icon-button': variant === 'icon', 'editor-action': variant === 'text' }"
    :disabled="disabled" :title="title" :aria-label="ariaLabel ?? title" @click="emit('click', $event)"
  >
    <AppIcon v-if="variant === 'icon'" name="undo" />
    <template v-else>还原</template>
  </button>
</template>

<script setup lang="ts">
defineOptions({ name: "RestoreButton" })
withDefaults(defineProps<{
  title: string
  ariaLabel?: string
  disabled?: boolean
  variant?: "text" | "icon" | "menu"
}>(), { variant: "text", ariaLabel: undefined })
const emit = defineEmits<{ click: [event: MouseEvent] }>()
</script>

<style scoped>
.restore-button {
  flex: none;
  white-space: nowrap;
}

.restore-button.icon-button,
.restore-button.icon-button:enabled:hover {
  color: var(--accent);
}

.restore-button:disabled {
  opacity: 0.5;
}
</style>

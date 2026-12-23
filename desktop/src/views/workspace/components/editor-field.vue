<template>
  <div class="editor-field" :class="{ changed }" :title="changed ? `原值：${originalLabel ?? original}` : undefined">
    <span>{{ label }}</span>
    <div class="editor-field-control"><slot /></div>
    <button
      v-if="changed"
      type="button"
      class="icon-button editor-reset"
      :disabled="busy"
      :title="`还原为 ${originalLabel ?? original}`"
      :aria-label="`还原${label}`"
      @click="emit('restore')"
    >
      <AppIcon name="undo" />
    </button>
    <small v-if="compare" class="editor-original">
      <slot name="original">{{ originalLabel ?? original }}</slot>
    </small>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue"

const props = defineProps<{
  label: string
  value: string | number
  original: string | number
  originalLabel?: string
  compare?: boolean
  busy: boolean
}>()
const emit = defineEmits<{ restore: [] }>()
const changed = computed(() => props.value !== props.original)
</script>

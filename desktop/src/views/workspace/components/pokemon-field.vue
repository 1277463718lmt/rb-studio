<template>
  <div class="pokemon-field" :class="{ changed }" :title="changed ? `原值：${originalLabel ?? original}` : undefined">
    <span>{{ label }}</span>
    <div class="pokemon-control"><slot /></div>
    <button
      v-if="changed"
      type="button"
      class="pokemon-reset"
      :disabled="busy"
      :title="`还原为 ${originalLabel ?? original}`"
      :aria-label="`还原${label}`"
      @click="emit('restore')"
    >
      <AppIcon name="undo" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue"

const props = defineProps<{
  label: string
  value: string | number
  original: string | number
  originalLabel?: string
  busy: boolean
}>()
const emit = defineEmits<{ restore: [] }>()
const changed = computed(() => props.value !== props.original)
</script>

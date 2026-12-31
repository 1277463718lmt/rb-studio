<template>
  <div class="editor-field" :class="{ changed }" :title="changed ? `原值：${originalLabel ?? original}` : undefined">
    <span>{{ label }}</span>
    <div class="editor-field-control"><slot /></div>
    <RestoreButton
      v-if="changed"
      variant="icon"
      class="editor-reset"
      :disabled="busy"
      :title="`还原为 ${originalLabel ?? original}`"
      :aria-label="`还原${label}`"
      @click="emit('restore')"
    />
    <small v-if="compare && (changed || meaningChanged)" class="editor-original">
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
  meaningChanged?: boolean
  compare?: boolean
  busy: boolean
}>()
const emit = defineEmits<{ restore: [] }>()
const changed = computed(() => props.value !== props.original)
</script>

<template>
  <EditorField
    :label="field.label" :value="value" :original="original" :original-label="baseLabel"
    :meaning-changed="meaningChanged"
    :compare="compare" :busy="busy" @restore="emit('update', original)"
  >
    <template #original>
      <slot name="original" :label="baseLabel">{{ baseLabel }}</slot>
    </template>
    <slot>
      <select
        v-if="options" :value="value" :aria-label="field.label" :disabled="busy"
        @change="emit('update', Number(($event.target as HTMLSelectElement).value))"
      >
        <option v-for="[code, label] in options" :key="code" :value="code">{{ label }}</option>
      </select>
      <input
        v-else type="number" :min="minimum ?? 0" :max="field.maximum" required
        :aria-label="field.label" :value="value" :disabled="busy"
        @change="commit" @keydown.enter="finish($event)" @keydown.esc="finish($event, true)"
      />
    </slot>
    <slot name="hint" />
  </EditorField>
</template>

<script setup lang="ts">
import { computed, nextTick } from "vue"
import EditorField from "./editor-field.vue"

const props = defineProps<{
  field: { label: string; maximum: number }
  value: number
  original: number
  originalLabel?: string
  meaningChanged?: boolean
  minimum?: number
  options?: ReadonlyMap<number, string>
  compare: boolean
  busy: boolean
}>()
const emit = defineEmits<{ update: [value: number] }>()
const baseLabel = computed(() => props.originalLabel ?? props.options?.get(props.original) ?? String(props.original))

async function commit(event: Event): Promise<void> {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return
  emit("update", input.valueAsNumber)
  await nextTick()
  input.value = String(props.value)
}

function finish(event: KeyboardEvent, cancel = false): void {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return
  if (cancel) input.value = String(props.value)
  input.blur()
}
</script>

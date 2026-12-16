<template>
  <tr class="game-text-row" :class="{ changed: value !== original }">
    <th scope="row">{{ field.label }}</th>
    <td class="game-text-original">{{ original }}</td>
    <td>
      <component
        :is="field.rows === 1 ? 'input' : 'textarea'"
        :value="draft"
        :rows="field.rows"
        :aria-label="field.label"
        :aria-describedby="`text-${field.key}-hint`"
        :aria-invalid="Boolean(hint.error)"
        :disabled="busy"
        spellcheck="false"
        @input="onInput"
        @change="commit"
        @keydown="handleKey"
      />
      <small :id="`text-${field.key}-hint`" aria-live="polite">
        {{ hint.error || `${hint.length} / ${field.maximum} 字节` }}
        <template v-if="field.rows > 1 && !hint.error"> · 最多 {{ field.rows }} 行</template>
      </small>
    </td>
    <td>
      <button v-if="value !== original" type="button" :disabled="busy" @click="emit('update', original)">还原</button>
    </td>
  </tr>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { encodeItemText, type itemTextFields } from "@/core/item/items"
import { encodeMoveName, type moveNameField } from "@/core/move/moves"
import { normalizeGameText } from "@/core/text/game-text"

const props = defineProps<{
  field: typeof itemTextFields[number] | typeof moveNameField
  original: string
  value: string
  busy: boolean
}>()
const emit = defineEmits<{ update: [value: string] }>()
const draft = ref(props.value)
watch(() => props.value, next => { draft.value = next })
const hint = computed(() => {
  try {
    const text = normalizeGameText(draft.value)
    const encoded = props.field.key === "moveName" ? encodeMoveName(text) : encodeItemText(props.field.key, text)
    return { length: encoded.length - 1, error: "" }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "文本无效" }
  }
})

function onInput(event: Event): void {
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) draft.value = event.target.value
}

function commit(): void {
  draft.value = normalizeGameText(draft.value)
  if (draft.value === props.value) return
  emit("update", draft.value)
  if (hint.value.error) draft.value = props.value
}

function handleKey(event: KeyboardEvent): void {
  if (event.isComposing || !(event.target instanceof HTMLElement)) return
  if (event.key === "Escape") draft.value = props.value
  else if (event.key !== "Enter" || (props.field.rows > 1 && !event.ctrlKey && !event.metaKey)) return
  event.preventDefault()
  event.target.blur()
}
</script>

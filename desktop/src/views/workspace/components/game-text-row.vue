<template>
  <EditorField
    class="game-text-row" :label="field.label" :value="value" :original="original"
    :compare="compare" :busy="busy" @restore="emit('update', original)"
  >
    <GameTextInput :field="field" :value="value" :busy="busy" @update="emit('update', $event)" />
  </EditorField>
</template>

<script setup lang="ts">
import type { itemTextFields } from "@/core/item/items"
import type { moveNameField } from "@/core/move/moves"
import EditorField from "./editor-field.vue"
import GameTextInput from "./game-text-input.vue"

defineProps<{
  field: typeof itemTextFields[number] | typeof moveNameField
  original: string
  value: string
  compare: boolean
  busy: boolean
}>()
const emit = defineEmits<{ update: [value: string] }>()
</script>

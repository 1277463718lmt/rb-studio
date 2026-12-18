<template>
  <tr class="game-text-row" :class="{ changed: value !== original }">
    <th scope="row">{{ field.label }}</th>
    <td class="game-text-original">{{ original }}</td>
    <td>
      <GameTextInput :field="field" :value="value" :busy="busy" @update="emit('update', $event)" />
    </td>
    <td>
      <button v-if="value !== original" type="button" :disabled="busy" @click="emit('update', original)">还原</button>
    </td>
  </tr>
</template>

<script setup lang="ts">
import type { itemTextFields } from "@/core/item/items"
import type { moveNameField } from "@/core/move/moves"
import GameTextInput from "./game-text-input.vue"

defineProps<{
  field: typeof itemTextFields[number] | typeof moveNameField
  original: string
  value: string
  busy: boolean
}>()
const emit = defineEmits<{ update: [value: string] }>()
</script>

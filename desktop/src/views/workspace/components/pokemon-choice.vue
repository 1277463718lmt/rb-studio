<template>
  <button
    v-if="!dialogOnly" class="pokemon-choice editor-control" type="button" :disabled="busy" :aria-label="title"
    @click="open"
  >
    <slot />
    <TypeIcon v-for="type in selectedTypes" :key="type" :type-id="type" />
    <span>{{ selectedLabel }}</span>
    <AppIcon name="chevron-down" />
  </button>
  <ResourcePicker
    v-if="visible" v-model="visible" :title="title" :options="options" :busy="busy"
    :skip-zero="skipZero" :value="value" :subset="subset" @choose="emit('choose', $event)"
  />
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { resourceCode } from "@/utils/resource-code"
import type { PokemonOption } from "../composables/use-pokemon-options"
import ResourcePicker, { type PickerSubset } from "./resource-picker.vue"

const props = defineProps<{
  title: string
  value?: number
  options: PokemonOption[]
  busy: boolean
  skipZero?: boolean
  dialogOnly?: boolean
  showCode?: boolean
  showTypes?: boolean
  subset?: PickerSubset
}>()
const emit = defineEmits<{ choose: [id: number] }>()
const selectedOption = computed(() => {
  if (props.value === undefined) return undefined
  const direct = props.options[props.value]
  return direct?.id === props.value ? direct : props.options.find(option => option.id === props.value)
})
const selectedLabel = computed(() => {
  if (props.value === undefined) return props.title
  const label = selectedOption.value?.label
  if (!label) return resourceCode(props.value)
  return props.showCode ? `${resourceCode(props.value)} ${label}` : label
})
const selectedTypes = computed(() => {
  if (props.showTypes || selectedOption.value?.kind === "move") return selectedOption.value?.types ?? []
  return []
})
const visible = ref(false)

function open(): void {
  visible.value = true
}

defineExpose({ open })
</script>

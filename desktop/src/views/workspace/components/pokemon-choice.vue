<template>
  <button
    v-if="!dialogOnly" class="pokemon-choice editor-control" type="button" :disabled="busy" :aria-label="title"
    @click="open"
  >
    <slot />
    <TypeIcon v-if="selectedType !== undefined" :type-id="selectedType" />
    <span>{{ selectedLabel }}</span>
    <AppIcon name="chevron-down" />
  </button>
  <ResourcePicker
    v-if="visible" v-model="visible" :title="title" :options="options" :busy="busy"
    :skip-zero="skipZero" :value="value" @choose="emit('choose', $event)"
  />
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { resourceCode } from "@/utils/resource-code"
import type { PokemonOption } from "../composables/use-pokemon-options"
import ResourcePicker from "./resource-picker.vue"

const props = defineProps<{ title: string; value?: number; options: PokemonOption[]; busy: boolean; skipZero?: boolean; dialogOnly?: boolean; showCode?: boolean }>()
const emit = defineEmits<{ choose: [id: number] }>()
const selectedLabel = computed(() => {
  if (props.value === undefined) return props.title
  const label = props.options[props.value]?.label
  if (!label) return resourceCode(props.value)
  return props.showCode ? `${resourceCode(props.value)} ${label}` : label
})
const selectedType = computed(() => {
  const selected = props.value === undefined ? undefined : props.options[props.value]
  return selected?.kind === "move" ? selected.types?.[0] : undefined
})
const visible = ref(false)

function open(): void {
  visible.value = true
}

defineExpose({ open })
</script>

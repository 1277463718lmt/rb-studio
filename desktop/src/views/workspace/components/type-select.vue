<template>
  <div class="type-select">
    <TypeIcon :type-id="value" />
    <select :value="value" :disabled="busy" :aria-label="label" @change="emit('choose', Number(($event.target as HTMLSelectElement).value))">
      <option v-for="option in options" :key="option.id" :value="option.id">
        <TypeIcon :type-id="option.id" />
        {{ showCode ? `${option.id} · ${option.name}` : option.name }}
      </option>
    </select>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { typeNames } from "@/core/pokemon/type-chart"

const props = defineProps<{ value: number; label: string; busy: boolean; showCode?: boolean; allowNone?: boolean }>()
const emit = defineEmits<{ choose: [id: number] }>()
const options = computed(() => typeNames.map((name, id) => ({ id, name })).filter(option => props.allowNone || option.id !== 9))
</script>

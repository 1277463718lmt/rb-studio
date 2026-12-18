<template>
  <section class="species-stats" aria-label="宝可梦种族值">
    <h2>种族值<small :title="`原合计：${total('original')}`">合计 <strong>{{ total('value') }}</strong></small></h2>
    <PokemonField
      v-for="row in rows" :key="row.key" :label="row.label" :original="row.original" :value="row.value"
      :busy="busy" @restore="update(row, row.original)"
    >
      <input
        type="number"
        min="1"
        max="255"
        required
        :aria-label="row.label"
        :value="row.value"
        :disabled="busy"
        @change="commit(row, $event)"
        @keydown.enter="blurInput($event)"
        @keydown.esc="resetInput(row, $event)"
      />
      <meter min="0" max="255" :value="row.value" :class="`stat-band-${statBand(row.value)}`" aria-hidden="true"></meter>
    </PokemonField>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { stats } from "@/core/pokemon/stats"
import type { PokemonStatChange } from "@/core/project/document"
import type { ProjectSession } from "@/core/project/session"
import PokemonField from "./pokemon-field.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: PokemonStatChange] }>()
const species = computed(() => props.session.getSpecies(props.selectedId))
const rows = computed(() => stats.map(({ key, label }) => ({
  key, label, original: species.value.original[key], value: props.session.value(props.selectedId, key),
})))

type StatRow = typeof rows.value[number]

function statBand(value: number): number {
  return [50, 80, 100, 120, 150].filter(threshold => value >= threshold).length
}

function total(key: "original" | "value"): number {
  return rows.value.reduce((sum, row) => sum + row[key], 0)
}

function update(row: StatRow, value: number): void {
  emit("edit", { id: props.selectedId, field: row.key, value })
}

function commit(row: StatRow, event: Event): void {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return
  update(row, input.valueAsNumber)
  input.value = String(props.session.value(props.selectedId, row.key))
}

function blurInput(event: KeyboardEvent): void {
  if (event.currentTarget instanceof HTMLInputElement) event.currentTarget.blur()
}

function resetInput(row: StatRow, event: KeyboardEvent): void {
  if (event.currentTarget instanceof HTMLInputElement) event.currentTarget.value = String(row.value)
}
</script>

<template>
  <section class="species-editor" aria-label="宝可梦种族值">
    <div :key="selectedId" class="species-detail">
      <h2>种族值 <small>#{{ species.id }} · {{ species.code }}</small></h2>
      <table class="species-stats">
        <thead>
          <tr><th>能力</th><th>原值</th><th>工程值</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key" :class="{ changed: row.value !== row.original }">
            <th scope="row">{{ row.label }}</th>
            <td>{{ row.original }}</td>
            <td>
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
            </td>
            <td>
              <button
                v-if="row.value !== row.original"
                type="button"
                :disabled="busy"
                @click="update(row, row.original)"
              >
                还原
              </button>
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr><th>合计</th><td>{{ total('original') }}</td><td>{{ total('value') }}</td><td></td></tr>
        </tfoot>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { stats } from "@/core/pokemon/stats"
import type { PokemonStatChange } from "@/core/project/document"
import type { ProjectSession } from "@/core/project/session"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: PokemonStatChange] }>()
const species = computed(() => props.session.getSpecies(props.selectedId))
const rows = computed(() => stats.map(({ key, label }) => ({
  key, label, original: species.value.original[key], value: props.session.value(props.selectedId, key),
})))

type StatRow = typeof rows.value[number]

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

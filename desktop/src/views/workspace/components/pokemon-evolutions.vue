<template>
  <div class="pokemon-lists">
    <table class="world-table pokemon-evolutions">
      <thead><tr><th>槽位</th><th>进化方式</th><th>参数</th><th>目标物种</th><th>操作</th></tr></thead>
      <tbody>
        <tr v-for="row in rows" :key="row.index" :class="{ changed: row.changed }">
          <td>{{ row.index + 1 }}</td>
          <td>
            <select :aria-label="`进化方式 ${row.index + 1}`" :value="row.method" :disabled="busy" @change="setMethod(row, $event)">
              <option v-for="[id, label] in evolutionMethods" :key="id" :value="id">{{ label }}</option>
            </select>
          </td>
          <td>
            <span v-if="!row.method">—</span>
            <PokemonChoice
              v-else-if="row.options"
              :options="row.options"
              :title="`进化参数 ${row.index + 1}`"
              :value="row.param"
              :busy="busy"
              @choose="update(row.index, row.method, $event, row.target)"
            />
            <TypeSelect
              v-else-if="row.kind === 'type'" :value="row.param" :busy="busy" allow-none
              :label="`进化参数 ${row.index + 1}`" @choose="update(row.index, row.method, $event, row.target)"
            />
            <select v-else-if="row.kind === 'map'" :value="row.param" :disabled="busy" :aria-label="`进化参数 ${row.index + 1}`" @change="setParam(row, $event)">
              <option v-for="[id, name] in evolutionMaps" :key="id" :value="id">{{ name }}</option>
            </select>
            <input
              v-else
              type="number"
              min="0"
              :max="row.kind === 'level' ? 100 : 65535"
              :value="row.param"
              :aria-label="`进化参数 ${row.index + 1}`"
              :disabled="busy"
              required
              @change="setParam(row, $event)"
              @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
          </td>
          <td>
            <PokemonChoice
              v-if="row.method"
              :options="species"
              :title="`目标物种 ${row.index + 1}`"
              :value="row.target"
              :busy="busy"
              skip-zero
              @choose="update(row.index, row.method, row.param, $event)"
            />
            <span v-else>—</span>
          </td>
          <td><RestoreButton v-if="row.changed" :disabled="busy" title="还原此行进化条件和目标" @click="restore(row.index)" /></td>
        </tr>
      </tbody>
    </table>
    <p>选择「无」清空该槽位。新增条件时请指定目标物种，保持有效条件连续排列。</p>
    <PokemonChoice
      ref="targetPicker"
      title="选择进化目标"
      :options="species"
      :busy="busy"
      skip-zero
      dialog-only
      @choose="addTarget"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import { evolutionMaps, evolutionMethods, parameterKind } from "@/core/pokemon/evolution"
import { profile } from "@/core/profiles/run-bun"
import type { ProjectSession } from "@/core/project/session"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import PokemonChoice from "./pokemon-choice.vue"
import TypeSelect from "./type-select.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ update: [value: number[]] }>()
const { species, items, moves } = usePokemonOptions(props)
const values = computed(() => props.session.speciesValue(props.selectedId, "evolutions"))
const original = computed(() => props.session.getSpecies(props.selectedId).details.evolutions)
const rows = computed(() => Array.from({ length: profile.evolutionSlots }, (_, index) => {
  const offset = index * 3
  const method = values.value[offset]!
  const kind = parameterKind(method)
  const options = kind === "item" ? items.value : kind === "species" ? species.value : kind === "move" ? moves.value : null
  const changed = [0, 1, 2].some(word => values.value[offset + word] !== original.value[offset + word])
  return { index, method, kind, options, param: values.value[offset + 1]!, target: values.value[offset + 2]!, changed }
}))
type Row = typeof rows.value[number]
const pending = ref<{ index: number; method: number; param: number }>()
const targetPicker = ref<InstanceType<typeof PokemonChoice>>()

function update(index: number, method: number, param: number, target: number): void {
  const next = [...values.value]
  next.splice(index * 3, 3, method, param, target)
  emit("update", next)
}

function setMethod(row: Row, event: Event): void {
  const select = event.target as HTMLSelectElement
  const method = Number(select.value)
  const kind = parameterKind(method)
  const param = kind === row.kind && row.method && method ? row.param : kind === "map" ? 61 : kind === "level" ? 1 : 0
  if (!method || row.target) return update(row.index, method, param, method ? row.target : 0)
  select.value = "0"
  pending.value = { index: row.index, method, param }
  targetPicker.value?.open()
}

function addTarget(id: number): void {
  if (!pending.value) return
  const { index, method, param } = pending.value
  pending.value = undefined
  update(index, method, param, id)
}

function setParam(row: Row, event: Event): void {
  const input = event.target as HTMLInputElement | HTMLSelectElement
  update(row.index, row.method, input.value ? Number(input.value) : NaN, row.target)
  input.value = String(values.value[row.index * 3 + 1])
}

function restore(index: number): void {
  const start = index * 3
  update(index, original.value[start]!, original.value[start + 1]!, original.value[start + 2]!)
}
</script>

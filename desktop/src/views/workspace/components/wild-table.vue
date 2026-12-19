<template>
  <div class="wild-table">
    <div class="wild-controls">
      <label>遭遇率
        <input
          type="number" required min="1" max="255"
          :value="value[0]" :disabled="busy" @change="numberAt(0, $event)" @keydown.enter="blur"
        />
      </label>
      <small>ROM 原值 · 非百分比</small>
      <button class="wild-delete" type="button" :disabled="busy" @click="$emit('remove')">删除{{ wildTypes[field].label }}遭遇</button>
    </div>
    <table>
      <thead><tr><th>槽位</th><th v-if="weights" title="基础抽取权重，实际结果还受特性和游戏状态影响">权重</th><th>宝可梦</th><th>最低等级</th><th>最高等级</th><th>底版</th><th></th></tr></thead>
      <tbody>
        <tr v-for="row in rows" :key="row.slot" ref="elements" :class="{ changed: row.changed, located: highlight === row.slot }">
          <td>{{ row.slot }}</td>
          <td v-if="weights"><small>{{ weights[row.slot - 1] }}%</small></td>
          <td class="wild-species">
            <PokemonChoice
              :title="`槽位 ${row.slot} 宝可梦`" :options="species" :value="row.species" :busy="busy"
              skip-zero @choose="set(row.start + 2, $event)"
            >
              <PixelImage v-if="row.species" :pixels="session.pokemonIcon(row.species)" :size="pokemonIconSize" aria-hidden="true" />
            </PokemonChoice>
          </td>
          <td v-for="offset in [0, 1]" :key="offset">
            <input
              type="number" min="1" max="100" required
              :value="value[row.start + offset]" :disabled="busy" :aria-label="`槽位 ${row.slot} ${offset ? '最高' : '最低'}等级`"
              @change="numberAt(row.start + offset, $event)" @keydown.enter="blur"
            />
          </td>
          <td><small>{{ row.summary }}</small></td>
          <td><button v-if="row.changed" class="wild-link" type="button" :disabled="busy" @click="restore(row.start)">还原</button></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef, watchPostEffect } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { pokemonIconSize } from "@/core/pokemon/artwork"
import type { ProjectSession } from "@/core/project/session"
import { baseWeights, wildTypes, type WildKind } from "@/core/wild/encounters"
import type { PokemonOption } from "../composables/use-pokemon-options"
import PokemonChoice from "./pokemon-choice.vue"

const props = defineProps<{
  session: ProjectSession
  field: WildKind
  value: number[]
  original: number[]
  species: PokemonOption[]
  busy: boolean
  highlight?: number
}>()
const emit = defineEmits<{ update: [value: number[]]; remove: [] }>()
const weights = computed(() => baseWeights[props.field])
const elements = useTemplateRef<HTMLTableRowElement[]>("elements")
watchPostEffect(() => {
  if (props.highlight) elements.value?.[props.highlight - 1]?.scrollIntoView({ block: "nearest" })
})
const rows = computed(() => Array.from({ length: wildTypes[props.field].slots }, (_, index) => {
  const start = 1 + index * 3
  const base = props.original.slice(start, start + 3)
  const changed = base.some((value, offset) => value !== props.value[start + offset])
  const summary = base.length ? `${props.species[base[2]!]!.label} · ${base[0]}–${base[1]}` : "—"
  return { slot: index + 1, start, species: props.value[start + 2]!, changed, summary }
}))

function blur(event: KeyboardEvent): void {
  (event.target as HTMLInputElement).blur()
}

function numberAt(index: number, event: Event): void {
  const input = event.target as HTMLInputElement
  const value = input.valueAsNumber
  input.value = String(props.value[index])
  set(index, value)
}

function set(index: number, value: number): void {
  const next = [...props.value]
  next[index] = value
  emit("update", next)
}

function restore(start: number): void {
  const next = [...props.value]
  next.splice(start, 3, ...props.original.slice(start, start + 3))
  emit("update", next)
}
</script>

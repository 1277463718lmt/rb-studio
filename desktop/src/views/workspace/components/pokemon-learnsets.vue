<template>
  <div class="pokemon-lists">
    <div class="pokemon-tools">
      <strong>{{ speciesLabels[field] }} · {{ count }}</strong>
      <template v-if="field === 'levelMoves'">
        <PokemonChoice title="添加技能" :options="moves" :busy="busy || count >= maxLevelMoves" skip-zero @choose="add" />
        <button
          class="editor-action" type="button" :disabled="busy || isSorted"
          :title="isSorted ? '已按等级升序排列' : '按学习等级从低到高排列，同等级保持原顺序'"
          @click="sortByLevel"
        >
          按等级排序
        </button>
        <button class="editor-action" type="button" :disabled="busy" @click="emit('fillMoves')">批量补全空白技能表…</button>
      </template>
      <template v-else>
        <input v-model="searchQuery" aria-label="筛选技能" type="search" placeholder="编号、中文或英文名称" />
        <ResourceFilters :filters="filters" kind="move" :counts="filtered" @change="updateFilters" />
      </template>
      <button v-if="!sameValue(values, original)" class="editor-action" type="button" :disabled="busy" @click="restore">还原本表</button>
    </div>
    <template v-if="field === 'levelMoves'">
      <p v-if="!count">没有升级技能。可添加技能，或用内置数据批量补全。</p>
      <table v-else class="world-table pokemon-levels">
        <thead><tr><th>等级</th><th>技能</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="(entry, index) in levels" :key="index">
            <td>
              <input
                type="number"
                min="1"
                max="100"
                required
                :aria-label="`学习等级 ${index + 1}`"
                :value="entry.level"
                :disabled="busy"
                @change="changeLevel(index, $event)"
                @keydown.enter="($event.target as HTMLInputElement).blur()"
              />
            </td>
            <td>
              <PokemonChoice
                :title="`升级技能 ${index + 1}`"
                :options="moves"
                :value="entry.move"
                :busy="busy"
                skip-zero
                @choose="replace(index * 2, $event)"
              />
            </td>
            <td>
              <button type="button" :disabled="busy || index === 0" @click="reorder(index, -1)">上移</button>
              <button type="button" :disabled="busy || index === count - 1" @click="reorder(index, 1)">下移</button>
              <button type="button" :disabled="busy" @click="remove(index)">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
      <p>按表中顺序导出，最多 {{ maxLevelMoves }} 条。修改等级后可点击「按等级排序」或手动调整顺序。</p>
    </template>
    <template v-else>
      <div class="pokemon-tools">
        <button
          v-for="group in groups" :key="group.name" type="button" class="editor-action"
          :aria-pressed="group.name === active" @click="active = group.name"
        >
          {{ group.name }} · {{ group.count }}
        </button>
      </div>
      <div class="pokemon-checks">
        <label v-for="option in matches" :key="option.id" :title="option.name">
          <input type="checkbox" :checked="values.includes(option.id)" :disabled="busy" @change="toggle(option.id)" />
          <small>{{ resourceCode(option.id) }}</small>
          <TypeIcon v-for="type in option.types" :key="type" :type-id="type" />
          {{ option.label }}
        </label>
      </div>
      <p v-if="!matches.length">当前分组没有匹配的技能。</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import ResourceFilters from "@/components/resource-filters/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { useResourceFilters } from "@/composables/use-resource-filters"
import { machineMoves, maxLevelMoves, type LearnsetField } from "@/core/pokemon/learnsets"
import { speciesLabels, type SpeciesChange } from "@/core/pokemon/details"
import type { ProjectSession } from "@/core/project/session"
import { sameValue } from "@/core/world/records"
import { resourceCode } from "@/utils/resource-code"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import PokemonChoice from "./pokemon-choice.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; field: LearnsetField; busy: boolean }>()
const emit = defineEmits<{ edit: [change: SpeciesChange]; fillMoves: [] }>()
const { moves } = usePokemonOptions(props)
const values = computed(() => props.session.speciesValue(props.selectedId, props.field))
const original = computed(() => props.session.getSpecies(props.selectedId).details[props.field])
const count = computed(() => values.value.length / (props.field === "levelMoves" ? 2 : 1))
const levels = computed(() => Array.from({ length: count.value }, (_, index) => ({
  move: values.value[index * 2]!, level: values.value[index * 2 + 1]!,
})))
const isSorted = computed(() => levels.value.every((entry, index) => index === 0 || entry.level >= levels.value[index - 1]!.level))
const active = ref("全部")
const grouped = new Set(Object.values(machineMoves).flat())
const groups = computed(() => {
  const all = moves.value.slice(1).map(option => option.id)
  const options = { 全部: all, ...machineMoves, 其他: all.filter(id => !grouped.has(id)) }
  return Object.entries(options).map(([name, ids]) => ({ name, ids, count: ids.filter(id => values.value.includes(id)).length }))
})
const { searchQuery, filters, filtered, results: matches, updateFilters } = useResourceFilters(() => {
  const group = groups.value.find(entry => entry.name === active.value)!
  return group.ids.map(id => moves.value[id]!)
})

function update(value: number[]): void {
  emit("edit", { id: props.selectedId, field: props.field, value })
}

function add(move: number): void {
  update([...values.value, move, levels.value.at(-1)?.level ?? 1])
}

function replace(index: number, value: number): void {
  const next = [...values.value]
  next[index] = value
  update(next)
}

function changeLevel(index: number, event: Event): void {
  const input = event.target as HTMLInputElement
  replace(index * 2 + 1, input.valueAsNumber)
  input.value = String(levels.value[index]!.level)
}

function remove(index: number): void {
  const next = [...values.value]
  next.splice(index * 2, 2)
  update(next)
}

function reorder(index: number, direction: number): void {
  const next = [...values.value]
  const entry = next.splice(index * 2, 2)
  next.splice((index + direction) * 2, 0, ...entry)
  update(next)
}

function sortByLevel(): void {
  if (isSorted.value) return
  const sorted = [...levels.value].sort((left, right) => left.level - right.level)
  update(sorted.flatMap(entry => [entry.move, entry.level]))
}

function toggle(id: number): void {
  const next = new Set(values.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  update([...original.value.filter(move => next.has(move)), ...[...next].filter(move => !original.value.includes(move))])
}

function restore(): void {
  if (window.confirm(`还原当前物种的${speciesLabels[props.field]}？可按 Ctrl+Z 撤销。`)) update(original.value)
}
</script>

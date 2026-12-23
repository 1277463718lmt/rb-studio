<template>
  <section class="wild-editor" aria-label="野生遭遇编辑">
    <div class="wild-heading">
      <strong>{{ embedded ? mapName(entry) : regionName(entry.region) }}</strong>
      <small v-if="!embedded">{{ populated.length }} / {{ siblings.length }} 张地图有遭遇</small>
      <button type="button" class="editor-action" :aria-pressed="batch" @click="batch = !batch">批量替换</button>
      <button v-if="embedded" type="button" class="editor-action" @click="jump('wild')">在遭遇编辑器打开</button>
      <button v-else type="button" class="editor-action" @click="jump('map')">查看地图</button>
    </div>
    <div v-if="batch" class="wild-batch">
      <select v-model="range" aria-label="批量替换范围">
        <option value="map">当前地图</option><option value="region">整个区域</option><option value="all">全部地图</option>
      </select>
      <select v-model="filter" aria-label="批量替换类型">
        <option value="">所有类型</option><option v-for="kind in wildKinds" :key="kind" :value="kind">{{ wildTypes[kind].label }}</option>
      </select>
      <PokemonChoice title="原物种" :options="species" :value="source" :busy="busy" @choose="source = $event" />
      <span>→</span>
      <PokemonChoice
        title="目标物种" :options="species" :value="destination" :busy="busy"
        skip-zero @choose="destination = $event"
      />
      <button type="button" class="editor-action" :disabled="busy || !replacement.count" @click="replace">替换 {{ replacement.count }} 个槽位</button>
      <button
        v-if="encounterRandomizationEnabled" type="button" class="editor-action"
        :disabled="busy || !scope.length || !session.world.randomPool.length" @click="randomize"
      >
        随机化非空槽位
      </button>
    </div>
    <div v-if="!embedded && siblings.length > 1" class="wild-siblings">
      <button v-for="item in populated" :key="item.id" type="button" :aria-pressed="item.id === selectedId" @click="emit('select', item.id)">
        {{ mapName(item) }} · {{ mapCode(item) }}
      </button>
      <select v-if="empty.length" :value="empty.some(item => item.id === selectedId) ? selectedId : ''" aria-label="选择无遭遇地图" @change="emit('select', Number(($event.target as HTMLSelectElement).value))">
        <option disabled value="">新增地图遭遇…</option>
        <option v-for="item in empty" :key="item.id" :value="item.id">{{ mapCode(item) }} · {{ mapName(item) }}</option>
      </select>
    </div>
    <div class="wild-controls wild-context-bar">
      <code>{{ mapCode(entry) }}</code><strong>{{ mapName(entry) }}</strong>
      <select v-if="ids.length > 1" v-model="id" aria-label="变化洞窟状态" @change="selectFirst">
        <option v-for="(option, index) in ids" :key="option" :value="option">状态 {{ index }}</option>
      </select>
      <button v-if="modified" type="button" class="wild-link" :disabled="busy" @click="restoreMap">还原地图</button>
      <button v-if="tables.length" type="button" class="wild-delete" :disabled="busy" @click="removeMap">删除全部遭遇</button>
    </div>
    <div class="wild-kinds wild-section-tabs">
      <button v-for="kind in wildKinds" :key="kind" type="button" :aria-pressed="field === kind" @click="chooseKind(kind)">
        {{ wildTypes[kind].label }} <small>{{ session.wildValue(id, kind).length ? wildTypes[kind].slots : '＋' }}</small>
      </button>
      <span v-if="modifiedType">{{ !value.length ? '已删除' : original.length ? '已修改' : '已新增' }}</span>
      <button v-if="modifiedType" class="wild-link" type="button" :disabled="busy" @click="restoreType">还原此类型</button>
    </div>
    <WildTable
      v-if="value.length" :key="`${id}:${field}`" :session="session" :field="field"
      :value="value" :original="original" :species="species" :busy="busy"
      :highlight="highlight" @update="update" @remove="removeType"
    />
    <div v-else class="wild-empty">
      <strong>{{ tables.length ? `尚未配置${label}遭遇` : '这张地图没有野生遭遇' }}</strong>
      <p>选择初始物种填充 {{ wildTypes[field].slots }} 个固定槽位，创建后可逐项修改。实际触发取决于地形和游戏逻辑。</p>
      <div class="wild-controls">
        <label>遭遇率 <input v-model.number="rate" type="number" min="1" max="255" /></label>
        <label>初始等级 <input v-model.number="level" type="number" min="1" max="100" /></label>
        <PokemonChoice
          title="选择初始物种" :options="species" :value="initial" :busy="busy"
          skip-zero @choose="initial = $event"
        />
        <button type="button" class="editor-action" :disabled="busy || !initial || !validDefaults" @click="create">新增{{ label }}遭遇</button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { encounterRandomizationEnabled } from "@/constants/editor-features"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import { replaceWild, wildIds, wildKinds, wildTypes, type WildChange, type WildKind } from "@/core/wild/encounters"
import type { WildLocation } from "@/types/wild-location"
import { mapCode, mapName, regionName } from "@/utils/map-name"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import PokemonChoice from "./pokemon-choice.vue"
import WildTable from "./wild-table.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean; embedded?: boolean; location?: WildLocation }>()
const emit = defineEmits<{ select: [id: number]; edit: [change: ProjectEdit]; locate: [target: WildLocation] }>()
const { species } = usePokemonOptions(props)
const entry = computed(() => props.session.maps.byId.get(props.selectedId)!)
const siblings = computed(() => props.session.maps.byRegion.get(entry.value.region.id)!)
const populated = computed(() => siblings.value.filter(item => props.session.wildTables(item.id).length))
const empty = computed(() => siblings.value.filter(item => !populated.value.includes(item)))
const tables = computed(() => props.session.wildTables(props.selectedId))
const ids = computed(() => wildIds(props.selectedId))
const id = ref(props.selectedId)
const field = ref<WildKind>("land")
const highlight = ref<number>()
const label = computed(() => wildTypes[field.value].label)
const value = computed(() => props.session.wildValue(id.value, field.value))
const original = computed(() => props.session.wild.get(`wild:${id.value}:${field.value}`) ?? [])
const modifiedType = computed(() => props.session.changes.has(`wild:${id.value}:${field.value}`))
const modified = computed(() => ids.value.some(number => wildKinds.some(kind => props.session.changes.has(`wild:${number}:${kind}`))))
const rate = ref(20)
const level = ref(5)
const initial = ref<number>()
const validDefaults = computed(() => Number.isInteger(rate.value) && rate.value >= 1 && rate.value <= 255 && Number.isInteger(level.value) && level.value >= 1 && level.value <= 100)
const batch = ref(false)
const range = ref("map")
const filter = ref<WildKind | "">("")
const source = ref<number>()
const destination = ref<number>()
const scope = computed(() => {
  const maps = range.value === "map" ? [entry.value] : range.value === "region" ? siblings.value : Array.from(props.session.maps.byId.values())
  return maps.flatMap(item => props.session.wildTables(item.id)).filter(table => !filter.value || table.field === filter.value)
})
const replacement = computed(() => {
  if (source.value === undefined || !destination.value) return { changes: [], count: 0 }
  return replaceWild(scope.value, source.value, () => destination.value!)
})

function chooseKind(kind: WildKind): void {
  field.value = kind
  highlight.value = undefined
  initial.value = undefined
}

function selectFirst(): void {
  chooseKind(tables.value.find(record => record.id === id.value)?.field ?? "land")
}

watch([() => props.selectedId, () => props.location], ([selected, target]) => {
  id.value = target?.id ?? tables.value[0]?.id ?? selected
  if (target?.field) chooseKind(target.field)
  else selectFirst()
  highlight.value = target?.slot
}, { immediate: true })

function jump(module: WildLocation["module"]): void {
  emit("locate", { module, id: id.value, field: module === "wild" ? field.value : undefined, slot: highlight.value })
}

function update(next: number[]): void {
  emit("edit", { id: id.value, field: field.value, value: next })
}

function create(): void {
  if (!initial.value || !validDefaults.value) return
  const slots = Array.from({ length: wildTypes[field.value].slots }, () => [level.value, level.value, initial.value!])
  update([rate.value, ...slots.flat()])
}

function removeType(): void {
  if (window.confirm(`删除 ${mapCode(entry.value)} 当前${label.value}遭遇的全部 ${wildTypes[field.value].slots} 个槽位？可按 Ctrl+Z 撤销。`)) update([])
}

function restoreType(): void {
  if (window.confirm(`将当前${label.value}遭遇还原到底版？`)) update([...original.value])
}

function confirmBatch(message: string, changes: WildChange[]): void {
  if (changes.length && window.confirm(`${message} 可按 Ctrl+Z 整批撤销。`)) emit("edit", { field: "wildBatch", id: props.selectedId, value: changes })
}

function removeMap(): void {
  confirmBatch(`删除 ${mapName(entry.value)}（${mapCode(entry.value)}）所有状态的 ${tables.value.length} 张遭遇类型表？`, tables.value.map(table => ({ ...table, value: [] })))
}

function restoreMap(): void {
  const changes = ids.value.flatMap(number => wildKinds.map(kind => ({ id: number, field: kind, value: props.session.wild.get(`wild:${number}:${kind}`) ?? [] })))
  confirmBatch(`将 ${mapCode(entry.value)} 所有状态的野生遭遇还原到底版？`, changes)
}

function replace(): void {
  const { count, changes } = replacement.value
  const locations = new Set(changes.map(change => change.id & 65535))
  confirmBatch(`将 ${locations.size} 张地图、${changes.length} 张类型表中 ${count} 个槽位的「${species.value[source.value!]?.label}」替换为「${species.value[destination.value!]?.label}」？`, changes)
}

function randomize(): void {
  const pool = props.session.world.randomPool
  if (!pool.length) return
  const { changes, count } = replaceWild(scope.value, undefined, () => pool[Math.floor(Math.random() * pool.length)]!)
  const locations = new Set(changes.map(change => change.id & 65535))
  confirmBatch(`随机替换 ${locations.size} 张地图、${changes.length} 张类型表中的 ${count} 个非空槽位？保留等级和遭遇率。`, changes)
}
</script>

<template>
  <section class="wild-editor" aria-label="野生遭遇编辑">
    <div v-if="!embedded" class="wild-heading">
      <div class="wild-map-tools">
        <select v-if="siblings.length > 1" v-model="selectedMap" aria-label="切换同区域地图" :title="mapTitle">
          <optgroup v-for="group in mapGroups" :key="group.label" :label="group.label">
            <option v-for="item in group.maps" :key="item.id" :value="item.id">
              <MapOptionLabel :entry="item" />
            </option>
          </optgroup>
        </select>
        <strong v-else :title="mapTitle">{{ mapTitle }}</strong>
        <template v-if="populated.length > 1">
          <button type="button" class="icon-button" aria-label="上一张有遭遇的地图" title="上一张有遭遇的地图" @click="stepMap(-1)"><AppIcon name="arrow-left" /></button>
          <button type="button" class="icon-button" aria-label="下一张有遭遇的地图" title="下一张有遭遇的地图" @click="stepMap(1)"><AppIcon name="arrow-right" /></button>
        </template>
        <button type="button" class="icon-button" aria-label="查看地图" :title="'查看地图：' + mapTitle" @click="jump('map')"><AppIcon name="map" /></button>
        <small v-if="siblings.length > 1">{{ populated.length }} / {{ siblings.length }} 张地图有遭遇</small>
      </div>
      <WildActions :modified="modified" :busy="busy" @restore="restoreMap" @more="more?.open($event)">
        <button v-if="count" type="button" class="editor-change-count" title="查看当前地图的遭遇修改明细" @click="showChanges">
          {{ count }} 处修改
        </button>
      </WildActions>
    </div>
    <ContextPopup ref="more">
      <template v-if="!embedded">
        <button type="button" @click="showChanges">查看修改明细</button>
        <button type="button" @click="openOverview">工程修改总览</button>
      </template>
      <button type="button" class="wild-replace" @click="batchMode = batchMode === 'replace' ? undefined : 'replace'">
        {{ batchMode === 'replace' ? '收起物种替换' : '批量替换物种' }}
      </button>
      <button
        type="button" class="wild-levels" :disabled="!value.length"
        :title="value.length ? '调整当前遭遇表的等级' : '当前类型尚未配置遭遇'"
        @click="batchMode = batchMode === 'levels' ? undefined : 'levels'"
      >
        {{ batchMode === 'levels' ? '收起等级调整' : '批量调整等级' }}
      </button>
      <button class="wild-remove-type" :disabled="busy || !value.length" @click="removeType">删除当前{{ label }}遭遇</button>
      <button class="wild-remove-map" :disabled="busy || !tables.length" @click="removeMap">删除全部遭遇</button>
    </ContextPopup>
    <div v-if="batchMode === 'replace'" class="wild-batch">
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
    <div v-if="ids.length > 1" class="wild-controls wild-context-bar">
      <select v-model="id" aria-label="变化洞窟状态" @change="selectFirst">
        <option v-for="(option, index) in ids" :key="option" :value="option">状态 {{ index }}</option>
      </select>
    </div>
    <div class="wild-kinds wild-section-tabs">
      <button v-for="kind in wildKinds" :key="kind" type="button" :aria-pressed="field === kind" @click="chooseKind(kind)">
        {{ wildTypes[kind].label }} <small>{{ session.wildValue(id, kind).length ? wildTypes[kind].slots : '＋' }}</small>
      </button>
      <span v-if="modifiedType">{{ !value.length ? '已删除' : original.length ? '已修改' : '已新增' }}</span>
      <div class="wild-clipboard-actions">
        <RestoreButton v-if="modifiedType" :disabled="busy" :title="`还原当前${label}遭遇`" @click="restoreType" />
        <button
          v-if="value.length" type="button" class="editor-action" :disabled="busy"
          :title="`复制当前${label}遭遇表（含遭遇率与全部 ${wildTypes[field].slots} 个槽位）`"
          @click="copyTable"
        >
          {{ copiedHere ? '已复制整表' : '复制整表' }}
        </button>
        <button
          v-if="activeClipboard" type="button" class="editor-action" :disabled="busy || !canPaste"
          :title="pasteHint"
          @click="pasteTable"
        >
          粘贴整表
        </button>
      </div>
      <WildActions v-if="embedded" :modified="modified" :busy="busy" @restore="restoreMap" @more="more?.open($event)">
        <button type="button" class="icon-button" aria-label="在遭遇编辑器打开" title="在遭遇编辑器打开" @click="jump('wild')"><AppIcon name="wild" /></button>
      </WildActions>
    </div>
    <WildTable
      v-if="value.length" :key="`${id}:${field}`" :session="session" :field="field"
      :value="value" :original="original" :species="species" :busy="busy"
      :highlight="highlight" :level-batch="batchMode === 'levels'" @update="update"
    />
    <div v-else class="wild-empty">
      <strong>
        {{ tables.length ? `尚未配置${label}遭遇` : '这张地图没有野生遭遇' }}
        <span role="img" :aria-label="createHint" :title="createHint"><AppIcon name="info-small" /></span>
      </strong>
      <div class="wild-controls">
        <label>遭遇率 <input v-model.number="rate" type="number" min="1" max="255" /></label>
        <label>初始等级 <input v-model.number="level" type="number" min="1" max="100" /></label>
        <PokemonChoice
          title="选择初始物种" :options="species" :value="initial" :busy="busy"
          skip-zero @choose="initial = $event"
        />
        <button type="button" class="editor-action" :disabled="busy || !initial || !validDefaults" @click="create">新增{{ label }}遭遇</button>
        <button
          v-if="canPaste" type="button" class="editor-action" :disabled="busy"
          :title="pasteHint" @click="pasteTable"
        >
          从 {{ activeClipboard?.source }} 粘贴
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import ContextPopup from "@/components/context-popup/index.vue"
import { encounterRandomizationEnabled } from "@/constants/editor-features"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import { replaceWild, wildIds, wildKinds, wildTypes, type WildChange, type WildKind } from "@/core/wild/encounters"
import type { WildLocation } from "@/types/wild-location"
import { mapCode, mapName } from "@/utils/map-name"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import { useWildClipboard } from "../composables/use-wild-clipboard"
import { useEditorTools } from "../composables/use-editor-tools"
import MapOptionLabel from "./map-option-label.vue"
import PokemonChoice from "./pokemon-choice.vue"
import WildActions from "./wild-actions.vue"
import WildTable from "./wild-table.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean; embedded?: boolean; location?: WildLocation }>()
const emit = defineEmits<{ select: [id: number]; edit: [change: ProjectEdit]; locate: [target: WildLocation] }>()
const { species } = usePokemonOptions(props)
const { count, showChanges, openOverview } = useEditorTools()
const entry = computed(() => props.session.maps.byId.get(props.selectedId)!)
const mapTitle = computed(() => `${mapName(entry.value)} · ${mapCode(entry.value)}`)
const selectedMap = computed({ get: () => props.selectedId, set: (next: number) => emit("select", next) })
const siblings = computed(() => props.session.maps.byRegion.get(entry.value.region.id)!)
const populated = computed(() => siblings.value.filter(item => props.session.wildTables(item.id).length))
const mapGroups = computed(() => [
  { label: "已有遭遇", maps: populated.value },
  { label: "未配置遭遇", maps: siblings.value.filter(item => !populated.value.includes(item)) },
].filter(group => group.maps.length))
const tables = computed(() => props.session.wildTables(props.selectedId))
const ids = computed(() => wildIds(props.selectedId))
const id = ref(props.selectedId)
const field = ref<WildKind>("land")
const highlight = ref<number>()
const label = computed(() => wildTypes[field.value].label)
const createHint = computed(() => `选择初始物种填充 ${wildTypes[field.value].slots} 个固定槽位，创建后可逐项修改。实际触发取决于地形和游戏逻辑。`)
const value = computed(() => props.session.wildValue(id.value, field.value))
const original = computed(() => props.session.wild.get(`wild:${id.value}:${field.value}`) ?? [])
const modifiedType = computed(() => props.session.changes.has(`wild:${id.value}:${field.value}`))
const modified = computed(() => ids.value.some(number => wildKinds.some(kind => props.session.changes.has(`wild:${number}:${kind}`))))
const rate = ref(20)
const level = ref(5)
const initial = ref<number>()
const validDefaults = computed(() => Number.isInteger(rate.value) && rate.value >= 1 && rate.value <= 255 && Number.isInteger(level.value) && level.value >= 1 && level.value <= 100)
const more = ref<InstanceType<typeof ContextPopup>>()
const batchMode = ref<"replace" | "levels">()
watch([field, id, () => value.value.length], () => {
  if (batchMode.value === "levels") batchMode.value = undefined
})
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
const { clipboard: activeClipboard, copy: saveClipboard } = useWildClipboard(() => props.session)
const canPaste = computed(() => Boolean(activeClipboard.value && activeClipboard.value.field === field.value))
const copiedHere = computed(() => Boolean(activeClipboard.value && activeClipboard.value.sourceId === id.value && activeClipboard.value.field === field.value))
const pasteHint = computed(() => {
  const clip = activeClipboard.value
  if (!clip) return ""
  if (clip.field !== field.value) {
    return `剪贴板为${wildTypes[clip.field].label}遭遇（${wildTypes[clip.field].slots} 槽），请切换到${wildTypes[clip.field].label}后粘贴`
  }
  return `将来自 ${clip.source} 的${wildTypes[clip.field].label}遭遇粘贴到当前表`
})

function stepMap(direction: -1 | 1): void {
  const maps = populated.value
  const current = maps.findIndex(item => item.id === props.selectedId)
  const start = current < 0 && direction < 0 ? 0 : current
  selectedMap.value = maps[(start + direction + maps.length) % maps.length]!.id
}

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

function copyTable(): void {
  if (!value.value.length) return
  const stateIndex = id.value >> 16
  const suffix = stateIndex ? ` 状态${stateIndex}` : ""
  saveClipboard({
    field: field.value,
    source: `${mapCode(entry.value)} ${mapName(entry.value)}${suffix}`,
    sourceId: id.value,
    data: value.value,
  })
}

function pasteTable(): void {
  const clip = activeClipboard.value
  if (!clip || clip.field !== field.value) return
  if (value.value.length && !window.confirm(`用来自 ${clip.source} 的${label.value}遭遇覆盖当前整表？可按 Ctrl+Z 撤销。`)) return
  update([...clip.data])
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

<template>
  <section class="map-events">
    <MapPreview
      ref="preview" :entry="entry" :session="session" :busy="busy" events
      @position="position"
    >
      <template #default="{ size }">
        <span v-if="range && selected && kind === 'object'" class="event-range" :style="rangeStyle(selected, size)"></span>
        <button
          v-for="row in visibleRows" :key="row.key" class="event-marker" :aria-label="row.label"
          :class="{ active: selected === row.event, trainer: row.event.trainer }" :style="markerStyle(row.event, size)"
          :title="row.label" @click="select(row.kind, row.slot)"
        >
          <PixelImage
            v-if="row.sprite" :size="row.sprite.width" :height="row.sprite.height" :pixels="row.sprite.pixels"
            :style="{ width: `${row.sprite.width * size / 16}px`, height: `${row.sprite.height * size / 16}px` }"
          />
          <span>{{ row.event.trainer ? 'B' : badges[row.kind] }}</span>
        </button>
      </template>
    </MapPreview>
    <aside class="event-panel">
      <div class="studio-line event-toolbar">
        <select v-model="filter" aria-label="事件筛选">
          <option value="all">全部事件</option><option value="trainer">训练家</option>
          <option v-for="key in eventKinds" :key="key" :value="key">{{ eventLabels[key] }}</option>
        </select>
        <label><input v-model="range" type="checkbox" /> 移动范围</label>
      </div>
      <div class="event-navigator">
        <div class="event-navigator-heading"><strong>事件导航</strong><span>{{ visibleRows.length }} 个</span></div>
        <div class="event-list">
          <button
            v-for="row in visibleRows" :key="row.key" :aria-pressed="selected === row.event"
            @click="select(row.kind, row.slot)"
          >
            {{ row.label }} <code>{{ row.event.column }}, {{ row.event.row }}</code>
          </button>
          <p v-if="!visibleRows.length">无匹配事件</p>
        </div>
      </div>
      <div class="studio-line event-create">
        <select v-model="addKind" aria-label="新增事件类型">
          <option v-for="key in eventKinds" :key="key" :value="key">{{ eventLabels[key] }}</option>
        </select>
        <button class="editor-action" :disabled="busy" @click="add({})">新增</button>
        <button class="editor-action" :disabled="busy" @click="openTemplate(false)">用模板</button>
      </div>
      <small>点击地图选取坐标 · {{ column }}, {{ selectedRow }}</small>
      <template v-if="selected">
        <div class="studio-line event-selection-heading">
          <strong>{{ eventLabels[kind] }} #{{ slot }}</strong>
          <button class="editor-action" :disabled="busy" @click="patch({ column, row: selectedRow })">移至选中格</button>
          <button class="editor-action" :disabled="busy" @click="remove">删除</button>
        </div>
        <fieldset :key="`${kind}:${slot}`" class="event-fields event-inspector" :disabled="busy">
          <label v-for="field in fields" :key="field.key">{{ field.label }}
            <input type="number" :value="selected[field.key]" @change="setNumber(field.key, $event)" />
          </label>
          <template v-if="kind === 'object'">
            <label>图形
              <select :value="selected.graphic" @change="patch({ graphic: numberValue($event) })">
                <option v-for="id in 256" :key="id" :value="id - 1">#{{ id - 1 }}{{ id > 239 ? ' · 动态' : '' }}</option>
              </select>
            </label>
            <button class="editor-action" @click="spritesVisible = true">浏览对象形象</button>
            <template v-if="selected.trainer">
              <label>训练家
                <select :value="selected.trainer" @change="patch({ trainer: numberValue($event) })">
                  <option v-for="(_, index) in session.trainers" :key="index" :value="index + 1">{{ resourceCode(index + 1) }} {{ session.trainer(index + 1).name }}</option>
                </select>
              </label>
              <button class="editor-action" @click="$emit('locate', { module: 'trainer', id: selected.trainer })">编辑训练家队伍</button>
            </template>
          </template>
          <template v-if="kind === 'warp'">
            <label>目标地图
              <select :value="selected.target" @change="patch({ target: numberValue($event), warp: 0 })">
                <option v-if="!destination" :value="selected.target">动态目标</option>
                <option v-for="map in maps" :key="map.id" :value="map.id">{{ mapCode(map) }} {{ mapName(map) }}</option>
              </select>
            </label>
            <button class="editor-action" :disabled="!destination" @click="jump(selected.target, selected.warp)">跳转目标地图</button>
            <small>{{ warpStatus }}</small>
          </template>
          <template v-else-if="selected.template">
            <button class="editor-action" @click="openTemplate(true)">{{ templates[selected.template.kind] }} · 修改模板</button>
          </template>
          <label v-else>{{ kind === 'bg' && selected.kind >= 7 ? '数据参数' : '脚本指针' }}
            <input :value="hexAddress(selected.script)" :disabled="!!selected.trainer" @change="setNumber('script', $event)" />
          </label>
          <button
            v-if="kind !== 'warp' && !(kind === 'bg' && selected.kind >= 7) && (selected.template || selected.script >= romPointerBase)" class="editor-action"
            @click="showScript"
          >
            查看脚本
          </button>
        </fieldset>
        <div v-if="kind === 'warp'" class="studio-line">
          <span>反查 · {{ incoming.length }}</span>
          <button v-for="link in incoming" :key="`${link.id}:${link.slot}`" class="editor-action" @click="jump(link.id, link.slot)">
            {{ mapCode(session.maps.byId.get(link.id)!) }} / #{{ link.slot }}
          </button>
        </div>
      </template>
      <div class="studio-line">
        <template v-for="key in eventKinds" :key="key">
          <button v-if="session.changes.has(`map:${entry.id}:${key}`)" class="editor-action" :disabled="busy" @click="reset(key)">还原{{ eventLabels[key] }}表</button>
        </template>
      </div>
      <p v-if="notice" role="alert">{{ notice }}</p>
    </aside>
    <EventTemplate
      v-if="templateVisible" v-model="templateVisible" :current="editing ? selected : undefined" :session="session" :busy="busy"
      @apply="editing ? patch($event) : add($event)"
    />
    <ScriptViewer v-if="scriptVisible && request" v-model="scriptVisible" :request="request" />
    <ElDialog v-model="spritesVisible" title="对象形象" width="min(600px, 94vw)">
      <div class="event-sprites">
        <template v-for="(sprite, id) in session.sprites" :key="id">
          <button v-if="sprite" :aria-pressed="selected?.graphic === id" @click="patch({ graphic: id }); spritesVisible = false">
            <PixelImage :size="sprite.width" :height="sprite.height" :pixels="sprite.pixels" />#{{ id }}
          </button>
        </template>
      </div>
    </ElDialog>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from "vue"
import type { ScriptRequest } from "@shared/ipc/desktop"
import PixelImage from "@/components/pixel-image/index.vue"
import { eventKinds, eventLabels, newEvent, type EventKind, type MapEvent } from "@/core/event/events"
import type { MapChange } from "@/core/map/changes"
import type { MapEntry } from "@/core/map/map-repository"
import type { ProjectSession } from "@/core/project/session"
import { romPointerBase } from "@/core/rom/free-space"
import { hexAddress } from "@/core/script/analyze"
import { templates } from "@/core/script/templates"
import type { WildLocation } from "@/types/wild-location"
import { mapCode, mapName } from "@/utils/map-name"
import { resourceCode } from "@/utils/resource-code"
import EventTemplate from "./event-template.vue"
import MapPreview from "./map-preview.vue"
import ScriptViewer from "./script-viewer.vue"

const props = defineProps<{ entry: MapEntry; session: ProjectSession; busy: boolean; location?: WildLocation }>()
const emit = defineEmits<{ edit: [change: MapChange]; locate: [target: WildLocation] }>()
const preview = ref<InstanceType<typeof MapPreview>>()
const column = ref(0)
const selectedRow = ref(0)
const slot = ref(0)
const kind = ref<EventKind>("object")
const addKind = ref<EventKind>("object")
const filter = ref<EventKind | "all" | "trainer">("all")
const range = ref(false)
const notice = ref("")
const editing = ref(false)
const templateVisible = ref(false)
const spritesVisible = ref(false)
const scriptVisible = ref(false)
const request = shallowRef<ScriptRequest>()
const badges = { object: "N", warp: "W", coord: "T", bg: "S" }
const maps = computed(() => Array.from(props.session.maps.byId.values()))
const selected = computed(() => props.entry.events[kind.value][slot.value])
const visibleRows = computed(() => eventKinds.flatMap(type => props.entry.events[type].flatMap((event, index) => {
  if (filter.value === "trainer" ? !event.trainer : filter.value !== "all" && type !== filter.value) return []
  const label = event.trainer ? `训练家 ${resourceCode(event.trainer)} ${props.session.trainer(event.trainer)?.name ?? ""}` :
    `${event.template ? templates[event.template.kind] : eventLabels[type]} #${type === "object" ? event.local : index}`
  return [{ event, label, slot: index, kind: type, key: `${type}:${index}`, sprite: type === "object" ? props.session.sprites[event.graphic] : null }]
})))
const labels = {
  column: "横坐标", row: "纵坐标", elevation: "高度", local: "对象 ID", movement: "移动类型", rangeX: "移动范围 X", rangeY: "移动范围 Y",
  trainerType: "训练家类型", sight: "视野 / 树果", flag: "事件 Flag", warp: "目标 Warp", trigger: "触发值", variable: "索引变量", kind: "事件类型", argument: "参数",
}
const extra: Record<EventKind, (keyof typeof labels)[]> = {
  object: ["local", "movement", "rangeX", "rangeY", "trainerType", "sight", "flag"], warp: ["warp"], coord: ["trigger", "variable"], bg: ["kind", "argument"],
}
const fields = computed(() => (["column", "row", "elevation", ...extra[kind.value]] as const).map(key => ({ key, label: labels[key] })))
const destination = computed(() => selected.value && props.session.maps.byId.get(selected.value.target))
const warpStatus = computed(() => {
  if (!destination.value) return "动态目标或地图不存在"
  const target = destination.value.events.warp[selected.value!.warp]
  if (!target) return "目标地图无此传送点"
  return target.target === props.entry.id && target.warp === slot.value ? "双向匹配" : "不是双向传送"
})
function references(id: number) {
  return maps.value.flatMap(map => map.events.warp.flatMap((warp, index) => warp.target === id ? [{ id: map.id, slot: index, target: warp.warp }] : []))
}
const incoming = computed(() => references(props.entry.id).filter(link => link.target === slot.value))
function jump(id: number, index: number) {
  emit("locate", { module: "map", id, event: "warp", slot: index })
}
function position(horizontal: number, vertical: number) {
  column.value = Math.max(0, Math.min(props.entry.width - 1, horizontal))
  selectedRow.value = Math.max(0, Math.min(props.entry.height - 1, vertical))
}
function markerStyle(event: MapEvent, size: number) {
  return { left: `${event.column * size}px`, top: `${event.row * size}px` }
}
function rangeStyle(event: MapEvent, size: number) {
  return {
    left: `${(event.column - event.rangeX) * size}px`, top: `${(event.row - event.rangeY) * size}px`,
    width: `${(event.rangeX * 2 + 1) * size}px`, height: `${(event.rangeY * 2 + 1) * size}px`,
  }
}
function select(type: EventKind, index: number) {
  kind.value = type
  slot.value = index
  notice.value = ""
  if (selected.value) {
    position(selected.value.column, selected.value.row)
    preview.value?.focusCell(column.value, selectedRow.value)
  }
}
watch(() => props.location, async target => {
  await nextTick()
  filter.value = "all"
  if (target?.event) select(target.event, target.slot ?? 0)
  else if (visibleRows.value[0]) select(visibleRows.value[0].kind, visibleRows.value[0].slot)
}, { immediate: true })
watch(filter, value => {
  const first = visibleRows.value[0]
  if (value !== "all") addKind.value = value === "trainer" ? "object" : value
  if (first) select(first.kind, first.slot)
  else slot.value = -1
}, { flush: "sync" })
function numberValue(event: Event) {
  return Number((event.target as HTMLSelectElement).value)
}
function setNumber(key: keyof typeof labels | "script", event: Event) {
  const input = event.target as HTMLInputElement
  if (input.value.trim()) patch({ [key]: Number(input.value) })
  input.value = key === "script" ? hexAddress(selected.value!.script) : String(selected.value![key])
}
function commit(field: EventKind, value: MapEvent[]) {
  emit("edit", { id: props.entry.id, field, value })
}
function patch(values: Partial<MapEvent>) {
  commit(kind.value, props.entry.events[kind.value].map((item, index) => index === slot.value ? { ...item, ...values } : item))
}
function add(values: Partial<MapEvent>) {
  const type = values.template ? "object" : addKind.value
  const records = props.entry.events[type]
  const next = { ...newEvent(), column: column.value, row: selectedRow.value, ...values }
  if (type === "object") {
    next.local = 1
    while (records.some(record => record.local === next.local)) next.local++
  }
  if (type === "warp") next.target = props.entry.id
  commit(type, [...records, next])
  if (props.entry.events[type].length > records.length) {
    filter.value = "all"
    select(type, records.length)
  }
}
function remove() {
  if (kind.value === "warp" && references(props.entry.id).some(link => link.target >= slot.value && link.target < props.entry.events.warp.length && !(link.id === props.entry.id && link.slot === slot.value))) {
    notice.value = "当前或后续传送点仍被引用，删除会改变编号。请先调整引用。"
    return
  }
  if (!window.confirm(`删除${eventLabels[kind.value]} #${slot.value}？后续槽位将前移。`)) return
  const rows = props.entry.events[kind.value].filter((_, index) => index !== slot.value)
  commit(kind.value, rows)
  select(kind.value, Math.min(slot.value, rows.length - 1))
}
function reset(key: EventKind) {
  if (window.confirm(`还原本地图全部${eventLabels[key]}？`)) commit(key, props.session.baseMaps.byId.get(props.entry.id)!.events[key])
}
function openTemplate(existing: boolean) {
  editing.value = existing
  templateVisible.value = true
}
function showScript() {
  request.value = { map: props.entry.id, kind: kind.value, slot: slot.value, document: props.session.serialize() }
  scriptVisible.value = true
}
</script>

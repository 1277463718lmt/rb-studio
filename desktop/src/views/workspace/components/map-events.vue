<template>
  <section class="map-events" @keydown="keys" @contextmenu.prevent="openBlank">
    <MapPreview
      ref="preview" :entry="entry" :session="session" :busy="busy" events
      @position="position"
    >
      <template #default="{ size }">
        <span v-if="range && selected && kind === 'object'" class="event-range" :style="rangeStyle(selected, size)"></span>
        <button
          v-for="row in visibleRows" :key="row.key" class="event-marker" :aria-label="row.label"
          :class="{ active: selected === row.event, trainer: row.event.trainer }" :style="markerStyle(row.event, size)"
          :title="row.label" @pointerdown.left="beginDrag(row.kind, row.slot, size, $event)"
          @pointermove="moveDrag" @pointerup.left="endDrag" @lostpointercapture="drag = null"
          @click="!$event.detail && select(row.kind, row.slot)" @dblclick="inspect(row.kind, row.slot)"
          @contextmenu.stop.prevent="openExisting(row.kind, row.slot, $event)"
        >
          <PixelImage
            v-if="row.sprite" :size="row.sprite.width" :height="row.sprite.height" :pixels="row.sprite.pixels"
            :style="{ width: `${row.sprite.width * size / 16}px`, height: `${row.sprite.height * size / 16}px` }"
          />
          <span v-else class="event-badge" :class="row.kind">
            <AppIcon :name="row.event.trainer ? 'event-battle' : badges[row.kind]" />
          </span>
        </button>
      </template>
    </MapPreview>
    <section class="event-dock">
      <div class="event-toolbar">
        <button v-for="tab in filters" :key="tab.id" :aria-pressed="filter === tab.id" @click="filter = tab.id">
          {{ tab.label }} <small>{{ tab.count }}</small>
        </button>
        <label><input v-model="range" type="checkbox" />移动范围</label>
        <button class="icon-button" title="事件属性" aria-label="事件属性" @click="emit('showInspector')"><AppIcon name="panel-right" /></button>
      </div>
      <div ref="list" class="event-list">
        <div class="event-line event-head"><span>槽位</span><span>事件</span><span>坐标</span><span>高度</span></div>
        <button
          v-for="row in visibleRows" :key="row.key" class="event-line" :aria-pressed="selected === row.event"
          @click="select(row.kind, row.slot)" @dblclick="inspect(row.kind, row.slot)"
          @contextmenu.stop.prevent="openExisting(row.kind, row.slot, $event)"
        >
          <code>#{{ row.slot }}</code><span>{{ row.label }}</span><code>{{ row.event.column }}, {{ row.event.row }}</code><span>{{ row.event.elevation }}</span>
        </button>
        <p v-if="!visibleRows.length" class="connection-empty">无匹配事件</p>
      </div>
    </section>
    <MapPopup ref="menu">
      <template v-if="contextEvent && selected">
        <button v-for="row in overlapping" :key="row.key" @click="select(row.kind, row.slot)">选中 {{ row.label }}</button>
        <button @click="copyEvent">复制事件</button>
        <button v-if="kind === 'object'" @click="spritesVisible = true">选择形象</button>
        <button v-if="selected.trainer" @click="emit('locate', { module: 'trainer', id: selected.trainer })">编辑训练家队伍</button>
        <button v-if="kind === 'warp' && destination" @click="jump(selected.target, selected.warp)">跳转目标地图</button>
        <button v-if="hasScript" @click="showScript">查看脚本</button>
        <button :disabled="busy" @click="remove">删除事件</button>
      </template>
      <template v-else>
        <button v-for="type in eventKinds" :key="type" :disabled="busy" @click="addKind = type; add({})">新增{{ eventLabels[type] }}</button>
        <button :disabled="busy" @click="openTemplate(false)">用模板</button>
        <button :disabled="busy || !clipboard" @click="pasteEvent">粘贴事件</button>
      </template>
    </MapPopup>
    <Teleport v-if="active" defer to="#inspector-tabs"><span>事件属性</span></Teleport>
    <Teleport v-if="active" defer to="#inspector-tools">
      <aside class="event-panel inspector-exclusive">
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
            <strong class="tree-heading">位置</strong>
            <div class="event-point">
              <label>X<input type="number" :value="selected.column" @change="setNumber('column', $event)" /></label>
              <label>Y<input type="number" :value="selected.row" @change="setNumber('row', $event)" /></label>
            </div>
            <label>高度<input type="number" :value="selected.elevation" @change="setNumber('elevation', $event)" /></label>
            <template v-for="group in groups" :key="group.name">
              <strong class="tree-heading">{{ group.name }}</strong>
              <label v-for="field in group.keys" :key="field">{{ labels[field] }}
                <input type="number" :value="selected[field]" @change="setNumber(field, $event)" />
              </label>
            </template>
            <template v-if="kind === 'object'">
              <strong class="tree-heading">对象形象</strong>
              <div class="event-graphic">
                <label :for="graphicId">图形编号</label>
                <div class="editor-control">
                  <input
                    :id="graphicId" type="number" min="0" max="255"
                    :value="selected.graphic" @change="setNumber('graphic', $event)"
                  />
                  <button type="button" title="选择形象" aria-label="选择形象" aria-haspopup="dialog" @click="spritesVisible = true">
                    <PixelImage
                      v-if="currentSprite" :size="currentSprite.width" :height="currentSprite.height"
                      :pixels="currentSprite.pixels" :style="{ translate: previewOffset }"
                    />
                    <span v-else>选图</span>
                    <AppIcon name="chevron-down" />
                  </button>
                </div>
              </div>
              <template v-if="selected.trainer">
                <label>训练家
                  <PokemonChoice
                    title="选择训练家" :options="trainers" :value="selected.trainer" :busy="busy" show-code
                    @choose="patch({ trainer: $event })"
                  />
                </label>
                <button class="editor-action" @click="$emit('locate', { module: 'trainer', id: selected.trainer })">编辑训练家队伍</button>
              </template>
            </template>
            <template v-if="kind === 'warp'">
              <label>目标地图
                <button class="editor-action" @click="pickMap = true">{{ destination ? mapCode(destination) + ' ' + mapName(destination) : '动态目标' }}</button>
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
              v-if="hasScript" class="editor-action"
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
            <RestoreButton
              v-if="session.changes.has(`map:${entry.id}:${key}`)" :disabled="busy"
              :title="`还原${eventLabels[key]}表`" @click="reset(key)"
            />
          </template>
        </div>
        <p v-if="notice" role="status">{{ notice }}</p>
      </aside>
    </Teleport>
    <ResourcePicker
      v-if="pickMap" v-model="pickMap" title="选择目标地图" :busy="busy"
      :options="options" :value="selected?.target" @choose="patch({ target: $event, warp: 0 })"
    />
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
import { computed, nextTick, onActivated, onDeactivated, ref, shallowRef, useId, watch } from "vue"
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
import { useMapOptions } from "../composables/use-map-options"
import MapPopup from "@/components/context-popup/index.vue"
import ResourcePicker from "./resource-picker.vue"
import PokemonChoice from "./pokemon-choice.vue"
import EventTemplate from "./event-template.vue"
import MapPreview from "./map-preview.vue"
import ScriptViewer from "./script-viewer.vue"

const props = defineProps<{ entry: MapEntry; session: ProjectSession; busy: boolean; location?: WildLocation }>()
const emit = defineEmits<{ edit: [change: MapChange]; locate: [target: WildLocation]; showInspector: [] }>()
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
const graphicId = useId()
const spritesVisible = ref(false)
const scriptVisible = ref(false)
const request = shallowRef<ScriptRequest>()
const badges = { object: "event-object", warp: "event-warp", coord: "event-trigger", bg: "event-background" }
const { maps, options, trainers } = useMapOptions(props)
const filters = computed(() => [
  { id: "all" as const, label: "全部", count: eventKinds.reduce((sum, key) => sum + props.entry.events[key].length, 0) },
  ...eventKinds.map(id => ({ id, label: eventLabels[id], count: props.entry.events[id].length })),
  { id: "trainer" as const, label: "训练家", count: props.entry.events.object.filter(event => event.trainer).length },
])
const active = ref(true)
const pickMap = ref(false)
const list = ref<HTMLElement>()
const menu = ref<InstanceType<typeof MapPopup>>()
const contextEvent = ref(false)
onActivated(() => { active.value = true })
onDeactivated(() => { active.value = false; drag.value = null })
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
const groups = computed(() => [
  { name: kind.value === "object" ? "移动与触发" : eventLabels[kind.value], keys: extra[kind.value] },
])
const currentSprite = computed(() => selected.value && props.session.sprites[selected.value.graphic])
const previewOffset = computed(() => {
  if (!currentSprite.value) return
  const { width, height, pixels } = currentSprite.value
  let left = width, right = 0, top = height, bottom = 0
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      if (!pixels[(row * width + column) * 4 + 3]) continue
      left = Math.min(left, column)
      right = Math.max(right, column + 1)
      top = Math.min(top, row)
      bottom = Math.max(bottom, row + 1)
    }
  }
  if (!bottom) return
  const scale = 50 / Math.max(width, height)
  return `${(width - left - right) * scale}% ${(height - top - bottom) * scale}%`
})
const hasScript = computed(() => selected.value && kind.value !== "warp" && !(kind.value === "bg" && selected.value.kind >= 7) && (selected.value.template || selected.value.script >= romPointerBase))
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
const drag = ref<{ left: number; top: number; size: number; x: number; y: number } | null>(null)
const clipboard = shallowRef<{ type: EventKind; event: MapEvent }>()
const overlapping = computed(() => visibleRows.value.filter(row => row.event !== selected.value && row.event.column === column.value && row.event.row === selectedRow.value))
function openBlank(event: MouseEvent) {
  if (!(event.target instanceof HTMLCanvasElement)) return
  contextEvent.value = false
  menu.value?.open(event)
}
function openExisting(type: EventKind, index: number, event: MouseEvent) {
  select(type, index)
  contextEvent.value = true
  menu.value?.open(event)
}
function inspect(type: EventKind, index: number) {
  select(type, index)
  if (type === "object") spritesVisible.value = true
  if (type === "warp" && destination.value) jump(destination.value.id, selected.value!.warp)
}
function beginDrag(type: EventKind, index: number, size: number, event: PointerEvent) {
  select(type, index)
  if (props.busy || !selected.value || !(event.currentTarget instanceof HTMLElement)) return
  event.currentTarget.setPointerCapture(event.pointerId)
  drag.value = { left: selected.value.column, top: selected.value.row, size, x: event.clientX, y: event.clientY }
}
function moveDrag(event: PointerEvent) {
  if (!drag.value) return
  const { left, top, size, x, y } = drag.value
  position(left + Math.round((event.clientX - x) / size), top + Math.round((event.clientY - y) / size))
}
function endDrag() {
  if (!drag.value) return
  drag.value = null
  moveSelected()
}
function moveSelected() {
  if (!selected.value || props.busy) return
  if (selected.value.column !== column.value || selected.value.row !== selectedRow.value) patch({ column: column.value, row: selectedRow.value })
  preview.value?.focusCell(column.value, selectedRow.value)
}
function copyEvent() {
  if (!selected.value) return
  if (selected.value.trainer && !selected.value.template) {
    clipboard.value = undefined
    notice.value = "原版战斗脚本不能直接复制，请用训练家模板创建。"
    return
  }
  clipboard.value = { type: kind.value, event: JSON.parse(JSON.stringify(selected.value)) }
  notice.value = "已复制，可在空白格粘贴。"
}
function pasteEvent() {
  if (!clipboard.value || props.busy) return
  addKind.value = clipboard.value.type
  add({ ...clipboard.value.event, source: -1, column: column.value, row: selectedRow.value })
}
function keys(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest(".context-popup, .event-toolbar")) return
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || props.busy || event.isComposing) return
  if (event.key === "Escape") {
    drag.value = null
    if (selected.value) select(kind.value, slot.value)
  } else if (event.ctrlKey && event.key.toLowerCase() === "c") copyEvent()
  else if (event.ctrlKey && event.key.toLowerCase() === "v") pasteEvent()
  else if (event.key === "Delete" && selected.value && !event.repeat) remove()
  else if (selected.value && event.key.startsWith("Arrow") && !(event.target instanceof HTMLCanvasElement)) {
    position(selected.value.column + Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft"),
      selected.value.row + Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp"))
    moveSelected()
  } else return
  event.preventDefault()
}
function markerStyle(event: MapEvent, size: number) {
  if (drag.value && selected.value === event) return { left: column.value * size + "px", top: selectedRow.value * size + "px" }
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
    emit("showInspector")
    nextTick(() => list.value?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" }))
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
function setNumber(key: keyof typeof labels | "script" | "graphic", event: Event) {
  const input = event.target as HTMLInputElement
  if (input.value.trim()) patch({ [key]: Number(input.value) })
  if (key === "row" || key === "column") {
    position(selected.value!.column, selected.value!.row)
    preview.value?.focusCell(column.value, selectedRow.value)
  }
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
  if (type === "warp" && values.target === undefined) next.target = props.entry.id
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

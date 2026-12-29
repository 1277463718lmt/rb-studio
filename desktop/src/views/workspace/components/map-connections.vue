<template>
  <section ref="workspace" class="map-links" @keydown.esc="moving = null">
    <header class="connection-toolbar">
      <button class="icon-button" title="网格" aria-label="网格" :aria-pressed="grid" @click="grid = !grid">
        <AppIcon name="map-grid" />
      </button>
      <button class="icon-button" title="区分邻图" aria-label="区分邻图" :aria-pressed="distinguish" @click="distinguish = !distinguish">
        <AppIcon name="layers" />
      </button>
      <span class="connection-target">{{ moving ? '偏移 ' + moving.offset + ' · ' : '' }}{{ highlightedMap ? mapLabel(highlightedMap) : "" }}</span>
      <MapZoom v-model="zoom" label="地图连接缩放" />
    </header>
    <div
      ref="viewport" class="connection-stage" :class="{ 'is-panning': pan }" tabindex="0" aria-label="地图连接预览"
      @wheel="!moving && onWheel($event)" @keydown="!moving && onZoomKey($event)"
      @pointerdown.middle.prevent="!moving && startPan($event)" @pointermove="movePan" @lostpointercapture="pan = null"
    >
      <div ref="sheet" class="connection-sheet" :class="{ 'show-grid': grid, distinguish }" :style="sheetStyle">
        <button
          v-for="piece in pieces" :key="piece.slot" class="connection-piece"
          :class="{ current: piece.slot === -1, highlighted: piece.slot === highlighted }"
          :title="mapLabel(piece.map)" :aria-label="mapLabel(piece.map)" :style="pieceStyle(piece)"
          :tabindex="piece.slot === -1 ? -1 : 0"
          @mouseenter="hovered = piece.slot" @mouseleave="hovered = null"
          @focus="focused = piece.slot" @blur="focused = null"
          @pointerdown.left="beginMove(piece, $event)" @pointermove="moveLink" @pointerup.left="endMove"
          @lostpointercapture="moving = null" @click="piece.slot !== -1 && (!suppress || !$event.detail) && jump(piece.map.id)"
        >
          <canvas v-draw="piece"></canvas>
          <span v-if="distinguish && piece.edge" class="connection-seam" :class="piece.edge" aria-hidden="true"></span>
        </button>
      </div>
    </div>
    <div
      class="connection-splitter" role="separator" tabindex="0" aria-label="调整连接面板高度"
      aria-orientation="horizontal" aria-valuemin="20" aria-valuemax="75" :aria-valuenow="panelPercent"
      @pointerdown="startResize" @pointermove="resize" @lostpointercapture="drag = null"
      @keydown.up.prevent="setPanel(panelPercent + 5)" @keydown.down.prevent="setPanel(panelPercent - 5)"
      @dblclick="panelPercent = 30"
    ></div>
    <MapConnectionPanel
      :style="{ '--panel-size': panelPercent + '%' }" :entry="entry" :session="session"
      :busy="busy" :highlighted="highlighted" @hover="hovered = $event" @focus-row="focused = $event"
      @edit="emit('edit', $event)" @jump="jump"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch, type DirectiveBinding } from "vue"
import { connectionPreview } from "@/core/map/connections"
import type { MapChange } from "@/core/map/changes"
import type { MapEntry } from "@/core/map/map-repository"
import { renderMap } from "@/core/map/map-renderer"
import type { ProjectSession, ConnectionBatch } from "@/core/project/session"
import type { WildLocation } from "@/types/wild-location"
import { mapCode, mapName } from "@/utils/map-name"
import { useMapZoom } from "../composables/use-map-zoom"
import MapConnectionPanel from "./map-connection-panel.vue"
import MapZoom from "./map-zoom.vue"

const props = defineProps<{ session: ProjectSession; entry: MapEntry; busy: boolean }>()
const emit = defineEmits<{ edit: [change: MapChange | ConnectionBatch]; locate: [target: WildLocation] }>()
const grid = ref(false)
const distinguish = ref(true)
const hovered = ref<number | null>(null)
const focused = ref<number | null>(null)
const highlighted = computed(() => hovered.value ?? focused.value)
const highlightedMap = computed(() => {
  const row = props.entry.connections[highlighted.value ?? -1]
  return row && props.session.maps.byId.get(row.target)
})
const seamEdges = ["", "top", "bottom", "right", "left"]
watch(() => props.entry.id, () => {
  hovered.value = null
  focused.value = null
  viewport.value?.scrollTo(0, 0)
})
const workspace = ref<HTMLElement>()
const panelPercent = ref(30)
const drag = ref<{ start: number; percent: number; height: number } | null>(null)

function setPanel(percent: number) {
  panelPercent.value = Math.max(20, Math.min(75, Math.round(percent)))
}
function startResize(event: PointerEvent) {
  if (event.button !== 0 || !workspace.value || !(event.currentTarget instanceof HTMLElement)) return
  event.currentTarget.setPointerCapture(event.pointerId)
  drag.value = { start: event.clientY, percent: panelPercent.value, height: workspace.value.clientHeight }
}
function resize(event: PointerEvent) {
  if (!drag.value) return
  const { start, percent, height } = drag.value
  setPanel(percent + 100 * (start - event.clientY) / height)
}
const moving = ref<{ slot: number; offset: number; origin: number; scale: number; horizontal: boolean } | null>(null)
let suppress = false
function beginMove(piece: Piece, event: PointerEvent) {
  suppress = false
  const link = props.entry.connections[piece.slot]
  if (props.busy || !link || !(event.currentTarget instanceof HTMLElement)) return
  const horizontal = link.direction <= 2
  const rect = event.currentTarget.getBoundingClientRect()
  event.currentTarget.setPointerCapture(event.pointerId)
  moving.value = { slot: piece.slot, offset: link.displacement, horizontal, origin: horizontal ? event.clientX : event.clientY,
    scale: horizontal ? rect.width / piece.width : rect.height / piece.height }
}
function moveLink(event: PointerEvent) {
  const state = moving.value
  if (!state) return
  const link = props.entry.connections[state.slot]!
  const target = props.session.maps.byId.get(link.target)!
  const delta = Math.round(((state.horizontal ? event.clientX : event.clientY) - state.origin) / state.scale)
  if (delta) suppress = true
  const dimension = state.horizontal ? "width" : "height"
  state.offset = Math.max(1 - target[dimension], Math.min(props.entry[dimension] - 1, link.displacement + delta))
}
function endMove() {
  const state = moving.value
  moving.value = null
  if (!state || !suppress || props.busy) return
  const value = props.entry.connections.map((row, index) => index === state.slot ? { ...row, displacement: state.offset } : row)
  emit("edit", { id: props.entry.id, field: "connections", value })
}
const pieces = computed(() => {
  const current = props.entry
  const rows = [{ map: current, slot: -1, edge: "", left: 0, top: 0, width: current.width, height: current.height, cells: current.cells }]
  for (const [slot, connection] of current.connections.entries()) {
    const map = props.session.maps.byId.get(connection.target)
    if (!map) continue
    const preview = connectionPreview(current, map, moving.value?.slot === slot ? { ...connection, displacement: moving.value.offset } : connection)
    if (preview) rows.push({ map, slot, edge: seamEdges[connection.direction]!, ...preview })
  }
  return rows
})
const bounds = computed(() => {
  const left = Math.min(...pieces.value.map(piece => piece.left))
  const top = Math.min(...pieces.value.map(piece => piece.top))
  const width = Math.max(...pieces.value.map(piece => piece.left + piece.width)) - left
  const height = Math.max(...pieces.value.map(piece => piece.top + piece.height)) - top
  return { left, top, width, height }
})
const sheet = ref<HTMLDivElement>()
const { viewport, zoom, size, pan, onWheel, onZoomKey, startPan, movePan } = useMapZoom(sheet, () => bounds.value)
const sheetStyle = computed(() => ({
  width: bounds.value.width * size.value + "px",
  height: bounds.value.height * size.value + "px",
  "--cell-size": size.value + "px",
}))

type Piece = typeof pieces.value[number]

function mapLabel(map: MapEntry) {
  return [mapCode(map), mapName(map)].join(" ")
}
function pieceStyle(piece: Piece) {
  const { width, height, left, top } = bounds.value
  return {
    left: `${100 * (piece.left - left) / width}%`, top: `${100 * (piece.top - top) / height}%`,
    width: `${100 * piece.width / width}%`, height: `${100 * piece.height / height}%`,
  }
}
function vDraw(element: HTMLCanvasElement, { value: piece, oldValue }: DirectiveBinding<Piece>) {
  if (piece === oldValue) return
  const { primary, secondary } = piece.map
  const result = renderMap({ ...piece, primary, secondary })
  element.width = result.width
  element.height = result.height
  element.getContext("2d")?.putImageData(new ImageData(result.pixels, result.width, result.height), 0, 0)
}

function jump(id: number) {
  emit("locate", { module: "map", id, connections: true })
}

</script>

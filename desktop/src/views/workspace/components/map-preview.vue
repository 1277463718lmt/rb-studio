<template>
  <section class="map-preview" aria-label="地图预览">
    <div class="map-toolbar">
      <div v-if="!events" class="map-tool-group" role="group" aria-label="地图工具">
        <button
          v-for="item in tools" :key="item.id" type="button" class="icon-button"
          :title="item.hint" :aria-label="item.label" :aria-pressed="tool === item.id"
          :disabled="busy" @click="selectTool(item.id)"
        >
          <AppIcon :name="item.icon" />
        </button>
      </div>
      <select v-model="layer" aria-label="地图图层">
        <option value="both">合成图层</option>
        <option value="lower">底层</option>
        <option value="upper">上层</option>
      </select>
      <button
        class="icon-button" type="button" title="网格" aria-label="网格"
        :aria-pressed="grid" @click="grid = !grid"
      >
        <AppIcon name="map-grid" />
      </button>
      <button
        v-if="!events" class="icon-button" type="button" :aria-pressed="overlay"
        title="遭遇地形 · 双击高亮格编辑对应类型" aria-label="遭遇地形" @click="toggleTerrain"
      >
        <AppIcon name="wild" />
      </button>
      <button v-if="stamp && !events" class="editor-action" title="使用框选画笔 · Ctrl+V" :aria-pressed="tool === 'stamp'" @click="selectTool('stamp')">
        <AppIcon name="map-select" />{{ stamp.width }} × {{ stamp.cells.length / stamp.width }}
      </button>
      <label v-if="tool === 'stamp' && stamp?.attributes"><input v-model="copyAttributes" type="checkbox" />含碰撞与高度</label>
      <span v-if="overlay" class="wild-legend">地面</span><span v-if="overlay" class="wild-legend water">水面</span>
      <span v-if="result.missing.length" class="map-warning" role="status" :title="`缺少静态图块 ${result.missing.join('、')}`">
        缺少 {{ result.missing.length }} 种图块
      </span>
      <MapZoom v-model="zoom" label="地图缩放" @change="revealCell" />
    </div>
    <div
      ref="viewport"
      class="map-viewport"
      :class="{ 'is-panning': pan }"
      @wheel="onWheel"
      @pointerdown.middle.prevent="startPan"
      @pointermove="movePan"
      @lostpointercapture="pan = null"
    >
      <p v-if="result.error" role="alert">{{ result.error }}</p>
      <div v-else class="map-sheet" :class="{ 'show-grid': grid }" :style="sheetStyle">
        <canvas
          ref="canvas"
          :width="result.width"
          :height="result.height"
          tabindex="0"
          :aria-label="`${mapName(entry)}，点击或使用方向键选择图块，加减键缩放，0 适应窗口`"
          @click="pick"
          @pointerdown.left="startStroke"
          @keyup.space="space = false" @blur="space = false" @pointerleave="hover = null"
          @pointermove="drawStroke"
          @pointerup.left="finishStroke"
          @lostpointercapture="stroke = null"
          @contextmenu.prevent="pick($event); !events && sample()"
          @dblclick="openTerrain"
          @keydown.enter="openTerrain"
          @keydown="onToolKey"
          @keydown.left.prevent="move(-1, 0)"
          @keydown.right.prevent="move(1, 0)"
          @keydown.up.prevent="move(0, -1)"
          @keydown.down.prevent="move(0, 1)"
        ></canvas>
        <div v-if="ghost && hover !== null" class="map-stamp-clip"><canvas v-stamp="ghost" class="map-stamp" :style="ghostStyle"></canvas></div>
        <slot :size="size" />
        <span v-show="!ghost || hover === null" ref="marker" class="map-marker" :style="{ left: `${column * size}px`, top: `${row * size}px` }"></span>
      </div>
    </div>
    <footer v-if="cell" class="map-selection">
      <div class="map-readout">
        <strong>坐标 {{ column }}, {{ row }}</strong>
        <button v-if="!events" type="button" title="拾取当前格" :disabled="busy" @click="sample">图块 #{{ cell.block }}</button>
        <span v-else>图块 #{{ cell.block }}</span>
        <span>{{ collisionLabels[cell.collision] ?? `原始碰撞值 ${cell.collision}` }}</span><span>高度 {{ cell.elevation }}</span>
        <span v-if="hoverReadout">{{ hoverReadout }}</span>
        <span v-if="tool !== 'view' && shared.length > 1" class="map-warning">{{ shared.length }} 张地图共用此布局</span>
        <button v-if="overlay && terrain" type="button" class="editor-action" @click="openTerrain">{{ terrain === 1 ? '地面' : '水面' }}遭遇</button>
      </div>
    </footer>
    <template v-if="visible && active && !events">
      <Teleport defer to="#inspector-tabs">
        <div class="map-inspector-tabs">
          <button type="button" :aria-pressed="panel === 'library'" @click="showLibrary">图块库</button>
          <button type="button" :aria-pressed="panel === 'collision'" :disabled="busy" @click="selectTool('collision')">碰撞</button>
          <button type="button" :aria-pressed="panel === 'properties'" @click="panel = 'properties'">属性</button>
        </div>
      </Teleport>
      <Teleport defer to="#inspector-tools">
        <MapLibrary
          v-model:scroll-top="libraryScroll"
          :visible="panel === 'library'" :entry="entry" :selected="block" :stamp="tool === 'stamp' ? stamp : undefined"
          :busy="busy" @choose="chooseBlock" @stamp="useStamp"
        />
        <section v-if="panel === 'collision'" class="map-collision inspector-exclusive" aria-label="碰撞画笔">
          <strong>绘制模式</strong>
          <div class="map-modes">
            <button v-for="mode in modes" :key="mode.id" class="editor-action" :aria-pressed="paintMode === mode.id" @click="paintMode = mode.id">{{ mode.label }}</button>
          </div>
          <div class="map-collision-status" role="status">
            <span v-if="paintMode === 'height' || collisionLabels[collision]">{{ paintMode === 'height' ? '保留通行状态' : collisionLabels[collision] }} · {{ paintMode === 'passage' ? '保留高度' : '高度 ' + elevation }}</span>
            <span v-else class="map-warning">原始碰撞值 {{ collision }}，请选择通行状态和高度后再绘制。</span>
          </div>
          <div class="map-modes">
            <button
              v-for="(label, value) in collisionLabels" :key="label" class="editor-action" :aria-pressed="collision === value"
              :disabled="busy || paintMode === 'height'" @click="collision = value"
            >
              {{ label }}
            </button>
          </div>
          <strong>高度</strong>
          <div class="map-heights">
            <button
              v-for="height in heights" :key="height" class="editor-action" :disabled="busy || paintMode === 'passage'"
              :aria-pressed="height === elevation" :aria-label="'高度 ' + height" @click="elevation = height"
            >
              {{ height }}
            </button>
          </div>
          <strong>显示设置</strong>
          <label>透明度 <input v-model.number="opacity" type="range" min="0" max="100" />{{ opacity }}%</label>
          <select v-model="shade" aria-label="通行着色"><option value="passage">按碰撞着色</option><option value="height">按高度着色</option><option value="none">关闭着色</option></select>
          <label><input v-model="numbers" type="checkbox" />显示高度数字</label>
          <label><input v-model="onlyHeight" type="checkbox" />仅显示当前高度</label>
          <label><input v-model="onlyBlocked" type="checkbox" />仅显示不可通行</label>
        </section>
        <section v-if="panel === 'properties' && cell" class="map-cell-inspector">
          <div class="tree-heading">图块 #{{ cell.block }} <span>行为 #{{ cell.behavior }}</span></div>
          <div class="map-parts">
            <template v-for="(tile, index) in cell.parts" :key="index">
              <span v-if="index % 4 === 0">{{ index ? '上层' : '底层' }}</span>
              <button
                type="button" :aria-pressed="index === selectedPart" :title="partTitle(tile, index)"
                :aria-label="partTitle(tile, index)" :class="{ 'map-warning': !tile.available }"
                @click="selectedPart = index"
              >
                #{{ tile.tile }}
              </button>
            </template>
          </div>
          <div v-if="part" class="map-colors">
            <span>色板 #{{ part.palette }}</span>
            <span v-if="!part.available" class="map-warning">静态数据缺失</span>
            <span v-else-if="part.flipX || part.flipY">{{ part.flipX ? '水平' : '' }}{{ part.flipY ? '垂直' : '' }}翻转</span>
            <div class="map-swatches">
              <span v-for="(color, index) in colors" :key="index" :title="`${index} · ${color}`" :style="{ backgroundColor: color }"></span>
            </div>
          </div>
          <button
            v-if="session.changes.has(`map:${base.id}:cells`)" class="editor-action" type="button"
            :disabled="busy" @click="resetLayout"
          >
            还原整个布局的绘制
          </button>
        </section>
      </Teleport>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onActivated, onDeactivated, ref, watch, watchPostEffect, type DirectiveBinding } from "vue"
import { cellSize, mapCell, mapPalette, renderMap, type MapLayer } from "@/core/map/map-renderer"
import type { MapEntry } from "@/core/map/map-repository"
import type { ProjectSession } from "@/core/project/session"
import { fillArea, line, rectangle, stampCells, type Stamp } from "@/core/map/brush"
import { paintedCells, type PaintMode, type MapChange } from "@/core/map/changes"
import { mapName } from "@/utils/map-name"
import { useMapZoom } from "../composables/use-map-zoom"
import MapLibrary from "./map-library.vue"
import MapZoom from "./map-zoom.vue"

const props = defineProps<{ entry: MapEntry; session: ProjectSession; busy: boolean; events?: boolean; visible?: boolean }>()
const emit = defineEmits<{ encounter: [field: "land" | "water"]; edit: [change: MapChange]; position: [column: number, row: number]; showInspector: [] }>()
const tools = [
  { id: "view", icon: "map-pointer", label: "查看", hint: "查看 · 单击选择格子，中键拖动画布" },
  { id: "paint", icon: "map-pencil", label: "绘制图块", hint: "绘制图块 · 左键绘制，右键拾取" },
  { id: "select", icon: "map-select", label: "框选", hint: "框选复制 · 拖动选区后点击盖印" },
  { id: "fill", icon: "map-fill", label: "填充", hint: "填充连续图块 · G" },
  { id: "rect", icon: "map-rect", label: "矩形", hint: "矩形 · R" },
  { id: "line", icon: "map-line", label: "直线", hint: "直线 · L" },
  { id: "pick", icon: "map-picker", label: "拾取", hint: "拾取 · 单击地图取样后切回画笔" },
  { id: "collision", icon: "map-collision", label: "碰撞 / 高度", hint: "碰撞 / 高度 · 右键拾取通行属性" },
  { id: "restore", icon: "map-eraser", label: "还原笔刷", hint: "还原笔刷 · 恢复底版图块、碰撞和高度" },
] as const
type MapTool = typeof tools[number]["id"] | "stamp"
const tool = ref<MapTool>("view")
const active = ref(true)
const panel = ref<"library" | "collision" | "properties">("library")
const libraryScroll = ref(0)
onActivated(() => { active.value = true })
onDeactivated(() => { active.value = false })

function selectTool(id: MapTool) {
  stroke.value = null
  tool.value = id
  if (id === "collision") overlay.value = false
  if (["paint", "collision", "fill", "rect", "line", "stamp"].includes(id)) {
    panel.value = id === "collision" ? "collision" : "library"
    emit("showInspector")
  } else if (panel.value === "collision") panel.value = "library"
}

function showLibrary() {
  if (tool.value === "collision") tool.value = "view"
  panel.value = "library"
}

function toggleTerrain() {
  if (tool.value === "collision") selectTool("view")
  overlay.value = !overlay.value
}
const block = ref(0)
const collisionLabels = ["可通行", "不可通行"] as const
const heights = Array.from({ length: 16 }, (_, height) => height)
const modes = [
  { id: "passage", label: "仅碰撞" }, { id: "height", label: "仅高度" }, { id: "collision", label: "同时" },
] as const
const paintMode = ref<typeof modes[number]["id"]>("passage")
const shade = ref("passage")
const numbers = ref(true)
const onlyHeight = ref(false)
const onlyBlocked = ref(false)
const space = ref(false)
const stamp = ref<Stamp>()
const copyAttributes = ref(false)
const hover = ref<number | null>(null)
const origin = ref(0)
const indexAtCursor = computed(() => row.value * props.entry.width + column.value)
const hoverReadout = computed(() => {
  if (tool.value !== "collision" || hover.value === null) return ""
  const raw = props.entry.cells[hover.value]!
  const before = raw >> 10 & 3
  const high = raw >> 12
  const after = paintMode.value === "height" ? before : collision.value
  const next = paintMode.value === "passage" ? high : elevation.value
  return "碰撞 " + before + " → " + after + " · 高度 " + high + " → " + next
})
const ghost = computed(() => tool.value === "stamp" && stamp.value ? renderMap({
  primary: props.entry.primary, secondary: props.entry.secondary, width: stamp.value.width,
  height: stamp.value.cells.length / stamp.value.width, cells: stamp.value.cells,
}) : null)
const ghostStyle = computed(() => ({
  left: (hover.value! % props.entry.width) * size.value + "px", top: Math.floor(hover.value! / props.entry.width) * size.value + "px",
  width: stamp.value!.width * size.value + "px", height: stamp.value!.cells.length / stamp.value!.width * size.value + "px",
}))
function vStamp(element: HTMLCanvasElement, { value, oldValue }: DirectiveBinding<ReturnType<typeof renderMap>>) {
  if (value === oldValue) return
  element.width = value.width
  element.height = value.height
  element.getContext("2d")?.putImageData(new ImageData(value.pixels, value.width, value.height), 0, 0)
}
function useStamp(value: Stamp) {
  stamp.value = value
  copyAttributes.value = false
  selectTool("stamp")
}
const collision = ref(1)
const elevation = ref(3)
const opacity = ref(48)
const shared = computed(() => props.session.baseMaps.layouts.get(props.entry.blocksOffset)!)
const base = computed(() => shared.value[0]!)
const stroke = ref<Set<number> | null>(null)
const confirmed = ref(false)
const overlay = ref(false)
function terrainAt(raw: number): number {
  const block = raw & 1023
  const asset = block < 512 ? props.entry.primary : props.entry.secondary
  return asset.encounterFlags[block % 512] ?? 0
}
const terrain = computed(() => {
  const flags = cell.value ? terrainAt(cell.value.block) : 0
  return flags & 1 ? flags : 0
})
function openTerrain(): void {
  if (overlay.value && terrain.value) emit("encounter", terrain.value === 1 ? "land" : "water")
}
const canvas = ref<HTMLCanvasElement>()
const { viewport, zoom, size, pan, onWheel, onZoomKey, startPan, movePan } = useMapZoom(canvas, () => props.entry)
const marker = ref<HTMLSpanElement>()
const layer = ref<MapLayer>("both")
const grid = ref(false)
const row = ref(0)
const column = ref(0)
const selectedPart = ref(0)
const result = computed(() => {
  try {
    return { ...renderMap(props.entry, layer.value), error: "" }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "无法绘制地图。", missing: [], width: 0, height: 0, pixels: null }
  }
})
const sheetStyle = computed(() => ({
  width: `${props.entry.width * size.value}px`, height: `${props.entry.height * size.value}px`, "--cell-size": `${size.value}px`,
}))
const cell = computed(() => result.value.error ? null : mapCell(props.entry, row.value * props.entry.width + column.value))
const part = computed(() => cell.value?.parts[selectedPart.value])
const colors = computed(() => part.value ? mapPalette(props.entry, part.value.palette).map(color => `rgb(${color.slice(0, 3).join(", ")})`) : [])

function partTitle(tile: ReturnType<typeof mapCell>["parts"][number], index: number): string {
  const position = ["左上", "右上", "左下", "右下"][index % 4]
  return `${index < 4 ? "底层" : "上层"}${position} · 图块 ${tile.tile} · 色板 ${tile.palette}`
}

function pick(event: MouseEvent): void {
  column.value = Math.max(0, Math.min(props.entry.width - 1, Math.floor(event.offsetX / size.value)))
  row.value = Math.max(0, Math.min(props.entry.height - 1, Math.floor(event.offsetY / size.value)))
  if (props.events) emit("position", column.value, row.value)
  if (tool.value === "pick") sample()
}

function sample() {
  if (!cell.value || props.busy) return
  if (tool.value !== "collision" || paintMode.value !== "height") collision.value = cell.value.collision
  if (tool.value !== "collision" || paintMode.value !== "passage") elevation.value = cell.value.elevation
  if (tool.value !== "collision") chooseBlock(cell.value.block)
}

function chooseBlock(id: number) {
  block.value = id
  if (!["rect", "line", "fill"].includes(tool.value)) tool.value = "paint"
  panel.value = "library"
}

function startStroke(event: PointerEvent) {
  if (space.value) return startPan(event)
  if (props.busy || props.events || tool.value === "view" || tool.value === "pick") return
  if (tool.value === "collision" && paintMode.value !== "height" && !collisionLabels[collision.value]) {
    selectTool("collision")
    return
  }
  canvas.value?.focus({ preventScroll: true })
  canvas.value?.setPointerCapture(event.pointerId)
  pick(event)
  origin.value = indexAtCursor.value
  stroke.value = new Set()
  drawStroke(event)
}

function drawStroke(event: PointerEvent) {
  if (props.events || pan.value || (!stroke.value && !["stamp", "collision"].includes(tool.value))) return
  const width = props.entry.width
  const horizontal = Math.max(0, Math.min(width - 1, Math.floor(event.offsetX / size.value)))
  const vertical = Math.max(0, Math.min(props.entry.height - 1, Math.floor(event.offsetY / size.value)))
  hover.value = vertical * width + horizontal
  if (!stroke.value) return
  const previous = indexAtCursor.value
  pick(event)
  const end = indexAtCursor.value
  if (tool.value === "fill") {
    if (!stroke.value.size) stroke.value = fillArea(props.entry, origin.value)
  } else if (tool.value === "rect" || tool.value === "select") {
    stroke.value = new Set(rectangle(width, origin.value, end).indices)
  } else if (tool.value === "line") stroke.value = new Set(line(width, origin.value, end))
  else if (tool.value !== "stamp") for (const position of line(width, previous, end)) stroke.value.add(position)
}

function finishStroke() {
  if (!stroke.value || props.busy) return
  let positions = stroke.value
  stroke.value = null
  if (tool.value === "select") {
    const box = rectangle(props.entry.width, origin.value, indexAtCursor.value)
    useStamp({ width: box.width, cells: Uint16Array.from(box.indices, index => props.entry.cells[index]!), attributes: true })
    return
  }
  let mode: PaintMode = tool.value === "restore" ? "restore" : "paint"
  let brush: number | Map<number, number> = block.value
  if (tool.value === "collision") {
    mode = paintMode.value
    brush = collision.value << 10 | elevation.value << 12
  } else if (tool.value === "stamp" && stamp.value) {
    brush = stampCells(props.entry, indexAtCursor.value, stamp.value)
    positions = new Set(brush.keys())
    if (copyAttributes.value && stamp.value.attributes) mode = "stamp"
  }
  if (!confirmed.value && shared.value.length > 1 && !window.confirm("绘制将同步修改共用布局的 " + shared.value.length + " 张地图。继续？")) return
  confirmed.value = true
  emit("edit", paintedCells(base.value, props.entry, positions, mode, brush))
}

function onToolKey(event: KeyboardEvent) {
  if (props.events || props.busy) return onZoomKey(event)
  const key = event.key.toLowerCase()
  const shortcuts: Record<string, MapTool> = { s: "select", v: "view", b: "paint", i: "pick", r: "rect", g: "fill", l: "line", e: "restore", escape: "view" }
  if (event.ctrlKey && key === "v" && stamp.value) selectTool("stamp")
  else if (event.ctrlKey && key === "c" && tool.value !== "stamp") {
    useStamp({ width: 1, cells: Uint16Array.of(props.entry.cells[indexAtCursor.value]!), attributes: true })
  }
  else if (event.ctrlKey || event.metaKey || event.altKey) return
  else if (key === " ") space.value = true
  else if (shortcuts[key]) selectTool(shortcuts[key])
  else return onZoomKey(event)
  event.preventDefault()
}

function resetLayout() {
  if (window.confirm(`还原此布局的全部绘制？影响 ${shared.value.length} 张地图。`)) emit("edit", { id: base.value.id, field: "cells", value: [] })
}

function focusCell(horizontal: number, vertical: number) {
  column.value = Math.max(0, Math.min(props.entry.width - 1, horizontal))
  row.value = Math.max(0, Math.min(props.entry.height - 1, vertical))
  revealCell()
}
defineExpose({ focusCell })

function move(horizontal: number, vertical: number): void {
  column.value = Math.max(0, Math.min(props.entry.width - 1, column.value + horizontal))
  row.value = Math.max(0, Math.min(props.entry.height - 1, row.value + vertical))
  if (props.events) emit("position", column.value, row.value)
  revealCell()
}

async function revealCell(): Promise<void> {
  await nextTick()
  marker.value?.scrollIntoView({ block: "nearest", inline: "nearest" })
}

watch(() => props.entry, () => {
  stamp.value = undefined
  hover.value = null
  confirmed.value = false
  selectTool("view")
  column.value = row.value = 0
  selectedPart.value = layer.value === "upper" ? 4 : 0
  viewport.value?.scrollTo(0, 0)
})
watch(layer, value => {
  if (value !== "both") selectedPart.value = selectedPart.value % 4 + (value === "upper" ? 4 : 0)
})
watchPostEffect(() => {
  const { width, height, pixels } = result.value
  const context = canvas.value?.getContext("2d")
  if (!pixels || !context) return
  context.putImageData(new ImageData(pixels, width, height), 0, 0)
  const collisions = tool.value === "collision"
  if (!overlay.value && !collisions && !stroke.value) return
  const style = getComputedStyle(canvas.value!)
  const colors = [style.getPropertyValue("--wild-land"), style.getPropertyValue("--wild-water")]
  context.save()
  context.globalAlpha = collisions ? opacity.value / 100 : 0.5
  const shades = ["--map-passable", "--map-blocked"].map(key => style.getPropertyValue(key))
  const foreground = style.getPropertyValue("--action-foreground")
  const accent = style.getPropertyValue("--accent")
  context.lineWidth = 2
  context.textAlign = "center"
  context.textBaseline = "middle"
  props.entry.cells.forEach((raw, index) => {
    const flag = terrainAt(raw)
    const drawing = stroke.value?.has(index)
    if (!drawing && !collisions && (!overlay.value || !(flag & 1))) return
    const left = index % props.entry.width * cellSize
    const top = Math.floor(index / props.entry.width) * cellSize
    const blocked = drawing && paintMode.value !== "height" ? collision.value : raw >> 10 & 3
    const level = drawing && paintMode.value !== "passage" ? elevation.value : raw >> 12
    if (collisions && !drawing && ((onlyHeight.value && level !== elevation.value) || (onlyBlocked.value && !blocked))) return
    if (!collisions || shade.value !== "none") {
      context.fillStyle = collisions ? shade.value === "height" ? "hsl(" + level * 22 + " 70% 48%)" : shades[blocked ? 1 : 0]! : drawing ? accent : colors[flag >> 1]!
      context.fillRect(left, top, cellSize, cellSize)
    }
    if (collisions && numbers.value) {
      const height = String(level)
      context.globalAlpha = Math.min(1, opacity.value / 25)
      context.strokeText(height, left + cellSize / 2, top + cellSize / 2)
      context.fillStyle = foreground
      context.fillText(height, left + cellSize / 2, top + cellSize / 2)
      context.globalAlpha = opacity.value / 100
    }
  })
  context.restore()
})
</script>

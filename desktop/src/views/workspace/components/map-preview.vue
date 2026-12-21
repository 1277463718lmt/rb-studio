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
      <span v-if="overlay" class="wild-legend">地面</span><span v-if="overlay" class="wild-legend water">水面</span>
      <span v-if="result.missing.length" class="map-warning" role="status" :title="`缺少静态图块 ${result.missing.join('、')}`">
        缺少 {{ result.missing.length }} 种图块
      </span>
      <select v-model="zoom" aria-label="地图缩放" title="滚轮缩放 · 中键拖动 · 画布上按 0 适应窗口" @change="revealCell">
        <option :value="0">适应窗口</option>
        <option v-for="scale in scales" :key="scale" :value="scale">{{ scale * 100 }}%</option>
      </select>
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
          @pointermove="drawStroke"
          @pointerup.left="finishStroke"
          @lostpointercapture="stroke = null"
          @contextmenu.prevent="pick($event); !events && sample()"
          @dblclick="openTerrain"
          @keydown.enter="openTerrain"
          @keydown="onZoomKey"
          @keydown.left.prevent="move(-1, 0)"
          @keydown.right.prevent="move(1, 0)"
          @keydown.up.prevent="move(0, -1)"
          @keydown.down.prevent="move(0, 1)"
        ></canvas>
        <slot :size="size" />
        <span ref="marker" class="map-marker" :style="{ left: `${column * size}px`, top: `${row * size}px` }"></span>
      </div>
    </div>
    <footer v-if="cell" class="map-selection">
      <div class="map-readout">
        <strong>坐标 {{ column }}, {{ row }}</strong>
        <button v-if="!events" type="button" title="拾取当前格" :disabled="busy" @click="sample">图块 #{{ cell.block }}</button>
        <span v-else>图块 #{{ cell.block }}</span>
        <span>{{ collisionLabels[cell.collision] ?? `原始碰撞值 ${cell.collision}` }}</span><span>高度 {{ cell.elevation }}</span>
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
          v-model:scroll-top="libraryScroll" v-model:collapsed="collapsed"
          :visible="panel === 'library'" :entry="entry" :selected="block"
          :busy="busy" @choose="chooseBlock"
        />
        <section v-if="panel === 'collision'" class="map-collision inspector-exclusive" aria-label="碰撞画笔">
          <label>透明度 <input v-model.number="opacity" type="range" min="0" max="100" />{{ opacity }}%</label>
          <div class="map-collision-status" role="status">
            <span v-if="collisionLabels[collision]">当前画笔 · {{ collisionLabels[collision] }} · 高度 {{ elevation }}</span>
            <span v-else class="map-warning">原始碰撞值 {{ collision }}，请选择通行状态和高度后再绘制。</span>
          </div>
          <div class="map-collision-columns">
            <div v-for="(label, value) in collisionLabels" :key="value" :class="value ? 'blocked' : 'passable'">
              <strong>{{ label }}</strong>
              <button
                v-for="height in heights" :key="height" type="button" :disabled="busy"
                :aria-label="`${label}，高度 ${height}`" :aria-pressed="collision === value && elevation === height"
                @click="collision = value; elevation = height"
              >
                {{ height }}
              </button>
            </div>
          </div>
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
import { computed, nextTick, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch, watchPostEffect } from "vue"
import { cellSize, mapCell, mapPalette, renderMap, type MapLayer } from "@/core/map/map-renderer"
import type { MapEntry } from "@/core/map/map-repository"
import type { ProjectSession } from "@/core/project/session"
import { paintedCells, type MapChange } from "@/core/map/changes"
import { mapName } from "@/utils/map-name"
import MapLibrary from "./map-library.vue"

const props = defineProps<{ entry: MapEntry; session: ProjectSession; busy: boolean; events?: boolean; visible?: boolean }>()
const emit = defineEmits<{ encounter: [field: "land" | "water"]; edit: [change: MapChange]; position: [column: number, row: number]; showInspector: [] }>()
const tools = [
  { id: "view", icon: "map-pointer", label: "查看", hint: "查看 · 单击选择格子，中键拖动画布" },
  { id: "paint", icon: "map-pencil", label: "绘制图块", hint: "绘制图块 · 左键绘制，右键拾取" },
  { id: "pick", icon: "map-picker", label: "拾取", hint: "拾取 · 单击地图取样后切回画笔" },
  { id: "collision", icon: "map-collision", label: "碰撞 / 高度", hint: "碰撞 / 高度 · 右键拾取通行属性" },
  { id: "restore", icon: "map-eraser", label: "还原笔刷", hint: "还原笔刷 · 恢复底版图块、碰撞和高度" },
] as const
type MapTool = typeof tools[number]["id"]
const tool = ref<MapTool>("view")
const active = ref(true)
const panel = ref<"library" | "collision" | "properties">("library")
const libraryScroll = ref(0)
const collapsed = ref<number[]>([])
onActivated(() => { active.value = true })
onDeactivated(() => { active.value = false })

function selectTool(id: MapTool) {
  tool.value = id
  if (id === "collision") overlay.value = false
  if (id === "paint" || id === "collision") {
    panel.value = id === "paint" ? "library" : "collision"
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
const viewport = ref<HTMLDivElement>()
const marker = ref<HTMLSpanElement>()
const layer = ref<MapLayer>("both")
const grid = ref(false)
const scales = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4]
const zoom = ref(0)
const pan = ref<{ pointerId: number; left: number; top: number } | null>(null)
let wheelDelta = 0
let lastWheel = 0
const available = ref({ width: 0, height: 0 })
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
const size = computed(() => zoom.value ? zoom.value * cellSize : Math.max(1, Math.floor(Math.min(
  available.value.width / props.entry.width, available.value.height / props.entry.height, cellSize * 4,
))))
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
  collision.value = cell.value.collision
  elevation.value = cell.value.elevation
  if (tool.value !== "collision") chooseBlock(cell.value.block)
}

function chooseBlock(id: number) {
  block.value = id
  tool.value = "paint"
  panel.value = "library"
}

function startStroke(event: PointerEvent) {
  if (props.busy || props.events || tool.value === "view" || tool.value === "pick") return
  if (tool.value === "collision" && !collisionLabels[collision.value]) {
    selectTool("collision")
    return
  }
  if (!confirmed.value && shared.value.length > 1 && !window.confirm(`绘制将同步修改共用布局的 ${shared.value.length} 张地图。继续？`)) return
  confirmed.value = true
  canvas.value?.setPointerCapture(event.pointerId)
  stroke.value = new Set()
  drawStroke(event)
}

function drawStroke(event: PointerEvent) {
  if (!stroke.value) return
  const left = column.value
  const top = row.value
  pick(event)
  const steps = stroke.value.size ? Math.max(Math.abs(column.value - left), Math.abs(row.value - top), 1) : 1
  for (let step = 1; step <= steps; step++) {
    const horizontal = Math.round(left + (column.value - left) * step / steps)
    const vertical = Math.round(top + (row.value - top) * step / steps)
    stroke.value.add(vertical * props.entry.width + horizontal)
  }
}

function finishStroke() {
  if (!stroke.value || tool.value === "view" || tool.value === "pick") return
  const brush = tool.value === "collision" ? collision.value << 10 | elevation.value << 12 : block.value
  emit("edit", paintedCells(base.value, props.entry, stroke.value, tool.value, brush))
  stroke.value = null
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

async function stepZoom(increase: boolean, clientX: number, clientY: number): Promise<void> {
  const surface = canvas.value
  const container = viewport.value
  if (!surface || !container) return
  const current = size.value / cellSize
  const next = increase ? scales.find(scale => scale > current) : [...scales].reverse().find(scale => scale < current)
  if (!next) return
  const before = surface.getBoundingClientRect()
  const anchorX = Math.max(0, Math.min(before.width, clientX - before.left)) / before.width
  const anchorY = Math.max(0, Math.min(before.height, clientY - before.top)) / before.height
  zoom.value = next
  await nextTick()
  if (surface.clientWidth !== props.entry.width * size.value) await new Promise(resolve => requestAnimationFrame(resolve))
  const after = surface.getBoundingClientRect()
  container.scrollLeft += after.left + after.width * anchorX - clientX
  container.scrollTop += after.top + after.height * anchorY - clientY
}

function onWheel(event: WheelEvent): void {
  if (!event.deltaY || !canvas.value) return
  event.preventDefault()
  if (pan.value) return
  if (event.timeStamp - lastWheel > 180 || wheelDelta * event.deltaY < 0) wheelDelta = 0
  lastWheel = event.timeStamp
  wheelDelta += event.deltaY
  if (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(wheelDelta) < 32) return
  stepZoom(wheelDelta < 0, event.clientX, event.clientY)
  wheelDelta = 0
}

function onZoomKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.altKey || event.metaKey || !["+", "=", "-", "0"].includes(event.key)) return
  event.preventDefault()
  if (event.key === "0") {
    zoom.value = 0
    return
  }
  const bounds = viewport.value!.getBoundingClientRect()
  stepZoom(event.key !== "-", bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
}

function startPan(event: PointerEvent): void {
  const container = viewport.value!
  if (container.scrollWidth <= container.clientWidth && container.scrollHeight <= container.clientHeight) return
  container.setPointerCapture(event.pointerId)
  pan.value = { pointerId: event.pointerId, left: container.scrollLeft + event.clientX, top: container.scrollTop + event.clientY }
}

function movePan(event: PointerEvent): void {
  if (pan.value?.pointerId !== event.pointerId) return
  viewport.value?.scrollTo(pan.value.left - event.clientX, pan.value.top - event.clientY)
}

const observer = new ResizeObserver(([bounds]) => {
  if (bounds && bounds.target.isConnected) available.value = { width: bounds.contentRect.width, height: bounds.contentRect.height }
})
onMounted(() => observer.observe(viewport.value!))
onBeforeUnmount(() => observer.disconnect())
watch(() => props.entry, () => {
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
    const blocked = drawing ? collision.value : raw >> 10 & 3
    context.fillStyle = collisions ? shades[blocked ? 1 : 0]! : drawing ? accent : colors[flag >> 1]!
    context.fillRect(left, top, cellSize, cellSize)
    if (collisions) {
      const height = String(drawing ? elevation.value : raw >> 12)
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

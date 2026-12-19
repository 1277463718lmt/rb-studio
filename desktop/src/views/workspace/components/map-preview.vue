<template>
  <section class="map-preview" aria-label="地图预览">
    <div class="map-toolbar">
      <select v-model="layer" aria-label="地图图层">
        <option value="both">合成图层</option>
        <option value="lower">底层</option>
        <option value="upper">上层</option>
      </select>
      <button class="editor-action" type="button" :aria-pressed="grid" @click="grid = !grid">网格</button>
      <button class="editor-action" type="button" :aria-pressed="overlay" title="显示地形标记，双击高亮格编辑对应类型" @click="overlay = !overlay">遭遇地形</button>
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
          @dblclick="openTerrain"
          @keydown.enter="openTerrain"
          @keydown="onZoomKey"
          @keydown.left.prevent="move(-1, 0)"
          @keydown.right.prevent="move(1, 0)"
          @keydown.up.prevent="move(0, -1)"
          @keydown.down.prevent="move(0, 1)"
        ></canvas>
        <span ref="marker" class="map-marker" :style="{ left: `${column * size}px`, top: `${row * size}px` }"></span>
      </div>
    </div>
    <footer v-if="cell" class="map-selection">
      <div class="map-readout">
        <strong>坐标 {{ column }}, {{ row }}</strong>
        <button v-if="overlay && terrain" type="button" class="editor-action" @click="openTerrain">{{ terrain === 1 ? '地面' : '水面' }}遭遇</button>
        <span>组合图块 {{ cell.block }}</span><span>碰撞 {{ cell.collision }}</span><span>高度 {{ cell.elevation }}</span>
      </div>
      <div class="map-parts">
        <template v-for="(tile, index) in cell.parts" :key="index">
          <span v-if="index % 4 === 0">{{ index ? '上层' : '底层' }}</span>
          <button
            type="button"
            :aria-pressed="index === selectedPart"
            :title="partTitle(tile, index)"
            :aria-label="partTitle(tile, index)"
            :class="{ 'map-warning': !tile.available }"
            @click="selectedPart = index"
          >
            {{ tile.tile }}
          </button>
        </template>
      </div>
      <div v-if="part" class="map-colors">
        <span>色板 {{ part.palette }}</span>
        <div class="map-swatches">
          <span v-for="(color, index) in colors" :key="index" :title="`${index} · ${color}`" :style="{ backgroundColor: color }"></span>
        </div>
        <span v-if="!part.available" class="map-warning">静态数据缺失</span>
        <span v-else-if="part.flipX || part.flipY">{{ part.flipX ? '水平' : '' }}{{ part.flipY ? '垂直' : '' }}翻转</span>
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchPostEffect } from "vue"
import { cellSize, mapCell, mapPalette, renderMap, type MapLayer } from "@/core/map/map-renderer"
import type { MapEntry } from "@/core/map/map-repository"
import { mapName } from "@/utils/map-name"

const props = defineProps<{ entry: MapEntry }>()
const emit = defineEmits<{ encounter: [field: "land" | "water"] }>()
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
}

function move(horizontal: number, vertical: number): void {
  column.value = Math.max(0, Math.min(props.entry.width - 1, column.value + horizontal))
  row.value = Math.max(0, Math.min(props.entry.height - 1, row.value + vertical))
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
  const after = surface.getBoundingClientRect()
  container.scrollBy(after.left + after.width * anchorX - clientX, after.top + after.height * anchorY - clientY)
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
  if (!overlay.value) return
  const style = getComputedStyle(canvas.value!)
  const colors = [style.getPropertyValue("--wild-land"), style.getPropertyValue("--wild-water")]
  context.save()
  context.globalAlpha = 0.5
  props.entry.cells.forEach((raw, index) => {
    const flag = terrainAt(raw)
    if (!(flag & 1)) return
    context.fillStyle = colors[flag >> 1]!
    context.fillRect(index % props.entry.width * cellSize, Math.floor(index / props.entry.width) * cellSize, cellSize, cellSize)
  })
  context.restore()
})
</script>

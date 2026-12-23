<template>
  <section class="map-links">
    <header class="studio-line connection-toolbar">
      <strong>连接预览</strong><span>{{ entry.connections.length }} / 6</span>
      <label><input v-model="grid" type="checkbox" /> 网格</label>
      <button class="editor-action" :disabled="busy || entry.connections.length >= 6" @click="add">新增连接</button>
      <button v-if="modified" class="editor-action" :disabled="busy" @click="reset">还原连接</button>
    </header>
    <div class="connection-stage">
      <div class="connection-sheet" :class="{ 'show-grid': grid }" :style="{ aspectRatio: `${bounds.width}/${bounds.height}`, '--grid-width': `${100 / bounds.width}%`, '--grid-height': `${100 / bounds.height}%` }">
        <button
          v-for="(piece, index) in pieces" :key="index" class="connection-piece" :class="{ current: index === 0 }"
          :title="`${mapCode(piece.map)} ${mapName(piece.map)}`" :style="pieceStyle(piece)" @click="index && jump(piece.map.id)"
        >
          <canvas :ref="element => draw(element, piece.map)"></canvas>
          <span>{{ mapCode(piece.map) }}</span>
        </button>
      </div>
    </div>
    <p v-if="!entry.connections.length">此地图没有连接。新增后选择方向、偏移和目标地图。</p>
    <div v-for="(row, index) in entry.connections" :key="index" class="studio-line connection-row">
      <select :value="row.direction" aria-label="连接方向" :disabled="busy" @change="update(index, { direction: numberValue($event) })">
        <option v-for="id in 6" :key="id" :value="id">{{ directions[id] }}</option>
      </select>
      <label>偏移 <input type="number" :value="row.displacement" :disabled="busy" @change="update(index, { displacement: numberValue($event) })" /></label>
      <select :value="row.target" aria-label="连接目标地图" :disabled="busy" @change="update(index, { target: numberValue($event) })">
        <option v-for="map in maps" :key="map.id" :value="map.id">{{ mapCode(map) }} {{ mapName(map) }}</option>
      </select>
      <button class="editor-action" @click="jump(row.target)">跳转</button>
      <button class="editor-action" :disabled="busy" @click="remove(index)">删除</button>
      <span>{{ reverse(row) }}</span>
    </div>
    <div class="studio-line">
      <strong>指向此地图 · {{ incoming.length }}</strong>
      <button v-for="map in incoming" :key="map.id" class="editor-action" @click="jump(map.id)">{{ mapCode(map) }} {{ mapName(map) }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import { directions, opposite, type Connection } from "@/core/map/connections"
import type { MapChange } from "@/core/map/changes"
import type { MapEntry } from "@/core/map/map-repository"
import { renderMap } from "@/core/map/map-renderer"
import type { ProjectSession } from "@/core/project/session"
import type { WildLocation } from "@/types/wild-location"
import { mapCode, mapName } from "@/utils/map-name"

const props = defineProps<{ session: ProjectSession; entry: MapEntry; busy: boolean }>()
const emit = defineEmits<{ edit: [change: MapChange]; locate: [target: WildLocation] }>()
const grid = ref(false)
const maps = computed(() => Array.from(props.session.maps.byId.values()))
const incoming = computed(() => maps.value.filter(map => map.connections.some(row => row.target === props.entry.id)))
const modified = computed(() => props.session.changes.has(`map:${props.entry.id}:connections`))
const pieces = computed(() => {
  const current = props.entry
  const rows = [{ map: current, left: 0, top: 0 }]
  for (const { direction, target, displacement } of current.connections) {
    const map = props.session.maps.byId.get(target)
    if (!map || direction > 4) continue
    const left = direction === 4 ? current.width : direction === 3 ? -map.width : displacement
    const top = direction === 1 ? current.height : direction === 2 ? -map.height : displacement
    rows.push({ map, left, top })
  }
  return rows
})
const bounds = computed(() => {
  const left = Math.min(...pieces.value.map(piece => piece.left))
  const top = Math.min(...pieces.value.map(piece => piece.top))
  const width = Math.max(...pieces.value.map(piece => piece.left + piece.map.width)) - left
  const height = Math.max(...pieces.value.map(piece => piece.top + piece.map.height)) - top
  return { left, top, width, height }
})

function pieceStyle(piece: typeof pieces.value[number]) {
  const { width, height, left, top } = bounds.value
  return {
    left: `${100 * (piece.left - left) / width}%`, top: `${100 * (piece.top - top) / height}%`,
    width: `${100 * piece.map.width / width}%`, height: `${100 * piece.map.height / height}%`,
  }
}
function draw(element: unknown, map: MapEntry) {
  if (!(element instanceof HTMLCanvasElement)) return
  const result = renderMap(map)
  element.width = result.width
  element.height = result.height
  element.getContext("2d")?.putImageData(new ImageData(result.pixels, result.width, result.height), 0, 0)
}
function reverse(row: Connection) {
  const back = props.session.maps.byId.get(row.target)?.connections.filter(item => item.target === props.entry.id) ?? []
  return back.some(item => item.direction === opposite[row.direction] && item.displacement === -row.displacement) ? "双向匹配" : back.length ? "反向方向或偏移不匹配" : "单向连接"
}
function jump(id: number) {
  emit("locate", { module: "map", id, connections: true })
}
function numberValue(event: Event) {
  const element = event.target as HTMLInputElement | HTMLSelectElement
  return element instanceof HTMLInputElement ? element.valueAsNumber : Number(element.value)
}
function commit(value: Connection[]) {
  emit("edit", { id: props.entry.id, field: "connections", value })
}
function add() {
  const target = maps.value.find(map => map.id !== props.entry.id)
  if (target) commit([...props.entry.connections, { direction: 4, displacement: 0, target: target.id }])
}
function update(index: number, patch: Partial<Connection>) {
  commit(props.entry.connections.map((row, slot) => index === slot ? { ...row, ...patch } : row))
}
function remove(index: number) {
  if (window.confirm("删除此连接？不会自动修改目标地图的反向连接。")) commit(props.entry.connections.filter((_, slot) => slot !== index))
}
function reset() {
  if (window.confirm("还原当前地图的全部连接？")) commit(props.session.baseMaps.byId.get(props.entry.id)!.connections)
}
</script>

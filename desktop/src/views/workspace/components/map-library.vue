<template>
  <div v-show="visible" class="map-library" :class="{ 'inspector-exclusive': visible }" aria-label="图块库">
    <div v-if="stamp" class="map-brush map-pattern">
      <PixelImage :pixels="preview.pixels" :size="preview.width" :height="preview.height" :aria-label="dimensions + ' 画笔预览'" />
      <div>
        {{ stamp.attributes ? '地图选区' : '图块库选区' }}
        <strong>{{ dimensions }} · {{ stamp.cells.length }} 格</strong>
      </div>
      <button
        class="icon-button" title="切回单格画笔" aria-label="切回单格画笔"
        :disabled="busy" @click="emit('choose', selected)"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <div v-else class="map-brush">
      <PixelImage :pixels="preview.pixels" :size="cellSize" :aria-label="'画笔 #' + shown" />
      <div>{{ hover === null ? '当前画笔' : '图块预览' }}<strong>#{{ shown }}</strong></div>
      <button class="icon-button" title="收藏当前画笔" aria-label="收藏当前画笔" :aria-pressed="favorites.includes(selected)" @click="toggleFavorite(selected)"><AppIcon name="star" /></button>
    </div>
    <div class="library-filters">
      <input v-model.trim="query" type="search" aria-label="图块编号" placeholder="图块 #" @keydown.enter="chooseFirst" />
      <select v-model="scope" aria-label="图块范围">
        <option value="all">全部</option><option value="used">已使用</option><option value="recent">最近</option><option value="favorites">收藏</option>
      </select>
    </div>
    <small class="library-tip">Shift + 单击选择矩形 · 右键收藏</small>
    <div ref="list" class="map-library-list" @scroll="rememberScroll">
      <p v-if="!sheet" class="connection-empty">没有匹配的图块</p>
      <div v-else class="map-library-sheet" :style="{ '--columns': columns }" @mouseleave="hover = null">
        <PixelImage :pixels="sheet.pixels" :size="sheet.width" :height="sheet.height" aria-hidden="true" />
        <button
          v-for="(id, index) in cells" :key="id" type="button" :disabled="busy"
          :aria-label="`选择图块 #${id}`" :aria-pressed="selection.has(id)"
          :tabindex="id === focusId ? 0 : -1"
          :class="[{ marked: favorites.includes(id) }, edges(cells, index)]" :title="'图块 #' + id"
          @mouseenter="hover = id" @contextmenu.prevent="toggleFavorite(id)" @keydown="navigate($event, index)"
          @click="choose(cells, index, $event.shiftKey)"
        ></button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { useMapHistory } from "@/composables/use-map-history"
import { rectangle, type Stamp } from "@/core/map/brush"
import { cellSize, renderMap } from "@/core/map/map-renderer"
import type { MapEntry } from "@/core/map/map-repository"
import { mapProfile } from "@/core/profiles/run-bun-map"

const props = defineProps<{ entry: MapEntry; selected: number; stamp?: Stamp; busy: boolean; visible: boolean }>()
const emit = defineEmits<{ choose: [id: number]; stamp: [stamp: Stamp] }>()
const scrollTop = defineModel<number>("scrollTop", { required: true })
const list = ref<HTMLElement>()
const columns = 8
const query = ref("")
const scope = ref("all")
const { favorites, recent, toggleFavorite, remember } = useMapHistory(() => "blocks:" + props.entry.primary.offset + ":" + props.entry.secondary.offset)
const used = computed(() => new Set(Array.from(props.entry.cells, raw => raw & 1023)))
const hover = ref<number | null>(null)
const assets = computed(() => ({ primary: props.entry.primary, secondary: props.entry.secondary }))
const shown = computed(() => hover.value ?? props.selected)
const image = (cells: Uint16Array, width: number) => renderMap({ ...assets.value, width, height: Math.ceil(cells.length / width), cells })
const allIds = computed(() => new Set([assets.value.primary, assets.value.secondary].flatMap((asset, index) => {
  const start = index * mapProfile.blocksPerSet
  return Array.from({ length: asset.blocks.length / 8 }, (_, position) => start + position)
})))
const cells = computed(() => {
  const valid = allIds.value
  const ids = scope.value === "recent" ? recent.value : scope.value === "favorites" ? favorites.value : Array.from(valid)
  const text = query.value.replace(/^#/, "")
  return Uint16Array.from(ids.filter(id => valid.has(id) && (!text || String(id) === text) && (scope.value !== "used" || used.value.has(id))))
})
const sheet = computed(() => cells.value.length ? image(cells.value, columns) : null)
const dimensions = computed(() => props.stamp ? props.stamp.width + " × " + props.stamp.cells.length / props.stamp.width : "")
const preview = computed(() => props.stamp ? image(props.stamp.cells, props.stamp.width) : image(Uint16Array.of(shown.value), 1))
const selection = computed(() => props.stamp ? new Set(Array.from(props.stamp.cells, cell => cell & 1023)) : new Set([props.selected]))
const focusId = computed(() => {
  const id = props.stamp ? props.stamp.cells[0]! & 1023 : props.selected
  return cells.value.includes(id) ? id : cells.value[0]
})

function edges(cells: Uint16Array, index: number) {
  if (!props.stamp || !selection.value.has(cells[index]!)) return
  const includes = (position: number) => selection.value.has(cells[position]!)
  return {
    selecting: true,
    "edge-top": !includes(index - columns),
    "edge-bottom": !includes(index + columns),
    "edge-left": index % columns === 0 || !includes(index - 1),
    "edge-right": index % columns === columns - 1 || !includes(index + 1),
  }
}
function chooseFirst() {
  const id = cells.value[0]
  if (id !== undefined && !props.busy) emit("choose", id)
}
function choose(cells: Uint16Array, index: number, extend: boolean) {
  const anchor = extend ? cells.indexOf(props.selected) : -1
  if (anchor < 0 || anchor === index) {
    emit("choose", cells[index]!)
    return
  }
  const box = rectangle(columns, anchor, index)
  if (box.indices.some(position => position >= cells.length)) return
  emit("stamp", { width: box.width, cells: Uint16Array.from(box.indices, position => cells[position]!), attributes: false })
}
watch([scope, query], () => {
  hover.value = null
})

function rememberScroll() {
  if (list.value?.clientHeight) scrollTop.value = list.value.scrollTop
}

function restoreScroll() {
  if (props.visible) list.value?.scrollTo(0, scrollTop.value)
}

onMounted(restoreScroll)
watch(() => props.visible, restoreScroll, { flush: "post" })
watch(() => props.selected, id => {
  remember(id)
  if (!cells.value.includes(id)) {
    scope.value = "all"
    query.value = ""
  }
})
watch(() => props.selected, () => {
  list.value?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" })
}, { flush: "post" })

function navigate(event: KeyboardEvent, index: number) {
  const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }
  const offset = offsets[event.key]
  if (!offset) return
  event.preventDefault()
  const position = index + offset
  if (cells.value[position] === undefined) return
  choose(cells.value, position, event.shiftKey)
  const group = (event.currentTarget as HTMLElement).parentElement
  group?.querySelectorAll("button")[position]?.focus()
}
</script>

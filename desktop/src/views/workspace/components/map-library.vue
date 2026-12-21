<template>
  <div v-show="visible" class="map-library" :class="{ 'inspector-exclusive': visible }" aria-label="图块库">
    <div class="map-brush">
      <PixelImage :pixels="preview" :size="cellSize" :aria-label="`画笔 #${selected}`" />
      <div>当前画笔 <strong>#{{ selected }}</strong></div>
      <span v-if="hover !== null">悬停 #{{ hover }}</span>
    </div>
    <div ref="list" class="map-library-list" @scroll="rememberScroll">
      <section v-for="sheet in sheets" :key="sheet.start" v-memo="[sheet, selected, busy, collapsed]">
        <button
          class="tree-heading" type="button" :aria-expanded="!collapsed.includes(sheet.start)"
          @click="toggle(sheet.start)"
        >
          <AppIcon :name="collapsed.includes(sheet.start) ? 'chevron-right' : 'chevron-down'" />
          {{ sheet.name }} <small>#{{ sheet.start }} – #{{ sheet.end }}</small>
        </button>
        <div
          v-show="!collapsed.includes(sheet.start)" class="map-library-sheet"
          :style="{ '--columns': columns }" @mouseleave="hover = null"
        >
          <PixelImage :pixels="sheet.pixels" :size="sheet.width" :height="sheet.height" aria-hidden="true" />
          <button
            v-for="id in sheet.cells" :key="id" type="button" :disabled="busy"
            :aria-label="`选择图块 #${id}`" :aria-pressed="id === selected"
            :tabindex="id === (selected >= sheet.start && selected <= sheet.end ? selected : sheet.start) ? 0 : -1"
            @mouseenter="hover = id" @click="$emit('choose', id)" @keydown="navigate($event, id, sheet)"
          ></button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { cellSize, renderMap } from "@/core/map/map-renderer"
import type { MapEntry } from "@/core/map/map-repository"
import { mapProfile } from "@/core/profiles/run-bun-map"

const props = defineProps<{ entry: MapEntry; selected: number; busy: boolean; visible: boolean }>()
const emit = defineEmits<{ choose: [id: number] }>()
const scrollTop = defineModel<number>("scrollTop", { required: true })
const collapsed = defineModel<number[]>("collapsed", { required: true })
const list = ref<HTMLElement>()
const columns = 8
const hover = ref<number | null>(null)
const assets = computed(() => ({ primary: props.entry.primary, secondary: props.entry.secondary }))
const preview = computed(() => renderMap({ ...assets.value, width: 1, height: 1, cells: Uint16Array.of(props.selected) }).pixels)
const sheets = computed(() => [assets.value.primary, assets.value.secondary].map((asset, index) => {
  const start = index * mapProfile.blocksPerSet
  const count = asset.blocks.length / 8
  const cells = Uint16Array.from({ length: count }, (_, position) => start + position)
  const image = renderMap({ ...assets.value, cells, width: columns, height: Math.ceil(count / columns) })
  return { name: index ? "副图块集" : "主图块集", start, end: start + count - 1, cells, ...image }
}))

function toggle(start: number) {
  hover.value = null
  collapsed.value = collapsed.value.includes(start) ? collapsed.value.filter(id => id !== start) : [...collapsed.value, start]
}

function rememberScroll() {
  if (list.value?.clientHeight) scrollTop.value = list.value.scrollTop
}

function restoreScroll() {
  if (props.visible) list.value?.scrollTo(0, scrollTop.value)
}

onMounted(restoreScroll)
watch(() => props.visible, restoreScroll, { flush: "post" })
watch(() => props.selected, id => {
  const start = id < mapProfile.blocksPerSet ? 0 : mapProfile.blocksPerSet
  if (collapsed.value.includes(start)) toggle(start)
})
watch(() => props.selected, () => {
  list.value?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" })
}, { flush: "post" })

function navigate(event: KeyboardEvent, id: number, sheet: typeof sheets.value[number]) {
  const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }
  const offset = offsets[event.key]
  if (!offset) return
  event.preventDefault()
  const next = id + offset
  if (next < sheet.start || next > sheet.end) return
  emit("choose", next)
  const group = (event.currentTarget as HTMLElement).parentElement
  group?.querySelectorAll("button")[next - sheet.start]?.focus()
}
</script>

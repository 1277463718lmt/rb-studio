<template>
  <section class="type-chart" aria-label="属性克制表">
    <header class="type-chart-tools">
      <div class="type-chart-current">
        <strong class="type-chart-pair">
          <span class="type-label"><TypeIcon :type-id="selected.row" />{{ selected.attack }}</span>
          <span class="type-chart-arrow" aria-hidden="true">→</span>
          <span class="type-label"><TypeIcon :type-id="selected.column" />{{ selected.defense }}</span>
        </strong>
        <span class="type-chart-base" :class="{ changed: current !== original }">
          底版 ×{{ original }}
        </span>
      </div>
      <div class="type-chart-controls">
        <div class="type-chart-options" role="group" aria-label="设置当前倍率">
          <button
            v-for="value in multipliers"
            :key="value"
            type="button"
            :value="value"
            :aria-pressed="current === value"
            :title="`设为 ×${value}（快捷键 ${shortcutFor(value)}）`"
            :disabled="busy"
            @click="setValue(selectedId, value)"
          >
            ×{{ value }}
          </button>
        </div>
        <button
          class="type-chart-reset"
          type="button"
          title="还原此格为底版值（快捷键 Backspace / R）"
          :disabled="busy || current === original"
          @click="setValue(selectedId, original)"
        >
          还原此格
        </button>
      </div>
      <div class="type-chart-status">
        <button
          v-if="modifiedIds.length"
          class="type-chart-filter"
          type="button"
          :aria-pressed="highlightModified"
          @click="highlightModified = !highlightModified"
        >
          仅看已改
        </button>
        <button
          v-if="modifiedIds.length"
          class="type-chart-modified-count"
          type="button"
          title="点击依次定位到已修改的格子"
          @click="jumpModified"
        >
          <span class="type-chart-dirty-dot" aria-hidden="true"></span>
          已改 {{ modifiedIds.length }} 格
        </button>
      </div>
    </header>

    <div class="type-chart-scroll" @mouseleave="hovered = null">
      <table ref="table" :class="{ 'is-filtered': highlightModified && modifiedIds.length > 0 }" aria-label="行是攻击属性，列是防守属性">
        <thead>
          <tr>
            <th>攻↓ 防→</th>
            <th v-for="(name, column) in typeNames" :key="name" scope="col" :class="{ active: highlighted.column === column }">
              <span class="type-label"><TypeIcon :type-id="column" />{{ name }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="({ attack, cells }, row) in typeRows" :key="attack">
            <th scope="row" :class="{ active: highlighted.row === row }">
              <span class="type-label"><TypeIcon :type-id="row" />{{ attack }}</span>
            </th>
            <td v-for="cell in cells" :key="cell.id">
              <button
                type="button"
                :class="{
                  modified: session.typeChart[cell.id - 1] !== values[cell.id - 1],
                  cross: highlighted.row === cell.row || highlighted.column === cell.column,
                }"
                :value="values[cell.id - 1]"
                :aria-current="selectedId === cell.id"
                :aria-label="`${cell.attack} 攻击 ${cell.defense}，倍率 ${values[cell.id - 1]}`"
                :title="`${cell.label} ×${values[cell.id - 1]}（底版 ×${session.typeChart[cell.id - 1]}）`"
                :tabindex="selectedId === cell.id ? 0 : -1"
                :disabled="busy"
                @mouseenter="hovered = cell"
                @keydown="navigate($event, cell)"
                @click="cycle(cell.id, 1)"
                @contextmenu.prevent="cycle(cell.id, -1)"
              >
                {{ values[cell.id - 1] }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <footer class="type-chart-legend">
      <span class="type-chart-legend-item"><span class="type-chart-swatch" aria-hidden="true"></span>已修改</span>
      <div class="type-chart-legend-group">
        <span class="type-chart-tip">左键提高 · 右键降低 · 方向键移动</span>
        <span class="type-chart-sep" aria-hidden="true"></span>
        <div ref="helpWrap" class="type-chart-help">
          <button
            type="button"
            class="type-chart-help-btn"
            :aria-expanded="helpOpen"
            aria-haspopup="dialog"
            @click="helpOpen = !helpOpen"
          >
            <AppIcon name="info" class="app-icon-small" />
            <span>快捷键</span>
          </button>
          <div v-if="helpOpen" class="type-chart-popover" role="dialog" aria-label="属性克制表快捷键">
            <div class="type-chart-popover-row">
              <span>移动定位</span>
              <span class="type-chart-keys"><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd></span>
            </div>
            <div class="type-chart-popover-row">
              <span>设为 <strong class="is-immune">×0</strong> 无效</span>
              <span class="type-chart-keys"><kbd>0</kbd></span>
            </div>
            <div class="type-chart-popover-row">
              <span>设为 <strong class="is-reduced">×0.5</strong> 减半</span>
              <span class="type-chart-keys"><kbd>5</kbd><kbd>.</kbd></span>
            </div>
            <div class="type-chart-popover-row">
              <span>设为 <strong>×1</strong> 普通</span>
              <span class="type-chart-keys"><kbd>1</kbd></span>
            </div>
            <div class="type-chart-popover-row">
              <span>设为 <strong class="is-super">×2</strong> 绝佳</span>
              <span class="type-chart-keys"><kbd>2</kbd></span>
            </div>
            <div class="type-chart-popover-row">
              <span>还原当前格</span>
              <span class="type-chart-keys"><kbd>Backspace</kbd><kbd>R</kbd></span>
            </div>
            <div class="type-chart-popover-row">
              <span>鼠标调档</span>
              <span>左键提高 / 右键降低</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"
import AppIcon from "@/components/app-icon/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { multipliers, typeCells, typeNames, typeRows, type Multiplier, type TypeChange } from "@/core/pokemon/type-chart"
import type { ProjectSession } from "@/core/project/session"

defineOptions({ name: "TypeChartEditor" })

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: TypeChange]; select: [id: number] }>()
type Cell = typeof typeCells[number]
const table = ref<HTMLTableElement | null>(null)
const helpWrap = ref<HTMLElement | null>(null)
const hovered = shallowRef<Cell | null>(null)
const highlightModified = ref(false)
const helpOpen = ref(false)
const selected = computed(() => typeCells[props.selectedId - 1]!)
const highlighted = computed(() => hovered.value ?? selected.value)
const values = computed(() => typeCells.map(cell => props.session.multiplier(cell.id)))
const original = computed(() => props.session.typeChart[props.selectedId - 1]!)
const current = computed(() => values.value[props.selectedId - 1]!)
const modifiedIds = computed(() =>
  typeCells.filter(cell => props.session.typeChart[cell.id - 1] !== values.value[cell.id - 1]).map(cell => cell.id)
)

watch(modifiedIds, list => {
  if (!list.length) highlightModified.value = false
})

function shortcutFor(value: Multiplier): string {
  return value === 0.5 ? "5" : String(value)
}

function activeButton() {
  return table.value?.querySelector<HTMLButtonElement>('button[aria-current="true"]')
}

function reveal(): void {
  activeButton()?.scrollIntoView({ block: "nearest", inline: "nearest" })
}

function onPointerDown(event: PointerEvent): void {
  if (!helpOpen.value) return
  if (helpWrap.value && !helpWrap.value.contains(event.target as Node)) helpOpen.value = false
}

function onWindowKeydown(event: KeyboardEvent): void {
  if (helpOpen.value && event.key === "Escape") helpOpen.value = false
}

onMounted(() => {
  reveal()
  window.addEventListener("pointerdown", onPointerDown)
  window.addEventListener("keydown", onWindowKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", onPointerDown)
  window.removeEventListener("keydown", onWindowKeydown)
})

watch(() => props.selectedId, reveal, { flush: "post" })

const quickMultipliers: Record<string, Multiplier> = {
  "0": 0,
  "5": 0.5,
  ".": 0.5,
  "1": 1,
  "2": 2,
}

async function jumpModified(): Promise<void> {
  const list = modifiedIds.value
  if (!list.length) return
  const index = list.indexOf(props.selectedId)
  const nextId = list[(index + 1) % list.length]!
  emit("select", nextId)
  await nextTick()
  activeButton()?.focus()
}

async function navigate(event: KeyboardEvent, cell: Cell): Promise<void> {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (Object.hasOwn(quickMultipliers, event.key)) {
    event.preventDefault()
    setValue(cell.id, quickMultipliers[event.key]!)
    return
  }
  if (event.key === "Backspace" || event.key === "Delete" || event.key.toLowerCase() === "r") {
    event.preventDefault()
    setValue(cell.id, props.session.typeChart[cell.id - 1]!)
    return
  }
  const { row, column } = cell
  const directions: Record<string, Cell | undefined> = {
    ArrowLeft: typeRows[row]?.cells[column - 1], ArrowRight: typeRows[row]?.cells[column + 1],
    ArrowUp: typeRows[row - 1]?.cells[column], ArrowDown: typeRows[row + 1]?.cells[column],
  }
  if (!Object.hasOwn(directions, event.key)) return
  event.preventDefault()
  const target = directions[event.key]
  if (!target) return
  hovered.value = null
  emit("select", target.id)
  await nextTick()
  activeButton()?.focus()
}

function setValue(id: number, value: Multiplier): void {
  if (props.busy) return
  emit("select", id)
  emit("edit", { id, field: "multiplier", value })
}

function cycle(id: number, direction: 1 | -1): void {
  const index = multipliers.indexOf(props.session.multiplier(id))
  setValue(id, multipliers[(index + direction + multipliers.length) % multipliers.length]!)
}
</script>

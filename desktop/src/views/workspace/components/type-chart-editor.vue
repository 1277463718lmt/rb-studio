<template>
  <section class="type-chart" aria-label="属性克制表">
    <header class="type-chart-tools">
      <strong>
        <TypeIcon :type-id="selected.row" />{{ selected.attack }} 攻击 {{ selected.defense }}<TypeIcon :type-id="selected.column" />
      </strong>
      <span>底版 ×{{ original }}</span>
      <div class="type-chart-options" role="group" aria-label="设置当前倍率">
        <button
          v-for="value in multipliers"
          :key="value"
          type="button"
          :value="value"
          :aria-pressed="current === value"
          :disabled="busy"
          @click="setValue(selectedId, value)"
        >
          ×{{ value }}
        </button>
      </div>
      <button class="type-chart-reset" type="button" :disabled="busy || current === original" @click="setValue(selectedId, original)">
        还原此格
      </button>
    </header>
    <div class="type-chart-scroll" @mouseleave="hovered = null">
      <table ref="table" aria-label="行是攻击属性，列是防守属性">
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
                :class="{ modified: session.typeChart[cell.id - 1] !== values[cell.id - 1] }"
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
    <footer>左键提高 · 右键降低 · 方向键定位 · 角标表示已修改</footer>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, watch } from "vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { multipliers, typeCells, typeNames, typeRows, type Multiplier, type TypeChange } from "@/core/pokemon/type-chart"
import type { ProjectSession } from "@/core/project/session"

defineOptions({ name: "TypeChartEditor" })

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: TypeChange]; select: [id: number] }>()
type Cell = typeof typeCells[number]
const table = ref<HTMLTableElement | null>(null)
const hovered = shallowRef<Cell | null>(null)
const selected = computed(() => typeCells[props.selectedId - 1]!)
const highlighted = computed(() => hovered.value ?? selected.value)
const values = computed(() => typeCells.map(cell => props.session.multiplier(cell.id)))
const original = computed(() => props.session.typeChart[props.selectedId - 1]!)
const current = computed(() => values.value[props.selectedId - 1]!)

function activeButton() {
  return table.value?.querySelector<HTMLButtonElement>('button[aria-current="true"]')
}

function reveal(): void {
  activeButton()?.scrollIntoView({ block: "nearest", inline: "nearest" })
}

onMounted(reveal)
watch(() => props.selectedId, reveal, { flush: "post" })

async function navigate(event: KeyboardEvent, { row, column }: Cell): Promise<void> {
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

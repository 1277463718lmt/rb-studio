<template>
  <section class="world-editor" :aria-label="resource.group">
    <div class="world-toolbar">
      <h2>{{ module === 'shop' ? resource.name : resource.group }}</h2>
      <template v-if="module === 'shop'">
        <small>{{ stock.length }} / {{ shopLimit }} 件商品</small>
        <button v-if="!sameValue(stock, originalStock)" class="editor-action" :disabled="busy" @click="restoreStock">还原商品列表</button>
        <button
          class="world-primary editor-action primary"
          :disabled="busy || stock.length >= shopLimit"
          :title="stock.length >= shopLimit ? `每店最多 ${shopLimit} 件商品` : '选择要添加的道具'"
          @click="openStock(stock.length)"
        >
          新增商品
        </button>
      </template>
      <button v-else-if="module === 'fixed' || module === 'trade'" class="editor-action" :disabled="busy" @click="emit('randomize', module)">
        {{ module === 'fixed' ? '随机全部定点' : '随机全部交换' }}
      </button>
    </div>
    <table v-if="module === 'shop'" class="world-table shop-stock">
      <thead><tr><th>序号</th><th>原商品</th><th>工程商品</th><th>售价</th><th>操作</th></tr></thead>
      <tbody>
        <tr v-for="(item, index) in stock" :key="index" :class="{ changed: item !== originalStock[index] }">
          <td>{{ index + 1 }}</td>
          <td>{{ originalStock[index] ? itemLabel(originalStock[index]!, true) : '—' }}</td>
          <td>
            <button class="world-choice editor-control" :disabled="busy" :aria-label="`替换商品 ${index + 1}`" @click="openStock(index)">
              <PixelImage :pixels="session.itemIcon(item)" :size="itemIconSize" />
              <span>{{ itemLabel(item) }}</span><AppIcon name="chevron-down" />
            </button>
          </td>
          <td>{{ session.itemValue(item, 'price') }}</td>
          <td class="world-actions">
            <button :disabled="busy || index === 0" @click="moveStock(index, -1)">上移</button>
            <button :disabled="busy || index === stock.length - 1" @click="moveStock(index, 1)">下移</button>
            <button :disabled="busy" @click="saveStock(stock.filter((_, slot) => slot !== index))">删除</button>
          </td>
        </tr>
        <tr v-if="!stock.length"><td colspan="5">暂无商品，点击「新增商品」添加。</td></tr>
      </tbody>
    </table>
    <template v-else>
      <table class="world-table encounter-table">
        <thead><tr><th>{{ module === 'trade' ? '地点' : '槽位' }}</th><th>原值</th><th>工程值</th><th></th></tr></thead>
        <tbody v-for="row in rows" :key="row.id" :ref="element => trackRow(row.id, element)" :class="{ 'world-selected': row.id === selectedId }">
          <tr v-for="field in row.fields" :key="field" :class="{ changed: current(row.id, field) !== original(row.id, field) }">
            <th scope="row">
              {{ row.label }}
              <small v-if="module === 'trade'">{{ worldLabels[field] }}</small>
              <small v-if="field === 'roamingSpecies' && restrictedRoamer(row.id)">偶数编号 ≤ 510</small>
            </th>
            <td>{{ display(field, original(row.id, field)) }}</td>
            <td>
              <select
                v-if="field === 'roamingRate'"
                aria-label="游走出现概率"
                :value="current(row.id, field)"
                :disabled="busy"
                @change="setRate(row.id, $event)"
              >
                <option v-for="[mask, label] in roamingRates" :key="mask" :value="mask">{{ label }}</option>
              </select>
              <button
                v-else
                class="world-choice editor-control"
                :aria-label="`${row.label} ${worldLabels[field]}`"
                :disabled="busy"
                @click="openSpecies(row.id, field)"
              >
                <span>{{ display(field, current(row.id, field)) }}</span><AppIcon name="chevron-down" />
              </button>
            </td>
            <td>
              <button
                v-if="current(row.id, field) !== original(row.id, field)"
                :disabled="busy"
                @click="update(row.id, field, original(row.id, field))"
              >
                还原
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </template>
    <ResourcePicker
      v-if="visible" v-model="visible" :title="pickerTitle" :options="candidates" :busy="busy"
      :value="target.field === 'stock' ? stock[target.id] : current(target.id, target.field)" skip-zero @choose="choose"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { itemIconSize } from "@/core/item/icon"
import type { ProjectSession } from "@/core/project/session"
import { restrictedRoamer, roamingRates, sameValue, worldLabels, worldResources, type EncounterField, type WorldChange, type WorldModule } from "@/core/world/records"
import { shopLimit } from "@/core/world/shops"
import { translatedItemName } from "@/utils/item-name"
import { pokemonLabel } from "@/utils/pokemon-name"
import { resourceCode } from "@/utils/resource-code"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import ResourcePicker from "./resource-picker.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; module: WorldModule; busy: boolean }>()
const emit = defineEmits<{ edit: [change: WorldChange]; randomize: [module: "fixed" | "trade"]; select: [id: number] }>()
const resource = computed(() => worldResources[props.module][props.selectedId - 1]!)
const rows = computed(() => worldResources[props.module].filter(entry => entry.group === resource.value.group))
const stock = computed(() => props.session.stock(props.selectedId))
const originalStock = computed(() => props.session.world.stocks[props.selectedId - 1]!)
const visible = ref(false)
const { items, species } = usePokemonOptions(props)
const rowElements = new Map<number, HTMLElement>()

function trackRow(id: number, element: unknown): void {
  if (element instanceof HTMLElement) rowElements.set(id, element)
  else rowElements.delete(id)
}
const target = ref<{ id: number; field: EncounterField | "stock" }>({ id: 0, field: "stock" })
const pickerTitle = computed(() => {
  if (target.value.field !== "stock") return `选择${worldLabels[target.value.field]}`
  if (props.module !== "shop") return "选择宝可梦"
  return target.value.id === stock.value.length ? "新增商品" : "替换商品"
})

watch([() => props.session, () => props.selectedId], async () => {
  visible.value = false
  await nextTick()
  rowElements.get(props.selectedId)?.scrollIntoView({ block: "nearest" })
}, { immediate: true })

function itemLabel(id: number, original = false): string {
  const name = props.session.getItem(id).name
  const currentName = props.session.itemText(id, "name")
  return (original || currentName === name ? translatedItemName(name) : currentName) || `道具 ${resourceCode(id)}`
}

const candidates = computed(() => {
  if (props.module === "shop") return items.value
  const limited = target.value.field === "roamingSpecies" && restrictedRoamer(target.value.id)
  return limited ? species.value.filter(({ id }) => id <= 510 && id % 2 === 0) : species.value
})

function openStock(index: number): void {
  target.value = { id: index, field: "stock" }
  visible.value = true
}

function openSpecies(id: number, field: EncounterField): void {
  target.value = { id, field }
  visible.value = true
}

function choose(value: number): void {
  const { id, field } = target.value
  if (field === "stock") {
    const next = [...stock.value]
    next[id] = value
    saveStock(next)
  } else update(id, field, value)
}

function saveStock(value: readonly number[]): void {
  emit("edit", { id: props.selectedId, field: "stock", value })
}

function restoreStock(): void {
  if (window.confirm("还原本店全部商品及排列顺序？可按 Ctrl+Z 撤销。")) saveStock(originalStock.value)
}

function moveStock(index: number, direction: number): void {
  const next = [...stock.value]
  next.splice(index + direction, 0, next.splice(index, 1)[0]!)
  saveStock(next)
}

function original(id: number, field: EncounterField): number {
  return props.session.world.encounters[`${field}:${id}`]!
}

function current(id: number, field: EncounterField): number {
  return props.session.encounter(id, field)
}

function display(field: EncounterField, value: number): string {
  if (field === "roamingRate") return roamingRates.get(value)!
  return `${resourceCode(value)} · ${pokemonLabel(props.session, value)}`
}

function update(id: number, field: EncounterField, value: number): void {
  emit("select", id)
  emit("edit", { id, field, value })
}

function setRate(id: number, event: Event): void {
  if (event.target instanceof HTMLSelectElement) update(id, "roamingRate", Number(event.target.value))
}
</script>

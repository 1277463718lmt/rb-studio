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
    <ElDialog v-model="visible" :title="pickerTitle" width="440px" destroy-on-close @opened="search?.focus()">
      <div class="world-picker">
        <input
          ref="search"
          v-model="query"
          type="search"
          placeholder="搜索编号、中文或英文名称"
          aria-label="搜索候选项"
          @keydown.enter="chooseFirst"
        />
        <div class="world-options">
          <button v-for="option in options.slice(0, limit)" :key="option.id" :disabled="busy" @click="choose(option.id)">
            <small>{{ String(option.id).padStart(4, '0') }}</small>
            <PixelImage v-if="module === 'shop'" :pixels="session.itemIcon(option.id)" :size="itemIconSize" />
            <span>{{ option.label }}</span>
            <small>{{ option.code }}</small>
          </button>
          <button v-if="options.length > limit" @click="limit += 80">显示更多（共 {{ options.length }} 项）</button>
          <p v-if="!options.length">没有匹配的结果</p>
        </div>
      </div>
    </ElDialog>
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
import { pokemonLabel, translatedPokemonName } from "@/utils/pokemon-name"

const props = defineProps<{ session: ProjectSession; selectedId: number; module: WorldModule; busy: boolean }>()
const emit = defineEmits<{ edit: [change: WorldChange]; randomize: [module: "fixed" | "trade"]; select: [id: number] }>()
const resource = computed(() => worldResources[props.module][props.selectedId - 1]!)
const rows = computed(() => worldResources[props.module].filter(entry => entry.group === resource.value.group))
const stock = computed(() => props.session.stock(props.selectedId))
const originalStock = computed(() => props.session.world.stocks[props.selectedId - 1]!)
const visible = ref(false)
const query = ref("")
const search = ref<HTMLInputElement>()
const limit = ref(80)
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
watch([query, visible], () => { limit.value = 80 })

function itemLabel(id: number, original = false): string {
  const name = props.session.getItem(id).name
  const currentName = props.session.itemText(id, "name")
  return (original || currentName === name ? translatedItemName(name) : currentName) || `道具 #${id}`
}

const candidates = computed(() => {
  if (props.module === "shop") return props.session.items.slice(1).map(({ id, name }) => ({
    id, label: itemLabel(id), code: name, alias: translatedItemName(name),
  }))
  const limited = target.value.field === "roamingSpecies" && restrictedRoamer(target.value.id)
  return props.session.species.filter(({ id }) => !limited || (id <= 510 && id % 2 === 0))
    .map(({ id, name }) => ({ id, label: pokemonLabel(props.session, id), code: name, alias: translatedPokemonName(name, id) }))
})

const normalize = (text: string) => text.toLowerCase().replaceAll("é", "e").replaceAll("’", "'")
const options = computed(() => {
  const text = normalize(query.value.trim())
  return candidates.value.filter(({ id, label, code, alias }) =>
    normalize(`${String(id).padStart(4, "0")} ${label} ${code} ${alias}`).includes(text),
  )
})

function openStock(index: number): void {
  target.value = { id: index, field: "stock" }
  query.value = ""
  visible.value = true
}

function openSpecies(id: number, field: EncounterField): void {
  target.value = { id, field }
  query.value = ""
  visible.value = true
}

function chooseFirst(event: KeyboardEvent): void {
  if (!event.isComposing && options.value[0]) choose(options.value[0].id)
}

function choose(value: number): void {
  const { id, field } = target.value
  if (field === "stock") {
    const next = [...stock.value]
    next[id] = value
    saveStock(next)
  } else update(id, field, value)
  visible.value = false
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
  return `${String(value).padStart(4, "0")} · ${pokemonLabel(props.session, value)}`
}

function update(id: number, field: EncounterField, value: number): void {
  emit("select", id)
  emit("edit", { id, field, value })
}

function setRate(id: number, event: Event): void {
  if (event.target instanceof HTMLSelectElement) update(id, "roamingRate", Number(event.target.value))
}
</script>

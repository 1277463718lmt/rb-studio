<template>
  <section class="world-editor editor-sheet" :aria-label="heading">
    <header class="editor-heading world-toolbar">
      <div>
        <h2>{{ heading }}<small v-if="module === 'shop' || module === 'roaming'">{{ resourceCode(selectedId) }}</small></h2>
        <div class="editor-meta">
          <span>{{ summary }}</span>
          <span v-if="modified" class="world-modified">{{ modified }}</span>
        </div>
      </div>
      <div class="world-toolbar-actions">
        <button type="button" class="editor-action" :aria-pressed="compare" @click="compare = !compare">
          <AppIcon name="compare" />对比原值
        </button>
        <button
          v-if="encounterRandomizationEnabled && (module === 'fixed' || module === 'trade')" type="button"
          class="editor-action" :disabled="busy" @click="emit('randomize', module)"
        >
          {{ module === 'fixed' ? '随机全部定点' : '随机全部交换' }}
        </button>
      </div>
    </header>
    <section v-if="module === 'shop'">
      <div class="editor-group-heading world-section-heading">
        <h3>商品列表</h3>
        <div class="world-toolbar-actions">
          <button v-if="modified" type="button" class="editor-action" :disabled="busy" @click="restoreStock">
            <AppIcon name="undo" />还原商品列表
          </button>
          <button
            type="button" class="world-primary editor-action primary" :disabled="busy || stock.length >= shopLimit"
            :title="stock.length >= shopLimit ? `每店最多 ${shopLimit} 件商品` : '选择要添加的道具'"
            @click="openStock(stock.length)"
          >
            <AppIcon name="add" />新增商品
          </button>
        </div>
      </div>
      <table v-if="stock.length || (compare && originalStock.length)" class="shop-stock">
        <thead><tr><th scope="col">序号</th><th scope="col">商品</th><th scope="col">售价</th><th scope="col">操作</th></tr></thead>
        <tbody>
          <tr v-for="(item, index) in stock" :key="index" :class="{ changed: item !== originalStock[index] }">
            <th scope="row">{{ index + 1 }}</th>
            <td>
              <button
                type="button" class="world-choice editor-control" :disabled="busy" :aria-label="`替换商品 ${index + 1}：${shopLabel(item)}`"
                @click="openStock(index)"
              >
                <PixelImage :pixels="session.itemIcon(item)" :size="itemIconSize" aria-hidden="true" />
                <span>{{ shopLabel(item) }}</span><code>{{ resourceCode(item) }}</code><AppIcon name="chevron-down" />
              </button>
              <small v-if="compare" class="editor-original">{{ baseShopLabel(originalStock[index]) }}</small>
            </td>
            <td>
              <button
                type="button" class="world-price-link"
                :title="`打开「${shopLabel(item)}」修改售价与属性`"
                :aria-label="`编辑道具 ${shopLabel(item)}，当前售价 ${session.itemValue(item, 'price')}`"
                @click="emit('locate', { module: 'item', id: item })"
              >
                {{ session.itemValue(item, 'price') }}
              </button>
            </td>
            <td>
              <div class="world-actions">
                <button
                  type="button" class="icon-button" :disabled="busy || index === 0" aria-label="上移商品"
                  :title="index === 0 ? '已在首位' : '上移商品'" @click="moveStock(index, -1)"
                >
                  <AppIcon class="world-up" name="arrow-left" />
                </button>
                <button
                  type="button" class="icon-button" :disabled="busy || index === stock.length - 1" aria-label="下移商品"
                  :title="index === stock.length - 1 ? '已在末位' : '下移商品'" @click="moveStock(index, 1)"
                >
                  <AppIcon class="world-down" name="arrow-right" />
                </button>
                <button
                  type="button" class="icon-button world-remove" :disabled="busy" title="删除商品" aria-label="删除商品"
                  @click="saveStock(stock.filter((_, slot) => slot !== index))"
                >
                  <AppIcon name="trash" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
        <tbody v-if="compare && originalStock.length > stock.length">
          <tr v-for="(item, index) in originalStock.slice(stock.length)" :key="index" class="world-base-slot">
            <th scope="row">{{ stock.length + index + 1 }}</th>
            <td><small class="editor-original">{{ baseShopLabel(item) }}</small></td>
            <td colspan="2">当前无此槽位</td>
          </tr>
        </tbody>
      </table>
      <p v-if="!stock.length" class="world-empty">暂无商品，点击「新增商品」添加。</p>
    </section>
    <div v-else class="editor-groups">
      <section v-if="rateRow" class="editor-group world-global-card">
        <h3 class="editor-group-heading">全局设置 <small>应用于全部 {{ roamingSlotCount }} 个游走槽位</small></h3>
        <div
          :ref="element => trackRow(rateRow!.id, element)"
          class="world-record world-rate-record"
          :class="{ 'world-selected': selectedId === rateRow.id }"
          @click="selectRow(rateRow.id)"
        >
          <EditorField
            :label="rateRow.label" :value="current(rateRow.id, 'roamingRate')" :original="original(rateRow.id, 'roamingRate')"
            :original-label="roamingRates.get(original(rateRow.id, 'roamingRate'))" :compare="compare" :busy="busy"
            @restore="update(rateRow.id, 'roamingRate', original(rateRow.id, 'roamingRate'))"
          >
            <select aria-label="游走出现概率" :value="current(rateRow.id, 'roamingRate')" :disabled="busy" @change="setRate(rateRow.id, $event)">
              <option v-for="[mask, label] in roamingRates" :key="mask" :value="mask">{{ label }}</option>
            </select>
            <span class="world-rate-hint">{{ ratePercent(current(rateRow.id, 'roamingRate')) }}</span>
          </EditorField>
        </div>
      </section>
      <section v-if="module === 'trade'" class="editor-group world-encounters world-mode-trade">
        <h3 class="editor-group-heading">
          交换列表
          <small>点击中间图标可对调双方宝可梦</small>
        </h3>
        <div class="world-trade-head" aria-hidden="true">
          <span>交换地点</span>
          <span>{{ worldLabels.wanted }}</span>
          <span></span>
          <span>{{ worldLabels.offered }}</span>
        </div>
        <div class="world-trade-list">
          <div
            v-for="row in speciesRows" :key="row.id" :ref="element => trackRow(row.id, element)"
            class="world-record world-trade" :class="{ 'world-selected': row.id === selectedId }"
            @click="selectRow(row.id)"
          >
            <h4 class="world-location">{{ row.label }}</h4>
            <EditorField
              :label="worldLabels.wanted"
              :value="current(row.id, 'wanted')" :original="original(row.id, 'wanted')" :original-label="speciesLabel(original(row.id, 'wanted'))"
              :compare="compare" :busy="busy" @restore="update(row.id, 'wanted', original(row.id, 'wanted'))"
            >
              <div class="world-species-control">
                <button
                  type="button" class="world-choice editor-control" :aria-label="`${row.label} ${worldLabels.wanted}`" :disabled="busy"
                  @click="openSpecies(row.id, 'wanted')"
                >
                  <PixelImage :pixels="session.pokemonIcon(current(row.id, 'wanted'))" :size="pokemonIconSize" aria-hidden="true" />
                  <span>{{ pokemonLabel(session, current(row.id, 'wanted')) }}</span>
                  <code>{{ resourceCode(current(row.id, 'wanted')) }}</code><AppIcon name="chevron-down" />
                </button>
                <button
                  type="button" class="icon-button world-locate-btn" title="在宝可梦编辑器中查看"
                  :aria-label="`查看 ${pokemonLabel(session, current(row.id, 'wanted'))}`"
                  @click.stop="emit('locate', { module: 'pokemon', id: current(row.id, 'wanted') })"
                >
                  <AppIcon name="pokemon" />
                </button>
              </div>
            </EditorField>
            <button
              type="button" class="icon-button world-trade-swap"
              :disabled="busy || current(row.id, 'wanted') === current(row.id, 'offered')"
              title="对调双方宝可梦" :aria-label="`对调 ${row.label} 的交换双方`"
              @click.stop="swapTrade(row.id)"
            >
              <AppIcon name="trade" />
            </button>
            <EditorField
              :label="worldLabels.offered"
              :value="current(row.id, 'offered')" :original="original(row.id, 'offered')" :original-label="speciesLabel(original(row.id, 'offered'))"
              :compare="compare" :busy="busy" @restore="update(row.id, 'offered', original(row.id, 'offered'))"
            >
              <div class="world-species-control">
                <button
                  type="button" class="world-choice editor-control" :aria-label="`${row.label} ${worldLabels.offered}`" :disabled="busy"
                  @click="openSpecies(row.id, 'offered')"
                >
                  <PixelImage :pixels="session.pokemonIcon(current(row.id, 'offered'))" :size="pokemonIconSize" aria-hidden="true" />
                  <span>{{ pokemonLabel(session, current(row.id, 'offered')) }}</span>
                  <code>{{ resourceCode(current(row.id, 'offered')) }}</code><AppIcon name="chevron-down" />
                </button>
                <button
                  type="button" class="icon-button world-locate-btn" title="在宝可梦编辑器中查看"
                  :aria-label="`查看 ${pokemonLabel(session, current(row.id, 'offered'))}`"
                  @click.stop="emit('locate', { module: 'pokemon', id: current(row.id, 'offered') })"
                >
                  <AppIcon name="pokemon" />
                </button>
              </div>
            </EditorField>
          </div>
        </div>
      </section>
      <template v-else>
        <section
          v-for="section in slotSections"
          :key="section.title"
          class="editor-group world-encounters"
          :class="[`world-mode-${module}`, { 'world-slots-single': section.items.length === 1 }]"
        >
          <h3 class="editor-group-heading">
            {{ section.title }}
            <small v-if="section.count">{{ section.count }}</small>
            <small v-if="section.modified" class="world-section-modified">{{ section.modified }} 处已改</small>
          </h3>
          <div class="world-slot-grid">
            <div
              v-for="{ row, label } in section.items"
              :key="row.id"
              :ref="element => trackRow(row.id, element)"
              class="world-record world-slot-card"
              :class="{ 'world-selected': row.id === selectedId }"
              @click="selectRow(row.id)"
            >
              <EditorField
                v-for="field in row.fields" :key="field" :label="label"
                :value="current(row.id, field)" :original="original(row.id, field)" :original-label="speciesLabel(original(row.id, field))"
                :compare="compare" :busy="busy" @restore="update(row.id, field, original(row.id, field))"
              >
                <div class="world-species-control">
                  <button
                    type="button" class="world-choice editor-control" :aria-label="`${row.label} ${worldLabels[field]}`" :disabled="busy"
                    @click="openSpecies(row.id, field)"
                  >
                    <PixelImage :pixels="session.pokemonIcon(current(row.id, field))" :size="pokemonIconSize" aria-hidden="true" />
                    <span>{{ pokemonLabel(session, current(row.id, field)) }}</span>
                    <code>{{ resourceCode(current(row.id, field)) }}</code><AppIcon name="chevron-down" />
                  </button>
                  <button
                    type="button" class="icon-button world-locate-btn" title="在宝可梦编辑器中查看"
                    :aria-label="`查看 ${pokemonLabel(session, current(row.id, field))}`"
                    @click.stop="emit('locate', { module: 'pokemon', id: current(row.id, field) })"
                  >
                    <AppIcon name="pokemon" />
                  </button>
                </div>
              </EditorField>
              <span
                v-if="module === 'roaming' && restrictedRoamer(row.id)"
                class="world-slot-badge"
                title="受底版结构限制，此槽位仅支持编号不超过 510 的偶数物种"
              >
                偶数 ≤510
              </span>
            </div>
          </div>
        </section>
      </template>
    </div>
    <ResourcePicker
      v-if="visible" v-model="visible" :title="pickerTitle" :options="candidates" :busy="busy"
      :value="target.field === 'stock' ? stock[target.id] : current(target.id, target.field)"
      :allow-continuous="addingStock"
      :continuous-disabled="addingStock && stock.length >= shopLimit"
      :status-text="continuousStatus"
      skip-zero @choose="choose"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { encounterRandomizationEnabled } from "@/constants/editor-features"
import { itemIconSize } from "@/core/item/icon"
import { pokemonIconSize } from "@/core/pokemon/artwork"
import type { ProjectSession } from "@/core/project/session"
import { restrictedRoamer, roamingRates, sameValue, worldLabels, worldResources, type EncounterField, type WorldChange, type WorldModule } from "@/core/world/records"
import { shopLimit } from "@/core/world/shops"
import type { WildLocation } from "@/types/wild-location"
import { itemLabel, translatedItemName } from "@/utils/item-name"
import { pokemonLabel, translatedPokemonName } from "@/utils/pokemon-name"
import { resourceCode } from "@/utils/resource-code"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import EditorField from "./editor-field.vue"
import ResourcePicker from "./resource-picker.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; module: WorldModule; busy: boolean }>()
const emit = defineEmits<{ edit: [change: WorldChange]; randomize: [module: "fixed" | "trade"]; select: [id: number]; locate: [target: WildLocation] }>()
const resource = computed(() => worldResources[props.module][props.selectedId - 1]!)
const heading = computed(() => props.module === "shop" || props.module === "roaming" ? resource.value.name : resource.value.group)
const roamingSlotCount = worldResources.roaming.filter(row => row.fields.includes("roamingSpecies")).length
const rows = computed(() => props.module === "roaming"
  ? [resource.value]
  : worldResources[props.module].filter(entry => entry.group === resource.value.group))
const rateRow = computed(() => rows.value.find(row => row.fields.includes("roamingRate")))
const speciesRows = computed(() => rows.value.filter(row => row !== rateRow.value))
const slotSections = computed(() => {
  if (!speciesRows.value.length) return []
  if (props.module === "fixed" && speciesRows.value.length > 1 && speciesRows.value.every(row => /^.+徽章\s+\d+$/.test(row.label))) {
    const groups = new Map<string, Array<{ row: (typeof speciesRows.value)[number]; label: string }>>()
    for (const row of speciesRows.value) {
      const [, badge, index] = row.label.match(/^(.+徽章)\s+(\d+)$/)!
      const list = groups.get(badge!) ?? []
      list.push({ row, label: `槽位 ${index}` })
      groups.set(badge!, list)
    }
    return Array.from(groups, ([title, items]) => ({
      title,
      count: `${items.length} 个槽位`,
      modified: items.filter(({ row }) => row.fields.some(field => current(row.id, field) !== original(row.id, field))).length,
      items,
    }))
  }
  return [{
    title: "宝可梦槽位",
    count: "",
    modified: 0,
    items: speciesRows.value.map(row => ({ row, label: row.label })),
  }]
})
const stock = computed(() => props.session.stock(props.selectedId))
const originalStock = computed(() => props.session.world.stocks[props.selectedId - 1]!)
const compare = ref(false)
const lastAdded = ref("")
const summary = computed(() => {
  if (props.module === "shop") return `${stock.value.length} / ${shopLimit} 件商品`
  if (props.module === "roaming") {
    if (rateRow.value) return `应用于全部 ${roamingSlotCount} 个游走槽位`
    return restrictedRoamer(props.selectedId) ? "受限槽位 · 仅支持编号 ≤ 510 的偶数物种" : "游走宝可梦槽位"
  }
  return `${speciesRows.value.length} ${props.module === "trade" ? "处交换" : "个槽位"}`
})
const modified = computed(() => {
  if (props.module === "shop") return sameValue(stock.value, originalStock.value) ? "" : "商品列表已修改"
  const count = rows.value.filter(row => row.fields.some(field => current(row.id, field) !== original(row.id, field))).length
  if (!count) return ""
  return props.module === "roaming" ? "已修改" : `${count} 条已修改`
})
const visible = ref(false)
const { items, species } = usePokemonOptions(props)
const rowElements = new Map<number, HTMLElement>()

function trackRow(id: number, element: unknown): void {
  if (element instanceof HTMLElement) rowElements.set(id, element)
  else rowElements.delete(id)
}
const target = ref<{ id: number; field: EncounterField | "stock" }>({ id: 0, field: "stock" })
const addingStock = computed(() => props.module === "shop" && target.value.field === "stock" && target.value.id >= stock.value.length)
const continuousStatus = computed(() => {
  if (!addingStock.value) return ""
  if (stock.value.length >= shopLimit) return `已达商店上限（${shopLimit} 件）`
  const base = `当前 ${stock.value.length} / ${shopLimit} 件`
  return lastAdded.value ? `已添加「${lastAdded.value}」 · ${base}` : base
})
const pickerTitle = computed(() => {
  if (target.value.field !== "stock") return `选择${worldLabels[target.value.field]}`
  if (props.module !== "shop") return "选择宝可梦"
  return target.value.id >= stock.value.length ? "新增商品" : "替换商品"
})

watch([() => props.session, () => props.selectedId], async ([session, id], previous) => {
  if (!previous || session !== previous[0] || props.module === "shop" || target.value.id !== id) {
    visible.value = false
    lastAdded.value = ""
  }
  await nextTick()
  rowElements.get(id)?.scrollIntoView({ block: "nearest" })
}, { immediate: true })

function shopLabel(id: number): string {
  return itemLabel(props.session, id) || `道具 ${resourceCode(id)}`
}

function baseShopLabel(id: number | undefined): string {
  if (id === undefined) return "无商品"
  const label = translatedItemName(props.session.getItem(id).name)
  return label ? `${label} ${resourceCode(id)}` : `道具 ${resourceCode(id)}`
}

const candidates = computed(() => {
  if (props.module === "shop") return items.value
  const limited = target.value.field === "roamingSpecies" && restrictedRoamer(target.value.id)
  return limited ? species.value.filter(({ id }) => id <= 510 && id % 2 === 0) : species.value
})

function openStock(index: number): void {
  target.value = { id: index, field: "stock" }
  lastAdded.value = ""
  visible.value = true
}

function selectRow(id: number): void {
  if (id !== props.selectedId) emit("select", id)
}

function openSpecies(id: number, field: EncounterField): void {
  target.value = { id, field }
  selectRow(id)
  visible.value = true
}

function choose(value: number, continuous: boolean): void {
  const { id, field } = target.value
  if (field === "stock") {
    if (continuous) {
      if (stock.value.length >= shopLimit) return
      saveStock([...stock.value, value])
      lastAdded.value = shopLabel(value)
      target.value = { id: stock.value.length, field: "stock" }
      return
    }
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

function speciesLabel(id: number): string {
  return `${translatedPokemonName(props.session.getSpecies(id).name, id)} ${resourceCode(id)}`
}

function update(id: number, field: EncounterField, value: number): void {
  emit("select", id)
  emit("edit", { id, field, value })
}

function setRate(id: number, event: Event): void {
  if (event.target instanceof HTMLSelectElement) update(id, "roamingRate", Number(event.target.value))
}

const rateHints = new Map([[0xf0, "约 6.25%"], [0x70, "约 12.5%"], [0x30, "25%"], [0x10, "50%"], [0, "每次必遇"]])

function ratePercent(mask: number): string {
  return rateHints.get(mask) ?? ""
}

function swapTrade(id: number): void {
  const wanted = current(id, "wanted")
  const offered = current(id, "offered")
  if (props.busy || wanted === offered) return
  emit("select", id)
  emit("edit", { id, field: "wanted", value: offered })
  emit("edit", { id, field: "offered", value: wanted })
}
</script>

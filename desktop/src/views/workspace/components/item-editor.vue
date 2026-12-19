<template>
  <section class="item-editor" aria-label="道具数据">
    <div :key="selectedId" class="item-detail">
      <h2>
        <PixelImage
          v-if="icon"
          class="item-preview"
          :pixels="icon"
          :size="itemIconSize"
          :aria-label="`${name} 图标`"
        />
        {{ name }} <small>{{ resourceCode(item.id) }}</small>
        <small v-if="!icon">图标不可用</small>
      </h2>
      <ItemArtwork
        :id="selectedId"
        :artwork="artwork"
        :busy="busy"
        @update="emit('edit', { id: selectedId, field: 'artwork', value: $event })"
      />
      <table class="item-fields">
        <thead>
          <tr><th>字段</th><th>原值</th><th>工程值</th><th></th></tr>
        </thead>
        <tbody>
          <GameTextRow
            v-for="field in itemTextFields"
            :key="field.key"
            :field="field"
            :original="item[field.key]"
            :value="session.itemText(selectedId, field.key)"
            :busy="busy"
            @update="emit('edit', { id: selectedId, field: field.key, value: $event })"
          />
        </tbody>
        <tbody v-for="group in groups" :key="group.title">
          <tr v-if="group.title" class="item-field-group">
            <th colspan="4" scope="rowgroup">{{ group.title }}</th>
          </tr>
          <tr v-for="field in group.fields" :key="field.key" :class="{ changed: value(field.key) !== original(field.key) }">
            <th scope="row">{{ field.label }}</th>
            <td>{{ formatted(field.key, original(field.key)) }}</td>
            <td>
              <select
                v-if="choices[field.key]"
                :value="value(field.key)"
                :aria-label="field.label"
                :disabled="busy"
                @change="choose(field.key, $event)"
              >
                <option v-for="[code, label] in choices[field.key]" :key="code" :value="code">{{ label }}</option>
              </select>
              <input
                v-else
                type="number"
                min="0"
                :max="field.maximum"
                required
                :aria-label="field.label"
                :value="value(field.key)"
                :disabled="busy"
                @change="commit(field.key, $event)"
                @keydown.enter="blurInput($event)"
                @keydown.esc="resetInput(field.key, $event)"
              />
            </td>
            <td>
              <button
                v-if="value(field.key) !== original(field.key)"
                type="button"
                :disabled="busy"
                @click="update(field.key, original(field.key))"
              >
                还原
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { berryFields } from "@/core/item/berry"
import { itemIconSize } from "@/core/item/icon"
import { itemFields, itemTextFields, originalItemValue, type ItemChange, type ItemField } from "@/core/item/items"
import { ballPocket, itemUseTypes, pockets } from "@/core/item/pocket"
import type { ProjectSession } from "@/core/project/session"
import { translatedItemName } from "@/utils/item-name"
import { resourceCode } from "@/utils/resource-code"
import ItemArtwork from "./item-artwork.vue"
import GameTextRow from "./game-text-row.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: ItemChange] }>()
const item = computed(() => props.session.getItem(props.selectedId))
const baseGroup = { title: "", fields: itemFields }
const groups = computed(() => item.value.berry ? [baseGroup, { title: "树果属性", fields: berryFields }] : [baseGroup])
const name = computed(() => props.session.itemText(props.selectedId, "name"))
const artwork = computed(() => props.session.itemArtwork(props.selectedId))
const icon = computed(() => props.session.itemIcon(props.selectedId))
const baseOptions = computed(() => {
  const functions = new Map([[0, "无"]])
  const balls = new Map<number, string>()
  for (const { original, name } of props.session.items) {
    const { fieldUseFunc, type, pocket } = original
    if (!functions.has(fieldUseFunc)) functions.set(fieldUseFunc, `${address(fieldUseFunc)} · ${name}`)
    if (pocket === ballPocket && !balls.has(type)) balls.set(type, `${type} · ${translatedItemName(name)}`)
  }
  return { functions, balls: new Map([...balls].sort(([left], [right]) => left - right)) }
})
const choices = computed<Partial<Record<ItemField, Map<number, string>>>>(() => {
  const types = new Map(typeOptions(value("pocket")))
  const current = value("type")
  if (!types.has(current)) types.set(current, `${current} · 未定义`)
  return {
    fieldUseFunc: baseOptions.value.functions,
    type: types,
    pocket: new Map(pockets.map(({ id, name }) => [id, `${id} · ${name}`])),
    importance: new Map([[0, "0"], [1, "1"], [2, "2"]]),
    exitsBagOnUse: new Map([[0, "否"], [1, "是"]]),
  }
})

function typeOptions(pocket: number): Map<number, string> {
  return pocket === ballPocket ? baseOptions.value.balls : itemUseTypes
}

function address(pointer: number): string {
  return `0x${pointer.toString(16).toUpperCase().padStart(8, "0")}`
}

function formatted(field: ItemField, original: number): string {
  if (field === "fieldUseFunc") return address(original)
  if (field === "type") return typeOptions(item.value.original.pocket).get(original) ?? `${original} · 未定义`
  return choices.value[field]?.get(original) ?? String(original)
}

function choose(field: ItemField, event: Event): void {
  if (event.target instanceof HTMLSelectElement) update(field, Number(event.target.value))
}

function original(field: ItemField): number {
  return originalItemValue(item.value, field)
}

function value(field: ItemField): number {
  return props.session.itemValue(props.selectedId, field)
}

function update(field: ItemField, nextValue: number): void {
  emit("edit", { id: props.selectedId, field, value: nextValue })
}

function commit(field: ItemField, event: Event): void {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return
  update(field, input.valueAsNumber)
  input.value = String(value(field))
}

function blurInput(event: KeyboardEvent): void {
  if (event.currentTarget instanceof HTMLInputElement) event.currentTarget.blur()
}

function resetInput(field: ItemField, event: KeyboardEvent): void {
  if (event.currentTarget instanceof HTMLInputElement) event.currentTarget.value = String(value(field))
}
</script>

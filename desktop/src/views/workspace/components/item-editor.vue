<template>
  <section class="item-editor" aria-label="道具数据">
    <div :key="selectedId" class="item-detail editor-sheet">
      <EditorHeading :id="selectedId" v-model:compare="compare" :title="itemLabel(session, selectedId)" :name="name">
        <template #preview>
          <PixelImage v-if="icon" class="item-preview" :pixels="icon" :size="itemIconSize" :aria-label="`${name} 图标`" />
          <small v-else>图标不可用</small>
        </template>
        <span>{{ pockets.find(pocket => pocket.id === value('pocket'))?.name }}</span>
      </EditorHeading>
      <div class="item-fields editor-groups">
        <EditorGroup title="基本信息">
          <EditorField
            class="editor-wide" label="图标" :value="artwork" :original="item.artwork" original-label="底版图标与调色板"
            :busy="busy" :compare="compare" @restore="emit('edit', { id: selectedId, field: 'artwork', value: item.artwork })"
          >
            <template #original>
              <PixelImage v-if="item.icon" class="item-original-icon" :pixels="item.icon" :size="itemIconSize" aria-label="底版图标" />
              <span v-else>图标不可用</span>
            </template>
            <ItemArtwork
              :id="selectedId" :artwork="artwork" :busy="busy"
              @update="emit('edit', { id: selectedId, field: 'artwork', value: $event })"
            />
          </EditorField>
          <GameTextRow
            v-for="field in itemTextFields"
            :key="field.key"
            class="editor-wide"
            :field="field"
            :original="item[field.key]"
            :value="session.itemText(selectedId, field.key)"
            :compare="compare"
            :busy="busy"
            @update="emit('edit', { id: selectedId, field: field.key, value: $event })"
          />
        </EditorGroup>
        <EditorGroup v-for="group in groups" :key="group.title" :title="group.title" :advanced="group.advanced">
          <EditorNumberField
            v-for="field in group.fields" :key="field.key" :field="field" :value="value(field.key)"
            :original="original(field.key)" :original-label="formatted(field.key, original(field.key))"
            :options="choices[field.key]" :busy="busy" :compare="compare" :class="{ 'editor-wide': group.advanced }"
            @update="update(field.key, $event)"
          />
        </EditorGroup>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { berryFields } from "@/core/item/berry"
import { itemIconSize } from "@/core/item/icon"
import { itemFields, itemTextFields, originalItemValue, type ItemChange, type ItemField } from "@/core/item/items"
import { ballPocket, itemUseTypes, pockets } from "@/core/item/pocket"
import type { ProjectSession } from "@/core/project/session"
import { itemLabel, translatedItemName } from "@/utils/item-name"
import EditorField from "./editor-field.vue"
import EditorGroup from "./editor-group.vue"
import EditorHeading from "./editor-heading.vue"
import EditorNumberField from "./editor-number-field.vue"
import ItemArtwork from "./item-artwork.vue"
import GameTextRow from "./game-text-row.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: ItemChange] }>()
const item = computed(() => props.session.getItem(props.selectedId))
const compare = ref(false)
const groups = computed(() => [
  { title: "道具属性", fields: rows("price", "flingPower", "pocket", "type", "importance", "exitsBagOnUse") },
  { title: "携带效果", fields: rows("holdEffect", "holdEffectParam") },
  ...(item.value.berry ? [{ title: "树果属性", fields: berryFields, advanced: undefined }] : []),
  { title: "高级参数", advanced: "场外使用函数", fields: rows("fieldUseFunc") },
])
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

function rows(...keys: typeof itemFields[number]["key"][]) {
  return keys.map(key => itemFields.find(field => field.key === key)!)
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
</script>

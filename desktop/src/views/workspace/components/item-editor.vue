<template>
  <section class="item-editor" aria-label="道具数据">
    <div :key="selectedId" class="item-detail editor-sheet">
      <EditorHeading :id="selectedId" :title="itemLabel(session, selectedId)" :name="name">
        <span>{{ pockets.find(pocket => pocket.id === value('pocket'))?.name }}</span>
        <template #tools>
          <RestoreButton v-if="count" :disabled="busy" title="还原当前道具的全部修改" @click="restore" />
        </template>
      </EditorHeading>
      <div class="item-fields editor-groups">
        <div class="item-profile">
          <EditorGroup title="基本信息">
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
          <ItemArtwork
            :item="item" :artwork="artwork" :icon="icon" :compare="compare" :busy="busy"
            @update="emit('edit', { id: selectedId, field: 'artwork', value: $event })"
          />
        </div>
        <EditorGroup v-for="group in groups" :key="group.title" :title="group.title" :advanced="group.advanced">
          <EditorNumberField
            v-for="field in group.fields" :key="field.key" :field="field" :value="value(field.key)"
            :original="original(field.key)" :original-label="formatted(field.key, original(field.key))"
            :meaning-changed="field.key === 'type' && choices.type?.get(value('type')) !== formatted('type', original('type'))"
            :options="choices[field.key]" :busy="busy" :compare="compare" :class="{ 'editor-wide': group.advanced }"
            @update="update(field.key, $event)"
          />
        </EditorGroup>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { berryFields } from "@/core/item/berry"
import { itemFields, itemTextFields, originalItemValue, type ItemField } from "@/core/item/items"
import { ballPocket, itemUseTypes, pockets } from "@/core/item/pocket"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import { itemLabel, translatedItemName } from "@/utils/item-name"
import EditorGroup from "./editor-group.vue"
import EditorHeading from "./editor-heading.vue"
import { useEditorTools } from "../composables/use-editor-tools"
import EditorNumberField from "./editor-number-field.vue"
import ItemArtwork from "./item-artwork.vue"
import GameTextRow from "./game-text-row.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: ProjectEdit] }>()
const item = computed(() => props.session.getItem(props.selectedId))
const { compare, count } = useEditorTools()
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

function restore(): void {
  if (window.confirm(`将「${itemLabel(props.session, props.selectedId)}」的 ${count.value} 处修改全部还原到底版？可按 Ctrl+Z 撤销。`)) {
    emit("edit", { id: props.selectedId, field: "restoreItem" })
  }
}

function update(field: ItemField, nextValue: number): void {
  emit("edit", { id: props.selectedId, field, value: nextValue })
}
</script>

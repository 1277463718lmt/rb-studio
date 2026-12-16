<template>
  <section class="item-editor" aria-label="道具数据">
    <div :key="selectedId" class="item-detail">
      <h2>
        <canvas
          v-if="item.icon"
          ref="preview"
          class="item-preview"
          :width="itemIconSize"
          :height="itemIconSize"
          role="img"
          :aria-label="`${item.name} 图标`"
        ></canvas>
        {{ item.name }} <small>#{{ String(item.id).padStart(3, "0") }}</small>
        <small v-if="!item.icon">图标不可用</small>
      </h2>
      <table class="item-fields">
        <thead>
          <tr><th>字段</th><th>原值</th><th>工程值</th><th></th></tr>
        </thead>
        <tbody>
          <tr v-for="field in itemFields" :key="field.key" :class="{ changed: value(field.key) !== item.original[field.key] }">
            <th scope="row">{{ field.label }}</th>
            <td>{{ item.original[field.key] }}</td>
            <td>
              <input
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
                v-if="value(field.key) !== item.original[field.key]"
                type="button"
                :disabled="busy"
                @click="update(field.key, item.original[field.key])"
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
import { computed, useTemplateRef, watchPostEffect } from "vue"
import { itemIconSize } from "@/core/item/icon"
import { itemFields, type ItemChange, type ItemField } from "@/core/item/items"
import type { ProjectSession } from "@/core/project/session"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: ItemChange] }>()
const item = computed(() => props.session.getItem(props.selectedId))
const preview = useTemplateRef<HTMLCanvasElement>("preview")

watchPostEffect(() => {
  const pixels = item.value.icon
  const context = preview.value?.getContext("2d")
  if (pixels && context) context.putImageData(new ImageData(pixels, itemIconSize, itemIconSize), 0, 0)
})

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

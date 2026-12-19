<template>
  <section class="move-editor" aria-label="技能数据">
    <div :key="selectedId" class="move-detail">
      <h2>
        {{ name }}
        <small v-if="translation !== move.name">{{ translation }}</small>
        <small>{{ resourceCode(selectedId) }}</small>
      </h2>
      <table class="move-fields">
        <thead>
          <tr><th>字段</th><th>原值</th><th>工程值</th><th></th></tr>
        </thead>
        <tbody>
          <GameTextRow
            :field="moveNameField"
            :original="move.name"
            :value="name"
            :busy="busy"
            @update="emit('edit', { id: selectedId, field: 'moveName', value: $event })"
          />
          <tr v-for="field in fields" :key="field.key" :class="{ changed: value(field.key) !== move.original[field.key] }">
            <th scope="row">{{ field.label }}</th>
            <td>
              <span v-if="field.key === 'moveType'" class="type-label">
                <TypeIcon :type-id="move.original.moveType" />{{ field.options?.get(move.original.moveType) ?? move.original.moveType }}
              </span>
              <span v-else-if="field.key === 'split'" class="move-split-label">
                <MoveSplitIcon :split="move.original.split" />
                {{ field.options?.get(move.original.split) ?? move.original.split }}
              </span>
              <template v-else>{{ field.options?.get(move.original[field.key]) ?? move.original[field.key] }}</template>
            </td>
            <td>
              <TypeSelect
                v-if="field.key === 'moveType'" :value="value('moveType')" :label="field.label"
                :busy="busy" show-code @choose="update('moveType', $event)"
              />
              <div v-else-if="field.key === 'split'" class="move-split-select">
                <MoveSplitIcon :split="value('split')" />
                <select :value="value('split')" :aria-label="field.label" :disabled="busy" @change="commit('split', $event)">
                  <option v-for="[code, label] in field.options" :key="code" :value="code">
                    <MoveSplitIcon :split="code" />{{ label }}
                  </option>
                </select>
              </div>
              <select
                v-else-if="field.options"
                :value="value(field.key)"
                :aria-label="field.label"
                :disabled="busy"
                @change="commit(field.key, $event)"
              >
                <option v-for="[code, label] in field.options" :key="code" :value="code">{{ label }}</option>
              </select>
              <input
                v-else
                type="number"
                :min="field.key === 'priority' ? -128 : 0"
                :max="field.maximum"
                required
                :aria-label="field.label"
                :value="value(field.key)"
                :disabled="busy"
                @change="commit(field.key, $event)"
                @keydown.enter="finish(field.key, $event)"
                @keydown.esc="finish(field.key, $event, true)"
              />
              <small v-if="field.key === 'flags'" class="move-flags">0x{{ value(field.key).toString(16).toUpperCase().padStart(8, '0') }}</small>
            </td>
            <td>
              <button
                v-if="value(field.key) !== move.original[field.key]"
                type="button"
                :disabled="busy"
                @click="update(field.key, move.original[field.key])"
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
import effectNames from "@/assets/translations/zh-CN/move-effects.json"
import MoveSplitIcon from "@/components/move-split-icon/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { moveFields, moveNameField, type MoveChange, type MoveField } from "@/core/move/moves"
import type { ProjectSession } from "@/core/project/session"
import { translatedMoveName } from "@/utils/move-name"
import { resourceCode } from "@/utils/resource-code"
import GameTextRow from "./game-text-row.vue"
import TypeSelect from "./type-select.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: MoveChange] }>()
const move = computed(() => props.session.getMove(props.selectedId))
const name = computed(() => props.session.moveName(props.selectedId))
const translation = computed(() => translatedMoveName(move.value.name, props.selectedId))
const effects = new Map(Object.entries(effectNames).map(([code, label]) => [Number(code), label]))
const fields = moveFields.map(field => {
  const choices = field.key === "effect" ? effects : "choices" in field ? field.choices : undefined
  const options = choices && new Map([...choices].map(([code, label]) => [code, `${code} · ${label}`]))
  return { ...field, options }
})

function value(field: MoveField): number {
  return props.session.moveValue(props.selectedId, field)
}

function update(field: MoveField, nextValue: number): void {
  emit("edit", { id: props.selectedId, field, value: nextValue })
}

function commit(field: MoveField, event: Event): void {
  const input = event.currentTarget
  if (input instanceof HTMLSelectElement) update(field, Number(input.value))
  if (input instanceof HTMLInputElement) {
    update(field, input.valueAsNumber)
    input.value = String(value(field))
  }
}

function finish(field: MoveField, event: KeyboardEvent, cancel = false): void {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return
  if (cancel) input.value = String(value(field))
  input.blur()
}
</script>

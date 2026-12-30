<template>
  <button
    class="pokemon-type-choice editor-control" type="button" :disabled="busy"
    aria-label="属性" aria-haspopup="dialog" :aria-expanded="visible" @click="visible = true"
  >
    <span v-for="typeId in value" :key="typeId" class="type-label">
      <TypeIcon :type-id="typeId" />{{ typeNames[typeId] }}
    </span>
    <AppIcon name="chevron-down" />
  </button>
  <ElDialog
    v-model="visible" append-to-body destroy-on-close title="选择宝可梦属性" width="min(400px, 94vw)"
    @open="resetSelection" @opened="focusSelection"
  >
    <div class="pokemon-type-picker">
      <div class="pokemon-type-picker-heading">
        <p id="pokemon-type-picker-hint">选择 1–2 种属性，先选的为第一属性。</p>
        <span role="status">{{ selection.length }} / 2</span>
      </div>
      <div ref="optionsGrid" class="pokemon-type-options" role="group" aria-label="可选属性" aria-describedby="pokemon-type-picker-hint">
        <label
          v-for="option in options" :key="option.id"
          :class="{ selected: selection.includes(option.id), unavailable: isDisabled(option.id) }"
          :title="isDisabled(option.id) && !busy ? '最多选择两种属性，请先取消已选属性' : option.name"
        >
          <input
            type="checkbox" :value="option.id" :aria-label="option.name"
            :checked="selection.includes(option.id)" :disabled="isDisabled(option.id)" @change="toggle(option.id)"
          />
          <TypeIcon :type-id="option.id" />
          <span>{{ option.name }}</span>
          <small v-if="selection.includes(option.id)">{{ selection.indexOf(option.id) === 0 ? "一" : "二" }}</small>
        </label>
      </div>
    </div>
    <template #footer>
      <div class="pokemon-type-picker-actions">
        <button class="editor-action" type="button" @click="visible = false">取消</button>
        <button class="editor-action primary" type="button" :disabled="busy || !selection.length" @click="confirm">确定</button>
      </div>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
import { nextTick, onDeactivated, ref, watch } from "vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { typeNames } from "@/core/pokemon/type-chart"

const props = defineProps<{ value: readonly number[]; busy: boolean }>()
const emit = defineEmits<{ choose: [types: number[]] }>()
const visible = ref(false)
const selection = ref<number[]>([])
const optionsGrid = ref<HTMLDivElement>()
const options = typeNames.map((name, id) => ({ id, name })).filter(option => option.id !== 9)

watch([() => props.value, () => props.busy], () => { visible.value = false })
onDeactivated(() => { visible.value = false })

function resetSelection(): void {
  selection.value = props.value.filter(id => options.some(option => option.id === id))
}

async function focusSelection(): Promise<void> {
  await nextTick()
  const grid = optionsGrid.value
  const input = grid?.querySelector<HTMLInputElement>("input:checked") ?? grid?.querySelector<HTMLInputElement>("input:not(:disabled)")
  input?.focus()
}

function isDisabled(id: number): boolean {
  return props.busy || (selection.value.length >= 2 && !selection.value.includes(id))
}

function toggle(id: number): void {
  if (isDisabled(id)) return
  selection.value = selection.value.includes(id) ? selection.value.filter(value => value !== id) : [...selection.value, id]
}

function confirm(): void {
  if (props.busy || selection.value.length < 1 || selection.value.length > 2) return
  visible.value = false
  emit("choose", [...selection.value])
}
</script>

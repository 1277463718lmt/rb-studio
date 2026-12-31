<template>
  <div class="move-flags-editor">
    <div class="move-flags-toolbar">
      <span><code class="move-flags">{{ formatMoveFlags(value) }}</code> · {{ enabledCount }} / {{ moveFlagDefinitions.length }} 项已启用</span>
      <label>
        标志数值
        <input
          type="number" min="0" :max="moveFlagMaximum" step="1" required
          aria-label="标志位" :value="value" :disabled="busy"
          @change="commitRaw" @keydown.enter="finish($event)" @keydown.esc="finish($event, true)"
        />
      </label>
    </div>
    <div class="move-flags-options" role="group" aria-label="技能标志">
      <label
        v-for="flag in moveFlagDefinitions" :key="flag.bit" :class="{ active: hasMoveFlag(value, flag.bit) }"
        :title="flag.description"
      >
        <input
          type="checkbox" :checked="hasMoveFlag(value, flag.bit)" :disabled="busy"
          :aria-label="flag.label" @change="toggle(flag.bit, ($event.target as HTMLInputElement).checked)"
        />
        <span>
          <strong>{{ flag.label }}</strong>
          <small>{{ flag.description }}</small>
        </span>
        <code>bit {{ flag.bit }}</code>
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick } from "vue"
import {
  formatMoveFlags, hasMoveFlag, moveFlagDefinitions, moveFlagMaximum, setMoveFlag,
} from "@/core/move/move-flags"

const props = defineProps<{ value: number; busy: boolean }>()
const emit = defineEmits<{ update: [value: number] }>()
const enabledCount = computed(() => moveFlagDefinitions.filter(flag => hasMoveFlag(props.value, flag.bit)).length)

function toggle(bit: number, enabled: boolean): void {
  emit("update", setMoveFlag(props.value, bit, enabled))
}

async function commitRaw(event: Event): Promise<void> {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return
  const next = input.valueAsNumber
  if (!Number.isInteger(next) || next < 0 || next > moveFlagMaximum) {
    input.value = String(props.value)
    return
  }
  emit("update", next)
  await nextTick()
  input.value = String(props.value)
}

function finish(event: KeyboardEvent, cancel = false): void {
  const input = event.currentTarget
  if (!(input instanceof HTMLInputElement)) return
  if (cancel) input.value = String(props.value)
  input.blur()
}
</script>

<template>
  <span class="connection-direction" :class="{ 'read-only': inbound }">
    <AppIcon :name="direction > 4 ? 'map-depth' : 'arrow-right'" :style="{ rotate: rotations[direction] }" />
    <span v-if="inbound">{{ directions[direction] }}</span>
    <select v-else v-model.number="direction" aria-label="连接方向" :disabled="busy">
      <option v-for="id in 6" :key="id" :value="id">
        <AppIcon :name="id > 4 ? 'map-depth' : 'arrow-right'" :style="{ rotate: rotations[id] }" />
        {{ directions[id] }}
      </option>
    </select>
  </span>
</template>

<script setup lang="ts">
import { directions } from "@/core/map/connections"

defineProps<{ inbound?: boolean; busy: boolean }>()
const direction = defineModel<number>({ required: true })
const rotations = ["", "90deg", "-90deg", "180deg", "0deg", "0deg", "180deg"]
</script>

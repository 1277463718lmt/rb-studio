<template>
  <div class="map-zoom">
    <AppIcon v-if="zoom === 0" name="map-fit" />
    <select v-model="zoom" :aria-label="label" title="适应窗口（0）· 滚轮缩放 · 中键拖动" @change="emit('change')">
      <option :value="0" aria-label="适应窗口" title="适应窗口（0）"><AppIcon name="map-fit" /></option>
      <option v-for="scale in mapZoomScales" :key="scale" :value="scale">{{ scale * 100 }}%</option>
    </select>
  </div>
</template>

<script setup lang="ts">
import { mapZoomScales } from "../composables/use-map-zoom"

defineProps<{ label: string }>()
const emit = defineEmits<{ change: [] }>()
const zoom = defineModel<number>({ required: true })
</script>

<template>
  <meter
    class="stat-meter" min="0" max="255" :value="value" :class="`stat-band-${band}`"
    aria-hidden="true"
  ></meter>
</template>

<script setup lang="ts">
import { computed } from "vue"

const props = defineProps<{ value: number }>()
const band = computed(() => [50, 80, 100, 120, 150].filter(threshold => props.value >= threshold).length)
</script>

<template>
  <AppIcon v-if="icon" class="type-icon" :name="icon" :title="label" :style="{ '--type-color': `var(--${icon})` }" />
</template>

<script setup lang="ts">
import { computed } from "vue"
import { typeNames } from "@/core/pokemon/type-chart"
import { typeIcons } from "@/constants/type-icons"

defineOptions({ name: "TypeIcon" })

const props = defineProps<{ typeId: number }>()
const label = computed(() => typeNames[props.typeId])
const icon = computed(() => label.value && typeIcons[label.value])
</script>

<style scoped>
.type-icon {
  font-size: var(--icon-default);
}

.app-icon.type-icon {
  border-radius: 50%;
  mask: none;
  background: var(--type-color) var(--app-icon-image) center / var(--glyph-size, 65%) no-repeat;
  box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--shadow-color) 45%, transparent);
}

/* 细长的图形需要多留一些显示面积。 */
.type-icon:is([data-icon="type-water"], [data-icon="type-fire"], [data-icon="type-electric"], [data-icon="type-flying"]) {
  --glyph-size: 75%;
}
</style>

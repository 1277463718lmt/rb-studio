<template>
  <AppIcon v-if="icon" class="type-icon" :name="icon" :title="label" :style="{ color: `var(--${icon})` }" />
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
</style>

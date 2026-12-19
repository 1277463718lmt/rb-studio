<template>
  <AppIcon v-if="icons[split]" class="move-split-icon" :name="icons[split]" :title="moveSplits.get(split)" />
</template>

<script setup lang="ts">
import { moveSplits } from "@/core/move/moves"

defineOptions({ name: "MoveSplitIcon" })
defineProps<{ split: number }>()

const icons = ["move-physical", "move-special", "move-status"] as const
</script>

<style scoped>
.app-icon.move-split-icon {
  width: var(--icon-type-select);
  height: var(--icon-type-select);
  mask: none;
  background: var(--app-icon-image) center / contain no-repeat;
}
</style>

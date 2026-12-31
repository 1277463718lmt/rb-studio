<template>
  <span>{{ mapName(entry) }}</span> <code>{{ mapCode(entry) }}</code>
</template>

<script setup lang="ts">
import type { MapEntry } from "@/core/map/map-repository"
import { mapCode, mapName } from "@/utils/map-name"

defineProps<{ entry: MapEntry }>()
</script>

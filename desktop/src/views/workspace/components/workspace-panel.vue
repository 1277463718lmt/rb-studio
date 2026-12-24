<template>
  <div ref="panel" class="workspace" :aria-busy="busy">
    <MapDetails
      v-if="currentMap"
      :entry="currentMap"
      :session="session"
      :busy="busy"
      :location="location"
      :siblings="session.maps.byRegion.get(currentMap.region.id) ?? []"
      @show-inspector="$emit('showInspector')"
      @edit="$emit('edit', $event)"
      @locate="$emit('locate', $event)"
      @select="$emit('select', $event)"
    />
    <TrainerEditor
      v-else-if="module.id === 'trainer'" :session="session" :selected-id="selectedId" :busy="busy"
      @edit="$emit('edit', $event)" @locate="$emit('locate', $event)"
    />
    <WildEditor
      v-else-if="module.id === 'wild'"
      :session="session" :selected-id="selectedId" :busy="busy" :location="location"
      @select="$emit('select', $event)" @edit="$emit('edit', $event)" @locate="$emit('locate', $event)"
    />
    <PokemonEditor
      v-else-if="module.id === 'pokemon'"
      :session="session"
      :selected-id="selectedId"
      :busy="busy"
      @locate="$emit('locate', $event)"
      @edit="$emit('edit', $event)"
      @fill-moves="$emit('fillMoves')"
    />
    <ItemEditor
      v-else-if="module.id === 'item'"
      :session="session"
      :selected-id="selectedId"
      :busy="busy"
      @edit="$emit('edit', $event)"
    />
    <MoveEditor
      v-else-if="module.id === 'move'"
      :session="session"
      :selected-id="selectedId"
      :busy="busy"
      @edit="$emit('edit', $event)"
      @locate="$emit('locate', $event)"
    />
    <TypeChartEditor
      v-else-if="module.id === 'type-chart'"
      :session="session"
      :selected-id="selectedId"
      :busy="busy"
      @edit="$emit('edit', $event)"
      @select="$emit('select', $event)"
    />
    <WorldEditor
      v-else-if="isWorldModule(module.id)"
      :module="module.id"
      :session="session"
      :selected-id="selectedId"
      :busy="busy"
      @edit="$emit('edit', $event)"
      @randomize="$emit('randomize', $event)"
      @select="$emit('select', $event)"
      @locate="$emit('locate', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onActivated, ref } from "vue"
import type { EditorModule } from "@/types"
import type { WildLocation } from "@/types/wild-location"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import { isWorldModule } from "@/core/world/records"
import MapDetails from "./map-details.vue"
import TrainerEditor from "./trainer-editor.vue"
import WildEditor from "./wild-editor.vue"
import PokemonEditor from "./pokemon-editor.vue"
import ItemEditor from "./item-editor.vue"
import MoveEditor from "./move-editor.vue"
import WorldEditor from "./world-editor.vue"
import TypeChartEditor from "./type-chart-editor.vue"

const props = defineProps<{
  session: ProjectSession
  selectedId: number
  busy: boolean
  module: EditorModule
  location?: WildLocation
}>()

defineEmits<{ edit: [change: ProjectEdit]; fillMoves: []; randomize: [module: "fixed" | "trade"]; select: [id: number]; locate: [target: WildLocation]; showInspector: [] }>()

const currentMap = computed(() => props.module.id === "map" ? props.session.maps.byId.get(props.selectedId) : undefined)
const panel = ref<HTMLElement>()
const positions = new Map<HTMLElement, ScrollToOptions>()

function saveScroll(): void {
  const root = panel.value
  if (!root?.isConnected) return
  positions.clear()
  for (const element of [root, ...root.querySelectorAll<HTMLElement>("div, section")]) {
    if (element.scrollLeft || element.scrollTop) positions.set(element, { left: element.scrollLeft, top: element.scrollTop })
  }
}

onActivated(() => {
  for (const [element, position] of positions) element.scrollTo(position)
  positions.clear()
})

defineExpose({ saveScroll })
</script>

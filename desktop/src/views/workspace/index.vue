<template>
  <main class="editor-area" :aria-label="module.label">
    <WorkspaceTabs v-if="activeResource" :resource="activeResource" />
    <div class="workspace" :aria-busy="busy">
      <div v-if="!session" class="workspace-start">
        <button
          v-for="action in actions.slice(0, 2)"
          :key="action.id"
          type="button"
          :disabled="Boolean(action.reason)"
          :title="action.reason"
          @click="$emit('command', action)"
        >
          {{ action.label }} <kbd>{{ action.shortcut }}</kbd>
        </button>
      </div>
      <PokemonStats
        v-else-if="module.id === 'pokemon' && activeResource"
        :session="session"
        :selected-id="selectedId"
        :busy="busy"
        @edit="$emit('edit', $event)"
      />
      <ItemEditor
        v-else-if="module.id === 'item' && activeResource"
        :session="session"
        :selected-id="selectedId"
        :busy="busy"
        @edit="$emit('edit', $event)"
      />
      <MoveEditor
        v-else-if="module.id === 'move' && activeResource"
        :session="session"
        :selected-id="selectedId"
        :busy="busy"
        @edit="$emit('edit', $event)"
      />
      <WorldEditor
        v-else-if="isWorldModule(module.id) && activeResource"
        :key="module.id"
        :module="module.id"
        :session="session"
        :selected-id="selectedId"
        :busy="busy"
        @edit="$emit('edit', $event)"
        @randomize="$emit('randomize', $event)"
        @select="$emit('select', $event)"
      />
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed } from "vue"
import WorkspaceTabs from "./components/workspace-tabs.vue"
import PokemonStats from "./components/pokemon-stats.vue"
import type { EditorModule, ProjectAction } from "@/types"
import type { ProjectSession } from "@/core/project/session"
import type { ProjectChange } from "@/core/project/document"
import ItemEditor from "./components/item-editor.vue"
import MoveEditor from "./components/move-editor.vue"
import WorldEditor from "./components/world-editor.vue"
import { isWorldModule, worldResources } from "@/core/world/records"
import "./style/index.scss"

defineOptions({
  name: "WorkspaceView",
})

const props = defineProps<{
  session: ProjectSession | null
  selectedId: number
  busy: boolean
  actions: ProjectAction[]
  module: EditorModule
}>()

defineEmits<{ command: [action: ProjectAction]; edit: [change: ProjectChange]; randomize: [module: "fixed" | "trade"]; select: [id: number] }>()

const activeResource = computed(() => {
  if (!props.session) return null
  if (isWorldModule(props.module.id)) {
    const resource = worldResources[props.module.id][props.selectedId - 1]!
    return { id: `${props.module.id}:${resource.id}`, label: resource.name, icon: props.module.icon }
  }
  if (props.module.id === "pokemon") {
    const species = props.session.getSpecies(props.selectedId)
    return { id: `${props.module.id}:${species.id}`, label: species.name, icon: props.module.icon }
  }
  if (props.module.id === "item") {
    const item = props.session.items[props.selectedId]
    return item ? { id: `item:${item.id}`, label: props.session.itemText(item.id, "name"), icon: props.module.icon } : null
  }
  if (props.module.id === "move") {
    const id = props.selectedId
    return { id: `move:${id}`, label: props.session.moveName(id), icon: props.module.icon }
  }
  return null
})
</script>

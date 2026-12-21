<template>
  <main class="editor-area" :aria-label="module.label">
    <WorkspaceTabs
      v-if="tabs.length"
      :tabs="tabs"
      :active-id="activeId"
      @activate="$emit('activate', $event)"
      @keep="$emit('keep', $event)"
      @close="$emit('close', $event)"
    />
    <div v-if="!session || !activeId" class="workspace" :aria-busy="busy">
      <div class="workspace-start">
        <AppIcon class="workspace-watermark" name="studio" />
        <p v-if="session" class="workspace-empty">从资源管理器选择资源，双击可保留标签</p>
        <template v-else>
          <button
            v-for="action in actions.slice(0, 2)"
            :key="action.id"
            type="button"
            :disabled="Boolean(action.reason)"
            :title="action.reason"
            @click="$emit('command', action)"
          >
            <AppIcon :name="action.id === 'create' ? 'project-new' : 'project'" />
            {{ action.label }}
            <span class="workspace-shortcut">
              <template v-for="(key, index) in action.shortcut.split('+')" :key="index">
                <span v-if="index">+</span>
                <kbd>{{ key }}</kbd>
              </template>
            </span>
          </button>
        </template>
      </div>
    </div>
    <KeepAlive v-for="tab in tabs" :key="tab.id">
      <WorkspacePanel
        v-if="session && activeId === tab.id"
        ref="panels"
        :location="location"
        :module="module"
        :session="session"
        :selected-id="selectedId"
        :busy="busy"
        @show-inspector="$emit('showInspector')"
        @locate="$emit('locate', $event)"
        @edit="$emit('edit', $event)"
        @fill-moves="$emit('fillMoves')"
        @randomize="$emit('randomize', $event)"
        @select="$emit('select', $event)"
      />
    </KeepAlive>
  </main>
</template>

<script setup lang="ts">
import { useTemplateRef, watch } from "vue"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import type { EditorModule, EditorResource, ProjectAction } from "@/types"
import type { WildLocation } from "@/types/wild-location"
import WorkspacePanel from "./components/workspace-panel.vue"
import WorkspaceTabs from "./components/workspace-tabs.vue"
import "./style/index.scss"

defineOptions({ name: "WorkspaceView" })

const props = defineProps<{
  session: ProjectSession | null
  selectedId: number
  busy: boolean
  actions: ProjectAction[]
  module: EditorModule
  tabs: EditorResource[]
  activeId: string
  location?: WildLocation
}>()

const panels = useTemplateRef<InstanceType<typeof WorkspacePanel>[]>("panels")
watch(() => props.activeId, () => panels.value?.forEach(panel => panel.saveScroll()))

defineEmits<{
  showInspector: []
  command: [action: ProjectAction]
  edit: [change: ProjectEdit]
  fillMoves: []
  randomize: [module: "fixed" | "trade"]
  select: [id: number]
  locate: [target: WildLocation]
  activate: [id: string]
  keep: [id: string]
  close: [ids: string | string[]]
}>()
</script>

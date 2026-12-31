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
      <div class="workspace-home">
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

        <section v-if="!session && recentProjects.length" class="workspace-recent" aria-label="最近打开的工程">
          <div class="workspace-recent-head">
            <span>最近打开</span>
            <button
              type="button"
              class="workspace-recent-clear"
              :disabled="busy"
              @click="$emit('clearRecent')"
            >
              清空
            </button>
          </div>
          <div class="workspace-recent-list">
            <div v-for="item in recentProjects" :key="item.path" class="workspace-recent-row">
              <button
                type="button"
                class="workspace-recent-item"
                :disabled="busy"
                :title="item.path"
                @click="$emit('openRecent', item.path)"
              >
                <AppIcon name="project" />
                <span class="workspace-recent-name">{{ item.name }}</span>
                <span class="workspace-recent-dir">{{ item.directory }}</span>
              </button>
              <button
                type="button"
                class="workspace-recent-remove"
                title="从最近列表移除"
                aria-label="从最近列表移除"
                :disabled="busy"
                @click="$emit('removeRecent', item.path)"
              >
                <AppIcon name="close" />
              </button>
            </div>
          </div>
        </section>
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
import { toRef, useTemplateRef, watch } from "vue"
import type { RecentProject } from "@shared/ipc/desktop"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import type { EditorModule, EditorResource, ProjectAction } from "@/types"
import type { WildLocation } from "@/types/wild-location"
import WorkspacePanel from "./components/workspace-panel.vue"
import WorkspaceTabs from "./components/workspace-tabs.vue"
import { provideEditorTools } from "./composables/use-editor-tools"
import "./style/index.scss"

defineOptions({ name: "WorkspaceView" })

const props = withDefaults(defineProps<{
  session: ProjectSession | null
  selectedId: number
  busy: boolean
  actions: ProjectAction[]
  recentProjects?: RecentProject[]
  module: EditorModule
  tabs: EditorResource[]
  activeId: string
  changeCount: number
  location?: WildLocation
}>(), { recentProjects: () => [], location: undefined })

const panels = useTemplateRef<InstanceType<typeof WorkspacePanel>[]>("panels")
watch(() => props.activeId, () => panels.value?.forEach(panel => panel.saveScroll()))

const emit = defineEmits<{
  showChanges: []
  openOverview: []
  showInspector: []
  command: [action: ProjectAction]
  openRecent: [filePath: string]
  removeRecent: [filePath: string]
  clearRecent: []
  edit: [change: ProjectEdit]
  fillMoves: []
  randomize: [module: "fixed" | "trade"]
  select: [id: number]
  locate: [target: WildLocation]
  activate: [id: string]
  keep: [id: string]
  close: [ids: string | string[]]
}>()

provideEditorTools(() => props.module.id, {
  count: toRef(props, "changeCount"),
  showChanges: () => emit("showChanges"),
  openOverview: () => emit("openOverview"),
})
</script>

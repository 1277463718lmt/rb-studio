<template>
  <div
    class="app-shell"
    :class="{ 'explorer-hidden': !showExplorer, 'inspector-hidden': !showInspector, 'is-resizing': Boolean(resizing) }"
    :style="shellStyle"
    @pointerdown="handleShellPointerDown"
    @dragenter="handleDragEnter"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
  >
    <StudioTitlebar
      :menus="menus"
      :open-menu="openMenu"
      :show-explorer="showExplorer"
      :show-inspector="showInspector"
      :project-name="session?.name ?? ''"
      :dirty="Boolean(session?.dirty)"
      :has-window-controls="Boolean(electronVersion)"
      @toggle-menu="toggleMenu"
      @menu-action="handleMenuAction"
      @toggle-explorer="showExplorer = !showExplorer"
      @toggle-inspector="showInspector = !showInspector"
    />

    <StudioActivityBar
      :modules="modules"
      :active-module-id="activeModuleId"
      :open="openMenu === 'modules'"
      @toggle-menu="toggleMenu('modules')"
      @close-menu="openMenu = ''"
      @select="selectModule"
    />

    <StudioExplorer
      v-show="showExplorer"
      ref="explorer"
      :module="activeModule"
      :session="session"
      :selected-id="selectedId"
      :changes-by-resource="changesByResource"
      :visible="showExplorer"
      @locate="locate"
      @select="select"
      @keep="select($event, true)"
      @close="showExplorer = false"
    />

    <div
      v-show="showExplorer"
      class="panel-splitter panel-splitter-explorer"
      :class="{ active: resizing === 'explorer' }"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-label="调整资源管理器宽度"
      :aria-valuenow="explorerWidth"
      :aria-valuemin="explorerMinWidth"
      :aria-valuemax="explorerMaxWidth"
      title="拖拽调整宽度，双击恢复默认"
      @pointerdown="startResize('explorer', $event)"
      @pointermove="moveResize"
      @pointerup="stopResize"
      @lostpointercapture="stopResize"
      @dblclick="resetPanelWidth('explorer')"
      @keydown="handleSplitterKey('explorer', $event)"
    ></div>

    <WorkspaceView
      :key="generation"
      :location="location"
      :tabs="tabs"
      :active-id="activeId"
      :change-count="resourceChanges.length"
      :module="activeModule"
      :session="session"
      :selected-id="selectedId"
      :busy="busy"
      :actions="actions"
      :recent-projects="recentProjects"
      @show-inspector="openInspector(false)"
      @show-changes="openInspector(true)"
      @open-overview="openOverview"
      @locate="locate"
      @command="execute"
      @open-recent="openRecent"
      @remove-recent="removeRecent"
      @clear-recent="clearRecent"
      @edit="edit"
      @fill-moves="fillMoves"
      @randomize="randomize"
      @select="select"
      @activate="activate"
      @keep="keep"
      @close="closeTab"
    />

    <div
      v-show="showInspector"
      class="panel-splitter panel-splitter-inspector"
      :class="{ active: resizing === 'inspector' }"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      aria-label="调整属性检查器宽度"
      :aria-valuenow="inspectorWidth"
      :aria-valuemin="inspectorMinWidth"
      :aria-valuemax="inspectorMaxWidth"
      title="拖拽调整宽度，双击恢复默认"
      @pointerdown="startResize('inspector', $event)"
      @pointermove="moveResize"
      @pointerup="stopResize"
      @lostpointercapture="stopResize"
      @dblclick="resetPanelWidth('inspector')"
      @keydown="handleSplitterKey('inspector', $event)"
    ></div>

    <StudioInspector
      v-show="showInspector"
      v-model:scoped="inspectResource"
      :busy="busy"
      :module="activeModule"
      :session="session"
      :selected-id="selectedId"
      :changes="inspectResource ? resourceChanges : moduleChanges"
      @locate="locate"
      @select="locateResource"
      @edit="edit"
      @open-overview="openOverview"
      @close="showInspector = false"
    />

    <StudioStatusbar
      :session="session"
      :notice="busy ? '正在处理工程…' : notice"
      :space-report="spaceReport"
      :update-label="statusLabel"
      @open-update="showUpdate"
      @open-overview="openOverview"
    />

    <div v-if="draggingFile" class="studio-drop-overlay" aria-live="polite">
      <div class="studio-drop-card">
        <AppIcon name="project" />
        <strong>松开鼠标以打开工程</strong>
        <span>仅支持 .rbproj 差异工程文件</span>
      </div>
    </div>

    <StudioOverviewDialog
      v-model="overviewVisible"
      :busy="busy"
      :session="session"
      :changes="changes"
      :modules="modules"
      :space-report="spaceReport"
      @jump="jumpToChange"
      @edit="edit"
    />
    <StudioGuideDialog v-model="guideVisible" />
    <StudioChangelogDialog v-model="changelogVisible" />
    <StudioUpdateDialog
      v-model="updateVisible"
      :state="updateState"
      :warning="updateWarning"
      :preparing="preparing"
      :busy="busy"
      :dirty="Boolean(session?.dirty)"
      @request="requestUpdate"
      @skip="skipUpdate"
      @install="installUpdate"
    />
    <StudioAboutDialog v-model="aboutVisible" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useTheme } from "@/composables/use-theme"
import { changeModule, type ProjectChange } from "@/core/project/document"
import { isWildChange } from "@/core/wild/encounters"
import { isWorldModule } from "@/core/world/records"
import { getElectronVersion } from "@/services/desktop"
import type { EditorMenu, EditorModule, MenuActionItem } from "@/types"
import WorkspaceView from "@/views/workspace/index.vue"
import StudioTitlebar from "./components/studio-titlebar.vue"
import StudioActivityBar from "./components/studio-activity-bar.vue"
import StudioExplorer from "./components/studio-explorer.vue"
import StudioInspector from "./components/studio-inspector.vue"
import StudioStatusbar from "./components/studio-statusbar.vue"
import StudioOverviewDialog from "./components/studio-overview-dialog.vue"
import StudioGuideDialog from "./components/studio-guide-dialog.vue"
import StudioChangelogDialog from "./components/studio-changelog-dialog.vue"
import StudioUpdateDialog from "./components/studio-update-dialog.vue"
import StudioAboutDialog from "./components/studio-about-dialog.vue"
import { useProject } from "./composables/use-project"
import { useEditorChanges } from "./composables/use-editor-changes"
import { useUpdater } from "./composables/use-updater"
import { useWorkspaceTabs } from "./composables/use-workspace-tabs"
import "./style/index.scss"

defineOptions({
  name: "StudioView",
})

const modules: [EditorModule, ...EditorModule[]] = [
  { id: "map", label: "地图编辑器", short: "地图", icon: "map" },
  { id: "pokemon", label: "宝可梦编辑器", short: "宝可梦", icon: "pokemon" },
  { id: "move", label: "技能编辑器", short: "技能", icon: "move" },
  { id: "trainer", label: "训练家编辑器", short: "训练家", icon: "trainer" },
  { id: "wild", label: "遭遇编辑器", short: "遭遇", icon: "wild" },
  { id: "item", label: "道具编辑器", short: "道具", icon: "item" },
  { id: "shop", label: "商店编辑器", short: "商店", icon: "shop" },
  { id: "fixed", label: "定点宝可梦编辑器", short: "定点", icon: "fixed" },
  { id: "roaming", label: "游走宝可梦编辑器", short: "游走", icon: "roaming" },
  { id: "trade", label: "NPC 交换编辑器", short: "交换", icon: "trade" },
  { id: "type-chart", label: "属性克制编辑器", short: "克制", icon: "type-chart" },
]

const { theme, toggleTheme } = useTheme()
const {
  session, busy, notice, changes, actions, history, recentProjects, spaceReport, prepareInstall,
  edit, fillMoves, randomize, execute, openRecent, openDropped, removeRecent, clearRecent, refreshSpace,
} = useProject(
  (moduleId, change) => switchModule(moduleId, change),
)
const { tabs, activeId, activeModule, activeModuleId, selectedId, generation, location, locate, select, switchModule, switchRecent, activate, keep, close } = useWorkspaceTabs(session, modules)

const {
  state: updateState, visible: updateVisible, warning: updateWarning, preparing, statusLabel,
  check: checkUpdate, show: showUpdate, skip: skipUpdate, install: installUpdate, request: requestUpdate,
} = useUpdater(prepareInstall)

const recentMenuPrefix = "recent:"
const searchShortcut = "Ctrl+F"

const menus = computed<EditorMenu[]>(() => [
  {
    id: "file",
    label: "文件(F)",
    items: [
      ...actions.value,
      ...(recentProjects.value.length
        ? [
          { id: "recent-separator", separator: true as const },
          {
            id: "recent",
            label: "最近打开",
            reason: busy.value ? "正在处理工程" : "",
            children: recentProjects.value.map(item => ({
              id: `${recentMenuPrefix}${item.path}`,
              label: item.name,
              title: item.path,
            })),
          },
        ]
        : []),
      { id: "file-separator", separator: true },
      { id: "close-tab", label: "关闭当前标签", shortcut: "Ctrl+W", reason: activeId.value ? "" : "没有打开的标签" },
      { id: "quit", label: "退出", shortcut: "Alt F4", reason: busy.value ? "正在处理工程" : "" },
    ],
  },
  {
    id: "edit",
    label: "编辑(E)",
    items: [
      ...history.value,
      { id: "history-separator", separator: true },
      { id: "find", label: "搜索当前资源", shortcut: searchShortcut, reason: searchUnavailable.value },
    ],
  },
  {
    id: "view",
    label: "视图(V)",
    items: [
      { id: "toggle-explorer", label: "资源管理器" },
      { id: "toggle-inspector", label: "属性检查器" },
      { id: "overview", label: "工程修改总览与空间监控", shortcut: "Ctrl+Shift+M", reason: session.value ? "" : "请先新建或打开工程" },
      { id: "layout-separator", separator: true },
      { id: "reset-layout", label: "重置布局" },
      { id: "theme-separator", separator: true },
      { id: "toggle-theme", label: theme.value === "dark" ? "切换到浅色主题" : "切换到深色主题" },
    ],
  },
  {
    id: "help",
    label: "帮助(H)",
    items: [
      { id: "guide", label: "使用指南", shortcut: "F1" },
      { id: "changelog", label: "更新日志" },
      { id: "help-separator", separator: true },
      { id: "update", label: "检查更新…", reason: electronVersion ? "" : "请在桌面端检查更新" },
      { id: "about", label: "关于 RB Studio" },
    ],
  },
])

const layoutStorageKey = "rb-studio.layout"
const navigationWidth = 56
const minWorkspaceWidth = 360
const defaultExplorerWidth = 248
const defaultInspectorWidth = 292
const explorerMinWidth = 190
const explorerMaxWidth = 420
const inspectorMinWidth = 240
const inspectorMaxWidth = 460

function clampPanelWidth(value: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, value)))
}

function loadLayoutWidths(): { explorer: number; inspector: number } {
  try {
    const raw = window.localStorage.getItem(layoutStorageKey)
    if (!raw) return { explorer: defaultExplorerWidth, inspector: defaultInspectorWidth }
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== "object" || parsed === null) return { explorer: defaultExplorerWidth, inspector: defaultInspectorWidth }
    const record = parsed as Record<string, unknown>
    const explorer = typeof record.explorer === "number" && Number.isFinite(record.explorer)
      ? clampPanelWidth(record.explorer, explorerMinWidth, explorerMaxWidth)
      : defaultExplorerWidth
    const inspector = typeof record.inspector === "number" && Number.isFinite(record.inspector)
      ? clampPanelWidth(record.inspector, inspectorMinWidth, inspectorMaxWidth)
      : defaultInspectorWidth
    return { explorer, inspector }
  } catch {
    return { explorer: defaultExplorerWidth, inspector: defaultInspectorWidth }
  }
}

function saveLayoutWidths(explorerWidthValue: number, inspectorWidthValue: number): void {
  try {
    window.localStorage.setItem(layoutStorageKey, JSON.stringify({ explorer: explorerWidthValue, inspector: inspectorWidthValue }))
  } catch {
    // 本地存储不可用时退回会话内布局宽度。
  }
}

const initialWidths = loadLayoutWidths()
const explorer = ref<InstanceType<typeof StudioExplorer> | null>(null)
const showExplorer = ref(true)
const showInspector = ref(true)
const explorerWidth = ref(initialWidths.explorer)
const inspectorWidth = ref(initialWidths.inspector)
const resizing = ref<"explorer" | "inspector" | null>(null)
const resizeOrigin = ref<{ startX: number; startWidth: number } | null>(null)
const openMenu = ref("")
const aboutVisible = ref(false)
const overviewVisible = ref(false)
const guideVisible = ref(false)
const changelogVisible = ref(false)
const draggingFile = ref(false)
let dragDepth = 0

const shellStyle = computed(() => ({
  ...(showExplorer.value ? { "--explorer-width": `${explorerWidth.value}px` } : {}),
  ...(showInspector.value ? { "--inspector-width": `${inspectorWidth.value}px` } : {}),
}))

function availableWidth(panel: "explorer" | "inspector"): number {
  const other = panel === "explorer"
    ? (showInspector.value ? inspectorWidth.value : 0)
    : (showExplorer.value ? explorerWidth.value : 0)
  const cap = panel === "explorer" ? explorerMaxWidth : inspectorMaxWidth
  const min = panel === "explorer" ? explorerMinWidth : inspectorMinWidth
  return Math.max(min, Math.min(cap, window.innerWidth - navigationWidth - other - minWorkspaceWidth))
}

function startResize(panel: "explorer" | "inspector", event: PointerEvent): void {
  if (event.button !== 0) return
  event.preventDefault()
  resizing.value = panel
  resizeOrigin.value = {
    startX: event.clientX,
    startWidth: panel === "explorer" ? explorerWidth.value : inspectorWidth.value,
  }
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.setPointerCapture(event.pointerId)
  }
}

function moveResize(event: PointerEvent): void {
  if (!resizing.value || !resizeOrigin.value) return
  const delta = event.clientX - resizeOrigin.value.startX
  if (resizing.value === "explorer") {
    explorerWidth.value = clampPanelWidth(resizeOrigin.value.startWidth + delta, explorerMinWidth, availableWidth("explorer"))
  } else {
    inspectorWidth.value = clampPanelWidth(resizeOrigin.value.startWidth - delta, inspectorMinWidth, availableWidth("inspector"))
  }
}

function stopResize(): void {
  if (!resizing.value) return
  resizing.value = null
  resizeOrigin.value = null
  saveLayoutWidths(explorerWidth.value, inspectorWidth.value)
}

function resetPanelWidth(panel: "explorer" | "inspector"): void {
  if (panel === "explorer") explorerWidth.value = defaultExplorerWidth
  else inspectorWidth.value = defaultInspectorWidth
  saveLayoutWidths(explorerWidth.value, inspectorWidth.value)
}

function handleSplitterKey(panel: "explorer" | "inspector", event: KeyboardEvent): void {
  if (event.key === "Home") {
    event.preventDefault()
    resetPanelWidth(panel)
    return
  }
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
  event.preventDefault()
  const step = event.key === "ArrowRight" ? 16 : -16
  if (panel === "explorer") {
    explorerWidth.value = clampPanelWidth(explorerWidth.value + step, explorerMinWidth, availableWidth("explorer"))
  } else {
    inspectorWidth.value = clampPanelWidth(inspectorWidth.value - step, inspectorMinWidth, availableWidth("inspector"))
  }
  saveLayoutWidths(explorerWidth.value, inspectorWidth.value)
}

const inspectResource = ref(false)
watch([activeId, showInspector, session], () => { inspectResource.value = false }, { flush: "sync" })

function openInspector(resource: boolean): void {
  showInspector.value = true
  inspectResource.value = resource
}

const { moduleChanges, resourceChanges, changesByResource } = useEditorChanges(session, changes, activeModuleId, selectedId)

const searchUnavailable = computed(() => {
  if (!session.value) return "请先新建或打开工程"
  return isWorldModule(activeModuleId.value) || ["map", "wild", "trainer", "pokemon", "item", "move", "type-chart"].includes(activeModuleId.value) ? "" : "当前模块暂无可搜索的资源"
})

const electronVersion = getElectronVersion()

function toggleMenu(menuId: string): void {
  openMenu.value = openMenu.value === menuId ? "" : menuId
}

function selectModule(moduleId: string): void {
  if (activeModuleId.value === moduleId) showExplorer.value = true
  switchModule(moduleId)
  openMenu.value = ""
}

function closeTab(ids: string | string[]): void {
  const closing = typeof ids === "string" ? [ids] : ids
  if (!closing.length) return
  const dirty = tabs.value.filter(tab => closing.includes(tab.id) && tab.dirty)
  if (dirty.length) {
    const message = dirty.length === 1
      ? `“${dirty[0]!.label}”有未保存的修改。关闭标签后修改仍保留在工程中，确定关闭？`
      : `所选标签中有 ${dirty.length} 个包含未保存修改。关闭标签后修改仍保留在工程中，确定关闭？`
    if (!window.confirm(message)) return
  }
  const closesActive = closing.includes(activeId.value)
  if (closesActive && document.activeElement instanceof HTMLElement) document.activeElement.blur()
  close(closing)
}

async function locateResource(id: number): Promise<void> {
  select(id)
  showExplorer.value = true
  await nextTick()
  explorer.value?.revealSelection()
}

function openOverview(): void {
  if (!session.value) return
  openMenu.value = ""
  overviewVisible.value = true
  void refreshSpace()
}

async function jumpToChange(change: ProjectChange): Promise<void> {
  if (isWildChange(change)) {
    locate({ module: "wild", id: change.id, field: change.field })
    return
  }
  switchModule(changeModule(change), change)
  showExplorer.value = true
  await nextTick()
  explorer.value?.revealSelection()
}

function hasDraggedFiles(event: DragEvent): boolean {
  return Boolean(electronVersion && event.dataTransfer && Array.from(event.dataTransfer.types).includes("Files"))
}

function handleDragEnter(event: DragEvent): void {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  dragDepth++
  draggingFile.value = true
}

function handleDragOver(event: DragEvent): void {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"
}

function handleDragLeave(event: DragEvent): void {
  if (!draggingFile.value) return
  event.preventDefault()
  dragDepth = Math.max(0, dragDepth - 1)
  if (!dragDepth) draggingFile.value = false
}

function handleDrop(event: DragEvent): void {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  dragDepth = 0
  draggingFile.value = false
  const file = event.dataTransfer?.files[0]
  if (file) void openDropped(file)
}

async function focusSearch() {
  if (searchUnavailable.value) return
  openMenu.value = ""
  showExplorer.value = true
  await nextTick()
  explorer.value?.focusSearch()
}

function handleMenuAction(item: MenuActionItem): void {
  openMenu.value = ""

  if (item.id.startsWith(recentMenuPrefix)) {
    void openRecent(item.id.slice(recentMenuPrefix.length))
    return
  }
  const action = [...actions.value, ...history.value].find(candidate => candidate.id === item.id)
  if (action) {
    execute(action)
    return
  }
  if (item.id === "quit") {
    window.close()
    return
  }
  if (item.id === "close-tab") {
    closeTab(activeId.value)
    return
  }
  if (item.id === "find") {
    focusSearch()
    return
  }
  if (item.id === "overview") {
    openOverview()
    return
  }
  if (item.id === "toggle-theme") {
    toggleTheme()
    return
  }
  if (item.id === "toggle-explorer") {
    showExplorer.value = !showExplorer.value
    return
  }
  if (item.id === "toggle-inspector") {
    showInspector.value = !showInspector.value
    return
  }
  if (item.id === "reset-layout") {
    showExplorer.value = true
    showInspector.value = true
    explorerWidth.value = defaultExplorerWidth
    inspectorWidth.value = defaultInspectorWidth
    saveLayoutWidths(defaultExplorerWidth, defaultInspectorWidth)
    return
  }
  if (item.id === "guide") {
    guideVisible.value = true
    return
  }
  if (item.id === "changelog") {
    changelogVisible.value = true
    return
  }
  if (item.id === "update") {
    checkUpdate()
    return
  }
  if (item.id === "about") {
    aboutVisible.value = true
    return
  }
}

function handleShellPointerDown(event: PointerEvent): void {
  if (event.target instanceof Element && event.target.closest(".menu")) return
  openMenu.value = ""
}

function handleKeyDown(event: KeyboardEvent): void {
  if (event.isComposing || event.defaultPrevented || changelogVisible.value || updateVisible.value) return
  if (event.key === "F1" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
    event.preventDefault()
    if (!event.repeat) {
      openMenu.value = ""
      guideVisible.value = !guideVisible.value
    }
    return
  }
  if (aboutVisible.value || overviewVisible.value || guideVisible.value) return
  if (event.key === "Escape") openMenu.value = ""
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    if (event.shiftKey && event.key.toLowerCase() === "m") {
      if (!session.value) return
      event.preventDefault()
      if (!event.repeat) openOverview()
      return
    }
    if (!event.shiftKey && (event.key.toLowerCase() === "w" || event.key === "Tab")) {
      event.preventDefault()
      if (event.repeat || Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).some(dialog => dialog.checkVisibility())) return
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      openMenu.value = ""
      if (event.key === "Tab") switchRecent()
      else if (activeId.value) closeTab(activeId.value)
      return
    }
    const shortcut = `Ctrl+${event.shiftKey ? "Shift+" : ""}${event.key.toUpperCase()}`
    if (shortcut === searchShortcut) {
      event.preventDefault()
      focusSearch()
      return
    }
    const action = [...actions.value, ...history.value].find(item => item.shortcut === shortcut)
    if (action) {
      if (history.value.includes(action) && event.target instanceof Element && event.target.matches("input, textarea")) return
      event.preventDefault()
      if (event.repeat) return
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      openMenu.value = ""
      execute(action)
      return
    }
  }
}

onMounted(() => {
  window.addEventListener("keydown", handleKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener("keydown", handleKeyDown)
})
</script>

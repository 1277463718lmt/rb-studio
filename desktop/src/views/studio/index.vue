<template>
  <div
    class="app-shell"
    :class="{ 'explorer-hidden': !showExplorer, 'inspector-hidden': !showInspector }"
    @pointerdown="handleShellPointerDown"
  >
    <StudioTitlebar
      :menus="menus"
      :open-menu="openMenu"
      :show-explorer="showExplorer"
      :show-inspector="showInspector"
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
      @about="aboutVisible = true"
    />

    <StudioExplorer
      v-show="showExplorer"
      ref="explorer"
      :module="activeModule"
      :session="session"
      :selected-id="selectedId"
      :changes="moduleChanges"
      :visible="showExplorer"
      @select="select"
      @close="showExplorer = false"
    />

    <WorkspaceView
      :module="activeModule"
      :session="session"
      :selected-id="selectedId"
      :busy="busy"
      :actions="actions"
      @command="execute"
      @edit="edit"
      @fill-moves="fillMoves"
      @randomize="randomize"
      @select="select"
    />

    <StudioInspector
      v-show="showInspector"
      :module="activeModule"
      :session="session"
      :selected-id="selectedId"
      :changes="moduleChanges"
      @select="locateResource"
      @edit="edit"
      @close="showInspector = false"
    />

    <StudioStatusbar :session="session" :notice="busy ? '正在处理工程…' : notice" />

    <StudioAboutDialog v-model="aboutVisible" :runtime-label="runtimeLabel" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue"
import { useTheme } from "@/composables/use-theme"
import { changeModule } from "@/core/project/document"
import { isWorldModule } from "@/core/world/records"
import { getElectronVersion } from "@/services/desktop"
import type { EditorMenu, EditorModule, MenuActionItem } from "@/types"
import WorkspaceView from "@/views/workspace/index.vue"
import StudioTitlebar from "./components/studio-titlebar.vue"
import StudioActivityBar from "./components/studio-activity-bar.vue"
import StudioExplorer from "./components/studio-explorer.vue"
import StudioInspector from "./components/studio-inspector.vue"
import StudioStatusbar from "./components/studio-statusbar.vue"
import StudioAboutDialog from "./components/studio-about-dialog.vue"
import { useProject } from "./composables/use-project"
import "./style/index.scss"

defineOptions({
  name: "StudioView",
})

const modules: [EditorModule, ...EditorModule[]] = [
  { id: "map", label: "地图编辑器", short: "地图", icon: "map" },
  { id: "pokemon", label: "宝可梦编辑器", short: "宝可梦", icon: "pokemon" },
  { id: "move", label: "技能编辑器", short: "技能", icon: "move" },
  { id: "type-chart", label: "属性克制编辑器", short: "克制", icon: "type-chart" },
  { id: "item", label: "道具编辑器", short: "道具", icon: "item" },
  { id: "shop", label: "商店编辑器", short: "商店", icon: "shop" },
  { id: "fixed", label: "定点宝可梦编辑器", short: "定点", icon: "fixed" },
  { id: "roaming", label: "游走宝可梦编辑器", short: "游走", icon: "roaming" },
  { id: "trade", label: "NPC 交换编辑器", short: "交换", icon: "trade" },
  { id: "trainer", label: "训练家编辑器", short: "训练家", icon: "trainer" },
  { id: "wild", label: "遭遇编辑器", short: "遭遇", icon: "wild" },
]

const { theme, toggleTheme } = useTheme()
const { session, busy, notice, selectedId, changes, actions, history, select, edit, fillMoves, randomize, execute } = useProject(selectModule)

const menus = computed<EditorMenu[]>(() => [
  {
    id: "file",
    label: "文件",
    items: [
      ...actions.value,
      { id: "file-separator", separator: true },
      { id: "quit", label: "退出", shortcut: "Alt F4", reason: busy.value ? "正在处理工程" : "" },
    ],
  },
  {
    id: "edit",
    label: "编辑",
    items: [
      ...history.value,
      { id: "history-separator", separator: true },
      { id: "find", label: "搜索当前资源", shortcut: "Ctrl+K", reason: searchUnavailable.value },
    ],
  },
  {
    id: "view",
    label: "视图",
    items: [
      { id: "toggle-explorer", label: "资源管理器" },
      { id: "toggle-inspector", label: "属性检查器" },
      { id: "layout-separator", separator: true },
      { id: "reset-layout", label: "重置布局" },
      { id: "theme-separator", separator: true },
      { id: "toggle-theme", label: theme.value === "dark" ? "切换到浅色主题" : "切换到深色主题" },
    ],
  },
  {
    id: "help",
    label: "帮助",
    items: [
      { id: "about", label: "关于 RB Studio" },
    ],
  },
])

const activeModuleId = ref(modules[0].id)
const explorer = ref<InstanceType<typeof StudioExplorer> | null>(null)
const showExplorer = ref(true)
const showInspector = ref(true)
const openMenu = ref("")
const aboutVisible = ref(false)

const activeModule = computed(() => {
  return modules.find(module => module.id === activeModuleId.value) ?? modules[0]
})

const moduleChanges = computed(() => changes.value.filter(change =>
  activeModuleId.value === changeModule(change),
))

const searchUnavailable = computed(() => {
  if (!session.value) return "请先新建或打开工程"
  return isWorldModule(activeModuleId.value) || ["pokemon", "item", "move", "type-chart"].includes(activeModuleId.value) ? "" : "当前模块暂无可搜索的资源"
})

const electronVersion = getElectronVersion()
const runtimeLabel = electronVersion ? `Electron ${electronVersion}` : "浏览器预览"

function toggleMenu(menuId: string): void {
  openMenu.value = openMenu.value === menuId ? "" : menuId
}

function selectModule(moduleId: string): void {
  if (activeModuleId.value === moduleId) showExplorer.value = true
  if (activeModuleId.value !== moduleId) selectedId.value = moduleId === "item" ? 0 : 1
  activeModuleId.value = moduleId
  openMenu.value = ""
}

async function locateResource(id: number): Promise<void> {
  select(id)
  showExplorer.value = true
  await nextTick()
  explorer.value?.revealSelection()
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

  const action = [...actions.value, ...history.value].find(candidate => candidate.id === item.id)
  if (action) {
    execute(action)
    return
  }
  if (item.id === "quit") {
    window.close()
    return
  }
  if (item.id === "find") {
    focusSearch()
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
  if (aboutVisible.value) return
  if (event.key === "Escape") openMenu.value = ""
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    const shortcut = `Ctrl+${event.shiftKey ? "Shift+" : ""}${event.key.toUpperCase()}`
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
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault()
    focusSearch()
  }
}

onMounted(() => {
  window.addEventListener("keydown", handleKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener("keydown", handleKeyDown)
})
</script>

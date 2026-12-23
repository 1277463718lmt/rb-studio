import { computed, markRaw, onBeforeUnmount, onMounted, ref } from "vue"
import { ProjectSession, type ProjectEdit } from "@/core/project/session"
import levelMoves from "@/assets/level-up-moves.json"
import { changeModule, type ProjectChange } from "@/core/project/document"
import type { ProjectAction } from "@/types"
import { getElectronVersion, runProjectCommand } from "@/services/desktop"

/** 管理窗口当前工程、净差异、撤销历史与关闭保护。 */
export function useProject(onSelect: (moduleId: string, change?: ProjectChange) => void) {
  const session = ref<ProjectSession | null>(null)
  const busy = ref(false)
  const notice = ref("")
  const unavailable = computed(() => {
    if (!getElectronVersion()) return "工程功能仅在桌面端可用"
    return busy.value ? "正在处理工程" : ""
  })
  const needsProject = computed(() => unavailable.value || (session.value ? "" : "请先新建或打开工程"))
  const actions = computed<ProjectAction[]>(() => [
    { id: "create", label: "新建工程…", shortcut: "Ctrl+N", reason: unavailable.value },
    { id: "open", label: "打开工程…", shortcut: "Ctrl+O", reason: unavailable.value },
    { id: "save", label: "保存工程", shortcut: "Ctrl+S", reason: needsProject.value },
    { id: "save-as", label: "工程另存为…", shortcut: "Ctrl+Shift+S", reason: needsProject.value },
    { id: "export", label: "导出 ROM…", shortcut: "Ctrl+E", reason: needsProject.value },
    { id: "close", label: "关闭工程", shortcut: "", reason: needsProject.value },
  ])
  const history = computed<ProjectAction[]>(() => [
    { id: "undo", label: "撤销", shortcut: "Ctrl+Z", reason: needsProject.value || (session.value?.undoStack.length ? "" : "没有可撤销的修改") },
    { id: "redo", label: "重做", shortcut: "Ctrl+Y", reason: needsProject.value || (session.value?.redoStack.length ? "" : "没有可重做的修改") },
  ])
  const changes = computed<ProjectChange[]>(() => Array.from(session.value?.changes.values() ?? []))

  function edit(change: ProjectEdit): void {
    if (busy.value || !session.value) return
    try {
      session.value.edit(change)
      notice.value = ""
    } catch (error) {
      notice.value = error instanceof Error ? error.message : "无法修改工程字段。"
    }
  }

  function fillMoves(): void {
    const project = session.value
    if (!project || busy.value) return
    const entries = Object.entries(levelMoves).map(([id, value]) => ({ id: Number(id), field: "levelMoves" as const, value }))
      .filter(entry => !project.getSpecies(entry.id).details.levelMoves.length && !project.speciesValue(entry.id, "levelMoves").length)
    if (!entries.length) {
      notice.value = "没有可补全的升级技能。"
      return
    }
    if (!window.confirm(`为 ${entries.length} 个物种补全空白升级技能表？已编辑的列表会保留，可按 Ctrl+Z 整批撤销。`)) return
    try {
      project.fillLevelMoves(entries)
      notice.value = `已补全 ${entries.length} 个物种的升级技能`
    } catch (error) {
      notice.value = error instanceof Error ? error.message : "补全升级技能失败。"
    }
  }

  function randomize(module: "fixed" | "trade"): void {
    if (!session.value || busy.value) return
    const target = module === "fixed" ? "全部定点宝可梦" : "全部 NPC 交换双方的宝可梦"
    if (!window.confirm(`随机替换${target}？当前修改也会被替换，可按 Ctrl+Z 整批撤销。`)) return
    try {
      session.value.randomize(module)
      notice.value = ""
    } catch (error) {
      notice.value = error instanceof Error ? error.message : "随机替换失败。"
    }
  }

  async function execute(action: ProjectAction): Promise<void> {
    if (action.reason || busy.value) return
    const command = action.id
    if (command === "close" && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (command === "undo" || command === "redo") {
      if (!session.value) return
      const stack = command === "undo" ? session.value.undoStack : session.value.redoStack
      const operation = stack.at(-1)
      if (!operation) return
      const first = operation.after[0]!
      session.value[command]()
      onSelect(changeModule(first), first)
      notice.value = ""
      return
    }
    const switching = command === "create" || command === "open"
    if (switching && session.value?.dirty && !window.confirm("工程有未保存的修改。切换成功后将放弃这些修改，是否继续？")) return
    busy.value = true
    notice.value = ""
    try {
      const result = await runProjectCommand(command, session.value)
      if (result.code === "CANCELED") return
      if (result.code !== "OK") {
        notice.value = result.message
        return
      }
      const { data } = result
      if ("document" in data) {
        markRaw(data.species)
        markRaw(data.items)
        markRaw(data.moves)
        markRaw(data.typeChart)
        markRaw(data.world)
        markRaw(data.maps)
        if (data.trainers) markRaw(data.trainers)
        if (data.trainerPortraits) markRaw(data.trainerPortraits)
        if (data.sprites) markRaw(data.sprites)
        if (data.wild) markRaw(data.wild)
        session.value = new ProjectSession(data)
        const first = data.document.itemChanges[0] ?? data.document.moveChanges[0] ?? data.document.worldChanges[0] ??
          data.document.typeChanges[0] ?? data.document.speciesChanges[0] ?? data.document.changes[0] ?? data.document.wildChanges[0] ??
          data.document.trainerChanges[0] ?? data.document.mapChanges[0]
        onSelect(first ? changeModule(first) : "pokemon", first)
      } else if (command === "close") {
        session.value = null
      } else if (command === "export") {
        notice.value = `已导出 ${data.name}`
      } else if (session.value) {
        session.value.markSaved(data.name)
        notice.value = "工程已保存"
      }
    } catch (error) {
      console.error("Project request failed", error instanceof Error ? error.name : "UnknownError")
      notice.value = "工程操作失败，请检查桌面服务后重试。"
    } finally {
      busy.value = false
    }
  }

  function guardClose(event: BeforeUnloadEvent): void {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (session.value?.dirty || busy.value) {
      event.preventDefault()
      event.returnValue = false
    }
  }

  onMounted(() => window.addEventListener("beforeunload", guardClose))
  onBeforeUnmount(() => window.removeEventListener("beforeunload", guardClose))
  return { session, busy, notice, changes, actions, history, edit, fillMoves, randomize, execute }
}

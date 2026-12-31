import { computed, markRaw, onBeforeUnmount, onMounted, ref, watch } from "vue"
import type { ProjectResult, RecentProject } from "@shared/ipc/desktop"
import { ProjectSession, type ProjectEdit, type SessionData } from "@/core/project/session"
import levelMoves from "@/assets/level-up-moves.json"
import { changeModule, type ProjectChange, type RomSpaceReport } from "@/core/project/document"
import type { ProjectAction } from "@/types"
import {
  clearRecentProjects, createOrOpenProject, getElectronVersion, listRecentProjects, measureRomSpace, onCloseRequested,
  onExternalProject, openDroppedProject, openPendingProject, openRecentProject, prepareProjectLeave, removeRecentProject, runProjectCommand,
} from "@/services/desktop"

/** 管理窗口当前工程、最近列表、ROM 空间估算、净差异、撤销历史与关闭保护。 */
export function useProject(onSelect: (moduleId: string, change?: ProjectChange) => void) {
  const session = ref<ProjectSession | null>(null)
  const busy = ref(false)
  const notice = ref("")
  const recentProjects = ref<RecentProject[]>([])
  const spaceReport = ref<RomSpaceReport | null>(null)
  const revision = ref(0)
  let spaceTimer: number | null = null
  let spaceRequestId = 0
  let stopExternalListener: (() => void) | null = null
  let stopCloseListener: (() => void) | null = null
  let activeSave: { quitAfter: boolean } | null = null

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
    { id: "close", label: "关闭工程", shortcut: "Ctrl+K", reason: needsProject.value },
  ])
  const history = computed<ProjectAction[]>(() => [
    { id: "undo", label: "撤销", shortcut: "Ctrl+Z", reason: needsProject.value || (session.value?.undoStack.length ? "" : "没有可撤销的修改") },
    { id: "redo", label: "重做", shortcut: "Ctrl+Shift+Z", reason: needsProject.value || (session.value?.redoStack.length ? "" : "没有可重做的修改") },
  ])
  const changes = computed<ProjectChange[]>(() => Array.from(session.value?.changes.values() ?? []))

  async function refreshRecent(): Promise<void> {
    if (!getElectronVersion()) return
    recentProjects.value = await listRecentProjects()
  }

  async function removeRecent(filePath: string): Promise<void> {
    if (!getElectronVersion()) return
    recentProjects.value = await removeRecentProject(filePath)
  }

  async function clearRecent(): Promise<void> {
    if (!getElectronVersion()) return
    recentProjects.value = await clearRecentProjects()
  }

  async function refreshSpace(): Promise<void> {
    const project = session.value
    if (!project || !getElectronVersion()) {
      spaceReport.value = null
      return
    }
    const requestId = ++spaceRequestId
    try {
      const result = await measureRomSpace(project)
      if (requestId !== spaceRequestId || session.value !== project) return
      if (result.code === "OK") spaceReport.value = result.data
    } catch {
      // 预留空间测量失败时不覆盖已有编辑状态。
    }
  }

  function scheduleSpaceMeasure(immediate = false): void {
    if (spaceTimer !== null) {
      window.clearTimeout(spaceTimer)
      spaceTimer = null
    }
    if (!session.value) {
      spaceReport.value = null
      return
    }
    if (immediate) {
      void refreshSpace()
      return
    }
    spaceTimer = window.setTimeout(() => {
      spaceTimer = null
      void refreshSpace()
    }, 220)
  }

  watch(revision, () => scheduleSpaceMeasure(false))

  function applySessionData(data: SessionData): void {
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
    scheduleSpaceMeasure(true)
  }

  function commitActiveInput(): void {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }

  async function openWith(
    loader: () => Promise<ProjectResult<SessionData>>,
  ): Promise<ProjectResult<SessionData>["code"] | null> {
    if (busy.value || !getElectronVersion()) return null
    commitActiveInput()
    busy.value = true
    notice.value = ""
    try {
      if (session.value?.dirty) {
        const leave = await prepareProjectLeave({ document: session.value.serialize() })
        if (leave.code !== "OK") {
          if (leave.code !== "CANCELED") notice.value = leave.message
          return leave.code
        }
        if (leave.data.saved) session.value.markSaved(leave.data.name)
      }
      const result = await loader()
      if (result.code === "CANCELED") return result.code
      if (result.code !== "OK") {
        notice.value = result.message
        if (result.code === "NOT_FOUND") await refreshRecent()
        return result.code
      }
      applySessionData(result.data)
      await refreshRecent()
      return result.code
    } catch (error) {
      console.error("Project open failed", error instanceof Error ? error.name : "UnknownError")
      notice.value = "工程操作失败，请检查桌面服务后重试。"
      return null
    } finally {
      busy.value = false
    }
  }

  async function confirmTabClose(fields: ReadonlySet<string>, labels: string[]): Promise<boolean> {
    const project = session.value
    if (!project || busy.value || !fields.size || !labels.length) return false
    busy.value = true
    notice.value = ""
    try {
      const snapshot = project.snapshotFor(fields)
      const result = await prepareProjectLeave({
        document: project.serialize(snapshot),
        tabs: { count: labels.length, label: labels[0]! },
      })
      if (result.code !== "OK") {
        if (result.code !== "CANCELED") notice.value = result.message
        return false
      }
      if (result.data.saved) project.markSaved(result.data.name, snapshot)
      else {
        project.discardUnsaved(fields)
        revision.value++
      }
      return true
    } catch (error) {
      console.error("Tab close failed", error instanceof Error ? error.name : "UnknownError")
      notice.value = "关闭标签失败，请检查工程后重试。"
      return false
    } finally {
      busy.value = false
    }
  }

  function openRecent(filePath: string): Promise<void> {
    return openWith(() => openRecentProject(filePath)).then(() => undefined)
  }

  function openDropped(file: File): Promise<void> {
    return openWith(() => openDroppedProject(file)).then(() => undefined)
  }

  function openPending(): Promise<ProjectResult<SessionData>["code"] | null> {
    return openWith(() => openPendingProject())
  }

  async function initializeProject(): Promise<void> {
    if (!getElectronVersion()) return
    await refreshRecent()
    if (busy.value || session.value) return
    const pendingCode = await openPending()
    if (pendingCode !== "CANCELED" || busy.value || session.value) return
    const last = recentProjects.value[0]
    if (!last) return
    await openWith(() => openRecentProject(last.path))
  }

  function edit(change: ProjectEdit): void {
    if (busy.value || !session.value) return
    try {
      session.value.edit(change)
      notice.value = ""
      revision.value++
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
      revision.value++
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
      revision.value++
    } catch (error) {
      notice.value = error instanceof Error ? error.message : "随机替换失败。"
    }
  }

  async function execute(action: ProjectAction): Promise<void> {
    if (action.reason || busy.value) return
    const command = action.id
    if (command === "create" || command === "open") {
      await openWith(() => createOrOpenProject(command))
      return
    }
    if (command === "undo" || command === "redo") {
      if (!session.value) return
      const stack = command === "undo" ? session.value.undoStack : session.value.redoStack
      const operation = stack.at(-1)
      if (!operation) return
      const first = operation.after[0]!
      session.value[command]()
      onSelect(changeModule(first), first)
      notice.value = ""
      revision.value++
      return
    }
    commitActiveInput()
    if (command === "save" || command === "save-as") activeSave = { quitAfter: false }
    let shouldQuit = false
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
      if (command === "close") {
        session.value = null
        spaceReport.value = null
      } else if (command === "export") {
        notice.value = `已导出 ${data.name}`
      } else if (session.value) {
        session.value.markSaved(data.name)
        notice.value = "工程已保存"
        if (command === "save-as") await refreshRecent()
        shouldQuit = Boolean(activeSave?.quitAfter)
      }
    } catch (error) {
      console.error("Project request failed", error instanceof Error ? error.name : "UnknownError")
      notice.value = "工程操作失败，请检查桌面服务后重试。"
    } finally {
      busy.value = false
      activeSave = null
    }
    if (shouldQuit) window.close()
  }

  async function prepareInstall(): Promise<string> {
    commitActiveInput()
    if (busy.value) return "正在处理工程，请稍后再安装。"
    if (!session.value?.dirty) return ""
    const save = actions.value.find(action => action.id === "save")!
    await execute(save)
    return session.value?.dirty ? notice.value || "工程尚未保存，已暂停安装。" : ""
  }

  async function requestQuit(): Promise<void> {
    if (busy.value) {
      if (activeSave) activeSave.quitAfter = true
      return
    }
    commitActiveInput()
    if (session.value?.dirty) {
      await execute(actions.value.find(action => action.id === "close")!)
      if (session.value) return
    }
    window.close()
  }

  function guardClose(event: BeforeUnloadEvent): void {
    commitActiveInput()
    if (session.value?.dirty || busy.value) {
      event.preventDefault()
      event.returnValue = false
    }
  }

  onMounted(() => {
    window.addEventListener("beforeunload", guardClose)
    stopCloseListener = onCloseRequested(requestQuit)
    void initializeProject()
    stopExternalListener = onExternalProject(() => {
      void openPending()
    })
  })
  onBeforeUnmount(() => {
    window.removeEventListener("beforeunload", guardClose)
    stopCloseListener?.()
    stopExternalListener?.()
    if (spaceTimer !== null) window.clearTimeout(spaceTimer)
  })
  return {
    session, busy, notice, changes, actions, history, recentProjects, spaceReport, prepareInstall,
    edit, fillMoves, randomize, execute, requestQuit, confirmTabClose, openRecent, openDropped, removeRecent, clearRecent, refreshSpace,
  }
}

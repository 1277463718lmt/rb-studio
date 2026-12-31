import type { ProjectCommand, ProjectLeaveRequest, ProjectResult, RecentProject, ScriptRequest, Theme } from "@shared/ipc/desktop"
import type { RomSpaceReport } from "@/core/project/document"
import type { ProjectSession } from "@/core/project/session"
import type { PokemonArtwork } from "@/core/pokemon/artwork"

export function getElectronVersion(): string | undefined {
  return window.RBStudioDesktop?.versions?.electron
}

export function getRuntimeInfo() {
  const desktop = window.RBStudioDesktop
  if (!desktop) return undefined
  const platforms: Record<string, string> = { win32: "Windows", darwin: "macOS", linux: "Linux" }
  return {
    system: platforms[desktop.platform] ?? desktop.platform,
    electron: desktop.versions.electron,
    chromium: desktop.versions.chrome,
  }
}

export async function listRecentProjects(): Promise<RecentProject[]> {
  try {
    const result = await window.RBStudioDesktop?.listRecentProjects()
    return result?.code === "OK" ? result.data : []
  } catch {
    return []
  }
}

export async function removeRecentProject(filePath: string): Promise<RecentProject[]> {
  const result = await window.RBStudioDesktop?.removeRecentProject(filePath)
  return result?.code === "OK" ? result.data : []
}

export async function clearRecentProjects(): Promise<RecentProject[]> {
  const result = await window.RBStudioDesktop?.clearRecentProjects()
  return result?.code === "OK" ? result.data : []
}

export async function createOrOpenProject(command: "create" | "open") {
  const desktop = window.RBStudioDesktop
  if (!desktop) throw new Error("请在桌面端使用工程功能。")
  return command === "create" ? desktop.createProject() : desktop.openProject()
}

export async function prepareProjectLeave(request: ProjectLeaveRequest) {
  if (!window.RBStudioDesktop) throw new Error("请在桌面端使用工程功能。")
  return window.RBStudioDesktop.prepareProjectLeave(request)
}

export async function openRecentProject(filePath: string) {
  if (!window.RBStudioDesktop) throw new Error("请在桌面端打开工程。")
  return window.RBStudioDesktop.openRecentProject(filePath)
}

export async function openDroppedProject(file: File) {
  if (!window.RBStudioDesktop) throw new Error("请在桌面端打开工程。")
  return window.RBStudioDesktop.openDroppedProject(file)
}

export async function openPendingProject() {
  if (!window.RBStudioDesktop) return { code: "CANCELED" as const }
  try {
    return await window.RBStudioDesktop.openPendingProject()
  } catch {
    return { code: "CANCELED" as const }
  }
}

export async function measureRomSpace(session: ProjectSession): Promise<ProjectResult<RomSpaceReport>> {
  if (!window.RBStudioDesktop) return { code: "CANCELED" }
  return window.RBStudioDesktop.measureRomSpace(session.serialize())
}

export function onExternalProject(listener: () => void): () => void {
  return window.RBStudioDesktop?.onExternalProject(listener) ?? (() => undefined)
}

export function onCloseRequested(listener: () => void): () => void {
  return window.RBStudioDesktop?.onCloseRequested(listener) ?? (() => undefined)
}

export async function previewScript(request: ScriptRequest) {
  const result = await window.RBStudioDesktop?.previewScript(request)
  if (!result || result.code === "CANCELED") throw new Error("脚本预览不可用。")
  if (result.code !== "OK") throw new Error(result.message)
  return result.data.script
}

export async function importItemArtwork() {
  if (!window.RBStudioDesktop) throw new Error("请在桌面端替换图标。")
  return window.RBStudioDesktop.importItemArtwork()
}

export async function exportItemArtwork(id: number, artwork: string) {
  if (!window.RBStudioDesktop) throw new Error("请在桌面端导出图标。")
  return window.RBStudioDesktop.exportItemArtwork(id, artwork)
}

export async function importPokemonArtwork(id: number) {
  if (!window.RBStudioDesktop) throw new Error("请在桌面端替换宝可梦图片。")
  return window.RBStudioDesktop.importPokemonArtwork(id)
}

export async function exportPokemonArtwork(id: number, artwork: PokemonArtwork) {
  if (!window.RBStudioDesktop) throw new Error("请在桌面端导出宝可梦图片。")
  return window.RBStudioDesktop.exportPokemonArtwork(id, artwork)
}

/** 通知主进程同步原生窗口主题；浏览器预览时只切换页面主题。 */
export function setWindowTheme(theme: Theme): void {
  window.RBStudioDesktop?.setWindowTheme(theme)
}

/**
 * 将工程命令路由至受限的 preload 桥接。
 * 保存和导出会序列化当前会话，关闭时只提交未保存的文档。
 *
 * @throws {Error} 桌面桥接不可用时抛出；操作结果及文件错误通过 ProjectResult 返回。
 */
export async function runProjectCommand(command: Exclude<ProjectCommand, "create" | "open">, session: ProjectSession | null): Promise<ProjectResult<{ name: string }>> {
  const desktop = window.RBStudioDesktop
  if (!desktop) throw new Error("请在桌面端使用工程功能。")
  if (!session) return { code: "NO_PROJECT", message: "请先新建或打开工程。" }
  switch (command) {
    case "close": return desktop.closeProject(session.dirty ? session.serialize() : null)
    case "save": return desktop.saveProject(session.serialize())
    case "save-as": return desktop.saveProjectAs(session.serialize())
    case "export": return desktop.exportRom(session.serialize())
    default: throw new Error("不支持的工程操作。")
  }
}

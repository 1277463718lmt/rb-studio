import type { ProjectDocument, RomSpaceReport } from "../../desktop/src/core/project/document.js"
import type { PokemonArtwork } from "../../desktop/src/core/pokemon/artwork.js"
import type { SessionData } from "../../desktop/src/core/project/session.js"
import type { ScriptPreview } from "../../desktop/src/core/script/analyze.js"
import type { EventKind } from "../../desktop/src/core/event/events.js"
import type { UpdateBridge } from "./updater.js"

export interface ProjectLeaveRequest {
  document: ProjectDocument
  tabs?: { count: number; label: string }
}

export interface ScriptRequest {
  document: ProjectDocument
  map: number
  kind: EventKind
  slot: number
  address?: number
}

export interface RecentProject {
  path: string
  name: string
  directory: string
  openedAt: number
}

export type Theme = "dark" | "light"

/** 主进程允许处理的固定工程命令白名单，命令名同时用于 IPC 通道版本化。 */
export const projectCommands = ["create", "open", "save", "save-as", "export", "close"] as const
export type ProjectCommand = typeof projectCommands[number]
export const projectExtraCommands = [
  "recent", "remove-recent", "clear-recent", "open-recent", "open-file", "open-pending", "prepare-leave", "space",
] as const
export type ProjectExtraCommand = typeof projectExtraCommands[number]
export const artworkCommands = ["import-artwork", "export-artwork", "import-pokemon-artwork", "export-pokemon-artwork"] as const
export type ArtworkCommand = typeof artworkCommands[number]
export type ProjectErrorCode = "BUSY" | "INVALID_REQUEST" | "BASE_UNAVAILABLE" | "NO_PROJECT" | "INVALID_EXTENSION" | "INVALID_PROJECT" | "INVALID_ARTWORK" | "EXISTS" | "PROJECT_CHANGED" | "NOT_FOUND" | "IO_ERROR"

/** 桌面工程命令的可判别响应；取消不会携带数据，失败不会携带成功结果。 */
export type ProjectResult<Data = SessionData | { name: string }> =
  | { code: "OK"; data: Data }
  | { code: "CANCELED" }
  | { code: ProjectErrorCode; message: string }

/** preload 暴露给 renderer 的最小桌面能力集合，不包含原始 IPC 或文件系统访问。 */
export interface RBStudioDesktop {
  updater: UpdateBridge
  platform: string
  versions: { chrome: string; electron: string }
  setWindowTheme(theme: Theme): void
  createProject(): Promise<ProjectResult<SessionData>>
  openProject(): Promise<ProjectResult<SessionData>>
  openRecentProject(filePath: string): Promise<ProjectResult<SessionData>>
  openDroppedProject(file: File): Promise<ProjectResult<SessionData>>
  openPendingProject(): Promise<ProjectResult<SessionData>>
  listRecentProjects(): Promise<ProjectResult<RecentProject[]>>
  removeRecentProject(filePath: string): Promise<ProjectResult<RecentProject[]>>
  clearRecentProjects(): Promise<ProjectResult<RecentProject[]>>
  measureRomSpace(document: ProjectDocument): Promise<ProjectResult<RomSpaceReport>>
  onExternalProject(listener: () => void): () => void
  onCloseRequested(listener: () => void): () => void
  prepareProjectLeave(request: ProjectLeaveRequest): Promise<ProjectResult<{ name: string; saved: boolean }>>
  closeProject(unsaved: ProjectDocument | null): Promise<ProjectResult<{ name: string }>>
  saveProject(document: ProjectDocument): Promise<ProjectResult<{ name: string }>>
  saveProjectAs(document: ProjectDocument): Promise<ProjectResult<{ name: string }>>
  exportRom(document: ProjectDocument): Promise<ProjectResult<{ name: string }>>
  previewScript(request: ScriptRequest): Promise<ProjectResult<{ name: string; script: ScriptPreview }>>
  importItemArtwork(): Promise<ProjectResult<{ name: string; artwork: string }>>
  exportItemArtwork(id: number, artwork: string): Promise<ProjectResult<{ name: string }>>
  importPokemonArtwork(id: number): Promise<ProjectResult<{ name: string; artwork: PokemonArtwork }>>
  exportPokemonArtwork(id: number, artwork: PokemonArtwork): Promise<ProjectResult<{ name: string }>>
}

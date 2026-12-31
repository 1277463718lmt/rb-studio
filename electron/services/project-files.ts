import fs from "node:fs/promises"
import path from "node:path"
import { createHash, randomUUID } from "node:crypto"
import type { MessageBoxSyncOptions, OpenDialogOptions, SaveDialogOptions } from "electron"
import { createDocument, measureRomSpace, validateDocument, buildRom, type ProjectDocument, type RomSpaceReport } from "#core/project/document.js"
import { profile } from "#core/profiles/run-bun.js"
import { readSpecies, type Species } from "#core/pokemon/stats.js"
import { readItems, type Item } from "#core/item/items.js"
import { readMoves, type Move } from "#core/move/moves.js"
import { validateMoveAnimationTable } from "#core/move/animations.js"
import { readTypeChart, type Multiplier } from "#core/pokemon/type-chart.js"
import { readWorld, type WorldData } from "#core/world/records.js"
import { readWild, type WildChange } from "#core/wild/encounters.js"
import { readTrainerPortraits, readTrainers, type Trainer } from "#core/world/trainers.js"
import { readSprites, type ObjectSprite } from "#core/event/sprites.js"
import { readMaps, type MapEntry } from "#core/map/map-repository.js"
import { exportArtworkArchive, importArtworkArchive } from "#core/item/artwork-archive.js"
import { exportPokemonArchive, importPokemonArchive } from "#core/pokemon/artwork-archive.js"
import { maxArchiveSize } from "#core/rom/artwork-archive.js"
import type { SessionData } from "#core/project/session.js"
import type { ArtworkCommand, ProjectCommand, ProjectErrorCode, ProjectExtraCommand, ProjectLeaveRequest, ProjectResult, RecentProject, ScriptRequest } from "#shared/ipc/desktop.js"
import { analyzeScript, type ScriptPreview } from "#core/script/analyze.js"
import { eventKinds, readEvents } from "#core/event/events.js"
import { pointer } from "#core/map/map-pointer.js"
import { appPaths } from "../paths.js"
import { createRecentProjects, type RecentProjectsStore } from "./recent-projects.js"

const maxProjectSize = 4 * 1024 * 1024

class ProjectError extends Error {
  constructor(readonly projectCode: ProjectErrorCode, message: string, cause?: unknown) {
    super(message, { cause })
  }
}

interface ProjectBase {
  base: Uint8Array
  species: Species[]
  items: Item[]
  moves: Move[]
  typeChart: Multiplier[]
  world: WorldData
  maps: MapEntry[]
  trainers?: Trainer[]
  trainerPortraits?: SessionData["trainerPortraits"]
  sprites?: (ObjectSprite | null)[]
  wild: WildChange[]
}

interface ActiveProject {
  filename: string
  text: string
}

function failure(code: ProjectErrorCode, message: string, cause?: unknown): ProjectError {
  return new ProjectError(code, message, cause)
}

function hash(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex")
}

/**
 * 加载随应用打包的只读底版，并先验证底版指纹。
 * 返回的底版供所有编辑和导出操作读取；调用者不得将编辑结果写回该底版。
 *
 * @throws {ProjectError} 缺少资源、指纹不匹配或数据表解析失败时抛出。
 */
export async function loadBase(): Promise<ProjectBase> {
  const directory = appPaths.resources
  let base
  try {
    base = await fs.readFile(path.join(directory, "rom", "base.gba"))
    if (hash(base) !== profile.sha256) throw new Error("BASE_HASH_MISMATCH")
  } catch (cause) {
    throw failure("BASE_UNAVAILABLE", `底版缺失或校验失败，请检查 resources/rom/base.gba（${profile.name} 原版）。`, cause)
  }
  try {
    validateMoveAnimationTable(base)
    const species = readSpecies(base)
    const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
    return {
      base, species, items: readItems(base), moves: readMoves(base), typeChart: readTypeChart(base), world: readWorld(base),
      maps: readMaps(base), wild: readWild(view), trainers: readTrainers(view), trainerPortraits: readTrainerPortraits(view), sprites: readSprites(view),
    }
  } catch (cause) {
    throw failure("BASE_UNAVAILABLE", "无法解析底版中的宝可梦、道具、技能、属性克制、商店、地图或遭遇数据。", cause)
  }
}

function checkExtension(filename: string, extension: string): void {
  if (path.extname(filename).toLowerCase() !== extension) {
    throw failure("INVALID_EXTENSION", `请选择 ${extension} 文件。`)
  }
}

async function readProject(filename: string): Promise<string> {
  checkExtension(filename, ".rbproj")
  const info = await fs.lstat(filename)
  if (!info.isFile() || info.size > maxProjectSize) {
    throw failure("INVALID_PROJECT", "请选择不超过 4 MiB 的工程文件。")
  }
  return fs.readFile(filename, "utf8")
}

// 使用 wx 拒绝覆盖已存在文件，并在报告成功前同步写入、关闭后回读校验。
async function writeNew(filename: string, data: string | Uint8Array): Promise<void> {
  const handle = await fs.open(filename, "wx")
  try {
    try {
      await handle.writeFile(data)
      await handle.sync()
    } finally {
      await handle.close()
    }
    if (hash(await fs.readFile(filename)) !== hash(data)) throw new Error("VERIFY_FAILED")
  } catch (cause) {
    await fs.unlink(filename).catch(() => console.warn("PROJECT_CLEANUP_FAILED"))
    throw cause
  }
}

async function replaceFile(filename: string, data: Uint8Array): Promise<void> {
  const temporary = path.join(path.dirname(filename), `.${path.basename(filename)}.${randomUUID()}.tmp`)
  await writeNew(temporary, data)
  try {
    await fs.rename(temporary, filename)
  } catch (cause) {
    await fs.unlink(temporary).catch(() => console.warn("PROJECT_CLEANUP_FAILED"))
    throw cause
  }
}

function projectText(document: ProjectDocument): string {
  const text = JSON.stringify(document, null, 2) + "\n"
  if (Buffer.byteLength(text) > maxProjectSize) throw failure("INVALID_PROJECT", "工程超过 4 MiB，请减少修改后再保存。")
  return text
}

async function replaceProject(active: ActiveProject, text: string): Promise<void> {
  const temporary = path.join(path.dirname(active.filename), `.${randomUUID()}.tmp`)
  await writeNew(temporary, text)
  try {
    if (await readProject(active.filename) !== active.text) {
      throw failure("PROJECT_CHANGED", "工程已被其他程序修改，请另存为新工程。")
    }
    // 先写入并验证同目录临时文件，再确认原文件快照未变，避免覆盖用户的外部修改。
    await fs.rename(temporary, active.filename)
  } catch (cause) {
    await fs.unlink(temporary).catch(() => console.warn("PROJECT_CLEANUP_FAILED"))
    throw cause
  }
}

export interface ProjectDialogs {
  showMessageBoxSync(options: MessageBoxSyncOptions): number
  showSaveDialog(options: SaveDialogOptions): Promise<{ canceled?: boolean; filePath?: string }>
  showOpenDialog(options: OpenDialogOptions): Promise<{ canceled?: boolean; filePaths: string[] }>
}

export interface ProjectFilesOptions {
  recent?: RecentProjectsStore
  takePendingPath?: () => string | null
}

type ProjectOperation = ProjectCommand | ProjectExtraCommand | ArtworkCommand | "script"
type ProjectOperationData = SessionData | { name: string; script?: ScriptPreview } | { name: string; saved: boolean } | RecentProject[] | RomSpaceReport

/**
 * 为单个窗口创建隔离的工程文件会话。
 * 新建、另存和 ROM 导出均独占创建目标文件；保存现有工程前会检查磁盘快照，
 * 发现外部修改时拒绝覆盖。传入的对话框和底版加载器用于绑定窗口与测试。
 */
export function createProjectFiles(dialog: ProjectDialogs, getBase: typeof loadBase = loadBase, options: ProjectFilesOptions = {}) {
  let active: ActiveProject | null = null
  let resources: ProjectBase | null = null
  const recent = options.recent ?? createRecentProjects(null)
  const projectFilters = [{ name: "RB Studio 工程", extensions: ["rbproj"] }]
  const artworkFilters = [{ name: "图片压缩包", extensions: ["zip"] }]

  async function selectTarget(title: string, defaultPath: string, exportRom = false): Promise<string | null> {
    const filters = exportRom ? [{ name: "GBA ROM", extensions: ["gba"] }] : projectFilters
    const result = await dialog.showSaveDialog({ title, defaultPath, filters })
    if (result.canceled) return null
    if (!result.filePath) return null
    checkExtension(result.filePath, exportRom ? ".gba" : ".rbproj")
    return result.filePath
  }

  function artworkSpecies(id: unknown): Species {
    if (typeof id !== "number" || !Number.isInteger(id) || id < 1 || id > profile.speciesCount || !resources?.species[id - 1]) {
      throw failure("INVALID_REQUEST", "无效的宝可梦编号。")
    }
    return resources.species[id - 1]!
  }

  async function importArtwork(pokemon?: Species) {
    const title = pokemon ? "替换宝可梦图片" : "替换图标"
    const result = await dialog.showOpenDialog({ title, properties: ["openFile"], filters: artworkFilters })
    const [filename] = result.filePaths
    if (result.canceled || !filename) return null
    checkExtension(filename, ".zip")
    const info = await fs.lstat(filename)
    if (!info.isFile() || info.size > maxArchiveSize) throw failure("INVALID_ARTWORK", "请选择不超过 256 KiB 的图片 ZIP。")
    const bytes = await fs.readFile(filename)
    try {
      const artwork = pokemon ? importPokemonArchive(bytes, pokemon.details) : importArtworkArchive(bytes)
      return { name: path.basename(filename), artwork }
    } catch (cause) {
      const message = cause instanceof Error && /[\u4e00-\u9fff]/.test(cause.message) ? cause.message : "压缩包或图片数据损坏。"
      throw failure("INVALID_ARTWORK", message, cause)
    }
  }

  async function exportArtwork(input: unknown, kind: "item" | "pokemon") {
    if (!input || typeof input !== "object" || Object.keys(input).length !== 2 || !("id" in input) || !("artwork" in input)) {
      throw failure("INVALID_REQUEST", "无效的图片导出请求。")
    }
    const pokemon = kind === "pokemon" ? artworkSpecies(input.id) : null
    if (!pokemon && (typeof input.id !== "number" || !Number.isInteger(input.id) || input.id < 0 || input.id >= profile.itemCount ||
      typeof input.artwork !== "string")) throw failure("INVALID_REQUEST", "无效的图标导出请求。")
    let bytes: Uint8Array
    try {
      bytes = pokemon ? exportPokemonArchive(input.artwork, pokemon.details, pokemon.iconPalette) : exportArtworkArchive(input.artwork as string)
    } catch (cause) {
      throw failure("INVALID_ARTWORK", "无法导出，请检查图片和调色板。", cause)
    }
    const defaultPath = `${kind}-${String(input.id).padStart(4, "0")}.zip`
    const title = pokemon ? "导出宝可梦图片" : "导出图标"
    const result = await dialog.showSaveDialog({ title, defaultPath, filters: artworkFilters })
    if (result.canceled || !result.filePath) return null
    checkExtension(result.filePath, ".zip")
    await writeNew(result.filePath, bytes)
    return { name: path.basename(result.filePath) }
  }

  async function openProjectAt(filename: string, removeRecentOnMissing = false): Promise<SessionData> {
    resources ??= await getBase()
    const { base, species, items, moves, typeChart, world, maps, wild, trainers, trainerPortraits, sprites } = resources
    let text: string
    try {
      text = await readProject(filename)
    } catch (cause) {
      const code = cause instanceof Error && "code" in cause ? cause.code : undefined
      if (code === "ENOENT") {
        if (removeRecentOnMissing) {
          await recent.remove(filename)
          throw failure("NOT_FOUND", "工程文件不存在或已被移动，已从最近列表移除。", cause)
        }
        throw failure("NOT_FOUND", "工程文件不存在或无法访问。", cause)
      }
      throw cause
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch (cause) {
      throw failure("INVALID_PROJECT", "工程文件已损坏，请打开有效的 .rbproj 文件。", cause)
    }
    let document: ProjectDocument
    try {
      document = validateDocument(parsed, base)
    } catch (cause) {
      throw failure("INVALID_PROJECT", cause instanceof Error ? cause.message : "工程内容异常。", cause)
    }
    await recent.record(filename)
    active = { filename: path.resolve(filename), text }
    return { name: path.basename(active.filename), species, items, moves, typeChart, world, maps, wild, trainers, trainerPortraits, sprites, document }
  }

  async function run(
    command: ProjectOperation,
    input?: unknown,
  ): Promise<ProjectOperationData | null> {
    if (command === "open") {
      const result = await dialog.showOpenDialog({
        title: "打开工程", properties: ["openFile"], filters: projectFilters,
      })
      if (result.canceled) return null
      const [filename] = result.filePaths
      if (!filename) return null
      return openProjectAt(filename)
    }

    if (command === "open-recent") {
      if (typeof input !== "string" || !path.isAbsolute(input)) {
        throw failure("INVALID_REQUEST", "无效的最近工程路径。")
      }
      const entry = await recent.find(input)
      if (!entry) throw failure("INVALID_REQUEST", "该工程不在最近打开列表中。")
      return openProjectAt(entry.path, true)
    }

    if (command === "open-file") {
      if (typeof input !== "string" || !path.isAbsolute(input)) {
        throw failure("INVALID_EXTENSION", "请拖入本地 .rbproj 工程文件。")
      }
      return openProjectAt(input)
    }

    if (command === "open-pending") {
      const pending = options.takePendingPath?.() ?? null
      if (!pending) return null
      return openProjectAt(pending)
    }

    if (command === "create") {
      resources ??= await getBase()
      const { species, items, moves, typeChart, world, maps, wild, trainers, trainerPortraits, sprites } = resources
      const filename = await selectTarget("新建工程", "新工程.rbproj")
      if (!filename) return null
      const document = createDocument()
      const text = projectText(document)
      await writeNew(filename, text)
      await recent.record(filename)
      active = { filename: path.resolve(filename), text }
      return { name: path.basename(active.filename), species, items, moves, typeChart, world, maps, wild, trainers, trainerPortraits, sprites, document }
    }

    if (!resources || !active) throw failure("NO_PROJECT", "请先新建或打开工程。")
    const { base, maps } = resources
    function validate(document: unknown): ProjectDocument {
      try {
        return validateDocument(document, base)
      } catch (cause) {
        throw failure("INVALID_PROJECT", cause instanceof Error ? cause.message : "工程内容异常。", cause)
      }
    }
    if (command === "script") {
      const request = input as ScriptRequest
      const entry = maps.find(map => map.id === request?.map)
      if (!entry || !eventKinds.includes(request.kind) || request.kind === "warp" || !Number.isInteger(request.slot)) throw failure("INVALID_REQUEST", "无效的脚本来源。")
      try {
        const preview = buildRom(request.document, base)
        const view = new DataView(preview.buffer)
        const event = readEvents(view, pointer(view, entry.headerOffset + 4, 20))[request.kind][request.slot]
        if (!event?.script || (request.kind === "bg" && event.kind >= 7)) throw new Error("当前事件没有脚本。")
        return { name: path.basename(active.filename), script: analyzeScript(preview, request.address ?? event.script) }
      } catch (cause) {
        throw failure("INVALID_REQUEST", cause instanceof Error ? cause.message : "脚本预览失败。", cause)
      }
    }
    if (command === "close" || command === "prepare-leave") {
      const name = path.basename(active.filename)
      let saved = false
      const request = command === "prepare-leave" ? input as ProjectLeaveRequest : undefined
      const tabs = request?.tabs
      if (command === "prepare-leave" && (!request?.document || typeof request.document !== "object" ||
        (tabs !== undefined && (!tabs || !Number.isSafeInteger(tabs.count) || tabs.count < 1 ||
          typeof tabs.label !== "string" || tabs.label.length > 512)))) {
        throw failure("INVALID_REQUEST", "无效的保存确认请求。")
      }
      if (input !== null) {
        const target = !tabs ? `「${name}」` : tabs.count === 1 ? `标签「${tabs.label}」` : `所选的 ${tabs.count} 个未保存标签`
        const choice = dialog.showMessageBoxSync({
          type: "question", title: "RB Studio", message: `是否保存对${target}的修改？`,
          detail: tabs ? "仅处理待关闭标签的修改，共享数据会同步更新。选择“不保存”将恢复到上次保存的状态。" : "如果不保存，上次保存后的修改将会丢失。",
          buttons: ["保存", "不保存", "取消"], defaultId: 0, cancelId: 2,
        })
        if (choice === 0) {
          const text = projectText(validate(request?.document ?? input))
          await replaceProject(active, text)
          active.text = text
          saved = true
        } else if (choice !== 1) return null
      }
      if (command === "prepare-leave") return { name, saved }
      active = null
      resources = null
      return { name }
    }
    if (command === "import-artwork") return importArtwork()
    if (command === "export-artwork") return exportArtwork(input, "item")
    if (command === "import-pokemon-artwork") return importArtwork(artworkSpecies(input))
    if (command === "export-pokemon-artwork") return exportArtwork(input, "pokemon")
    const document = validate(input)
    if (command === "export") {
      const target = await selectTarget("导出 ROM", `${path.parse(active.filename).name}.gba`, true)
      if (!target) return null
      await replaceFile(target, buildRom(document, base))
      return { name: path.basename(target) }
    }

    const text = projectText(document)
    const filename = command === "save" ? active.filename : await selectTarget("工程另存为", `${path.parse(active.filename).name} - 副本.rbproj`)
    if (!filename) return null
    if (command === "save") await replaceProject(active, text)
    else await writeNew(filename, text)
    active = { filename: path.resolve(filename), text }
    if (command === "save-as") await recent.record(active.filename)
    return { name: path.basename(active.filename) }
  }

  let busy = false
  return async (command: ProjectOperation, input?: unknown): Promise<ProjectResult<ProjectOperationData>> => {
    if (command === "recent") {
      return { code: "OK", data: await recent.list() }
    }
    if (command === "remove-recent") {
      if (typeof input !== "string" || !input) return { code: "INVALID_REQUEST", message: "无效的最近工程路径。" }
      return { code: "OK", data: await recent.remove(input) }
    }
    if (command === "clear-recent") {
      return { code: "OK", data: await recent.clear() }
    }
    if (command === "space") {
      if (!active || !resources) return { code: "NO_PROJECT", message: "请先新建或打开工程。" }
      try {
        return { code: "OK", data: measureRomSpace(input, resources.base) }
      } catch (error) {
        const message = error instanceof Error ? error.message : "无法计算 ROM 预留空间。"
        return { code: "INVALID_PROJECT", message }
      }
    }
    if (busy) return { code: "BUSY", message: "工程操作进行中，请稍后再试。" }
    busy = true
    try {
      const data = await run(command, input)
      return data ? { code: "OK", data } : { code: "CANCELED" }
    } catch (error) {
      if (error instanceof ProjectError) return { code: error.projectCode, message: error.message }
      const code = error instanceof Error && "code" in error ? error.code : "IO_ERROR"
      if (code === "EEXIST") return { code: "EXISTS", message: "目标已存在，请选择新的文件名。" }
      console.error("Project operation failed", command, code)
      return { code: "IO_ERROR", message: "文件操作失败，请检查路径、磁盘空间和读写权限。" }
    } finally {
      busy = false
    }
  }
}


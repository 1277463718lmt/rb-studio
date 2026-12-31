import { profile } from "../profiles/run-bun.js"
import {
  isMoveAnimationChange, moveAnimationField, moveFields, moveNameField, readMoveValue, validateMoveChange,
  writeMoveChange, type MoveChange,
} from "../move/moves.js"
import { moveAnimationOffset, validateMoveAnimationChange, writeMoveAnimationChange } from "../move/animations.js"
import { statOffset, stats, type PokemonStatKey } from "../pokemon/stats.js"
import { normalizeSpeciesChanges, writeSpeciesChange, type SpeciesChange } from "../pokemon/details.js"
import { isArtworkField } from "../pokemon/artwork.js"
import { normalizeTypeChanges, writeTypeChange, type TypeChange } from "../pokemon/type-chart.js"
import { allItemFields, encodeItemText, isItemTextField, numericItemFields, itemOffset, readItemNumber, readItemText, type ItemChange } from "../item/items.js"
import { isBerryField, readBerry, validateYield, type BerryValues } from "../item/berry.js"
import { artworkBytes, readItemArtwork, writeItemArtwork } from "../item/icon.js"
import { FreeSpace, romFreeSpaceTotal } from "../rom/free-space.js"
import { isWildChange, normalizeWildChanges, writeWild, type WildChange } from "../wild/encounters.js"
import { isWorldChange, normalizeWorldChanges, sameValue, worldModules, writeWorldChange, type WorldChange, type WorldModule } from "../world/records.js"
import { compactTrainerMoves, readTrainer, validateTrainer, writeTrainer, type TrainerChange } from "../world/trainers.js"
import { isMapChange, normalizeMapChanges, writeMaps, type MapChange } from "../map/changes.js"
import { checkKeys } from "../rom/fields.js"

export interface PokemonStatChange {
  id: number
  field: PokemonStatKey
  value: number
}

export type ProjectChange = PokemonStatChange | SpeciesChange | ItemChange | MoveChange | WorldChange | TypeChange | WildChange | TrainerChange | MapChange

export function isMoveChange(change: ProjectChange): change is MoveChange {
  return change.field === moveNameField.key || change.field === moveAnimationField || moveFields.some(field => field.key === change.field)
}

export function changeModule(change: ProjectChange): "move" | "item" | "pokemon" | "type-chart" | "wild" | "trainer" | "map" | WorldModule {
  if (isMapChange(change)) return "map"
  if (change.field === "trainer") return "trainer"
  if (isWildChange(change)) return "wild"
  if (change.field === "multiplier") return "type-chart"
  if (isWorldChange(change)) return worldModules[change.field]
  return isMoveChange(change) ? "move" : isItemChange(change) ? "item" : "pokemon"
}

export function isItemChange(change: ProjectChange): change is ItemChange {
  return allItemFields.some(field => field.key === change.field)
}

/** .rbproj 的稳定持久化结构；新增字段必须同时升级版本并提供兼容处理。 */
export interface ProjectDocument {
  format: typeof projectFormat
  /** 不兼容的工程数据结构变更必须提升该版本。 */
  version: number
  /** 创建工程时使用的原始底版 SHA-256。 */
  baseSha256: string
  /** 相对于指定底版的种族值净差异；等于原值的字段不应保留。 */
  changes: PokemonStatChange[]
  /** 道具属性、图片和文本差异。 */
  itemChanges: ItemChange[]
  /** 技能参数和动画来源。 */
  moveChanges: MoveChange[]
  worldChanges: WorldChange[]
  typeChanges: TypeChange[]
  speciesChanges: SpeciesChange[]
  wildChanges: WildChange[]
  trainerChanges: TrainerChange[]
  mapChanges: MapChange[]
}

const projectFormat = "rb-studio-project"
export const formatVersion = 1

// 正式版独立编号，避免与仅支持种族值的历史 v1 混淆。正式版 v1 沿用开发期最后一版的字段与校验规则。
const lastLegacyVersion = 17

function schemaRevision(format: unknown, version: unknown): number {
  if (format === projectFormat && version === formatVersion) return lastLegacyVersion
  if (format === "rb-studio" && typeof version === "number" && Number.isInteger(version) && version >= 1 && version <= lastLegacyVersion) {
    return version
  }
  throw new Error("工程格式或版本不受支持。")
}

/** 创建绑定当前 ROM 指纹的差异工程文档。 */
export function createDocument(changes: PokemonStatChange[] = [], itemChanges: ItemChange[] = [], moveChanges: MoveChange[] = []): ProjectDocument {
  return { format: projectFormat, version: formatVersion, baseSha256: profile.sha256, changes, itemChanges, moveChanges, worldChanges: [], typeChanges: [], speciesChanges: [], wildChanges: [], trainerChanges: [], mapChanges: [] }
}

/** 校验一条种族值修改（有效值为 1–255），返回其在 ROM 文件中的绝对字节偏移。 */
export function validateChange({ id, field, value }: PokemonStatChange): number {
  const offset = statOffset(id, field)
  if (!Number.isInteger(value) || value < 1 || value > 255) {
    throw new RangeError("种族值必须是 1 到 255 之间的整数。")
  }
  return offset
}

/** 校验道具编号和字段值，描述字段返回指针所在位置。 */
export function validateItemChange({ id, field, value }: ItemChange): number {
  const offset = itemOffset(id, field)
  if (field === "artwork") {
    artworkBytes(value)
    return offset
  }
  if (isItemTextField(field)) {
    if (typeof value !== "string") throw new Error("道具文本格式错误。")
    encodeItemText(field, value)
    return offset
  }
  const definition = numericItemFields.find(item => item.key === field)!
  const minimum = field === "pocket" ? 1 : 0
  if (typeof value !== "number" || !Number.isInteger(value) || value < minimum || value > definition.maximum) {
    throw new RangeError(`${definition.label}必须是 ${minimum} 到 ${definition.maximum} 之间的整数。`)
  }
  return offset
}

/**
 * 校验从工程文件或 IPC 收到的未知数据，并归一化为有效差异。
 * 重复字段、超出范围的值和不匹配的底版都会被拒绝；等于原值的记录会被移除。
 *
 * @param value 尚未信任的工程数据。
 * @param base 与工程指纹匹配的完整底版；仅用于校验和比较，不会被修改。
 * @throws {Error | RangeError} 工程结构、底版指纹或任一修改记录无效时抛出。
 */
export function validateDocument(value: unknown, base: Uint8Array): ProjectDocument {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("工程内容异常，请检查文件。")
  }
  const input = value as Partial<ProjectDocument>
  const revision = schemaRevision(input.format, input.version)
  if (input.baseSha256 !== profile.sha256 || base.length !== profile.size) {
    throw new Error("工程所需的原始 ROM 与当前底版不匹配。")
  }
  const itemChanges = revision === 1 ? [] : input.itemChanges
  const moveChanges = revision < 6 ? [] : input.moveChanges
  const fieldCount = 4 + [2, 6, 7, 8, 9, 12, 13, 13].filter(version => revision >= version).length
  if (Object.keys(value).length !== fieldCount || !Array.isArray(input.changes) ||
    !Array.isArray(moveChanges) || moveChanges.length > profile.moveCount * (moveFields.length + 1 + (revision >= 16 ? 1 : 0)) ||
    input.changes.length > profile.speciesCount * stats.length || !Array.isArray(itemChanges) ||
    itemChanges.length > profile.itemCount * allItemFields.length) {
    throw new Error("工程内容异常，请检查文件。")
  }
  const offsets = new Set<number>()
  const changes: PokemonStatChange[] = []
  for (const entry of input.changes) {
    if (!entry || typeof entry !== "object" || Object.keys(entry).length !== 3) throw new Error("修改记录格式错误。")
    if (typeof entry.id !== "number" || typeof entry.field !== "string" || typeof entry.value !== "number") {
      throw new Error("修改记录格式错误。")
    }
    const offset = validateChange(entry)
    if (offsets.has(offset)) throw new Error("同一个字段存在重复修改记录。")
    offsets.add(offset)
    if (entry.value !== base[offset]) changes.push(entry)
  }
  const normalizedItemChanges: ItemChange[] = []
  const yields = new Map<number, BerryValues>()
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
  const functions = new Set<number>([0])
  for (let id = 0; id < profile.itemCount; id++) functions.add(view.getUint32(itemOffset(id, "fieldUseFunc"), true))
  for (const entry of itemChanges) {
    if (!entry || typeof entry !== "object" || Object.keys(entry).length !== 3) throw new Error("道具修改记录格式错误。")
    if (typeof entry.id !== "number" || typeof entry.field !== "string" || (revision < 4 &&
      entry.field !== "price" && entry.field !== "flingPower" && !(revision === 3 && isItemTextField(entry.field)))) {
      throw new Error("道具修改记录格式错误。")
    }
    const offset = validateItemChange(entry)
    if (isBerryField(entry.field)) {
      if (revision < 5 || typeof entry.value !== "number") throw new Error("当前工程版本不支持树果产量。")
      const range = yields.get(entry.id) ?? readBerry(view, entry.id)
      range[entry.field] = entry.value
      yields.set(entry.id, range)
    }
    if (entry.field === "fieldUseFunc" && !functions.has(entry.value)) throw new Error("场外使用函数必须来自底版。")
    if (offsets.has(offset)) throw new Error("同一个字段存在重复修改记录。")
    offsets.add(offset)
    const original = entry.field === "artwork" ? readItemArtwork(view, offset) : isItemTextField(entry.field)
      ? readItemText(base, entry.field, offset)
      : readItemNumber(view, entry.field, offset)
    if (entry.value !== original) normalizedItemChanges.push(entry)
  }
  for (const range of yields.values()) validateYield(range)
  const normalizedMoveChanges: MoveChange[] = []
  for (const entry of moveChanges) {
    if (!entry || typeof entry !== "object" || Object.keys(entry).length !== 3) throw new Error("技能修改记录格式错误。")
    if (entry.field === moveAnimationField) {
      if (revision < 16) throw new Error("当前工程版本不支持技能动画来源。")
      validateMoveAnimationChange(entry, view)
      const offset = moveAnimationOffset(entry.id)
      if (offsets.has(offset)) throw new Error("同一个字段存在重复修改记录。")
      offsets.add(offset)
      if (entry.value !== entry.id) normalizedMoveChanges.push(entry)
      continue
    }
    const offset = validateMoveChange(entry)
    if (offsets.has(offset)) throw new Error("同一个字段存在重复修改记录。")
    offsets.add(offset)
    if (entry.value !== readMoveValue(view, entry.field, offset)) normalizedMoveChanges.push(entry)
  }
  const document = createDocument(changes, normalizedItemChanges, normalizedMoveChanges)
  if (revision >= 7) document.worldChanges = normalizeWorldChanges(input.worldChanges, view, offsets)
  if (revision >= 8) document.typeChanges = normalizeTypeChanges(input.typeChanges, view, offsets)
  if (revision >= 9) document.speciesChanges = normalizeSpeciesChanges(input.speciesChanges, view, offsets, revision)
  if (revision >= 12) document.wildChanges = normalizeWildChanges(input.wildChanges, view)
  if (revision >= 13) {
    document.mapChanges = normalizeMapChanges(input.mapChanges, base)
    if (!Array.isArray(input.trainerChanges) || input.trainerChanges.length >= profile.trainerCount) throw new Error("训练家修改数量异常。")
    const seen = new Set<number>()
    for (const entry of input.trainerChanges) {
      checkKeys(entry, ["id", "field", "value"])
      if (entry.field !== "trainer" || seen.has(entry.id)) throw new Error("训练家记录重复或字段错误。")
      seen.add(entry.id)
      const original = readTrainer(view, entry.id)
      validateTrainer(entry, original)
      const legacy = revision < lastLegacyVersion ? readTrainer(view, entry.id, true) : undefined
      const party = entry.value.party.map(member => {
        const raw = legacy?.party[member.source]?.ivs
        const effective = original.party[member.source]?.ivs
        return {
          ...member,
          moves: compactTrainerMoves(member.moves),
          ivs: raw && effective ? member.ivs.map((iv, index) => iv === raw[index] ? effective[index]! : iv) : member.ivs,
        }
      })
      const normalized = { ...entry, value: { ...entry.value, party } }
      if (!sameValue(original, normalized.value)) document.trainerChanges.push(normalized)
    }
  }
  return document
}

export type SpaceCategoryKey = "item" | "shop" | "pokemon" | "wild" | "trainer" | "map"

export interface RomSpaceCategory {
  key: SpaceCategoryKey
  bytes: number
}

export interface RomSpaceReport {
  total: number
  used: number
  remaining: number
  overflow: boolean
  overflowCategory?: SpaceCategoryKey
  categories: RomSpaceCategory[]
}

function usesFreeSpace(document: ProjectDocument): boolean {
  return document.itemChanges.some(change => change.field === "artwork" || change.field === "description") ||
    document.worldChanges.some(change => change.field === "stock") ||
    document.speciesChanges.some(change =>
      change.field === "dexDescription" || change.field === "levelMoves" || change.field === "teachMoves" || isArtworkField(change.field),
    ) ||
    document.wildChanges.length > 0 ||
    document.trainerChanges.length > 0 ||
    document.mapChanges.length > 0
}

function applyRomDocument(
  document: ProjectDocument,
  base: Uint8Array,
  onSection?: (key: SpaceCategoryKey, used: number) => void,
  onStart?: (key: SpaceCategoryKey) => void,
): { output: Uint8Array; space: FreeSpace } {
  const { changes, itemChanges, moveChanges, worldChanges, typeChanges, speciesChanges, wildChanges, mapChanges, trainerChanges } = document
  const output = new Uint8Array(base)
  const view = new DataView(output.buffer)
  const baseView = new DataView(base.buffer, base.byteOffset, base.byteLength)
  const space = new FreeSpace(output)
  for (const change of moveChanges) {
    if (isMoveAnimationChange(change)) writeMoveAnimationChange(view, baseView, change)
    else writeMoveChange(view, change)
  }
  for (const { id, field, value } of changes) output[statOffset(id, field)] = value
  onStart?.("item")
  for (const { id, field, value } of itemChanges) {
    const offset = itemOffset(id, field)
    if (field === "artwork") {
      writeItemArtwork(view, offset, value, space)
    } else if (field === "description") {
      view.setUint32(offset, space.write(encodeItemText(field, value)), true)
    } else if (field === "name") {
      output.set(encodeItemText(field, value), offset)
    } else if (field === "price") view.setUint16(offset, value, true)
    else if (field === "fieldUseFunc") view.setUint32(offset, value, true)
    else view.setUint8(offset, value)
  }
  onSection?.("item", space.used)
  onStart?.("shop")
  for (const change of worldChanges) writeWorldChange(view, space, change)
  onSection?.("shop", space.used)
  for (const change of typeChanges) writeTypeChange(view, change)
  onStart?.("pokemon")
  for (const change of speciesChanges) writeSpeciesChange(view, space, change)
  onSection?.("pokemon", space.used)
  onStart?.("wild")
  writeWild(view, space, wildChanges)
  onSection?.("wild", space.used)
  onStart?.("trainer")
  for (const change of trainerChanges) writeTrainer(view, space, change)
  onSection?.("trainer", space.used)
  onStart?.("map")
  writeMaps(base, view, space, mapChanges)
  onSection?.("map", space.used)
  return { output, space }
}

/**
 * 在底版副本上应用经过校验的差异，生成待写入的新 ROM。
 * 原始底版保持不变，调用者负责将结果写入用户选择的新文件。
 */
export function buildRom(input: unknown, base: Uint8Array): Uint8Array {
  return applyRomDocument(validateDocument(input, base), base).output
}

/**
 * 按与导出完全一致的分配顺序统计当前工程占用的 ROM 预留空间及各模块分类明细。
 * 当没有需要写入预留空间的字段修改时直接返回零占用，避免复制整份底版。
 */
export function measureRomSpace(input: unknown, base: Uint8Array): RomSpaceReport {
  const document = validateDocument(input, base)
  const total = romFreeSpaceTotal
  if (!usesFreeSpace(document)) {
    return { total, used: 0, remaining: total, overflow: false, categories: [] }
  }
  const categories: RomSpaceCategory[] = []
  let previous = 0
  let current: SpaceCategoryKey = "item"
  try {
    const { space } = applyRomDocument(
      document,
      base,
      (key, used) => {
        const bytes = used - previous
        if (bytes > 0) categories.push({ key, bytes })
        previous = used
      },
      key => {
        current = key
      },
    )
    const used = space.used
    return {
      total,
      used,
      remaining: Math.max(0, total - used),
      overflow: used > total,
      categories,
    }
  } catch (error) {
    if (error instanceof RangeError && error.message.includes("ROM 预留空间不足")) {
      const committed = Math.max(previous, total)
      const tail = Math.max(1, committed - previous)
      if (tail > 0) categories.push({ key: current, bytes: tail })
      return {
        total,
        used: committed,
        remaining: 0,
        overflow: true,
        overflowCategory: current,
        categories,
      }
    }
    throw error
  }
}

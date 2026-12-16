import { profile } from "../profiles/run-bun.js"
import { statOffset, stats, type PokemonStatKey } from "../pokemon/stats.js"
import { itemFields, itemOffset, type ItemChange } from "../item/items.js"

export interface PokemonStatChange {
  id: number
  field: PokemonStatKey
  value: number
}

export type ProjectChange = PokemonStatChange | ItemChange

export function isItemChange(change: ProjectChange): change is ItemChange {
  return itemFields.some(field => field.key === change.field)
}

/** .rbproj 的稳定持久化结构；新增字段必须同时升级版本并提供兼容处理。 */
export interface ProjectDocument {
  format: "rb-studio"
  /** 不兼容的工程数据结构变更必须提升该版本。 */
  version: number
  /** 创建工程时使用的原始底版 SHA-256。 */
  baseSha256: string
  /** 相对于指定底版的种族值净差异；等于原值的字段不应保留。 */
  changes: PokemonStatChange[]
  /** v2 道具价格和投掷伤害净差异。 */
  itemChanges: ItemChange[]
}

export const formatVersion = 2

/** 创建绑定当前 ROM 指纹的差异工程文档。 */
export function createDocument(changes: PokemonStatChange[] = [], itemChanges: ItemChange[] = []): ProjectDocument {
  return { format: "rb-studio", version: formatVersion, baseSha256: profile.sha256, changes, itemChanges }
}

/** 校验一条种族值修改（有效值为 1–255），返回其在 ROM 文件中的绝对字节偏移。 */
export function validateChange({ id, field, value }: PokemonStatChange): number {
  const offset = statOffset(id, field)
  if (!Number.isInteger(value) || value < 1 || value > 255) {
    throw new RangeError("种族值必须是 1 到 255 之间的整数。")
  }
  return offset
}

/** 校验道具编号和整数范围，返回相对底版起点的字节偏移。 */
export function validateItemChange({ id, field, value }: ItemChange): number {
  const offset = itemOffset(id, field)
  const definition = itemFields.find(item => item.key === field)!
  if (!Number.isInteger(value) || value < 0 || value > definition.maximum) {
    throw new RangeError(`${definition.label}必须是 0 到 ${definition.maximum} 之间的整数。`)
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
  if (input?.format !== "rb-studio" || (input.version !== 1 && input.version !== formatVersion)) {
    throw new Error("工程格式或版本不受支持。")
  }
  if (input.baseSha256 !== profile.sha256 || base.length !== profile.size) {
    throw new Error("工程所需的原始 ROM 与当前底版不匹配。")
  }
  const itemChanges = input.version === 1 ? [] : input.itemChanges
  if (Object.keys(value).length !== (input.version === 1 ? 4 : 5) || !Array.isArray(input.changes) ||
    input.changes.length > profile.speciesCount * stats.length || !Array.isArray(itemChanges) ||
    itemChanges.length > profile.itemCount * itemFields.length) {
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
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
  for (const entry of itemChanges) {
    if (!entry || typeof entry !== "object" || Object.keys(entry).length !== 3) throw new Error("道具修改记录格式错误。")
    if (typeof entry.id !== "number" || typeof entry.field !== "string" || typeof entry.value !== "number") {
      throw new Error("道具修改记录格式错误。")
    }
    const offset = validateItemChange(entry)
    if (offsets.has(offset)) throw new Error("同一个字段存在重复修改记录。")
    offsets.add(offset)
    const original = entry.field === "price" ? view.getUint16(offset, true) : view.getUint8(offset)
    if (entry.value !== original) normalizedItemChanges.push(entry)
  }
  return createDocument(changes, normalizedItemChanges)
}

/**
 * 在底版副本上应用经过校验的差异，生成待写入的新 ROM。
 * 原始底版保持不变，调用者负责将结果写入用户选择的新文件。
 */
export function buildRom(input: unknown, base: Uint8Array): Uint8Array {
  const { changes, itemChanges } = validateDocument(input, base)
  const output = new Uint8Array(base)
  const view = new DataView(output.buffer)
  for (const { id, field, value } of changes) output[statOffset(id, field)] = value
  for (const { id, field, value } of itemChanges) {
    const offset = itemOffset(id, field)
    if (field === "price") view.setUint16(offset, value, true)
    else view.setUint8(offset, value)
  }
  return output
}

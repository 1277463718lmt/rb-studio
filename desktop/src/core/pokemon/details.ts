import { profile } from "../profiles/run-bun.js"
import type { FreeSpace } from "../rom/free-space.js"
import { decodeGameText, encodeGameText } from "../text/game-text.js"
import { sameValue } from "../world/records.js"
import { artworkLabels, artworkOffset, isArtworkField, readArtworkBlock, validateArtworkBlock, writeArtworkBlock, type ArtworkField } from "./artwork.js"
import { evolutionOffset, readEvolutions, validateEvolutions, writeEvolutions } from "./evolution.js"
import { learnsetOffset, readLearnset, validateLearnset, writeLearnset } from "./learnsets.js"

export const speciesLabels = {
  speciesName: "名称", type1: "第一属性", type2: "第二属性", ability1: "第一特性", ability2: "第二特性", abilityHidden: "隐藏特性",
  itemCommon: "常见道具 · 50%", itemRare: "稀有道具 · 5%", category: "图鉴分类", height: "身高", weight: "体重",
  nationalId: "全国图鉴编号", hoennId: "丰缘图鉴编号", mega: "Mega 形态",
  levelMoves: "升级技能", teachMoves: "可学习技能", evolutions: "进化条件",
  ...artworkLabels,
}
export type SpeciesField = keyof typeof speciesLabels
type TextField = "speciesName" | "category"
type ListField = "levelMoves" | "teachMoves" | "evolutions"
export type SpeciesDetails = Record<TextField | ArtworkField, string> & Record<ListField, number[]> & Record<Exclude<SpeciesField, TextField | ArtworkField | ListField>, number>
export type SpeciesChange = { id: number; field: SpeciesField; value: number | string | number[] }

const offsets = { type1: 6, type2: 7, ability1: 24, ability2: 26, abilityHidden: 28, itemCommon: 14, itemRare: 16, mega: profile.speciesFlagsOffset }
const formRanges = { nationalId: [1, profile.dexCount], hoennId: [0, profile.hoennCount], mega: [0, 1] } as const
const dexOffsets = { category: 0, height: 14, weight: 16 }
const fields = Object.keys(speciesLabels) as SpeciesField[]

export function isSpeciesChange(change: { field: string }): change is SpeciesChange {
  return typeof change.field === "string" && Object.hasOwn(speciesLabels, change.field)
}

export function isDexField(field: SpeciesField): field is keyof typeof dexOffsets {
  return Object.hasOwn(dexOffsets, field)
}

function fieldOffset(id: number, field: SpeciesField): number {
  if (!Number.isInteger(id) || id < 1 || id > (isDexField(field) ? profile.dexCount : profile.speciesCount)) {
    throw new RangeError("物种或图鉴编号超出范围。")
  }
  if (isDexField(field)) return profile.dexStart + id * profile.dexStride + dexOffsets[field]
  if (field === "nationalId" || field === "hoennId") return (field === "nationalId" ? profile.dexMapping : profile.hoennMapping) + (id - 1) * 2
  if (isArtworkField(field)) return artworkOffset(id, field)
  if (field === "speciesName") return profile.speciesNameStart + id * profile.speciesNameStride
  if (field === "levelMoves" || field === "teachMoves") return learnsetOffset(id, field)
  if (field === "evolutions") return evolutionOffset(id)
  return profile.speciesStart + (id - 1) * profile.speciesStride + offsets[field]
}

function textLength(field: TextField): number {
  return field === "speciesName" ? profile.speciesNameStride : dexOffsets.height
}

export const speciesTextFields = (["speciesName", "category"] as const).map(key => ({
  key, label: speciesLabels[key], maximum: textLength(key) - 1, rows: 1,
}))

export function encodeSpeciesText(field: TextField, value: string): Uint8Array {
  if (typeof value !== "string" || (field === "speciesName" && !value.trim()) || /[\r\n]/.test(value)) throw new Error("请输入有效的单行游戏文本。")
  const bytes = encodeGameText(value)
  if (bytes.length > textLength(field)) throw new RangeError(`${speciesLabels[field]}最多 ${textLength(field) - 1} 字节。`)
  return bytes
}

function readValue(view: DataView, offset: number, field: SpeciesField): SpeciesChange["value"] {
  if (field === "mega") return Number(Boolean(view.getUint8(offset) & profile.megaMask))
  if (isArtworkField(field)) return readArtworkBlock(view, offset, field)
  if (field === "speciesName" || field === "category") {
    return decodeGameText(new Uint8Array(view.buffer, view.byteOffset + offset, textLength(field)))
  }
  if (field === "levelMoves" || field === "teachMoves") return readLearnset(view, offset, field)
  if (field === "evolutions") return readEvolutions(view, offset)
  return field === "type1" || field === "type2" ? view.getUint8(offset) : view.getUint16(offset, true)
}

export function readDetails(view: DataView, id: number, dex: number): SpeciesDetails {
  return Object.fromEntries(fields.map(field => {
    const offset = fieldOffset(isDexField(field) ? dex : id, field)
    return [field, readValue(view, offset, field)]
  })) as SpeciesDetails
}

export function validateSpeciesChange({ id, field, value }: SpeciesChange, original?: unknown): number {
  const offset = fieldOffset(id, field)
  if (isArtworkField(field)) {
    if (typeof original !== "string") throw new Error("缺少宝可梦原始图片。")
    validateArtworkBlock(field, value, original)
  } else if (field === "nationalId" || field === "hoennId" || field === "mega") {
    const [minimum, maximum] = formRanges[field]
    if (typeof value !== "number" || !Number.isInteger(value) || value < minimum || value > maximum) {
      throw new RangeError(`${speciesLabels[field]}必须是 ${minimum} 到 ${maximum} 之间的整数。`)
    }
  } else if (field === "speciesName" || field === "category") {
    if (typeof value !== "string") throw new Error("宝可梦文本格式无效。")
    encodeSpeciesText(field, value)
  } else if (field === "levelMoves" || field === "teachMoves" || field === "evolutions") {
    if (!Array.isArray(value)) throw new Error("宝可梦列表数据格式无效。")
    if (field === "evolutions") validateEvolutions(value)
    else validateLearnset(field, value)
  } else {
    const maximum = field.startsWith("type") ? profile.typeCount - 1 : field.startsWith("item") ? profile.itemCount - 1
      : field.startsWith("ability") ? profile.abilityCount - 1 : 65535
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > maximum || (field.startsWith("type") && value === 9)) {
      throw new RangeError(`${speciesLabels[field]}超出可用范围。`)
    }
  }
  return offset
}

export function normalizeSpeciesChanges(input: unknown, view: DataView, used: Set<number>, version: number): SpeciesChange[] {
  if (!Array.isArray(input) || input.length > profile.speciesCount * fields.length) throw new Error("宝可梦修改列表无效。")
  const changes: SpeciesChange[] = []
  for (const entry of input) {
    if (!entry || typeof entry !== "object" || Object.keys(entry).length !== 3 || !isSpeciesChange(entry)) throw new Error("宝可梦修改记录无效。")
    if (version < 10 && isArtworkField(entry.field)) throw new Error("当前工程版本不支持宝可梦图片。")
    if (version < 11 && Object.hasOwn(formRanges, entry.field)) throw new Error("当前工程版本不支持图鉴编号和 Mega 形态。")
    const offset = fieldOffset(entry.id, entry.field)
    if (used.has(offset)) throw new Error("宝可梦字段存在重复修改。")
    used.add(offset)
    const original = readValue(view, offset, entry.field)
    validateSpeciesChange(entry, original)
    if (!sameValue(entry.value, original)) changes.push(entry)
  }
  return changes
}

export function writeSpeciesChange(view: DataView, space: FreeSpace, { id, field, value }: SpeciesChange): void {
  const offset = fieldOffset(id, field)
  if (isArtworkField(field) && typeof value === "string") {
    writeArtworkBlock(view, space, offset, field, value)
  } else if (typeof value === "string") {
    const bytes = encodeGameText(value)
    new Uint8Array(view.buffer, view.byteOffset + offset, bytes.length).set(bytes)
  } else if (Array.isArray(value)) {
    if (field === "evolutions") writeEvolutions(view, offset, value)
    else if (field === "levelMoves" || field === "teachMoves") writeLearnset(view, space, offset, field, value)
  } else if (field === "mega") {
    const flags = view.getUint8(offset)
    view.setUint8(offset, value ? flags | profile.megaMask : flags & ~profile.megaMask)
  } else if (field === "type1" || field === "type2") view.setUint8(offset, value)
  else view.setUint16(offset, value, true)
}

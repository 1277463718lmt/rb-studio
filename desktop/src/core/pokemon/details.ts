import { profile } from "../profiles/run-bun.js"
import { romPointerBase, type FreeSpace } from "../rom/free-space.js"
import { decodeGameText, encodeGameText } from "../text/game-text.js"
import { sameValue } from "../world/records.js"
import { artworkLabels, artworkOffset, isArtworkField, readArtworkBlock, validateArtworkBlock, writeArtworkBlock, type ArtworkField } from "./artwork.js"
import { evolutionOffset, readEvolutions, validateEvolutions, writeEvolutions } from "./evolution.js"
import { learnsetOffset, readLearnset, validateLearnset, writeLearnset } from "./learnsets.js"

export const speciesLabels = {
  speciesName: "名称", type1: "第一属性", type2: "第二属性", ability1: "第一特性", ability2: "第二特性", abilityHidden: "隐藏特性",
  itemCommon: "常见道具", itemRare: "稀有道具", category: "图鉴分类", height: "身高", weight: "体重",
  nationalId: "全国图鉴编号", hoennId: "丰缘图鉴编号", dexDescription: "图鉴描述", mega: "Mega 形态",
  catchRate: "捕获率", expYield: "基础经验值", friendship: "初始亲密度", growthRate: "经验成长类型",
  genderRatio: "性别比例", eggGroup1: "第一蛋组", eggGroup2: "第二蛋组", eggCycles: "孵化周期",
  levelMoves: "升级技能", teachMoves: "可学习技能", evolutions: "进化条件",
  ...artworkLabels,
}
export type SpeciesField = keyof typeof speciesLabels
type TextField = "speciesName" | "category" | "dexDescription"
type ListField = "levelMoves" | "teachMoves" | "evolutions"
export type SpeciesDetails = Record<TextField | ArtworkField, string> & Record<ListField, number[]> & Record<Exclude<SpeciesField, TextField | ArtworkField | ListField>, number>
export type SpeciesChange = { id: number; field: SpeciesField; value: number | string | number[] }

const genderRatios = new Map([
  [0, "仅雄性"], [31, "雄 87.5% / 雌 12.5%"], [63, "雄 75% / 雌 25%"], [127, "雄 50% / 雌 50%"],
  [191, "雄 25% / 雌 75%"], [223, "雄 12.5% / 雌 87.5%"], [254, "仅雌性"], [255, "无性别"],
])
const growthRates = new Map([
  [0, "较快 · 1,000,000"], [1, "不稳定 · 600,000"], [2, "波动 · 1,640,000"],
  [3, "较慢 · 1,059,860"], [4, "快 · 800,000"], [5, "慢 · 1,250,000"],
])
const eggGroups = new Map([
  [1, "怪兽"], [2, "水中 1"], [3, "虫"], [4, "飞行"], [5, "陆上"], [6, "妖精"], [7, "植物"], [8, "人型"],
  [9, "水中 3"], [10, "矿物"], [11, "不定形"], [12, "水中 2"], [13, "百变怪"], [14, "龙"], [15, "未发现"],
])

export const growthFields = {
  catchRate: { offset: 0x08, maximum: 255 },
  expYield: { offset: 0x0a, maximum: 65535 },
  friendship: { offset: 0x14, maximum: 255 },
  growthRate: { offset: 0x15, choices: growthRates },
  genderRatio: { offset: 0x12, choices: genderRatios },
  eggGroup1: { offset: 0x16, choices: eggGroups },
  eggGroup2: { offset: 0x17, choices: eggGroups },
  eggCycles: { offset: 0x13, maximum: 255 },
} as const
export type GrowthField = keyof typeof growthFields

export function isGrowthField(field: string): field is GrowthField {
  return Object.hasOwn(growthFields, field)
}

function isByteField(field: SpeciesField): boolean {
  return field === "type1" || field === "type2" || (isGrowthField(field) && field !== "expYield")
}

const offsets = { type1: 6, type2: 7, ability1: 24, ability2: 26, abilityHidden: 28, itemCommon: 14, itemRare: 16, mega: profile.speciesFlagsOffset }
const formRanges = { nationalId: [1, profile.dexCount], hoennId: [0, profile.hoennCount], mega: [0, 1] } as const
const dexOffsets = { category: 0, height: 14, weight: 16, dexDescription: 0x14 }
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
  const offset = isGrowthField(field) ? growthFields[field].offset : offsets[field]
  return profile.speciesStart + (id - 1) * profile.speciesStride + offset
}

export const speciesTextFields = {
  speciesName: { key: "speciesName", label: speciesLabels.speciesName, maximum: profile.speciesNameStride - 1, rows: 1 },
  category: { key: "category", label: speciesLabels.category, maximum: dexOffsets.height - 1, rows: 1 },
  dexDescription: { key: "dexDescription", label: speciesLabels.dexDescription, maximum: 170, rows: 4 },
} as const

export function encodeSpeciesText(field: TextField, value: string): Uint8Array {
  const { label, maximum, rows } = speciesTextFields[field]
  if (typeof value !== "string" || (field === "speciesName" && !value.trim()) || value.includes("\r")) throw new Error(`${label}文本无效。`)
  if (value.split("\n").length > rows) throw new RangeError(`${label}最多 ${rows} 行。`)
  const bytes = encodeGameText(value)
  if (bytes.length > maximum + 1) throw new RangeError(`${label}最多 ${maximum} 字节。`)
  return bytes
}

function readValue(view: DataView, offset: number, field: SpeciesField): SpeciesChange["value"] {
  if (field === "mega") return Number(Boolean(view.getUint8(offset) & profile.megaMask))
  if (isArtworkField(field)) return readArtworkBlock(view, offset, field)
  if (field === "dexDescription" || field === "speciesName" || field === "category") {
    const start = field === "dexDescription" ? view.getUint32(offset, true) - romPointerBase : offset
    if (start < 0 || start >= view.byteLength) throw new RangeError("图鉴描述指针超出 ROM 范围。")
    const length = Math.min(speciesTextFields[field].maximum + 1, view.byteLength - start)
    return decodeGameText(new Uint8Array(view.buffer, view.byteOffset + start, length))
  }
  if (field === "levelMoves" || field === "teachMoves") return readLearnset(view, offset, field)
  if (field === "evolutions") return readEvolutions(view, offset)
  return isByteField(field) ? view.getUint8(offset) : view.getUint16(offset, true)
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
  } else if (isGrowthField(field)) {
    const definition = growthFields[field]
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0 ||
      ("choices" in definition ? !definition.choices.has(value) : value > definition.maximum)) {
      const range = "choices" in definition ? "请选择有效选项" : `请输入 0 到 ${definition.maximum} 之间的整数`
      throw new RangeError(`${speciesLabels[field]}无效，${range}。`)
    }
  } else if (field === "nationalId" || field === "hoennId" || field === "mega") {
    const [minimum, maximum] = formRanges[field]
    if (typeof value !== "number" || !Number.isInteger(value) || value < minimum || value > maximum) {
      throw new RangeError(`${speciesLabels[field]}必须是 ${minimum} 到 ${maximum} 之间的整数。`)
    }
  } else if (field === "speciesName" || field === "category" || field === "dexDescription") {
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
    if (version < 14 && isGrowthField(entry.field)) throw new Error("当前工程版本不支持成长和繁育资料。")
    if (version < 15 && entry.field === "dexDescription") throw new Error("当前工程版本不支持图鉴描述。")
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
    if (field === "dexDescription") view.setUint32(offset, space.write(bytes), true)
    else new Uint8Array(view.buffer, view.byteOffset + offset, bytes.length).set(bytes)
  } else if (Array.isArray(value)) {
    if (field === "evolutions") writeEvolutions(view, offset, value)
    else if (field === "levelMoves" || field === "teachMoves") writeLearnset(view, space, offset, field, value)
  } else if (field === "mega") {
    const flags = view.getUint8(offset)
    view.setUint8(offset, value ? flags | profile.megaMask : flags & ~profile.megaMask)
  } else if (isByteField(field)) view.setUint8(offset, value)
  else view.setUint16(offset, value, true)
}

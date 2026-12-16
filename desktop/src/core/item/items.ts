import { profile } from "../profiles/run-bun.js"
import { romPointerBase } from "../rom/free-space.js"
import { decodeGameText, encodeGameText } from "../text/game-text.js"
import { readItemArtwork, renderArtwork } from "./icon.js"
import { berryFields, berryOffset, hasBerryData, isBerryField, readBerry, type BerryField, type BerryValues } from "./berry.js"
import { pockets } from "./pocket.js"

export interface Item {
  id: number
  name: string
  description: string
  artwork: string
  icon: Uint8ClampedArray<ArrayBuffer> | null
  original: ItemValues
  berry?: BerryValues
}

export type ItemValues = Record<typeof itemFields[number]["key"], number>
export type ItemField = keyof ItemValues | BerryField

export const itemTextFields = [
  { key: "name", label: "名称", offset: 0, maximum: 13, rows: 1 },
  { key: "description", label: "描述", offset: 0x14, maximum: 63, rows: 3 },
] as const

export type ItemTextField = typeof itemTextFields[number]["key"]
export type ItemChange =
  | { id: number; field: ItemField; value: number }
  | { id: number; field: "name"; value: string }
  | { id: number; field: "description"; value: string }
  | { id: number; field: "artwork"; value: string }

export const itemFields = [
  { key: "price", label: "价格", maximum: 65535, offset: 0x10 },
  { key: "holdEffect", label: "携带效果", maximum: 255, offset: 0x12 },
  { key: "holdEffectParam", label: "效果参数", maximum: 255, offset: 0x13 },
  { key: "importance", label: "重要度", maximum: 2, offset: 0x18 },
  { key: "exitsBagOnUse", label: "使用后退出背包", maximum: 1, offset: 0x19 },
  { key: "pocket", label: "背包分类", maximum: pockets.length, offset: 0x1a },
  { key: "type", label: "使用类型", maximum: 26, offset: 0x1b },
  { key: "fieldUseFunc", label: "场外使用函数", maximum: 0xffffffff, offset: 0x1c },
  { key: "flingPower", label: "投掷伤害", maximum: 255, offset: 0x29 },
] as const

export function readItemNumber(view: DataView, field: ItemField, offset: number): number {
  if (field === "price") return view.getUint16(offset, true)
  if (field === "fieldUseFunc") return view.getUint32(offset, true)
  return view.getUint8(offset)
}

export const numericItemFields = [...itemFields, ...berryFields]
export const allItemFields = [...itemTextFields, ...numericItemFields, { key: "artwork", label: "图标与调色板", offset: 0 } as const]

export function originalItemValue(item: Item, field: ItemField): number {
  if (!isBerryField(field)) return item.original[field]
  if (!item.berry) throw new RangeError("该道具没有对应的树果产量记录。")
  return item.berry[field]
}

export function isItemTextField(field: string): field is ItemTextField {
  return itemTextFields.some(entry => entry.key === field)
}

export function encodeItemText(field: ItemTextField, value: string): Uint8Array {
  const { label, maximum, rows } = itemTextFields.find(entry => entry.key === field)!
  if (typeof value !== "string" || (field === "name" && !value.trim())) throw new Error(`道具${label}无效。`)
  if (value.split("\n").length > rows) throw new RangeError(`道具${label}最多 ${rows} 行。`)
  const bytes = encodeGameText(value)
  if (bytes.length > maximum + 1) throw new RangeError(`道具${label}最多 ${maximum} 字节。`)
  return bytes
}

export function readItemText(bytes: Uint8Array, field: ItemTextField, offset: number): string {
  if (field === "name") return decodeGameText(bytes.subarray(offset, offset + itemTextFields[0].maximum + 1))
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const start = view.getUint32(offset, true) - romPointerBase
  if (start < 0 || start >= bytes.length) throw new RangeError("道具描述指针超出底版范围。")
  return decodeGameText(bytes.subarray(start, start + itemTextFields[1].maximum + 1))
}

/** 道具表和图标表按槽位关联。底版槽位 581 的记录内编号为 574，不能按记录内编号重排。 */
export function readItems(bytes: Uint8Array): Item[] {
  const expectedEnd = profile.itemStart + profile.itemCount * profile.itemStride
  if (bytes.length !== profile.size || expectedEnd > bytes.length) {
    throw new RangeError("底版或道具表长度异常。")
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Array.from({ length: profile.itemCount }, (_, id) => {
    const artwork = readItemArtwork(view, itemOffset(id, "artwork"))
    const original = {} as ItemValues
    for (const { key } of itemFields) original[key] = readItemNumber(view, key, itemOffset(id, key))
    return {
      id, original, artwork, icon: renderArtwork(artwork),
      berry: hasBerryData(id) ? readBerry(view, id) : undefined,
      name: readItemText(bytes, "name", itemOffset(id, "name")),
      description: readItemText(bytes, "description", itemOffset(id, "description")),
    }
  })
}

/** 返回道具字段相对 ROM 起点的字节偏移，编号超出 0–757 或字段未知时拒绝访问。 */
export function itemOffset(id: number, field: ItemChange["field"]): number {
  const definition = allItemFields.find(item => item.key === field)
  if (!definition || !Number.isInteger(id) || id < 0 || id >= profile.itemCount) {
    throw new RangeError("工程包含无效的道具编号或字段。")
  }
  if (field === "artwork") return profile.itemIconStart + id * profile.itemIconStride
  if (isBerryField(field)) return berryOffset(id, field)
  return profile.itemStart + id * profile.itemStride + definition.offset
}

import { profile } from "../profiles/run-bun.js"
import { typeNames } from "../pokemon/type-chart.js"
import { decodeGameText, encodeGameText } from "../text/game-text.js"

export const moveTypes = new Map<number, string>(typeNames.entries())
moveTypes.delete(9)
export const moveTargets = new Map([
  [0, "选择的目标"], [1, "根据情况决定"], [2, "自身或选择的目标"], [4, "随机目标"], [8, "对方全体"],
  [16, "使用者自身"], [32, "除自身外全体"], [64, "对方场地"], [128, "己方同伴"], [144, "自身或同伴"], [272, "场上全体"],
])
export const moveSplits = new Map([[0, "物理"], [1, "特殊"], [2, "变化"]])
export const moveNameField = { key: "moveName", label: "名称", maximum: profile.moveNameStride - 1, rows: 1 } as const
export const moveFields = [
  { key: "moveType", label: "属性", offset: 0x04, maximum: 18, choices: moveTypes },
  { key: "split", label: "分类", offset: 0x10, maximum: 2, choices: moveSplits },
  { key: "power", label: "威力", offset: 0x02, maximum: 65535 },
  { key: "accuracy", label: "命中率", offset: 0x05, maximum: 255 },
  { key: "pp", label: "PP", offset: 0x06, maximum: 255 },
  { key: "priority", label: "优先度", offset: 0x0a, maximum: 127 },
  { key: "target", label: "目标", offset: 0x08, maximum: 272, choices: moveTargets },
  { key: "effect", label: "效果", offset: 0x00, maximum: 391 },
  { key: "secondaryEffectChance", label: "追加效果概率", offset: 0x07, maximum: 255 },
  { key: "argument", label: "效果参数", offset: 0x11, maximum: 255 },
  { key: "flags", label: "标志位", offset: 0x0c, maximum: 0xffffffff },
  { key: "zMovePower", label: "Z 招式威力", offset: 0x12, maximum: 255 },
  { key: "zMoveEffect", label: "Z 招式效果", offset: 0x13, maximum: 255 },
] as const

export type MoveField = typeof moveFields[number]["key"]
export const moveAnimationField = "animation" as const
export interface Move {
  id: number
  name: string
  original: Record<MoveField, number>
}
export type MoveDataChange =
  | { id: number; field: MoveField; value: number }
  | { id: number; field: "moveName"; value: string }
export interface MoveAnimationChange {
  id: number
  field: typeof moveAnimationField
  value: number
}
export type MoveChange = MoveDataChange | MoveAnimationChange

export function isMoveAnimationChange(change: { field: string }): change is MoveAnimationChange {
  return change.field === moveAnimationField
}

export function encodeMoveName(value: string): Uint8Array {
  if (typeof value !== "string" || !value.trim() || /[\r\n]/.test(value)) throw new Error("技能名称须为非空单行文本。")
  const bytes = encodeGameText(value)
  if (bytes.length > profile.moveNameStride) throw new RangeError(`技能名称最多 ${moveNameField.maximum} 字节。`)
  return bytes
}

export function moveOffset(id: number, field: MoveDataChange["field"]): number {
  if (!Number.isInteger(id) || id < 1 || id > profile.moveCount) throw new RangeError("技能编号超出范围。")
  if (field === "moveName") return profile.moveNameStart + id * profile.moveNameStride
  const definition = moveFields.find(entry => entry.key === field)
  if (!definition) throw new RangeError("技能字段无效。")
  return profile.moveStart + id * profile.moveStride + definition.offset
}

export function validateMoveChange({ id, field, value }: MoveDataChange): number {
  const offset = moveOffset(id, field)
  if (field === "moveName") {
    encodeMoveName(value)
    return offset
  }
  const definition = moveFields.find(entry => entry.key === field)!
  const minimum = field === "priority" ? -128 : 0
  if (!Number.isInteger(value) || value < minimum || value > definition.maximum) {
    throw new RangeError(`${definition.label}必须是 ${minimum} 到 ${definition.maximum} 之间的整数。`)
  }
  if ("choices" in definition && !definition.choices.has(value)) throw new RangeError(`技能${definition.label}无效。`)
  return offset
}

export function readMoveValue(view: DataView, field: MoveDataChange["field"], offset: number): string | number {
  if (field === "moveName") return decodeGameText(new Uint8Array(view.buffer, view.byteOffset + offset, profile.moveNameStride))
  if (field === "power" || field === "target" || field === "effect") return view.getUint16(offset, true)
  if (field === "flags") return view.getUint32(offset, true)
  if (field === "priority") return view.getInt8(offset)
  return view.getUint8(offset)
}

export function readMoves(bytes: Uint8Array): Move[] {
  if (bytes.length !== profile.size || profile.moveStart + (profile.moveCount + 1) * profile.moveStride > bytes.length ||
    profile.moveNameStart + (profile.moveCount + 1) * profile.moveNameStride > bytes.length) throw new RangeError("底版或技能表长度异常。")
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Array.from({ length: profile.moveCount }, (_, index) => {
    const id = index + 1
    const name = readMoveValue(view, "moveName", moveOffset(id, "moveName")) as string
    const original = {} as Move["original"]
    for (const { key } of moveFields) original[key] = readMoveValue(view, key, moveOffset(id, key)) as number
    return { id, name, original }
  })
}

export function writeMoveChange(view: DataView, { id, field, value }: MoveDataChange): void {
  const offset = moveOffset(id, field)
  if (field === "moveName") {
    new Uint8Array(view.buffer, view.byteOffset + offset, profile.moveNameStride).set(encodeMoveName(value))
  } else if (field === "power" || field === "target" || field === "effect") view.setUint16(offset, value, true)
  else if (field === "flags") view.setUint32(offset, value, true)
  else if (field === "priority") view.setInt8(offset, value)
  else view.setUint8(offset, value)
}

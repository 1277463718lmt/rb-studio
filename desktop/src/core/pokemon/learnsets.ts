import { profile } from "../profiles/run-bun.js"
import { levelUpPointers } from "../profiles/run-bun-world.js"
import { romPointerBase, type FreeSpace } from "../rom/free-space.js"

export const maxLevelMoves = 99
export const machineMoves = {
  TM: [522, 404, 399, 260, 712, 525, 527, 351, 85, 577, 730, 396, 704, 69, 53, 261, 332, 432, 742, 355,
    366, 174, 101, 247, 345, 632, 76, 414, 89, 58, 196, 153, 263, 304, 207, 382, 311, 188, 505, 94, 660,
    285, 350, 317, 430, 484, 647, 719, 480, 638],
  HM: [15, 19, 57, 70, 148, 249, 127, 291],
  教学: [237, 290, 450, 398, 280, 7, 8, 9, 325, 373, 59, 56, 126, 87, 542, 363, 313, 524, 419, 375],
}

export type LearnsetField = "levelMoves" | "teachMoves"

export function learnsetOffset(id: number, field: LearnsetField): number {
  return (field === "levelMoves" ? levelUpPointers : profile.teachPointers) + (id - 1) * 4
}

export function validateLearnset(field: LearnsetField, values: number[]): void {
  const level = field === "levelMoves"
  if (level ? values.length > maxLevelMoves * 2 || values.length % 2 : values.length > profile.moveCount) {
    throw new RangeError("学习技能列表长度无效。")
  }
  for (const [index, value] of values.entries()) {
    if (!Number.isInteger(value) || value < 1 || value > (level && index % 2 ? 100 : profile.moveCount)) {
      throw new RangeError("技能编号或学习等级无效，等级应为 1–100。")
    }
  }
  if (!level && new Set(values).size !== values.length) throw new Error("可学习技能不能重复。")
}

export function readLearnset(view: DataView, offset: number, field: LearnsetField): number[] {
  const start = view.getUint32(offset, true) - romPointerBase
  const level = field === "levelMoves"
  const stride = level ? 4 : 2
  const limit = level ? maxLevelMoves : profile.moveCount
  if (start < 0 || start % stride || start + stride > view.byteLength) throw new RangeError("学习技能指针无效。")
  const values: number[] = []
  for (let index = 0; index <= limit; index++) {
    const address = start + index * stride
    if (address + stride > view.byteLength) break
    const move = view.getUint16(address, true)
    const rank = level ? view.getUint16(address + 2, true) : 0
    if (move === 0xffff && rank === 0) {
      if (level && values.length === 2 && values[0] === 0 && values[1] === 1) return []
      validateLearnset(field, values)
      return values
    }
    if (level) values.push(move, rank)
    else if (!values.includes(move)) values.push(move)
  }
  throw new Error("学习技能列表缺少终止符。")
}

export function writeLearnset(view: DataView, space: FreeSpace, offset: number, field: LearnsetField, values: number[]): void {
  const bytes = new Uint8Array(values.length * 2 + (field === "levelMoves" ? 4 : 2))
  const output = new DataView(bytes.buffer)
  values.forEach((value, index) => output.setUint16(index * 2, value, true))
  output.setUint16(values.length * 2, 0xffff, true)
  view.setUint32(offset, space.write(bytes), true)
}

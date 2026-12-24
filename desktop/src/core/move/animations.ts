import { profile } from "../profiles/run-bun.js"
import { romPointerBase } from "../rom/free-space.js"
import { moveAnimationField, type MoveAnimationChange } from "./moves.js"

const romPointerEnd = romPointerBase + profile.size

/** 技能动画来源使用目标技能自身的底版动画；值保存提供动画的技能编号。 */
export function moveAnimationOffset(id: number): number {
  if (!Number.isInteger(id) || id < 1 || id > profile.moveCount) throw new RangeError("技能编号超出范围。")
  return profile.moveAnimationStart + id * 4
}

export function readMoveAnimationPointer(view: DataView, id: number): number {
  if (!Number.isInteger(id) || id < 0 || id >= profile.moveAnimationCount) throw new RangeError("技能动画编号超出范围。")
  const pointer = view.getUint32(profile.moveAnimationStart + id * 4, true)
  if (pointer < romPointerBase || pointer >= romPointerEnd) throw new RangeError("技能动画指针无效。")
  return pointer
}

/** 首次加载底版时核对完整动画指针表，防止把覆盖写入错误偏移。 */
export function validateMoveAnimationTable(bytes: Uint8Array): void {
  if (bytes.length !== profile.size) throw new RangeError("底版长度异常。")
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (let id = 0; id < profile.moveAnimationCount; id++) readMoveAnimationPointer(view, id)
}

export function validateMoveAnimationChange(change: MoveAnimationChange, baseView?: DataView): void {
  if (change.field !== moveAnimationField) throw new RangeError("技能动画修改字段无效。")
  if (!Number.isInteger(change.id) || change.id < 1 || change.id > profile.moveCount) throw new RangeError("技能编号超出范围。")
  if (!Number.isInteger(change.value) || change.value < 1 || change.value > profile.moveCount) {
    throw new RangeError(`动画来源必须是 1 到 ${profile.moveCount} 之间的技能编号。`)
  }
  if (baseView) readMoveAnimationPointer(baseView, change.value)
}

/** 来源始终读取只读底版，因此多个覆盖同时存在时不会形成链式动画替换。 */
export function writeMoveAnimationChange(view: DataView, baseView: DataView, change: MoveAnimationChange): void {
  validateMoveAnimationChange(change, baseView)
  view.setUint32(moveAnimationOffset(change.id), readMoveAnimationPointer(baseView, change.value), true)
}

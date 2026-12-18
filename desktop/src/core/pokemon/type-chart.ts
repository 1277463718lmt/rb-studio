import { profile } from "../profiles/run-bun.js"

export const typeNames = [
  "一般", "格斗", "飞行", "毒", "地面", "岩石", "虫", "幽灵", "钢", "无",
  "火", "水", "草", "电", "超能力", "冰", "龙", "恶", "妖精",
] as const
export const multipliers = [0, 0.5, 1, 2] as const
export type Multiplier = typeof multipliers[number]
export type TypeChange = { id: number; field: "multiplier"; value: Multiplier }

const scale = 4096
const cellCount = profile.typeCount ** 2

export const typeRows = typeNames.map((attack, row) => ({
  attack,
  cells: typeNames.map((defense, column) => ({
    id: row * profile.typeCount + column + 1, row, column, attack, defense, label: `${attack} → ${defense}`,
  })),
}))
export const typeCells = typeRows.flatMap(row => row.cells)

function cellOffset(id: number): number {
  if (!Number.isInteger(id) || id < 1 || id > cellCount) throw new RangeError("属性克制编号超出范围。")
  return profile.typeChartStart + (id - 1) * 2
}

export function validateTypeChange({ id, field, value }: TypeChange): number {
  if (field !== "multiplier" || !multipliers.includes(value)) throw new RangeError("属性克制倍率无效。")
  return cellOffset(id)
}

function readMultiplier(view: DataView, offset: number): Multiplier {
  const value = view.getUint16(offset, true) / scale
  const multiplier = multipliers.find(candidate => candidate === value)
  if (multiplier === undefined) throw new Error("底版含有不支持的属性克制倍率。")
  return multiplier
}

export function readTypeChart(base: Uint8Array): Multiplier[] {
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
  if (view.byteLength < cellOffset(cellCount) + 2) throw new RangeError("底版属性克制表不完整。")
  return typeCells.map(({ id }) => readMultiplier(view, cellOffset(id)))
}

export function normalizeTypeChanges(input: unknown, view: DataView, offsets: Set<number>): TypeChange[] {
  if (!Array.isArray(input) || input.length > cellCount) throw new Error("属性克制修改列表无效。")
  const changes: TypeChange[] = []
  for (const entry of input) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) || Object.keys(entry).length !== 3) {
      throw new Error("属性克制修改记录格式错误。")
    }
    const offset = validateTypeChange(entry)
    if (offsets.has(offset)) throw new Error("同一个字段存在重复修改记录。")
    offsets.add(offset)
    if (entry.value !== readMultiplier(view, offset)) changes.push(entry)
  }
  return changes
}

export function writeTypeChange(view: DataView, change: TypeChange): void {
  view.setUint16(validateTypeChange(change), change.value * scale, true)
}

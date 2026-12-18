import { profile } from "../profiles/run-bun.js"

const methods = [
  "无", "亲密度", "亲密度 · 白天", "亲密度 · 夜晚", "等级", "交换", "携带道具交换", "使用道具",
  "等级 · 攻击高于防御", "等级 · 攻击等于防御", "等级 · 攻击低于防御", "等级 · 随机分支一", "等级 · 随机分支二",
  "等级 · 铁面忍者", "等级 · 脱壳忍者", "美丽度", "等级 · 雌性", "等级 · 雄性", "等级 · 夜晚", "等级 · 白天",
  "等级 · 黄昏", "携带道具 · 白天", "携带道具 · 夜晚", "学会技能", "亲密度 · 技能属性", "指定区域升级",
  "使用道具 · 雄性", "使用道具 · 雌性", "等级 · 雨天", "队伍中有指定宝可梦", "等级 · 队伍中有恶属性宝可梦",
  "与指定宝可梦交换", "指定地图", "等级 · 高调", "等级 · 低调", "击中要害次数", "受到伤害", "恶之挂轴", "水之挂轴",
  "使用道具 · 白天", "使用道具 · 夜晚", "携带道具", "等级 · 雾天",
]
export const evolutionMethods = new Map<number, string>(methods.entries())
evolutionMethods.set(65533, "原始回归")
evolutionMethods.set(65534, "超级进化 · 技能")
evolutionMethods.set(65535, "超级进化 · 道具")

export const evolutionMaps = new Map([[61, "废弃船"], [62, "新紫堇"], [65, "送神火山"], [6155, "冰覆盖着的岩石"], [6227, "青苔覆盖着的岩石"]])

export function parameterKind(method: number) {
  if ([6, 7, 21, 22, 26, 27, 39, 40, 41, 65533, 65535].includes(method)) return "item"
  if ([23, 65534].includes(method)) return "move"
  if ([29, 31].includes(method)) return "species"
  if (method === 24) return "type"
  if ([25, 32].includes(method)) return "map"
  if ([4, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 28, 30, 33, 34, 42].includes(method)) return "level"
  return "number"
}

export function validateEvolutions(values: number[]): void {
  if (values.length !== profile.evolutionSlots * 3) throw new RangeError("进化槽位数量无效。")
  for (let index = 0; index < values.length; index += 3) {
    const method = values[index]!
    const param = values[index + 1]!
    const target = values[index + 2]!
    if (!evolutionMethods.has(method) || !Number.isInteger(target) || target < 0 || target > profile.speciesCount ||
      (method === 0 ? target !== 0 || param !== 0 : target === 0)) throw new Error("进化方式或目标物种无效。")
    const maximum = { item: profile.itemCount - 1, move: profile.moveCount, species: profile.speciesCount, type: profile.typeCount - 1,
      level: 100, map: 65535, number: 65535 }[parameterKind(method)]
    if (!Number.isInteger(param) || param < 0 || param > maximum) throw new RangeError("进化参数超出范围。")
  }
}

export function evolutionOffset(id: number): number {
  return profile.evolutionStart + (id - 1) * profile.evolutionSlots * profile.evolutionStride
}

function wordOffset(offset: number, index: number): number {
  return offset + Math.floor(index / 3) * profile.evolutionStride + index % 3 * 2
}

export function readEvolutions(view: DataView, offset: number): number[] {
  return Array.from({ length: profile.evolutionSlots * 3 }, (_, index) => view.getUint16(wordOffset(offset, index), true))
}

export function writeEvolutions(view: DataView, offset: number, values: number[]): void {
  values.forEach((value, index) => view.setUint16(wordOffset(offset, index), value, true))
}

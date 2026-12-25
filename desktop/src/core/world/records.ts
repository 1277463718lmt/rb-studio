import { profile } from "../profiles/run-bun.js"
import { excludedEncounters, fixedGroups, levelUpPointers, roamingRateOffset, roamingSlots, shops, tradeLocations, tradeTable } from "../profiles/run-bun-world.js"
import { romPointerBase, type FreeSpace } from "../rom/free-space.js"
import { readStock, shopPointer, validateStock, writeStock, type ShopChange } from "./shops.js"

export const worldLabels = {
  stock: "商品列表", fixedSpecies: "定点宝可梦", roamingSpecies: "游走宝可梦", roamingRate: "出现概率",
  wanted: "玩家交出", offered: "玩家获得",
}
export const worldModules = {
  stock: "shop", fixedSpecies: "fixed", roamingSpecies: "roaming", roamingRate: "roaming", wanted: "trade", offered: "trade",
} as const
export type WorldModule = typeof worldModules[keyof typeof worldModules]
export type EncounterField = Exclude<keyof typeof worldModules, "stock">
export type EncounterChange = { id: number; field: EncounterField; value: number }
export type WorldChange = ShopChange | EncounterChange
export const roamingRates = new Map([[0xf0, "1/16"], [0x70, "1/8"], [0x30, "1/4"], [0x10, "1/2"], [0, "100%"]])

const fixedSlots = fixedGroups.flatMap(group => group.labels.map((label, index) => ({
  name: `${group.name} · ${label}`, group: group.name, label, offset: group.start + index * group.stride,
})))

export interface WorldResource {
  id: number
  name: string
  group: string
  label: string
  fields: EncounterField[]
}

export const worldResources: Record<WorldModule, WorldResource[]> = {
  shop: shops.map(([name], index) => ({ id: index + 1, name, label: name, group: "商店", fields: [] })),
  fixed: fixedSlots.map(({ name, group, label }, index) => ({ id: index + 1, name, group, label, fields: ["fixedSpecies"] })),
  roaming: [
    ...roamingSlots.map((_, index): WorldResource => ({ id: index + 1, name: `游走槽位 ${index}`, label: `槽位 ${index}`, group: "游走宝可梦", fields: ["roamingSpecies"] })),
    { id: roamingSlots.length + 1, name: "全局出现概率", label: "出现概率", group: "游走宝可梦", fields: ["roamingRate"] },
  ],
  trade: tradeLocations.map((name, index) => ({
    id: index + 1,
    name,
    label: name,
    group: name.replace(/\s+\d+$/, ""),
    fields: ["wanted", "offered"],
  })),
}

export const worldFields = Object.values(worldResources).flatMap(resources => resources.flatMap(({ id, fields }) =>
  fields.map(field => ({ id, field })),
))

export function isWorldModule(module: string): module is WorldModule {
  return Object.hasOwn(worldResources, module)
}

export function isWorldChange(change: { field: string }): change is WorldChange {
  return Object.hasOwn(worldModules, change.field)
}

export function restrictedRoamer(id: number): boolean {
  return roamingSlots[id - 1]?.half ?? false
}

function encounterOffset(id: number, field: EncounterField): number {
  if (!Number.isInteger(id) || !Object.hasOwn(worldModules, field) || !worldResources[worldModules[field]][id - 1]?.fields.includes(field)) {
    throw new RangeError("定点、游走或交换字段与编号不匹配。")
  }
  if (field === "fixedSpecies") return fixedSlots[id - 1]!.offset
  if (field === "roamingSpecies") return roamingSlots[id - 1]!.offset
  if (field === "roamingRate") return roamingRateOffset
  return tradeTable.start + (id - 1) * tradeTable.stride + tradeTable[field]
}

export function validateWorldChange(change: WorldChange): number {
  const { id, field, value } = change
  if (field === "stock") {
    validateStock(value)
    return shopPointer(id)
  }
  const offset = encounterOffset(id, field)
  if (field === "roamingRate") {
    if (!roamingRates.has(value)) throw new RangeError("游走出现概率无效。")
  } else if (!Number.isInteger(value) || value < 1 || value > profile.speciesCount) {
    throw new RangeError("宝可梦编号超出范围。")
  } else if (field === "roamingSpecies" && restrictedRoamer(id) && (value > 510 || value % 2)) {
    throw new RangeError("该游走槽位只支持编号不超过 510 的偶数物种。")
  }
  return offset
}

function readEncounter(view: DataView, id: number, field: EncounterField): number {
  const offset = encounterOffset(id, field)
  if (field === "roamingRate") return view.getUint8(offset)
  if (field === "roamingSpecies" && restrictedRoamer(id)) return view.getUint8(offset) * 2
  return view.getUint16(offset, true)
}

export function sameValue(left: unknown, right: unknown): boolean {
  if (left === right) return true
  if (Array.isArray(left)) return Array.isArray(right) && left.length === right.length && left.every((value, index) => sameValue(value, right[index]))
  if (!left || !right || typeof left !== "object" || typeof right !== "object" || Array.isArray(right)) return false
  return Object.keys(left).length === Object.keys(right).length && Object.entries(left).every(([key, value]) =>
    Object.hasOwn(right, key) && sameValue(value, Reflect.get(right, key)))
}

export function normalizeWorldChanges(input: unknown, view: DataView, offsets: Set<number>): WorldChange[] {
  if (!Array.isArray(input) || input.length > shops.length + worldFields.length) throw new Error("商店或遭遇修改记录异常。")
  const changes: WorldChange[] = []
  for (const entry of input) {
    if (!entry || typeof entry !== "object" || Object.keys(entry).length !== 3 || typeof entry.field !== "string" || !isWorldChange(entry)) {
      throw new Error("商店或遭遇修改记录格式错误。")
    }
    const offset = validateWorldChange(entry)
    if (offsets.has(offset)) throw new Error("同一个字段存在重复修改记录。")
    offsets.add(offset)
    const original = entry.field === "stock" ? readStock(view, entry.id) : readEncounter(view, entry.id, entry.field)
    if (!sameValue(original, entry.value)) changes.push(entry)
  }
  return changes
}

export function writeWorldChange(view: DataView, space: FreeSpace, change: WorldChange): void {
  const { id, field, value } = change
  if (field === "stock") return writeStock(view, space, change)
  const offset = encounterOffset(id, field)
  if (field === "roamingRate") view.setUint8(offset, value)
  else if (field === "roamingSpecies" && restrictedRoamer(id)) view.setUint8(offset, value / 2)
  else view.setUint16(offset, value, true)
}

export interface WorldData {
  stocks: number[][]
  encounters: Record<string, number>
  randomPool: number[]
}

export function readWorld(bytes: Uint8Array): WorldData {
  if (bytes.length !== profile.size) throw new RangeError("底版长度异常。")
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const stocks = shops.map((_, index) => readStock(view, index + 1))
  const encounters: Record<string, number> = {}
  for (const { id, field } of worldFields) {
    const value = readEncounter(view, id, field)
    validateWorldChange({ id, field, value })
    encounters[`${field}:${id}`] = value
  }
  const randomPool: number[] = []
  for (let id = 1; id <= profile.speciesCount; id++) {
    if (excludedEncounters.some(([first, last]) => id >= first && id <= last)) continue
    const offset = view.getUint32(levelUpPointers + (id - 1) * 4, true) - romPointerBase
    if (offset >= 0 && offset + 8 <= view.byteLength && view.getUint32(offset, true) !== 0xffff && view.getUint32(offset + 4, true) !== 0xffff) {
      randomPool.push(id)
    }
  }
  return { stocks, encounters, randomPool }
}

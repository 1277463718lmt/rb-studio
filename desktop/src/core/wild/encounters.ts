import { pointer } from "../map/map-pointer.js"
import { mapId } from "../map/map-repository.js"
import { profile } from "../profiles/run-bun.js"
import { mapProfile } from "../profiles/run-bun-map.js"
import type { FreeSpace } from "../rom/free-space.js"
import { sameValue } from "../world/records.js"

export const wildPointers = [0xd31d8, 0xd39dc, 0xd3a34, 0xd3adc, 0xd3ba8, 0xd3cc4, 0xd3d24, 0xd3d70, 0xd3dec, 0xd3e30, 0xd3eb8, 0x16cedc, 0x16cf18, 0x1c8058]
export const wildKinds = ["land", "water", "rock", "fish"] as const
export type WildKind = typeof wildKinds[number]
export const wildTypes = {
  land: { label: "地面", slots: 12 }, water: { label: "水面", slots: 5 },
  rock: { label: "碎岩", slots: 5 }, fish: { label: "钓鱼", slots: 10 },
}
export const baseWeights: Partial<Record<WildKind, readonly number[]>> = {
  land: [20, 10, 10, 10, 10, 10, 10, 5, 5, 5, 4, 1],
  water: [30, 30, 20, 10, 10],
}

/** 低 16 位为地图编号，高位为变化洞窟的状态序号。空数组删除类型，其余按遭遇率、各槽最低等级、最高等级、物种编号排列。 */
export interface WildChange {
  id: number
  field: WildKind
  value: number[]
}

export function isWildChange(change: { field: string }): change is WildChange {
  return wildKinds.some(kind => kind === change.field)
}

export function wildIds(location: number): number[] {
  return location === mapId(24, 106) ? Array.from({ length: 9 }, (_, index) => location + index * 65536) : [location]
}

function checkValues(field: WildKind, value: number[], original: number[]): void {
  if (!Array.isArray(value)) throw new Error("遭遇表格式错误。")
  if (!value.length) return
  if (value.length !== 1 + wildTypes[field].slots * 3 || !Array.from(value).every(Number.isInteger) || value[0]! < 1 || value[0]! > 255) {
    throw new Error("遭遇槽数量不符，或遭遇率不在 1–255 之间。")
  }
  for (let index = 1; index < value.length; index += 3) {
    const minimum = value[index]!
    const maximum = value[index + 1]!
    const species = value[index + 2]!
    if (minimum < 1 || maximum > 100 || minimum > maximum) throw new RangeError("等级须在 1–100 之间，最低等级不能高于最高等级。")
    if (species < 0 || species > profile.speciesCount || (!species && original[index + 2] !== 0)) throw new RangeError("遭遇物种编号无效。")
  }
}

function mapExists(view: DataView, location: number): boolean {
  const group = location >> 8
  const { groupCount, groupsStart, headerSize } = mapProfile
  if (group >= groupCount) return false
  const address = groupsStart + group * 4
  const start = pointer(view, address, 4)
  const end = group + 1 === groupCount ? groupsStart : pointer(view, address + 4, 4)
  const entry = start + (location & 255) * 4
  if (entry >= end) return false
  pointer(view, entry, headerSize)
  return true
}

interface Header {
  id: number
  offset: number
}

function headers(view: DataView): Header[] {
  const start = pointer(view, wildPointers[0]!, 20)
  if (wildPointers.some(address => pointer(view, address, 20) !== start)) throw new Error("遭遇表引用不一致。")
  const result: Header[] = []
  const seen = new Set<number>()
  let offset = start
  while (view.getUint8(offset) !== 255) {
    const location = mapId(view.getUint8(offset), view.getUint8(offset + 1))
    if (seen.has(location) || !mapExists(view, location)) throw new Error("遭遇表地图重复或不存在。")
    seen.add(location)
    for (const id of wildIds(location)) {
      if (view.getUint16(offset) !== location) throw new Error("变化洞窟必须保留九组连续记录。")
      result.push({ id, offset })
      offset += 20
    }
  }
  if (view.getUint8(offset + 1) !== 255) throw new Error("遭遇表结束标记无效。")
  return result
}

export function readWild(view: DataView): WildChange[] {
  const records: WildChange[] = []
  for (const { id, offset } of headers(view)) {
    wildKinds.forEach((field, index) => {
      const address = offset + 4 + index * 4
      if (!view.getUint32(address, true)) return
      const info = pointer(view, address, 8)
      const count = wildTypes[field].slots
      const start = pointer(view, info + 4, count * 4, 2)
      const value = [view.getUint8(info)]
      for (let slot = start; slot < start + count * 4; slot += 4) {
        value.push(view.getUint8(slot), view.getUint8(slot + 1), view.getUint16(slot + 2, true))
      }
      checkValues(field, value, value)
      records.push({ id, field, value })
    })
  }
  return records
}

export function wildKey({ id, field }: WildChange): string {
  return `wild:${id}:${field}`
}

export function replaceWild(tables: WildChange[], source: number | undefined, choose: () => number): { changes: WildChange[]; count: number } {
  const changes: WildChange[] = []
  let count = 0
  for (const table of tables) {
    const next = [...table.value]
    const previousCount = count
    for (let index = 3; index < next.length; index += 3) {
      if (source === undefined ? !next[index] : next[index] !== source) continue
      const species = choose()
      if (species === next[index]) continue
      next[index] = species
      count++
    }
    if (count > previousCount) changes.push({ ...table, value: next })
  }
  return { changes, count }
}

export function validateWildBatch(input: unknown, original: Map<string, number[]>, exists: (location: number) => boolean): WildChange[] {
  if (!Array.isArray(input) || input.length > mapProfile.groupCount * 256 * 4 + 32) throw new Error("遭遇修改列表无效。")
  const seen = new Set<string>()
  for (const change of input) {
    if (!change || typeof change !== "object" || Object.keys(change).length !== 3 || !isWildChange(change) || !Number.isInteger(change.id) ||
      !wildIds(change.id & 65535).includes(change.id) || !exists(change.id & 65535)) throw new Error("遭遇修改记录或地图无效。")
    const key = wildKey(change)
    if (seen.has(key)) throw new Error("同一遭遇类型存在重复修改。")
    seen.add(key)
    checkValues(change.field, change.value, original.get(key) ?? [])
  }
  return input
}

export function normalizeWildChanges(input: unknown, view: DataView): WildChange[] {
  if (Array.isArray(input) && !input.length) return []
  const original = new Map(readWild(view).map(record => [wildKey(record), record.value]))
  return validateWildBatch(input, original, location => mapExists(view, location))
    .filter(change => !sameValue(change.value, original.get(wildKey(change)) ?? []))
}

function writeType(value: number[], space: FreeSpace): number {
  if (!value.length) return 0
  const slots = new Uint8Array((value.length - 1) / 3 * 4)
  const view = new DataView(slots.buffer)
  for (let index = 1; index < value.length; index += 3) {
    const offset = (index - 1) / 3 * 4
    slots[offset] = value[index]!
    slots[offset + 1] = value[index + 1]!
    view.setUint16(offset + 2, value[index + 2]!, true)
  }
  const info = new Uint8Array(8)
  info[0] = value[0]!
  new DataView(info.buffer).setUint32(4, space.write(slots), true)
  return space.write(info)
}

/** 仅重建修改的类型和索引。变化洞窟按游戏状态寻址，删除部分状态时保留空头。 */
export function writeWild(view: DataView, space: FreeSpace, changes: WildChange[]): void {
  if (!changes.length) return
  const expected = new Map(readWild(view).map(record => [wildKey(record), record.value]))
  const rows = new Map<number, Uint8Array>()
  for (const { id, offset } of headers(view)) rows.set(id, new Uint8Array(view.buffer, view.byteOffset + offset, 20).slice())
  const locations = new Set([...rows.keys(), ...changes.map(change => change.id)].map(id => id & 65535))
  for (const change of changes) {
    const row = rows.get(change.id) ?? new Uint8Array(20)
    new DataView(row.buffer).setUint32(4 + wildKinds.indexOf(change.field) * 4, writeType(change.value, space), true)
    rows.set(change.id, row)
    if (change.value.length) expected.set(wildKey(change), change.value)
    else expected.delete(wildKey(change))
  }
  const table: number[] = []
  for (const location of locations) {
    const ids = wildIds(location)
    if (!ids.some(id => rows.get(id)?.subarray(4).some(Boolean))) continue
    for (const id of ids) {
      const row = rows.get(id) ?? new Uint8Array(20)
      new DataView(row.buffer).setUint16(0, location)
      table.push(...row)
    }
  }
  const address = space.write(Uint8Array.from([...table, 255, 255, ...new Uint8Array(18)]))
  for (const reference of wildPointers) view.setUint32(reference, address, true)
  const actual = readWild(view)
  if (actual.length !== expected.size || actual.some(record => !sameValue(record.value, expected.get(wildKey(record))))) {
    throw new Error("遭遇表导出回读校验失败。")
  }
}

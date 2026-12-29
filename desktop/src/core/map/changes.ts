import { eventKinds, eventLabels, validateEvents, writeEvents, type EventKind, type EventTables, type MapEvent } from "../event/events.js"
import { mapProfile } from "../profiles/run-bun-map.js"
import { checkKeys, integer } from "../rom/fields.js"
import type { FreeSpace } from "../rom/free-space.js"
import { scriptWriter } from "../script/templates.js"
import { encodeGameText } from "../text/game-text.js"
import { sameValue } from "../world/records.js"
import { writeConnections, type Connection } from "./connections.js"
import { MapIndex, readMaps, type MapEntry } from "./map-repository.js"

export const mapLabels = { weather: "天气", region: "所属区域", regionName: "区域原名", cells: "地图绘制", connections: "地图连接", ...eventLabels }
export const weatherNames = ["无天气", "晴天有云", "晴天", "下雨", "下雪", "雷阵雨", "水平雾", "火山灰", "沙暴", "永久顺风", "水下", "阴天", "大日照", "倾盆大雨", "水下气泡", "异常天气", "", "", "", "", "119 号道路循环天气", "123 号道路循环天气", "熔岩风暴", "极光幕"]
export type MapChange = { id: number } & (
  { field: "weather" | "region"; value: number } |
  { field: "regionName"; value: string } |
  { field: "cells"; value: number[] } |
  { field: "connections"; value: Connection[] } |
  { field: EventKind; value: MapEvent[] }
)

export function isMapChange(change: { field: string }): change is MapChange {
  return typeof change.field === "string" && Object.hasOwn(mapLabels, change.field)
}

export function mapOriginal(index: MapIndex, change: MapChange): MapChange {
  const { id, field } = change
  const entry = index.byId.get(id)
  if (!entry) throw new Error("地图不存在。")
  switch (field) {
    case "weather": return { id, field, value: entry.weather }
    case "region": return { id, field, value: entry.region.id }
    case "regionName": return { id, field, value: entry.region.name }
    case "cells": return { id, field, value: [] }
    case "connections": return { id, field, value: entry.connections }
    default: return { id, field, value: entry.events[field] }
  }
}

export function validateMapChange(index: MapIndex, change: MapChange): void {
  const entry = index.byId.get(change.id)
  if (!entry) throw new Error("地图不存在。")
  switch (change.field) {
    case "weather":
      if (!Number.isInteger(change.value) || !weatherNames[change.value]) throw new Error("天气编号无效。")
      break
    case "region":
      if (!index.regions.has(change.value)) throw new Error("区域不存在。")
      break
    case "regionName":
      if (index.byRegion.get(entry.region.id)?.[0]?.id !== entry.id || typeof change.value !== "string" || change.value.includes("\n") ||
        encodeGameText(change.value).length > mapProfile.maxNameBytes) throw new Error("区域原名或区域索引无效。")
      break
    case "cells": {
      const edits = change.value
      if (index.layouts.get(entry.blocksOffset)?.[0]?.id !== entry.id || !Array.isArray(edits) || edits.length % 2 || edits.length > entry.cells.length * 2) throw new Error("图块差异格式异常。")
      let previous = -1
      for (let offset = 0; offset < edits.length; offset += 2) {
        const position = edits[offset]!
        const raw = edits[offset + 1]!
        integer(position, previous + 1, entry.cells.length - 1, "图块位置")
        integer(raw, 0, 65535, "图块值")
        if (raw === entry.cells[position] || (raw & 511) * 8 >= (raw & 512 ? entry.secondary : entry.primary).blocks.length) throw new Error("图块重复或超出图块集范围。")
        previous = position
      }
      break
    }
    case "connections":
      if (!Array.isArray(change.value) || change.value.length > 6) throw new Error("每张地图最多 6 条连接。")
      for (const row of change.value) {
        checkKeys(row, ["direction", "target", "displacement"])
        integer(row.direction, 1, 6, "连接方向")
        integer(row.displacement, -32768, 32767, "连接偏移")
        if (!index.byId.has(row.target)) throw new Error("连接目标不存在。")
      }
      break
    default: validateEvents(change.field, change.value, entry, index.byId)
  }
}

export function normalizeMapChanges(input: unknown, base: Uint8Array): MapChange[] {
  if (!Array.isArray(input) || input.length > mapProfile.expectedMaps * Object.keys(mapLabels).length) throw new Error("地图修改数量异常。")
  if (!input.length) return []
  const index = new MapIndex(readMaps(base))
  const seen = new Set<string>()
  const result: MapChange[] = []
  const warps = new Map<number, MapEvent[]>()
  for (const record of input) {
    checkKeys(record, ["id", "field", "value"])
    if (!isMapChange(record)) throw new Error("地图字段无效。")
    validateMapChange(index, record)
    const key = `${record.id}:${record.field}`
    if (seen.has(key)) throw new Error("地图修改重复。")
    seen.add(key)
    if (record.field === "warp") warps.set(record.id, record.value)
    if (!sameValue(mapOriginal(index, record).value, record.value)) result.push(record)
  }
  if (warps.size) for (const entry of index.byId.values()) {
    for (const warp of warps.get(entry.id) ?? entry.events.warp) {
      const original = entry.events.warp[warp.source]
      const target = index.byId.get(warp.target)
      const sameTarget = original?.target === warp.target && original.warp === warp.warp
      if (sameTarget && !target?.events.warp[warp.warp]) continue
      if (!(warps.get(warp.target) ?? target?.events.warp)?.[warp.warp]) throw new Error(`地图 ${entry.mapGroup}-${entry.mapNum} 的目标传送点不存在。`)
    }
  }
  return result
}

export function writeMaps(base: Uint8Array, view: DataView, space: FreeSpace, changes: MapChange[]): void {
  if (!changes.length) return
  const index = new MapIndex(readMaps(base))
  const events = new Map<MapEntry, Partial<EventTables>>()
  const compile = scriptWriter(view, space)
  for (const change of changes) {
    const entry = index.byId.get(change.id)!
    switch (change.field) {
      case "regionName":
        view.setUint32(mapProfile.regionStart + entry.region.id * mapProfile.regionStride + 4, space.write(encodeGameText(change.value)), true)
        break
      case "weather": view.setUint8(entry.headerOffset + 22, change.value); break
      case "region": view.setUint8(entry.headerOffset + 20, change.value); break
      case "connections": writeConnections(view, space, entry.headerOffset, change.value); break
      case "cells":
        for (let offset = 0; offset < change.value.length; offset += 2) view.setUint16(entry.blocksOffset + change.value[offset]! * 2, change.value[offset + 1]!, true)
        break
      default: {
        const group: Partial<EventTables> = events.get(entry) ?? {}
        group[change.field] = change.value
        events.set(entry, group)
      }
    }
  }
  for (const [entry, group] of events) writeEvents(view, space, entry, group, compile)
}

export function applyMapChange(current: MapIndex, base: MapIndex, change: MapChange): void {
  const entry = current.byId.get(change.id)!
  switch (change.field) {
    case "regionName": current.regions.get(base.byId.get(change.id)!.region.id)!.name = change.value; break
    case "weather": entry.weather = change.value; break
    case "region": {
      const previous = current.byRegion.get(entry.region.id)!
      previous.splice(previous.findIndex(item => item.id === entry.id), 1)
      if (!previous.length) current.byRegion.delete(entry.region.id)
      entry.region = current.regions.get(change.value)!
      const next = current.byRegion.get(change.value) ?? []
      next.push(entry)
      current.byRegion.set(change.value, next.sort((left, right) => left.id - right.id))
      break
    }
    case "connections": entry.connections = change.value; break
    case "cells": {
      const cells = base.byId.get(entry.id)!.cells.slice()
      for (let offset = 0; offset < change.value.length; offset += 2) cells[change.value[offset]!] = change.value[offset + 1]!
      for (const shared of current.layouts.get(entry.blocksOffset)!) shared.cells = cells
      break
    }
    default: if (eventKinds.includes(change.field)) entry.events[change.field] = change.value
  }
}

export type PaintMode = "paint" | "collision" | "passage" | "height" | "restore" | "stamp"
const masks = { paint: 0x3ff, collision: 0xfc00, passage: 0xc00, height: 0xf000, stamp: 0xffff }

export function paintedCells(base: MapEntry, current: MapEntry, positions: Set<number>, mode: PaintMode, brush: number | Map<number, number>): MapChange {
  const value: number[] = []
  current.cells.forEach((raw, position) => {
    let next = raw
    if (positions.has(position)) {
      const valueAt = typeof brush === "number" ? brush : brush.get(position)
      if (mode === "restore") next = base.cells[position]!
      else if (valueAt !== undefined) next = (raw & ~masks[mode]) | (valueAt & masks[mode])
    }
    if (next !== base.cells[position]) value.push(position, next)
  })
  return { id: base.id, field: "cells", value }
}

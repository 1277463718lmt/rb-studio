import { pointer } from "../map/map-pointer.js"
import type { MapEntry } from "../map/map-repository.js"
import { profile } from "../profiles/run-bun.js"
import { checkKeys, integer } from "../rom/fields.js"
import { romPointerBase, type FreeSpace } from "../rom/free-space.js"
import { battlePointers, validateTemplate, type ScriptTemplate, type scriptWriter } from "../script/templates.js"

export const eventKinds = ["object", "warp", "coord", "bg"] as const
export type EventKind = typeof eventKinds[number]
export const eventLabels = { object: "对象", warp: "传送点", coord: "坐标触发", bg: "背景事件" }
const sizes = { object: 24, warp: 8, coord: 16, bg: 12 }
const commonFields = ["source", "column", "row", "elevation"]
const eventFields: Record<EventKind, string[]> = {
  object: ["local", "graphic", "movement", "rangeX", "rangeY", "trainerType", "sight", "flag", "trainer", "script", "template"],
  warp: ["target", "warp"],
  coord: ["trigger", "variable", "script"],
  bg: ["kind", "argument", "script"],
}

export interface MapEvent {
  source: number
  column: number
  row: number
  elevation: number
  local: number
  graphic: number
  movement: number
  rangeX: number
  rangeY: number
  trainerType: number
  sight: number
  flag: number
  trainer: number
  script: number
  template: ScriptTemplate | null
  target: number
  warp: number
  trigger: number
  variable: number
  kind: number
  argument: number
}

export type EventTables = Record<EventKind, MapEvent[]>

export function newEvent(): MapEvent {
  return {
    source: -1, column: 0, row: 0, elevation: 0, local: 0, graphic: 0, movement: 0, rangeX: 0, rangeY: 0,
    trainerType: 0, sight: 0, flag: 0, trainer: 0, script: 0, template: null, target: 0, warp: 0, trigger: 0, variable: 0, kind: 0, argument: 0,
  }
}

export function readEvents(view: DataView, header: number): EventTables {
  const tables: EventTables = { object: [], warp: [], coord: [], bg: [] }
  for (const [index, kind] of eventKinds.entries()) {
    const count = view.getUint8(header + index)
    if (!count) continue
    const start = pointer(view, header + 4 + 4 * index, count * sizes[kind], 2)
    for (let source = 0; source < count; source++) {
      const offset = start + sizes[kind] * source
      const position = offset + (kind === "object" ? 4 : 0)
      const event = newEvent()
      event.source = source
      event.column = view.getInt16(position, true)
      event.row = view.getInt16(position + 2, true)
      event.elevation = view.getUint8(position + 4)
      if (kind === "object") {
        event.local = view.getUint8(offset)
        event.graphic = view.getUint8(offset + 1)
        event.movement = view.getUint8(offset + 9)
        event.rangeX = view.getUint8(offset + 10) & 15
        event.rangeY = view.getUint8(offset + 10) >> 4
        event.trainerType = view.getUint16(offset + 12, true)
        event.sight = view.getUint16(offset + 14, true)
        event.script = view.getUint32(offset + 16, true)
        event.flag = view.getUint16(offset + 20, true)
        const script = event.script - romPointerBase
        if (script >= 0 && script + 6 <= view.byteLength && view.getUint8(script) === 92) event.trainer = view.getUint16(script + 2, true)
      } else if (kind === "warp") {
        event.target = view.getUint16(offset + 6, true)
        event.warp = view.getUint8(offset + 5)
      } else if (kind === "coord") {
        event.trigger = view.getUint16(offset + 6, true)
        event.variable = view.getUint16(offset + 8, true)
        event.script = view.getUint32(offset + 12, true)
      } else {
        event.kind = view.getUint8(offset + 5)
        event.argument = view.getUint16(offset + 6, true)
        event.script = view.getUint32(offset + 8, true)
      }
      tables[kind].push(event)
    }
  }
  return tables
}

export function validateEvents(kind: EventKind, rows: MapEvent[], entry: MapEntry, maps: Map<number, MapEntry>): void {
  if (!Array.isArray(rows) || rows.length > (kind === "coord" || kind === "bg" ? 160 : 100)) throw new Error("事件表数量异常。")
  const sources = new Set<number>()
  const locals = new Set<number>()
  const empty = newEvent()
  const unused = (Object.keys(empty) as (keyof MapEvent)[]).filter(key => !commonFields.includes(key) && !eventFields[kind].includes(key))
  for (const event of rows) {
    checkKeys(event, Object.keys(empty))
    if (unused.some(key => event[key] !== empty[key])) throw new Error("事件包含其他类型的字段。")
    integer(event.source, -1, entry.events[kind].length - 1, "原事件序号")
    if (event.source >= 0 && sources.has(event.source)) throw new Error("原事件重复。")
    sources.add(event.source)
    const original = entry.events[kind][event.source]
    if (event.column !== original?.column) integer(event.column, 0, entry.width - 1, "横坐标")
    if (event.row !== original?.row) integer(event.row, 0, entry.height - 1, "纵坐标")
    for (const key of ["elevation", "local", "graphic", "movement", "kind", "warp"] as const) integer(event[key], 0, 255, eventLabels[kind])
    for (const key of ["trainerType", "sight", "flag", "trigger", "variable", "argument", "target"] as const) integer(event[key], 0, 65535, eventLabels[kind])
    integer(event.rangeX, 0, 15, "移动范围 X")
    integer(event.rangeY, 0, 15, "移动范围 Y")
    integer(event.trainer, 0, profile.trainerCount - 1, "训练家编号")
    integer(event.script, 0, 0xffffffff, "脚本指针或参数")
    if (kind === "object") {
      if (!event.local || locals.has(event.local)) throw new Error("同地图对象 ID 必须非零且唯一。")
      locals.add(event.local)
      if (event.template !== null) {
        if (event.script) throw new Error("模板不能同时指定脚本指针。")
        validateTemplate(event.template, event.trainer, event.flag)
      } else if (event.trainer && !original?.trainer) throw new Error("请使用训练家模板或已解析的战斗事件。")
      else if (original?.trainer && (!event.trainer || event.script !== original.script)) throw new Error("已有战斗事件请修改训练家编号。")
    } else if (event.template !== null || event.trainer) throw new Error("非对象事件不能配置训练家或模板。")
    if (kind === "warp" && event.target !== original?.target && !maps.has(event.target)) throw new Error("目标地图不存在。")
    if ((event.script !== original?.script || event.kind !== original?.kind) && event.script && !(kind === "bg" && event.kind >= 7)) {
      integer(event.script, romPointerBase, romPointerBase + profile.size - 1, "脚本指针")
    }
  }
}

export function writeEvents(view: DataView, space: FreeSpace, entry: MapEntry, changes: Partial<EventTables>, compile: ReturnType<typeof scriptWriter>): void {
  const header = new Uint8Array(view.buffer, view.byteOffset + entry.eventsOffset, 20).slice()
  const head = new DataView(header.buffer)
  for (const [index, kind] of eventKinds.entries()) {
    const rows = changes[kind]
    if (!rows) continue
    const size = sizes[kind]
    const start = head.getUint32(4 + index * 4, true) - romPointerBase
    const bytes = new Uint8Array(rows.length * size)
    const data = new DataView(bytes.buffer)
    for (const [slot, event] of rows.entries()) {
      const offset = slot * size
      if (event.source >= 0) bytes.set(new Uint8Array(view.buffer, view.byteOffset + start + event.source * size, size), offset)
      const position = offset + (kind === "object" ? 4 : 0)
      data.setInt16(position, event.column, true)
      data.setInt16(position + 2, event.row, true)
      bytes[position + 4] = event.elevation
      if (kind === "object") {
        bytes[offset] = event.local
        bytes[offset + 1] = event.graphic
        bytes[offset + 9] = event.movement
        bytes[offset + 10] = event.rangeX | event.rangeY << 4
        data.setUint16(offset + 12, event.trainerType, true)
        data.setUint16(offset + 14, event.sight, true)
        data.setUint16(offset + 20, event.flag, true)
        let script = event.script
        if (event.template) script = compile(event.template, event.trainer, event.local)
        else if (event.trainer && event.trainer !== entry.events.object[event.source]?.trainer) {
          const origin = script - romPointerBase
          const count = battlePointers[view.getUint8(origin + 1)]
          if (!count) throw new Error("不支持此战斗脚本类型。")
          const length = 6 + count * 4
          const copy = new Uint8Array(length + 5)
          copy.set(new Uint8Array(view.buffer, view.byteOffset + origin, length))
          const battle = new DataView(copy.buffer)
          battle.setUint16(2, event.trainer, true)
          copy[length] = 5
          battle.setUint32(length + 1, script + length, true)
          script = space.write(copy)
        }
        data.setUint32(offset + 16, script, true)
      } else if (kind === "warp") {
        bytes[offset + 5] = event.warp
        data.setUint16(offset + 6, event.target, true)
      } else if (kind === "coord") {
        data.setUint16(offset + 6, event.trigger, true)
        data.setUint16(offset + 8, event.variable, true)
        data.setUint32(offset + 12, event.script, true)
      } else {
        bytes[offset + 5] = event.kind
        data.setUint16(offset + 6, event.argument, true)
        data.setUint32(offset + 8, event.script, true)
      }
    }
    header[index] = rows.length
    head.setUint32(4 + index * 4, rows.length ? space.write(bytes) : 0, true)
  }
  view.setUint32(entry.headerOffset + 4, space.write(header), true)
}

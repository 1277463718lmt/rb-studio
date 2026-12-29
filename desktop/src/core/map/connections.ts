import { romPointerBase, type FreeSpace } from "../rom/free-space.js"
import { pointer } from "./map-pointer.js"
import type { MapEntry } from "./map-repository.js"

export const directions = ["", "南", "北", "西", "东", "潜水", "上浮"]
export const opposite = [0, 2, 1, 4, 3, 6, 5]
export interface Connection {
  direction: number
  displacement: number
  target: number
}

const previewDepth = 3
type MapSize = Pick<MapEntry, "width" | "height">

function sharedEdge(current: MapSize, target: MapSize, { direction, displacement }: Connection) {
  if (direction < 1 || direction > 4) return null
  const horizontal = direction === 1 || direction === 2
  const start = Math.max(0, displacement)
  const end = Math.min(horizontal ? current.width : current.height, displacement + (horizontal ? target.width : target.height))
  return end > start ? { horizontal, start, end } : null
}

export function connectionStatus(current: MapSize & Pick<MapEntry, "id">, target: (MapSize & Pick<MapEntry, "connections">) | undefined, row: Connection) {
  if (!target) return { kind: "error", label: "目标缺失", detail: "找不到连接目标地图。" }
  if (row.direction <= 4 && !sharedEdge(current, target, row)) {
    return { kind: "error", label: "无重叠", detail: "偏移后两张地图没有接壤的图块。" }
  }
  const back = target.connections.filter(item => item.target === current.id)
  if (!back.length) return { kind: "single", label: "单向", detail: "目标地图没有返回此地图的连接。" }
  const expected = opposite[row.direction]!
  const matching = back.filter(item => item.direction === expected)
  if (!matching.length) {
    return { kind: "warning", label: "方向异常", detail: `反向连接应为${directions[expected]}，实际为${back.map(item => directions[item.direction]).join("、")}。` }
  }
  if (!matching.some(item => item.displacement === -row.displacement)) {
    return { kind: "warning", label: "偏移异常", detail: `反向偏移应为 ${-row.displacement}，实际为 ${matching.map(item => item.displacement).join("、")}。` }
  }
  return { kind: "paired", label: "双向", detail: "反向连接的方向和偏移均匹配。" }
}

export function connectionPreview(current: MapSize, target: MapSize & Pick<MapEntry, "cells">, connection: Connection) {
  const edge = sharedEdge(current, target, connection)
  if (!edge) return null
  const { horizontal, start, end } = edge
  const { direction, displacement } = connection

  const width = horizontal ? end - start : Math.min(previewDepth, target.width)
  const height = horizontal ? Math.min(previewDepth, target.height) : end - start
  const left = horizontal ? start : direction === 3 ? -width : current.width
  const top = horizontal ? (direction === 2 ? -height : current.height) : start
  const sourceLeft = horizontal ? start - displacement : direction === 3 ? target.width - width : 0
  const sourceTop = horizontal ? (direction === 2 ? target.height - height : 0) : start - displacement
  const cells = new Uint16Array(width * height)
  for (let row = 0; row < height; row++) {
    const offset = (sourceTop + row) * target.width + sourceLeft
    cells.set(target.cells.subarray(offset, offset + width), row * width)
  }
  return { left, top, width, height, cells }
}

export function readConnections(view: DataView, header: number): Connection[] {
  if (!view.getUint32(header + 12, true)) return []
  const list = pointer(view, header + 12, 8)
  const count = view.getUint32(list, true)
  if (count > 255) throw new RangeError("地图连接数量异常。")
  if (!count) return []
  const start = pointer(view, list + 4, 12 * count)
  return Array.from({ length: count }, (_, index) => {
    const offset = start + index * 12
    return { direction: view.getUint8(offset), displacement: view.getInt32(offset + 4, true), target: view.getUint16(offset + 8) }
  })
}

export function writeConnections(view: DataView, space: FreeSpace, header: number, rows: Connection[]): void {
  if (!rows.length) {
    view.setUint32(header + 12, 0, true)
    return
  }
  const bytes = new Uint8Array(8 + rows.length * 12)
  const data = new DataView(bytes.buffer)
  data.setUint32(0, rows.length, true)
  for (const [index, row] of rows.entries()) {
    const offset = 8 + index * 12
    bytes[offset] = row.direction
    data.setInt32(offset + 4, row.displacement, true)
    data.setUint16(offset + 8, row.target)
  }
  const address = space.write(bytes)
  view.setUint32(address - romPointerBase + 4, address + 8, true)
  view.setUint32(header + 12, address, true)
}

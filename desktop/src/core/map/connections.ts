import { romPointerBase, type FreeSpace } from "../rom/free-space.js"
import { pointer } from "./map-pointer.js"

export const directions = ["", "南", "北", "西", "东", "潜水", "上浮"]
export const opposite = [0, 2, 1, 4, 3, 6, 5]
export interface Connection {
  direction: number
  displacement: number
  target: number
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

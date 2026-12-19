import { romPointerBase } from "../rom/free-space.js"

export function pointer(view: DataView, address: number, size: number, alignment = 4): number {
  const offset = view.getUint32(address, true) - romPointerBase
  if (offset < 0 || offset % alignment || offset + size > view.byteLength) {
    throw new RangeError(`地图指针无效，地址 0x${address.toString(16)}。`)
  }
  return offset
}

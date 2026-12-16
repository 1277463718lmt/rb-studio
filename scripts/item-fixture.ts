import { profile } from "#core/profiles/run-bun.js"

export function setTestDescriptions(base: Uint8Array): void {
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
  for (let id = 0; id < profile.itemCount; id += 1) {
    view.setUint32(profile.itemStart + id * profile.itemStride + 0x14, 0x08000400, true)
  }
  base.set([0xbb, 0xfe, 0xbc, 0xff], 0x400)
  base.fill(0xff, profile.freeStart, profile.freeEnd)
}

export function setTestItemIcon(base: Uint8Array, id: number): void {
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
  const entry = profile.itemIconStart + id * profile.itemIconStride
  view.setUint32(entry, 0x08000100, true)
  view.setUint32(entry + 4, 0x08000300, true)
  const tiles = new Uint8Array(288)
  tiles[0] = 0x21
  tiles[32] = 0x03
  tiles[96] = 0x10
  base.set([0x10, 0x20, 0x01, 0], 0x100)
  for (let start = 0; start < tiles.length; start += 8) {
    base.set([0, ...tiles.subarray(start, start + 8)], 0x104 + start / 8 * 9)
  }
  base.set([
    0x10, 0x20, 0, 0,
    0, 0, 0, 31, 0, 0xe0, 3, 0, 0x7c,
    0x60, 0, 0xf0, 0, 0x20, 0,
  ], 0x300)
}

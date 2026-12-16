import { profile } from "../profiles/run-bun.js"

export const itemIconSize = 24
const tileSize = 8
const pointerBase = 0x08000000

function readCompressedBlock(rom: DataView, pointer: number, size: number): Uint8Array | null {
  let cursor = pointer - pointerBase
  if (cursor < 0 || cursor + 4 > rom.byteLength || rom.getUint32(cursor, true) !== (size << 8 | 0x10)) return null
  cursor += 4
  const output = new Uint8Array(size)
  let written = 0
  while (written < size) {
    if (cursor >= rom.byteLength) return null
    const flags = rom.getUint8(cursor++)
    for (let mask = 0x80; mask && written < size; mask >>= 1) {
      if (!(flags & mask)) {
        if (cursor >= rom.byteLength) return null
        output[written++] = rom.getUint8(cursor++)
        continue
      }
      if (cursor + 2 > rom.byteLength) return null
      const token = rom.getUint16(cursor, false)
      cursor += 2
      const length = (token >> 12) + 3
      const distance = (token & 0xfff) + 1
      if (distance > written || written + length > size) return null
      for (let index = 0; index < length; index += 1) {
        output[written] = output[written - distance]!
        written += 1
      }
    }
  }
  return output
}

function expandChannel(value: number): number {
  const channel = value & 31
  return (channel << 3) | (channel >> 2)
}

/** 读取两块 GBA LZ77 数据，按 8×8 图块还原 RGBA 像素。图标无效时仍允许编辑道具。 */
export function readItemIcon(rom: DataView, id: number): Uint8ClampedArray<ArrayBuffer> | null {
  if (!Number.isInteger(id) || id < 0 || id >= profile.itemCount) return null
  const entry = profile.itemIconStart + id * profile.itemIconStride
  if (entry + profile.itemIconStride > rom.byteLength) return null
  const tiles = readCompressedBlock(rom, rom.getUint32(entry, true), itemIconSize * itemIconSize / 2)
  const palette = readCompressedBlock(rom, rom.getUint32(entry + 4, true), 32)
  if (!tiles || !palette) return null

  const pixels = new Uint8ClampedArray(itemIconSize * itemIconSize * 4)
  for (let row = 0; row < itemIconSize; row += 1) {
    for (let column = 0; column < itemIconSize; column += 1) {
      const tile = Math.floor(row / tileSize) * (itemIconSize / tileSize) + Math.floor(column / tileSize)
      const withinTile = (row % tileSize) * tileSize + column % tileSize
      const packed = tiles[(tile * tileSize * tileSize + withinTile) >> 1]!
      const index = column % 2 === 0 ? packed & 15 : packed >> 4
      if (index === 0) continue
      const color = palette[index * 2]! | (palette[index * 2 + 1]! << 8)
      const offset = (row * itemIconSize + column) * 4
      pixels[offset] = expandChannel(color)
      pixels[offset + 1] = expandChannel(color >> 5)
      pixels[offset + 2] = expandChannel(color >> 10)
      pixels[offset + 3] = 255
    }
  }
  return pixels
}

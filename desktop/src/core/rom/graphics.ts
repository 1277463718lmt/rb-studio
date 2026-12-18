import { romPointerBase } from "./free-space.js"

const tileSize = 8
export const paletteBytes = 32

export function readCompressedBlock(rom: DataView, pointer: number, size: number, maxSize = size): Uint8Array | null {
  let cursor = pointer - romPointerBase
  if (cursor < 0 || cursor + 4 > rom.byteLength || rom.getUint8(cursor) !== 0x10) return null
  const lengthBytes = rom.getUint32(cursor, true) >>> 8
  if (lengthBytes < size || lengthBytes > maxSize || lengthBytes % size) return null
  cursor += 4
  const output = new Uint8Array(lengthBytes)
  let written = 0
  while (written < lengthBytes) {
    if (cursor >= rom.byteLength) return null
    const flags = rom.getUint8(cursor++)
    for (let mask = 0x80; mask && written < lengthBytes; mask >>= 1) {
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
      if (distance > written || written + length > lengthBytes) return null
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

export function tileOffset(row: number, column: number, size: number): number {
  const tile = Math.floor(row / tileSize) * (size / tileSize) + Math.floor(column / tileSize)
  return (tile * tileSize * tileSize + (row % tileSize) * tileSize + column % tileSize) >> 1
}

export function packTiles(indices: Uint8Array, width: number): Uint8Array {
  const tiles = new Uint8Array(indices.length / 2)
  for (let index = 0; index < indices.length; index += 2) {
    tiles[tileOffset(Math.floor(index / width), index % width, width)] = indices[index]! | indices[index + 1]! << 4
  }
  return tiles
}

export function unpackTiles(tiles: Uint8Array, colors: Uint8Array, size: number, height = size) {
  const indices = new Uint8Array(size * height)
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const packed = tiles[tileOffset(row, column, size)]!
      indices[row * size + column] = column % 2 === 0 ? packed & 15 : packed >> 4
    }
  }
  return { indices, palette: unpackPalette(colors.subarray(0, paletteBytes)) }
}

export function unpackPalette(colors: Uint8Array) {
  const view = new DataView(colors.buffer, colors.byteOffset, colors.byteLength)
  return Array.from({ length: colors.length / 2 }, (_, index) => {
    const color = view.getUint16(index * 2, true)
    return [expandChannel(color), expandChannel(color >> 5), expandChannel(color >> 10), index === 0 ? 0 : 255]
  })
}

const byteHex = Array.from({ length: 256 }, (_, value) => value.toString(16).padStart(2, "0"))

export function hex(bytes: Uint8Array): string {
  return Array.from(bytes, value => byteHex[value]).join("")
}

export function fromHex(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length / 2)
  for (let index = 0; index < bytes.length; index++) bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16)
  return bytes
}

export function renderTiles({ indices, palette }: ReturnType<typeof unpackTiles>): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(indices.length * 4)
  for (const [position, index] of indices.entries()) {
    if (index) pixels.set(palette[index]!, position * 4)
  }
  return pixels
}

export function literalBlock(bytes: Uint8Array): Uint8Array {
  const block = new Uint8Array(4 + bytes.length / 8 * 9)
  new DataView(block.buffer).setUint32(0, bytes.length << 8 | 0x10, true)
  for (let start = 0; start < bytes.length; start += 8) {
    block.set(bytes.subarray(start, start + 8), 5 + start / 8 * 9)
  }
  return block
}


import { romPointerBase, type FreeSpace } from "../rom/free-space.js"

export const itemIconSize = 24
const tileSize = 8
const tileBytes = itemIconSize * itemIconSize / 2
const paletteBytes = 32

function readCompressedBlock(rom: DataView, pointer: number, size: number): Uint8Array | null {
  let cursor = pointer - romPointerBase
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

export function readItemArtwork(rom: DataView, entry: number): string {
  const tiles = readCompressedBlock(rom, rom.getUint32(entry, true), tileBytes)
  const palette = readCompressedBlock(rom, rom.getUint32(entry + 4, true), paletteBytes)
  return tiles && palette ? hex(tiles) + hex(palette) : ""
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, value => value.toString(16).padStart(2, "0")).join("")
}

export function artworkBytes(value: string): Uint8Array {
  if (typeof value !== "string" || value.length !== (tileBytes + paletteBytes) * 2 || /[^0-9a-f]/.test(value)) {
    throw new Error("道具图标或调色板格式错误。")
  }
  return Uint8Array.from(value.match(/../g)!, pair => Number.parseInt(pair, 16))
}

export function packArtwork(indices: Uint8Array, palette: Uint8Array): string {
  if (indices.length !== itemIconSize ** 2 || indices.some(index => index > 15) || palette.length !== paletteBytes) {
    throw new Error("图标应为 24×24 像素，颜色索引必须在 0–15 之间。")
  }
  const tiles = new Uint8Array(tileBytes)
  for (let index = 0; index < indices.length; index += 2) {
    tiles[tileOffset(Math.floor(index / itemIconSize), index % itemIconSize)] = indices[index]! | indices[index + 1]! << 4
  }
  return hex(tiles) + hex(palette)
}

function tileOffset(row: number, column: number): number {
  const tile = Math.floor(row / tileSize) * (itemIconSize / tileSize) + Math.floor(column / tileSize)
  return (tile * tileSize * tileSize + (row % tileSize) * tileSize + column % tileSize) >> 1
}

export function unpackArtwork(artwork: string) {
  const tiles = artworkBytes(artwork)
  const indices = new Uint8Array(itemIconSize ** 2)
  for (let row = 0; row < itemIconSize; row += 1) {
    for (let column = 0; column < itemIconSize; column += 1) {
      const packed = tiles[tileOffset(row, column)]!
      indices[row * itemIconSize + column] = column % 2 === 0 ? packed & 15 : packed >> 4
    }
  }
  const view = new DataView(tiles.buffer, tiles.byteOffset + tileBytes, paletteBytes)
  const palette = Array.from({ length: 16 }, (_, index) => {
    const color = view.getUint16(index * 2, true)
    return [expandChannel(color), expandChannel(color >> 5), expandChannel(color >> 10), index === 0 ? 0 : 255]
  })
  return { indices, palette }
}

export function renderArtwork(artwork: string): Uint8ClampedArray<ArrayBuffer> | null {
  if (!artwork) return null
  const { indices, palette } = unpackArtwork(artwork)
  const pixels = new Uint8ClampedArray(itemIconSize * itemIconSize * 4)
  for (const [position, index] of indices.entries()) {
    if (index) pixels.set(palette[index]!, position * 4)
  }
  return pixels
}

function literalBlock(bytes: Uint8Array): Uint8Array {
  const block = new Uint8Array(4 + bytes.length / 8 * 9)
  new DataView(block.buffer).setUint32(0, bytes.length << 8 | 0x10, true)
  for (let start = 0; start < bytes.length; start += 8) {
    block.set(bytes.subarray(start, start + 8), 5 + start / 8 * 9)
  }
  return block
}

export function writeItemArtwork(view: DataView, entry: number, value: string, space: FreeSpace): void {
  const bytes = artworkBytes(value)
  for (const [index, data] of [bytes.subarray(0, tileBytes), bytes.subarray(tileBytes)].entries()) {
    const offset = entry + index * 4
    const original = readCompressedBlock(view, view.getUint32(offset, true), data.length)
    if (original && data.every((byte, position) => byte === original[position])) continue
    view.setUint32(offset, space.write(literalBlock(data)), true)
  }
}

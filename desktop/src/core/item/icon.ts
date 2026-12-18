import type { FreeSpace } from "../rom/free-space.js"
import { fromHex, hex, literalBlock, packTiles, paletteBytes, readCompressedBlock, renderTiles, unpackTiles } from "../rom/graphics.js"

export const itemIconSize = 24
const tileBytes = itemIconSize * itemIconSize / 2

export function readItemArtwork(rom: DataView, entry: number): string {
  const tiles = readCompressedBlock(rom, rom.getUint32(entry, true), tileBytes)
  const palette = readCompressedBlock(rom, rom.getUint32(entry + 4, true), paletteBytes)
  return tiles && palette ? hex(tiles) + hex(palette) : ""
}

export function artworkBytes(value: string): Uint8Array {
  if (typeof value !== "string" || value.length !== (tileBytes + paletteBytes) * 2 || /[^0-9a-f]/.test(value)) {
    throw new Error("道具图标或调色板格式错误。")
  }
  return fromHex(value)
}

export function packArtwork(indices: Uint8Array, palette: Uint8Array): string {
  if (indices.length !== itemIconSize ** 2 || indices.some(index => index > 15) || palette.length !== paletteBytes) {
    throw new Error("图标应为 24×24 像素，颜色索引必须在 0–15 之间。")
  }
  return hex(packTiles(indices, itemIconSize)) + hex(palette)
}

export function unpackArtwork(artwork: string) {
  const tiles = artworkBytes(artwork)
  return unpackTiles(tiles, tiles.subarray(tileBytes), itemIconSize)
}

export function renderArtwork(artwork: string): Uint8ClampedArray<ArrayBuffer> | null {
  return artwork ? renderTiles(unpackArtwork(artwork)) : null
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

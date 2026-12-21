import { pointer } from "../map/map-pointer.js"
import { mapProfile } from "../profiles/run-bun-map.js"
import { paletteBytes, readCompressedBlock, unpackPalette } from "../rom/graphics.js"

export const tileBytes = 32
const blockBytes = 16

export interface Tileset {
  offset: number
  tilesOffset: number
  palettesOffset: number
  blocksOffset: number
  compressed: boolean
  tiles: Uint8Array
  palettes: number[][]
  blocks: Uint16Array
  behaviors: Uint8Array
  encounterFlags: Uint8Array
}

export function createTilesetReader(view: DataView) {
  const cache = new Map<number, Tileset>()
  const { tilesetSize, tilesPerSet, blocksPerSet, fieldPalettes } = mapProfile
  const bytes = (offset: number, size: number) => new Uint8Array(view.buffer, view.byteOffset + offset, size)
  return (address: number, secondary: boolean): Tileset => {
    const offset = pointer(view, address, tilesetSize)
    if (view.getUint8(offset + 1) !== Number(secondary) || view.getUint8(offset) > 1) {
      throw new RangeError(`图块集标记无效，地址 0x${offset.toString(16)}。`)
    }
    const existing = cache.get(offset)
    if (existing) return existing
    const compressed = view.getUint8(offset) === 1
    const capacity = tilesPerSet * tileBytes
    const tilesOffset = pointer(view, offset + 4, compressed ? 4 : capacity)
    const tiles = compressed
      ? readCompressedBlock(view, view.getUint32(offset + 4, true), tileBytes, capacity)
      : bytes(tilesOffset, capacity).slice()
    if (!tiles) throw new RangeError(`图块解压失败，地址 0x${tilesOffset.toString(16)}。`)
    const palettesOffset = pointer(view, offset + 8, fieldPalettes * paletteBytes, 2)
    const palettes = unpackPalette(bytes(palettesOffset, fieldPalettes * paletteBytes))
    const blocksOffset = pointer(view, offset + 12, blockBytes, 2)
    const attributesOffset = pointer(view, offset + 16, 2, 2)
    const count = (attributesOffset - blocksOffset) / blockBytes
    if (!Number.isInteger(count) || count < 1 || count > blocksPerSet || attributesOffset + count * 2 > view.byteLength) {
      throw new RangeError(`组合图块表范围异常，地址 0x${blocksOffset.toString(16)}。`)
    }
    const blocks = new Uint16Array(count * 8)
    for (let index = 0; index < blocks.length; index++) blocks[index] = view.getUint16(blocksOffset + index * 2, true)
    const behaviors = Uint8Array.from({ length: count }, (_, index) => view.getUint8(attributesOffset + index * 2))
    const encounterFlags = behaviors.map(behavior => view.getUint8(mapProfile.behaviorFlags + behavior) & 3)
    const asset = { offset, tilesOffset, palettesOffset, blocksOffset, compressed, tiles, palettes, blocks, behaviors, encounterFlags }
    cache.set(offset, asset)
    return asset
  }
}

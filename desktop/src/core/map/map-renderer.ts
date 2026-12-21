import { mapProfile } from "../profiles/run-bun-map.js"
import { tileBytes } from "../tileset/tileset.js"
import type { MapEntry } from "./map-repository.js"

export const cellSize = 16
export type MapLayer = "both" | "lower" | "upper"
type MapSurface = Pick<MapEntry, "primary" | "secondary" | "cells" | "width" | "height">

export function mapPalette(entry: MapSurface, id: number) {
  if (id < 0 || id >= mapProfile.fieldPalettes) return []
  const source = id < mapProfile.primaryPalettes ? entry.primary : entry.secondary
  return source.palettes.slice(id * 16, (id + 1) * 16)
}

export function mapCell(entry: MapSurface, index: number) {
  const value = entry.cells[index]
  if (value === undefined) throw new RangeError("地图坐标超出范围。")
  const block = value & 0x3ff
  const source = block < mapProfile.blocksPerSet ? entry.primary : entry.secondary
  const start = block % mapProfile.blocksPerSet * 8
  if (start + 8 > source.blocks.length) throw new RangeError(`组合图块 ${block} 超出范围。`)
  const parts = Array.from(source.blocks.subarray(start, start + 8), info => {
    const tile = info & 0x3ff
    const palette = info >>> 12
    const asset = tile < mapProfile.tilesPerSet ? entry.primary : entry.secondary
    const offset = tile % mapProfile.tilesPerSet * tileBytes
    return {
      tile, palette, flipX: Boolean(info & 0x400), flipY: Boolean(info & 0x800),
      available: offset + tileBytes <= asset.tiles.length && palette < mapProfile.fieldPalettes,
    }
  })
  return { block, parts, behavior: source.behaviors[block % mapProfile.blocksPerSet], collision: value >> 10 & 3, elevation: value >>> 12 }
}

export function renderMap(entry: MapSurface, layer: MapLayer = "both") {
  const width = entry.width * cellSize
  const height = entry.height * cellSize
  const pixels = new Uint8ClampedArray(width * height * 4)
  const palettes = Array.from({ length: mapProfile.fieldPalettes }, (_, id) => mapPalette(entry, id))
  const cache = new Map<number, Uint8ClampedArray>()
  const missing = new Set<number>()
  for (const [index, value] of entry.cells.entries()) {
    const block = value & 0x3ff
    let image = cache.get(block)
    if (!image) {
      image = new Uint8ClampedArray(cellSize * cellSize * 4)
      const { parts } = mapCell(entry, index)
      for (const [part, descriptor] of parts.entries()) {
        const upper = part >= 4
        if (layer === "lower" && upper || layer === "upper" && !upper) continue
        const { tile, palette, flipX, flipY, available } = descriptor
        if (!available) {
          missing.add(tile)
          continue
        }
        const asset = tile < mapProfile.tilesPerSet ? entry.primary : entry.secondary
        const start = tile % mapProfile.tilesPerSet * tileBytes
        const left = (part & 1) * 8
        const top = (part & 2) * 4
        for (let row = 0; row < 8; row++) {
          const source = start + (flipY ? 7 - row : row) * 4
          for (let column = 0; column < 8; column++) {
            const position = flipX ? 7 - column : column
            const packed = asset.tiles[source + (position >> 1)]!
            const color = position & 1 ? packed >> 4 : packed & 15
            if (upper && !color) continue
            const target = ((top + row) * cellSize + left + column) * 4
            image.set(palettes[palette]![color]!, target)
            image[target + 3] = 255
          }
        }
      }
      cache.set(block, image)
    }
    const origin = (Math.floor(index / entry.width) * width + index % entry.width) * cellSize * 4
    for (let row = 0; row < cellSize; row++) {
      const start = row * cellSize * 4
      pixels.set(image.subarray(start, start + cellSize * 4), origin + row * width * 4)
    }
  }
  return { width, height, pixels, missing: Array.from(missing) }
}

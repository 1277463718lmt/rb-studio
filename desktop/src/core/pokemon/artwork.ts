import { profile } from "../profiles/run-bun.js"
import { romPointerBase, type FreeSpace } from "../rom/free-space.js"
import { fromHex, hex, literalBlock, paletteBytes, readCompressedBlock, renderTiles, unpackTiles } from "../rom/graphics.js"

export const spriteSize = 64
export const pokemonIconSize = 32
const frameBytes = spriteSize ** 2 / 2
const iconBytes = pokemonIconSize ** 2

export const artworkLabels = {
  frontSprite: "正面图", backSprite: "背面图", partyIcon: "队伍图标", normalPalette: "普通色板", shinyPalette: "闪光色板",
}
export type ArtworkField = keyof typeof artworkLabels
export type PokemonArtwork = Record<ArtworkField, string>
export const artworkFields = Object.keys(artworkLabels) as ArtworkField[]
export function selectArtwork(details: PokemonArtwork): PokemonArtwork {
  return Object.fromEntries(artworkFields.map(field => [field, details[field]])) as PokemonArtwork
}
const tables = {
  frontSprite: profile.frontSprites, backSprite: profile.backSprites, partyIcon: profile.pokemonIcons,
  normalPalette: profile.frontPalettes, shinyPalette: profile.shinyPalettes,
}

export function isArtworkField(field: string): field is ArtworkField {
  return Object.hasOwn(artworkLabels, field)
}

export function artworkOffset(id: number, field: ArtworkField): number {
  return tables[field] + id * (field === "partyIcon" ? 4 : 8)
}

function blockSize(field: ArtworkField): number {
  if (field === "partyIcon") return iconBytes
  return field === "frontSprite" || field === "backSprite" ? frameBytes : paletteBytes
}

function readRaw(view: DataView, pointer: number, length: number): Uint8Array | null {
  const offset = pointer - romPointerBase
  if (offset < 0 || offset % 4 || offset + length > view.byteLength) return null
  return new Uint8Array(view.buffer, view.byteOffset + offset, length)
}

export function readIconPalette(view: DataView, id: number): string {
  const index = view.getUint8(profile.iconPaletteIndices + id)
  if (index >= profile.iconPaletteCount) return ""
  const colors = readRaw(view, view.getUint32(profile.iconPalettes + index * 8, true), paletteBytes)
  return colors ? hex(colors) : ""
}

export function readArtworkBlock(view: DataView, offset: number, field: ArtworkField): string {
  const pointer = view.getUint32(offset, true)
  const size = blockSize(field)
  if (pointer % 4) return ""
  const bytes = field === "partyIcon" ? readRaw(view, pointer, size) : readCompressedBlock(view, pointer, size, size * 4)
  return bytes ? hex(bytes) : ""
}

export function validateArtworkBlock(field: ArtworkField, value: unknown, original: string): asserts value is string {
  const size = blockSize(field) * 2
  if (typeof value !== "string" || value.length !== original.length ||
    !(field === "partyIcon" ? [1] : [1, 2, 4]).includes(value.length / size) || /[^0-9a-f]/.test(value)) {
    throw new Error(`${artworkLabels[field]}格式或帧数与底版不符。`)
  }
  if (size === paletteBytes * 2 && fromHex(value).some((byte, index) => index % 2 && byte > 127)) {
    throw new Error("调色板必须使用 BGR555 颜色。")
  }
}

export function writeArtworkBlock(view: DataView, space: FreeSpace, offset: number, field: ArtworkField, value: string): void {
  const bytes = fromHex(value)
  const pointer = space.write(field === "partyIcon" ? bytes : literalBlock(bytes))
  view.setUint32(offset, pointer, true)
}

export function renderFrame(tiles: string, colors: string, frame = 0, size = spriteSize) {
  const start = frame * size ** 2
  if (frame < 0 || tiles.length < start + size ** 2 || colors.length < paletteBytes * 2) return null
  const colorStart = colors.length > paletteBytes * 2 ? frame * paletteBytes * 2 : 0
  if (colorStart + paletteBytes * 2 > colors.length) return null
  return renderTiles(unpackTiles(fromHex(tiles.slice(start, start + size ** 2)), fromHex(colors.slice(colorStart, colorStart + paletteBytes * 2)), size))
}

export function artworkFrames(artwork: PokemonArtwork, iconPalette: string, shiny: boolean) {
  const colors = shiny ? artwork.shinyPalette : artwork.normalPalette
  return (["frontSprite", "backSprite", "partyIcon"] as const).map(field => {
    const icon = field === "partyIcon"
    const size = icon ? pokemonIconSize : spriteSize
    const count = artwork[field].length / size ** 2
    const frames = Array.from({ length: count }, (_, index) => renderFrame(artwork[field], icon ? iconPalette : colors, index, size))
    return { field, size, label: artworkLabels[field], frames }
  })
}

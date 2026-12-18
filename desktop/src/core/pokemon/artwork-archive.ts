import { zipSync } from "fflate"
import { encodeIndices, parsePalette, readArchive, readIndices, writePalette } from "../rom/artwork-archive.js"
import { fromHex, hex, packTiles, paletteBytes, unpackPalette, unpackTiles } from "../rom/graphics.js"
import { artworkFields, artworkLabels, pokemonIconSize, spriteSize, validateArtworkBlock, type PokemonArtwork } from "./artwork.js"

function readTiles(bytes: Uint8Array, width: number, expected: string): string {
  const height = expected.length / width
  const indices = readIndices(bytes, width, height === width ? [width] : [width, height])
  return hex(packTiles(indices, width)).repeat(expected.length / indices.length)
}

function readColors(bytes: Uint8Array, expected: string): string {
  const colors = parsePalette(bytes, true)
  return hex(colors).repeat(colors.length === paletteBytes ? expected.length / (paletteBytes * 2) : 1)
}

export function importPokemonArchive(bytes: Uint8Array, original: PokemonArtwork): PokemonArtwork {
  const files = readArchive(bytes, ["front.png", "back.png", "icon.png", "normal.pal", "shiny.pal"])
  const artwork = {
    frontSprite: readTiles(files["front.png"], spriteSize, original.frontSprite),
    backSprite: readTiles(files["back.png"], spriteSize, original.backSprite),
    partyIcon: readTiles(files["icon.png"], pokemonIconSize, original.partyIcon),
    normalPalette: readColors(files["normal.pal"], original.normalPalette),
    shinyPalette: readColors(files["shiny.pal"], original.shinyPalette),
  }
  for (const field of artworkFields) {
    validateArtworkBlock(field, artwork[field], original[field])
  }
  return artwork
}

export function exportPokemonArchive(input: unknown, original: PokemonArtwork, iconPalette: string): Uint8Array {
  if (!input || typeof input !== "object" || Object.keys(input).length !== artworkFields.length || !iconPalette) {
    throw new Error("宝可梦图片或图标色板不完整。")
  }
  const artwork = input as PokemonArtwork
  for (const field of artworkFields) {
    if (!Object.hasOwn(artwork, field)) throw new Error(`缺少${artworkLabels[field]}。`)
    validateArtworkBlock(field, artwork[field], original[field])
  }
  const normal = fromHex(artwork.normalPalette)
  function png(tiles: string, width = spriteSize, palette = normal) {
    return encodeIndices(width, unpackTiles(fromHex(tiles), palette, width, tiles.length / width))
  }
  return zipSync({
    "front.png": png(artwork.frontSprite), "back.png": png(artwork.backSprite),
    "icon.png": png(artwork.partyIcon, pokemonIconSize, fromHex(iconPalette)),
    "normal.pal": writePalette(unpackPalette(normal)), "shiny.pal": writePalette(unpackPalette(fromHex(artwork.shinyPalette))),
  })
}

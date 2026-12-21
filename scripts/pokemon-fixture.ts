import { profile } from "#core/profiles/run-bun.js"
import { levelUpPointers } from "#core/profiles/run-bun-world.js"
import { romPointerBase } from "#core/rom/free-space.js"
import { literalBlock } from "#core/rom/graphics.js"
import { encodeGameText } from "#core/text/game-text.js"

export function setTestPokemon(base: Uint8Array): void {
  const view = new DataView(base.buffer)
  base.fill(0, profile.evolutionStart, profile.evolutionStart + profile.evolutionSlots * profile.evolutionStride * profile.speciesCount)
  base.set([1, 0, 1, 0, 2, 0, 3, 0, 255, 255, 0, 0], 0x900)
  base.set([15, 0, 255, 255], 0x920)
  base.set(encodeGameText("A seed.\nIt grows."), 0x70000)
  base.set(encodeGameText("An electric mouse."), 0x70020)
  for (let index = 0; index < profile.speciesCount; index++) {
    const id = index + 1
    const name = id === 1 ? "Bulbasaur" : id === 25 || id === 1020 ? "Pikachu" : `Test${id}`
    base.set(encodeGameText(name), profile.speciesNameStart + id * profile.speciesNameStride)
    const dex = id === 1020 ? 25 : index % profile.dexCount + 1
    view.setUint16(profile.dexMapping + index * 2, dex, true)
    view.setUint16(profile.hoennMapping + index * 2, 0, true)
    const dexStart = profile.dexStart + dex * profile.dexStride
    base.set(encodeGameText(dex === 25 ? "Mouse" : "Seed"), dexStart)
    view.setUint16(dexStart + 14, dex === 25 ? 4 : 7, true)
    view.setUint16(dexStart + 16, dex === 25 ? 60 : 69, true)
    view.setUint32(dexStart + 0x14, romPointerBase + (dex === 25 ? 0x70020 : 0x70000), true)
    const start = profile.speciesStart + index * profile.speciesStride
    base.fill(0, start + 6, start + 30)
    base[start + 8] = 45
    view.setUint16(start + 10, 64, true)
    base.set([31, 20, 70, 3, 1, 7], start + 18)
    base[start + profile.speciesFlagsOffset] = id === 2 ? 0xa7 : 0xa3
    view.setUint32(levelUpPointers + index * 4, romPointerBase + 0x900, true)
    view.setUint32(profile.teachPointers + index * 4, romPointerBase + 0x920, true)
  }
}

export function setTestPokemonArtwork(base: Uint8Array): void {
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
  const front = new Uint8Array(4096).fill(0x11)
  front.fill(0x22, 2048)
  base.set(literalBlock(front), 0x1000)
  base.set(literalBlock(front.subarray(0, 2048)), 0x3000)
  const palette = new Uint8Array(32)
  palette.set([31, 0, 224, 3], 2)
  base.set(literalBlock(palette), 0x4000)
  palette.set([0, 124], 2)
  base.set(literalBlock(palette), 0x4100)
  base.fill(0x11, 0x4200, 0x4400)
  base.fill(0x22, 0x4400, 0x4600)
  palette.set([255, 127], 2)
  base.set(palette, 0x4600)
  view.setUint32(profile.iconPalettes + 8, romPointerBase + 0x4600, true)
  for (const id of [1, 2]) {
    view.setUint32(profile.frontSprites + id * 8, romPointerBase + 0x1000, true)
    view.setUint32(profile.backSprites + id * 8, romPointerBase + 0x3000, true)
    view.setUint32(profile.frontPalettes + id * 8, romPointerBase + 0x4000, true)
    view.setUint32(profile.shinyPalettes + id * 8, romPointerBase + 0x4100, true)
    view.setUint32(profile.pokemonIcons + id * 4, romPointerBase + 0x4200, true)
    base[profile.iconPaletteIndices + id] = 1
  }
}

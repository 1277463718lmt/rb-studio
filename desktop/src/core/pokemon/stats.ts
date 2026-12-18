import { profile } from "../profiles/run-bun.js"
import { pokemonIconSize, readIconPalette, renderFrame } from "./artwork.js"
import { readDetails, type SpeciesDetails } from "./details.js"

export interface PokemonStats {
  hp: number
  attack: number
  defense: number
  spAttack: number
  spDefense: number
  speed: number
}

export type PokemonStatKey = keyof PokemonStats

export interface Species {
  id: number
  name: string
  dex: number
  details: SpeciesDetails
  iconPalette: string
  iconPreview: Uint8ClampedArray<ArrayBuffer> | null
  original: PokemonStats
}

// ROM 记录的字节顺序与工作区展示顺序不同；offset 必须按底版布局映射。
export const stats = [
  { key: "hp", label: "HP", offset: 0 },
  { key: "attack", label: "攻击", offset: 1 },
  { key: "defense", label: "防御", offset: 2 },
  { key: "spAttack", label: "特攻", offset: 4 },
  { key: "spDefense", label: "特防", offset: 5 },
  { key: "speed", label: "速度", offset: 3 },
] as const satisfies ReadonlyArray<{ key: PokemonStatKey; label: string; offset: number }>

/**
 * 将图鉴编号和种族值字段映射为 ROM 文件内的字节偏移。
 *
 * @param id 从 1 开始的物种编号。
 * @param field 六项种族值之一。
 * @returns 从 ROM 文件第一个字节计算的绝对字节偏移。
 * @throws {RangeError} 物种编号不在当前底版范围内或字段无效时抛出。
 */
export function statOffset(id: number, field: PokemonStatKey): number {
  const stat = stats.find(item => item.key === field)
  if (!stat || !Number.isInteger(id) || id < 1 || id > profile.speciesCount) {
    throw new RangeError("工程包含无效的宝可梦编号或种族值字段。")
  }
  return profile.speciesStart + (id - 1) * profile.speciesStride + stat.offset
}

export function readSpecies(bytes: Uint8Array): Species[] {
  if (bytes.length !== profile.size) throw new RangeError("底版长度异常。")
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Array.from({ length: profile.speciesCount }, (_, index): Species => {
    const id = index + 1
    const dex = view.getUint16(profile.dexMapping + index * 2, true)
    const details = readDetails(view, id, dex)
    const original: PokemonStats = { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 }
    for (const { key } of stats) {
      const value = bytes[statOffset(id, key)]
      if (value === undefined) throw new RangeError("种族值地址超出底版范围。")
      original[key] = value
    }
    const iconPalette = readIconPalette(view, id)
    const iconPreview = renderFrame(details.partyIcon, iconPalette, 0, pokemonIconSize)
    return { id, name: details.speciesName, dex, details, iconPalette, iconPreview, original }
  })
}

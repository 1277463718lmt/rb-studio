import { profile } from "../profiles/run-bun.js"
import { integer, checkKeys } from "../rom/fields.js"
import { romPointerBase, type FreeSpace } from "../rom/free-space.js"
import { paletteBytes, readCompressedBlock, renderTiles, unpackTiles } from "../rom/graphics.js"
import { decodeGameText, encodeGameText } from "../text/game-text.js"
import { sameValue } from "./records.js"

export interface Member {
  source: number
  species: number
  level: number
  item: number
  ability: number
  nature: number
  moves: number[]
  ivs: number[]
}

export interface Trainer {
  name: string
  category: number
  portrait: number
  ai: number
  double: boolean
  party: Member[]
}

export type TrainerChange = { id: number; field: "trainer"; value: Trainer }

export const trainerPortraitSize = 64
export const trainerAutomaticAbility = 0
export const trainerFirstAbility = 3

export function readTrainerPortraits(view: DataView) {
  const tileBytes = trainerPortraitSize ** 2 / 2
  return Array.from({ length: profile.trainerPortraitCount }, (_, id) => {
    const offset = id * profile.trainerPortraitStride
    const tiles = readCompressedBlock(view, view.getUint32(profile.trainerPortraits + offset, true), tileBytes)
    const palette = readCompressedBlock(view, view.getUint32(profile.trainerPalettes + offset, true), paletteBytes)
    return tiles && palette ? renderTiles(unpackTiles(tiles, palette, trainerPortraitSize)) : null
  })
}

export function newMember(): Member {
  return { source: -1, species: 1, level: 5, item: 0, ability: trainerFirstAbility, nature: 0, moves: [0, 0, 0, 0], ivs: Array(6).fill(31) }
}

export function compactTrainerMoves(moves: readonly number[]): number[] {
  const assigned = moves.filter(move => move !== 0)
  return Array.from({ length: 4 }, (_, index) => assigned[index] ?? 0)
}

function header(id: number): number {
  integer(id, 1, profile.trainerCount - 1, "训练家编号")
  return profile.trainerStart + id * profile.trainerStride
}

export function readTrainer(view: DataView, id: number, rawIvs = false): Trainer {
  const start = header(id)
  const count = view.getUint8(start + 32)
  const team = view.getUint32(start + 36, true) - romPointerBase
  if (count > 6 || (count && (team < 0 || team % 4 || team + count * profile.memberStride > view.byteLength))) {
    throw new RangeError(`训练家 #${id} 队伍范围异常。`)
  }
  const party = Array.from({ length: count }, (_, source) => {
    const offset = team + source * profile.memberStride
    const uniformIv = view.getUint16(offset, true)
    return {
      source, species: view.getUint16(offset + 26, true), level: view.getUint8(offset + 25), item: view.getUint16(offset + 28, true),
      ability: view.getUint8(offset + 39) & 3, nature: view.getUint8(offset + 40) >> 2,
      moves: Array.from({ length: 4 }, (_, index) => view.getUint16(offset + 30 + index * 2, true)),
      ivs: uniformIv && !rawIvs
        ? Array<number>(6).fill(Math.floor(uniformIv * 31 / 255))
        : Array.from({ length: 6 }, (_, index) => view.getUint8(offset + 13 + index)),
    }
  })
  return {
    name: decodeGameText(new Uint8Array(view.buffer, view.byteOffset + start + 4, 12)),
    category: view.getUint8(start + 1), portrait: view.getUint8(start + 3), ai: view.getUint8(start + 28),
    double: Boolean(view.getUint8(start + 24)), party,
  }
}

export function readTrainers(view: DataView): Trainer[] {
  return Array.from({ length: profile.trainerCount - 1 }, (_, index) => readTrainer(view, index + 1))
}

export function validateTrainer(change: TrainerChange, base: Trainer): void {
  header(change.id)
  const trainer = change.value
  checkKeys(trainer, Object.keys(base))
  if (typeof trainer.name !== "string" || (trainer.name !== base.name && (!trainer.name.trim() || trainer.name.includes("\n") ||
    encodeGameText(trainer.name).length > 12))) throw new Error("训练家名称需要 1–11 个游戏编码字节。")
  integer(trainer.category, 0, 65, "训练家分类")
  integer(trainer.portrait, 0, profile.trainerPortraitCount - 1, "训练家立绘")
  integer(trainer.ai, 0, 255, "AI")
  if (typeof trainer.double !== "boolean" || !Array.isArray(trainer.party)) throw new Error("训练家队伍格式异常。")
  integer(trainer.party.length, 1, 6, "队伍数量")
  const sources = new Set<number>()
  for (const member of trainer.party) {
    checkKeys(member, Object.keys(newMember()))
    integer(member.source, -1, base.party.length - 1, "原队员序号")
    if (member.source >= 0 && sources.has(member.source)) throw new Error("队伍中的原队员重复。")
    sources.add(member.source)
    integer(member.species, 1, profile.speciesCount, "宝可梦编号")
    integer(member.level, 1, 100, "等级")
    integer(member.item, 0, profile.itemCount - 1, "携带道具")
    integer(member.ability, 0, 3, "特性槽位")
    integer(member.nature, 0, 24, "性格")
    if (!Array.isArray(member.moves) || member.moves.length !== 4 || !Array.isArray(member.ivs) || member.ivs.length !== 6) throw new Error("技能或个体值数量异常。")
    for (const move of member.moves) integer(move, 0, profile.moveCount, "技能编号")
    for (const iv of member.ivs) integer(iv, 0, 31, "个体值")
  }
}

export function writeTrainer(view: DataView, space: FreeSpace, { id, value }: TrainerChange): void {
  const start = header(id)
  const original = readTrainer(view, id)
  if (value.name !== original.name) {
    const name = new Uint8Array(view.buffer, view.byteOffset + start + 4, 12)
    name.fill(255)
    name.set(encodeGameText(value.name))
  }
  view.setUint8(start + 1, value.category)
  view.setUint8(start + 3, value.portrait)
  if (original.double !== value.double) view.setUint8(start + 24, Number(value.double))
  view.setUint8(start + 28, value.ai)
  if (sameValue(original.party, value.party)) return
  const origin = view.getUint32(start + 36, true) - romPointerBase
  const bytes = new Uint8Array(value.party.length * profile.memberStride)
  const output = new DataView(bytes.buffer)
  for (const [index, member] of value.party.entries()) {
    const offset = index * profile.memberStride
    if (member.source >= 0) bytes.set(new Uint8Array(view.buffer, view.byteOffset + origin + member.source * profile.memberStride, profile.memberStride), offset)
    if (!sameValue(original.party[member.source]?.ivs, member.ivs)) {
      output.setUint16(offset, 0, true)
      bytes.set(member.ivs, offset + 13)
    }
    bytes[offset + 25] = member.level
    output.setUint16(offset + 26, member.species, true)
    output.setUint16(offset + 28, member.item, true)
    member.moves.forEach((move, slot) => output.setUint16(offset + 30 + slot * 2, move, true))
    bytes[offset + 39] = (bytes[offset + 39]! & 0xfc) | member.ability
    bytes[offset + 40] = member.nature << 2 | (bytes[offset + 40]! & 3)
  }
  view.setUint8(start + 32, value.party.length)
  view.setUint32(start + 36, space.write(bytes), true)
}

export function natureStatOffsets(nature: number) {
  return { boosted: Math.floor(nature / 5) + 1, reduced: nature % 5 + 1 }
}

export function finalStat(member: Member, offset: number, base: number): number {
  const stat = Math.floor((2 * base + member.ivs[offset]!) * member.level / 100)
  if (!offset) return base === 1 ? 1 : stat + member.level + 10
  const { boosted, reduced } = natureStatOffsets(member.nature)
  const boost = Number(boosted === offset) - Number(reduced === offset)
  return Math.floor((stat + 5) * (10 + boost) / 10)
}

export function hiddenPower(member: Member): string {
  const bits = member.ivs.reduce((mask, iv, index) => mask | (iv & 1) << index, 0)
  return ["格斗", "飞行", "毒", "地面", "岩石", "虫", "幽灵", "钢", "火", "水", "草", "电", "超能力", "冰", "龙", "恶"][Math.floor(bits * 15 / 63)]!
}

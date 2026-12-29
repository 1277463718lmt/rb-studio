import { mapProfile } from "#core/profiles/run-bun-map.js"
import { profile } from "#core/profiles/run-bun.js"
import { romPointerBase } from "#core/rom/free-space.js"
import { literalBlock } from "#core/rom/graphics.js"
import { encodeGameText } from "#core/text/game-text.js"
import { wildPointers } from "#core/wild/encounters.js"

export function setTestTrainer(base: Uint8Array): void {
  const view = new DataView(base.buffer)
  const start = profile.trainerStart + profile.trainerStride
  base.fill(0, start, start + profile.trainerStride)
  base.set(encodeGameText("Alice"), start + 4)
  base[start + 32] = 1
  view.setUint32(start + 36, romPointerBase + 0x30000, true)
  base.fill(0, 0x30000, 0x30000 + profile.memberStride)
  base[0x30000] = 88
  base.set([25, 1, 0], 0x30000 + 25)
  base[0x30000 + 40] = 3
  const palette = new Uint8Array(32)
  palette.set([31, 0, 224, 3], 2)
  base.set(literalBlock(palette), 0x34000)
  for (const id of [0, 1]) {
    const offset = id * profile.trainerPortraitStride
    const tiles = 0x32000 + id * 0x1000
    base.set(literalBlock(new Uint8Array(2048).fill(id ? 0x22 : 0x11)), tiles)
    view.setUint32(profile.trainerPortraits + offset, romPointerBase + tiles, true)
    view.setUint32(profile.trainerPalettes + offset, romPointerBase + 0x34000, true)
  }
}

export function createEditorFixture(): Uint8Array {
  const base = new Uint8Array(profile.size)
  base.set(createMapFixture())
  base.fill(255, profile.freeStart, profile.freeEnd)
  setTestTrainer(base)
  const view = new DataView(base.buffer)
  view.setUint32(0x320 + 16, romPointerBase + 0x820 + 16 * 16, true)
  for (const address of mapProfile.menuReferences) view.setUint32(address, romPointerBase + mapProfile.menuTable, true)
  view.setUint32(0x1004, romPointerBase + 0x220, true)
  base[0x220] = 1
  view.setUint32(0x224, romPointerBase + 0x240, true)
  base.set([1, 11, 77], 0x240)
  view.setUint32(0x250, romPointerBase + 0x31000, true)
  base.set([92, 3, 1, 0, 1, 0, 0, 17, 3, 8, 2], 0x31000)
  base.set(encodeGameText("Well done!"), 0x31100)
  return base
}

export function setTestWild(base: Uint8Array): void {
  const { groupsStart, groupCount } = mapProfile
  const start = groupsStart - (groupCount + 9) * 4
  base.set(createMapFixture().subarray(start, groupsStart + groupCount * 4), start)
  const view = new DataView(base.buffer)
  const offset = 0x62863c
  for (const address of wildPointers) view.setUint32(address, romPointerBase + offset, true)
  base.fill(0, offset, offset + 96)
  base.set([24, 7], offset)
  base.set([255, 255], offset + 20)
  view.setUint32(offset + 4, romPointerBase + offset + 40, true)
  base[offset + 40] = 20
  view.setUint32(offset + 44, romPointerBase + offset + 48, true)
  for (let index = 0; index < 12; index++) base.set([5, 8, index + 1, 0], offset + 48 + index * 4)
}

export function createMapFixture(): Uint8Array {
  const { groupsStart, groupCount, regionStart, regionStride } = mapProfile
  const bytes = new Uint8Array(regionStart + 0x1000)
  const view = new DataView(bytes.buffer)
  const point = (address: number, offset: number) => view.setUint32(address, romPointerBase + offset, true)
  let cursor = groupsStart - (groupCount + 9) * 4
  for (let group = 0; group < groupCount; group++) {
    point(groupsStart + group * 4, cursor)
    const count = group === 24 ? 10 : 1
    for (let number = 0; number < count; number++) {
      const header = 0x1000 + group * 0x200 + number * 0x20
      point(cursor, header)
      cursor += 4
      point(header, 0x100)
      point(header + 4, 0x200)
      bytes[header + 0x14] = group === 24 && number >= 7 ? 55 : group === 0 ? 7 : 87
    }
  }
  view.setUint32(0x100, 30, true)
  view.setUint32(0x104, 20, true)
  point(0x10c, 0x8000)
  point(0x110, 0x300)
  point(0x114, 0x320)
  for (const [offset, tiles, colors, blocks] of [[0x300, 0x10000, 0x400, 0x800], [0x320, 0x14000, 0x600, 0x820]] as const) {
    point(offset + 4, tiles)
    point(offset + 8, colors)
    point(offset + 12, blocks)
    point(offset + 16, blocks + 16)
  }
  bytes.set([1, 1], 0x320)
  bytes[0x10000] = 0x21
  view.setUint16(0x402, 0x001f, true)
  view.setUint16(0x404, 0x03e0, true)
  view.setUint16(0x600 + 6 * 32 + 2, 0x7c00, true)
  const tile = new Uint8Array(32)
  tile[0] = 0x10
  bytes.set(literalBlock(tile), 0x14000)
  view.setUint16(0x802, 0x400, true)
  view.setUint16(0x804, 0x800, true)
  view.setUint16(0x806, 0xc00, true)
  for (let offset = 0x808; offset < 0x810; offset += 2) view.setUint16(offset, 1, true)
  view.setUint16(0x828, 0x6200, true)
  view.setUint16(0x8002, 0x7a00, true)
  for (const [id, name] of [[7, "Petalburg City"], [55, "Granite Cave"], [87, ""]] as const) {
    const offset = regionStart + id * regionStride
    bytes.set([1, 9, 1, 1], offset)
    point(offset + 4, 0x9000 + id * 32)
    bytes.set(encodeGameText(name), 0x9000 + id * 32)
  }
  return bytes
}

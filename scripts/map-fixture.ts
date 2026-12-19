import { mapProfile } from "#core/profiles/run-bun-map.js"
import { romPointerBase } from "#core/rom/free-space.js"
import { literalBlock } from "#core/rom/graphics.js"
import { encodeGameText } from "#core/text/game-text.js"
import { wildPointers } from "#core/wild/encounters.js"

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

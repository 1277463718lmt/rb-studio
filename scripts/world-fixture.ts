import { profile } from "#core/profiles/run-bun.js"
import { fixedGroups, levelUpPointers, roamingRateOffset, roamingSlots, shops, tradeLocations, tradeTable } from "#core/profiles/run-bun-world.js"
import { romPointerBase } from "#core/rom/free-space.js"

export function setTestWorld(base: Uint8Array): void {
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
  base.fill(0xff, profile.freeStart, profile.freeEnd)
  for (const [, offset] of shops) {
    base[offset] = 0x86
    view.setUint32(offset + 1, romPointerBase + 0x800, true)
  }
  base.set([1, 0, 2, 0, 0, 0], 0x800)
  for (const group of fixedGroups) {
    group.labels.forEach((_, index) => view.setUint16(group.start + index * group.stride, 1, true))
  }
  for (const { offset, half } of roamingSlots) {
    if (half) base[offset] = 1
    else view.setUint16(offset, 3, true)
  }
  base[roamingRateOffset] = 0xf0
  tradeLocations.forEach((_, index) => {
    const start = tradeTable.start + index * tradeTable.stride
    view.setUint16(start + tradeTable.wanted, 1, true)
    view.setUint16(start + tradeTable.offered, 2, true)
  })
  view.setUint32(levelUpPointers + 24 * 4, romPointerBase + 0x900, true)
  base.set([1, 0, 1, 0, 2, 0, 3, 0, 255, 255, 0, 0], 0x900)
}

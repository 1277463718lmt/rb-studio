import { profile } from "../profiles/run-bun.js"

export const berryFields = [
  { key: "minYield", label: "最小产量", maximum: 255, offset: 0x0b },
  { key: "maxYield", label: "最大产量", maximum: 255, offset: 0x0a },
] as const

export type BerryField = typeof berryFields[number]["key"]
export type BerryValues = Record<BerryField, number>

export function isBerryField(field: string): field is BerryField {
  return field === "minYield" || field === "maxYield"
}

export function hasBerryData(id: number): boolean {
  return Number.isInteger(id) && id >= profile.berryFirstItem && id < profile.berryFirstItem + profile.berryCount
}

export function berryOffset(id: number, field: BerryField): number {
  if (!hasBerryData(id)) throw new RangeError("该道具没有对应的树果产量记录。")
  const definition = berryFields.find(entry => entry.key === field)!
  return profile.berryStart + (id - profile.berryFirstItem) * profile.berryStride + definition.offset
}

export function readBerry(view: DataView, id: number): BerryValues {
  return {
    minYield: view.getUint8(berryOffset(id, "minYield")),
    maxYield: view.getUint8(berryOffset(id, "maxYield")),
  }
}

export function validateYield({ minYield, maxYield }: BerryValues): void {
  if (minYield > maxYield) throw new RangeError("树果最小产量不能超过最大产量。")
}

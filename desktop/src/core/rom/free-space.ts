import { profile } from "../profiles/run-bun.js"

export const romPointerBase = 0x08000000
export const romFreeSpaceTotal = profile.freeEnd - profile.freeStart

/** 每次导出共用一个分配器，仅允许写入当前底版预留区内连续的空白字节。 */
export class FreeSpace {
  private cursor: number = profile.freeStart
  private attempted: number = profile.freeStart

  constructor(private readonly output: Uint8Array) {}

  get used(): number {
    return this.cursor - profile.freeStart
  }

  get attemptedUsed(): number {
    return Math.max(this.cursor, this.attempted) - profile.freeStart
  }

  write(bytes: Uint8Array): number {
    const start = Math.ceil(this.cursor / 4) * 4
    const end = start + bytes.length
    this.attempted = Math.max(this.attempted, end)
    if (!bytes.length || end > profile.freeEnd || end > this.output.length ||
      !this.output.subarray(start, end).every(value => value === 0xff)) {
      throw new RangeError("ROM 预留空间不足或已被占用。")
    }
    this.output.set(bytes, start)
    this.cursor = end
    return romPointerBase + start
  }
}

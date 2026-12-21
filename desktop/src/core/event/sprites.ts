import { mapProfile } from "../profiles/run-bun-map.js"
import { romPointerBase } from "../rom/free-space.js"
import { readCompressedBlock, renderTiles, unpackTiles } from "../rom/graphics.js"

export interface ObjectSprite {
  width: number
  height: number
  pixels: Uint8ClampedArray<ArrayBuffer>
}

export function readSprites(view: DataView): (ObjectSprite | null)[] {
  const ref = (offset: number) => view.getUint32(offset, true) - romPointerBase
  const palette = new Map<number, Uint8Array>()
  for (let index = 0; index < 96; index++) {
    const offset = mapProfile.objectPalettes + 8 * index
    const start = ref(offset)
    if (start < 0 || start + 32 > view.byteLength) break
    palette.set(view.getUint16(offset + 4, true), new Uint8Array(view.buffer, view.byteOffset + start, 32))
  }
  return Array.from({ length: 239 }, (_, id) => {
    const info = ref(mapProfile.objectGraphics + id * 4)
    if (info < 0 || info + 36 > view.byteLength) return null
    const width = view.getUint16(info + 8, true)
    const height = view.getUint16(info + 10, true)
    const colors = palette.get(view.getUint16(info + 2, true))
    const frame = ref(info + 28)
    if (!colors || frame < 0 || frame + 8 > view.byteLength || !width || !height || width % 8 || height % 8 || width > 64 || height > 64) return null
    const start = ref(frame)
    const size = width * height / 2
    if (start < 0 || start + size > view.byteLength || view.getUint16(frame + 4, true) !== size) return null
    const tiles = readCompressedBlock(view, start + romPointerBase, size) ?? new Uint8Array(view.buffer, view.byteOffset + start, size)
    return { width, height, pixels: renderTiles(unpackTiles(tiles, colors, width, height)) }
  })
}

import { decode, encode } from "fast-png"
import { strToU8, unzipSync } from "fflate"

export const maxArchiveSize = 256 * 1024

function encodePalette(colors: number[][]): Uint8Array {
  const palette = new Uint8Array(Math.max(16, colors.length) * 2)
  const view = new DataView(palette.buffer)
  for (const [index, color] of colors.entries()) {
    const packed = (color[0]! >> 3) | ((color[1]! >> 3) << 5) | ((color[2]! >> 3) << 10)
    view.setUint16(index * 2, packed, true)
  }
  return palette
}

export function parsePalette(bytes: Uint8Array, pokemon = false): Uint8Array {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  const [format, version, count, ...lines] = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const valid = pokemon ? (lines.length >= 1 && lines.length <= 16) || [32, 64].includes(lines.length) : lines.length === 16
  if (format !== "JASC-PAL" || version !== "0100" || count !== String(lines.length) || !valid) {
    throw new Error("请检查 JASC-PAL 0100 调色板的格式和颜色数量。")
  }
  return encodePalette(lines.map(line => {
    const channels = line.split(/\s+/)
    if (channels.length !== 3 || channels.some(value => !/^\d{1,3}$/.test(value) || Number(value) > 255)) {
      throw new Error("调色板每行应包含三个 0–255 的 RGB 分量。")
    }
    return channels.map(Number)
  }))
}

export function readIndices(png: Uint8Array, width: number, heights = [width]): Uint8Array {
  const header = new DataView(png.buffer, png.byteOffset, png.byteLength)
  if (png.byteLength < 33 || header.getUint32(16) !== width || !heights.includes(header.getUint32(20)) || header.getUint8(25) !== 3) {
    throw new Error(`请选择 ${heights.map(height => `${width}×${height}`).join(" 或 ")} 的索引色 PNG，索引 0 为透明色。`)
  }
  const image = decode(png, { checkCrc: true })
  if (!image.palette || image.channels !== 1 || image.width !== width || !heights.includes(image.height) || image.data.length !== width * image.height * image.depth / 8) {
    throw new Error("无法读取 PNG 的索引色数据。")
  }
  const indices = new Uint8Array(width * image.height)
  for (let position = 0; position < indices.length; position++) {
    const bit = position * image.depth
    const index = (image.data[bit >> 3]! >> (8 - image.depth - bit % 8)) & ((1 << image.depth) - 1)
    if (index >= image.palette.length || index > 15) throw new Error("PNG 像素必须使用调色板中 0–15 的索引。")
    indices[position] = index
  }
  return indices
}

export function readArchive<Name extends string>(bytes: Uint8Array, required: readonly Name[]): Record<Name, Uint8Array> {
  if (bytes.length > maxArchiveSize) throw new Error("图片 ZIP 不能超过 256 KiB。")
  const names = new Set<string>()
  const files = unzipSync(bytes, {
    filter({ name, originalSize }) {
      if (!required.includes(name as Name)) return false
      if (names.has(name)) throw new Error(`压缩包中存在重复的 ${name}。`)
      if (!originalSize || originalSize > 65536) throw new Error(`${name} 不能为空或超过 64 KiB。`)
      names.add(name)
      return true
    },
  })
  for (const name of required) {
    if (!files[name]) throw new Error(`ZIP 根目录缺少 ${name}。`)
  }
  return files as Record<Name, Uint8Array>
}

export function encodeIndices(width: number, { indices, palette }: { indices: Uint8Array; palette: number[][] }): Uint8Array {
  return encode({ width, height: indices.length / width, depth: 8, channels: 1, data: indices, palette })
}

export function writePalette(palette: number[][]): Uint8Array {
  const colors = palette.map(color => color.slice(0, 3).join(" "))
  return strToU8(["JASC-PAL", "0100", String(colors.length), ...colors, ""].join("\r\n"))
}

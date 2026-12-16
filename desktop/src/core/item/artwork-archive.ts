import { decode, encode } from "fast-png"
import { strToU8, unzipSync, zipSync } from "fflate"
import { itemIconSize, packArtwork, unpackArtwork } from "./icon.js"

export const maxArchiveSize = 256 * 1024

function encodePalette(colors: number[][]): Uint8Array {
  const palette = new Uint8Array(32)
  const view = new DataView(palette.buffer)
  for (const [index, color] of colors.slice(0, 16).entries()) {
    const packed = (color[0]! >> 3) | ((color[1]! >> 3) << 5) | ((color[2]! >> 3) << 10)
    view.setUint16(index * 2, packed, true)
  }
  return palette
}

function parsePalette(text: string): Uint8Array {
  const [format, version, count, ...lines] = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (format !== "JASC-PAL" || version !== "0100" || count !== "16" || lines.length !== 16) {
    throw new Error("请选择 JASC-PAL 0100 格式的 16 色调色板。")
  }
  return encodePalette(lines.map(line => {
    const channels = line.split(/\s+/)
    if (channels.length !== 3 || channels.some(value => !/^\d{1,3}$/.test(value) || Number(value) > 255)) {
      throw new Error("调色板每行应包含三个 0–255 的 RGB 分量。")
    }
    return channels.map(Number)
  }))
}

function readIndices(png: Uint8Array): Uint8Array {
  const header = new DataView(png.buffer, png.byteOffset, png.byteLength)
  if (png.byteLength < 33 || header.getUint32(16) !== itemIconSize || header.getUint32(20) !== itemIconSize || header.getUint8(25) !== 3) {
    throw new Error("请选择 24×24 的索引色 PNG，索引 0 为透明色。")
  }
  const image = decode(png, { checkCrc: true })
  if (!image.palette || image.channels !== 1 || image.data.length !== itemIconSize ** 2 * image.depth / 8) {
    throw new Error("无法读取 PNG 的索引色数据。")
  }
  const indices = new Uint8Array(itemIconSize ** 2)
  for (let position = 0; position < indices.length; position++) {
    const bit = position * image.depth
    const index = (image.data[bit >> 3]! >> (8 - image.depth - bit % 8)) & ((1 << image.depth) - 1)
    if (index >= image.palette.length || index > 15) throw new Error("PNG 像素必须使用调色板中 0–15 的索引。")
    indices[position] = index
  }
  return indices
}

export function importArtworkArchive(bytes: Uint8Array): string {
  if (bytes.length > maxArchiveSize) throw new Error("图标 ZIP 不能超过 256 KiB。")
  const names = new Set<string>()
  const files = unzipSync(bytes, {
    filter({ name, originalSize }) {
      if (name !== "icon.png" && name !== "icon.pal") return false
      if (names.has(name)) throw new Error(`压缩包中存在重复的 ${name}。`)
      if (!originalSize || originalSize > 65536) throw new Error(`${name} 不能为空或超过 64 KiB。`)
      names.add(name)
      return true
    },
  })
  const png = files["icon.png"]
  const pal = files["icon.pal"]
  if (!png || !pal) throw new Error("ZIP 根目录必须同时包含 icon.png 和 icon.pal。")
  return packArtwork(readIndices(png), parsePalette(new TextDecoder("utf-8", { fatal: true }).decode(pal)))
}

export function exportArtworkArchive(artwork: string): Uint8Array {
  const { indices, palette } = unpackArtwork(artwork)
  const png = encode({ width: itemIconSize, height: itemIconSize, depth: 8, channels: 1, data: indices, palette })
  const colors = palette.map(color => color.slice(0, 3).join(" "))
  const pal = ["JASC-PAL", "0100", "16", ...colors, ""].join("\r\n")
  return zipSync({ "icon.png": png, "icon.pal": strToU8(pal) })
}

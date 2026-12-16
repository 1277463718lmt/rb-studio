import { profile } from "../profiles/run-bun.js"
import { readItemIcon } from "./icon.js"

export interface Item {
  id: number
  name: string
  icon: Uint8ClampedArray<ArrayBuffer> | null
  original: ItemValues
}

export interface ItemValues {
  price: number
  flingPower: number
}

export type ItemField = keyof ItemValues

export interface ItemChange {
  id: number
  field: ItemField
  value: number
}

export const itemFields = [
  { key: "price", label: "价格", maximum: 65535, offset: 0x10 },
  { key: "flingPower", label: "投掷伤害", maximum: 255, offset: 0x29 },
] as const satisfies ReadonlyArray<{ key: ItemField; label: string; maximum: number; offset: number }>

const textMap: Record<number, string> = {
  0x00: " ", 0x01: "À", 0x02: "Á", 0x03: "Â", 0x04: "Ç", 0x05: "È", 0x06: "É",
  0x07: "Ê", 0x08: "Ë", 0x09: "Ì", 0x0b: "Î", 0x0c: "Ï", 0x0d: "Ò", 0x0e: "Ó",
  0x0f: "Ô", 0x10: "Œ", 0x11: "Ù", 0x12: "Ú", 0x13: "Û", 0x14: "Ñ", 0x15: "ß",
  0x16: "à", 0x17: "á", 0x19: "ç", 0x1a: "è", 0x1b: "é", 0x1c: "ê", 0x1d: "ë",
  0x1e: "ì", 0x20: "î", 0x21: "ï", 0x22: "ò", 0x23: "ó", 0x24: "ô", 0x25: "œ",
  0x26: "ù", 0x27: "ú", 0x28: "û", 0x29: "ñ", 0x2a: "º", 0x2b: "ª", 0x2d: "&",
  0x2e: "+", 0x35: "=", 0x36: ";", 0x51: "¿", 0x52: "¡", 0x5a: "Í", 0x5b: "%",
  0x5c: "(", 0x5d: ")", 0x68: "â", 0x6f: "í", 0x79: "↑", 0x7a: "↓", 0x7b: "←",
  0x7c: "→", 0x85: "<", 0x86: ">", 0xac: "?", 0xad: ".", 0xae: "-", 0xaf: "·",
  0xb0: "…", 0xb1: "“", 0xb2: "”", 0xb3: "‘", 0xb4: "’", 0xb5: "♂", 0xb6: "♀",
  0xb7: "¥", 0xb8: ",", 0xb9: "×", 0xba: "/", 0xf0: ":", 0xf1: "Ä", 0xf2: "Ö",
  0xf3: "Ü", 0xf4: "ä", 0xf5: "ö", 0xf6: "ü",
}

for (let index = 0; index < 10; index += 1) textMap[0xa1 + index] = String(index)
for (let index = 0; index < 26; index += 1) {
  textMap[0xbb + index] = String.fromCharCode(65 + index)
  textMap[0xd5 + index] = String.fromCharCode(97 + index)
}

/** 道具表和图标表按槽位关联。底版槽位 581 的记录内编号为 574，不能按记录内编号重排。 */
export function readItems(bytes: Uint8Array): Item[] {
  const expectedEnd = profile.itemStart + profile.itemCount * profile.itemStride
  if (bytes.length !== profile.size || expectedEnd > bytes.length) {
    throw new RangeError("底版或道具表长度异常。")
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return Array.from({ length: profile.itemCount }, (_, id) => {
    const offset = profile.itemStart + id * profile.itemStride
    return {
      id,
      name: decodeItemName(bytes.subarray(offset, offset + 14)),
      icon: readItemIcon(view, id),
      original: {
        price: view.getUint16(itemOffset(id, "price"), true),
        flingPower: view.getUint8(itemOffset(id, "flingPower")),
      },
    }
  })
}

/** 返回道具字段相对 ROM 起点的字节偏移，编号超出 0–757 或字段未知时拒绝访问。 */
export function itemOffset(id: number, field: ItemField): number {
  const definition = itemFields.find(item => item.key === field)
  if (!definition || !Number.isInteger(id) || id < 0 || id >= profile.itemCount) {
    throw new RangeError("工程包含无效的道具编号或字段。")
  }
  return profile.itemStart + id * profile.itemStride + definition.offset
}

function decodeItemName(bytes: Uint8Array): string {
  if (!bytes.includes(0xff)) throw new Error("道具名称缺少终止符。")
  const characters: string[] = []
  for (let index = 0; index < bytes.length; index += 1) {
    const value = bytes[index]!
    if (value === 0xff) break
    if (value === 0xfc && bytes[index + 1] === 0x0c && bytes[index + 2] === 0xfb) {
      characters.push("TALL_PLUS")
      index += 2
    } else if (value === 0x55 && bytes[index + 1] === 0x56 && bytes[index + 2] === 0x57 && bytes[index + 3] === 0x58 && bytes[index + 4] === 0x59) {
      characters.push("POKEBLOCK")
      index += 4
    } else if (value === 0x53 && bytes[index + 1] === 0x54) {
      characters.push("PKMN")
      index += 1
    } else if (value === 0x2c) characters.push("SUPER_ER")
    else if (value === 0x34) characters.push("LV")
    else if (value === 0x53) characters.push("PK")
    else if (value === 0x77) characters.push("UNK_SPACER")
    else if (value === 0x84) characters.push("SUPER_E")
    else if (value === 0xa0) characters.push("SUPER_RE")
    else if (textMap[value] !== undefined) characters.push(textMap[value])
    else throw new Error("道具名称包含未知字符。")
  }
  return characters.join("")
}

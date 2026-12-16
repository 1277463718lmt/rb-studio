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
  0xf3: "Ü", 0xf4: "ä", 0xf5: "ö", 0xf6: "ü", 0xfe: "\n", 0xab: "!",
}

for (let index = 0; index < 10; index += 1) textMap[0xa1 + index] = String(index)
for (let index = 0; index < 26; index += 1) {
  textMap[0xbb + index] = String.fromCharCode(65 + index)
  textMap[0xd5 + index] = String.fromCharCode(97 + index)
}

const glyphs = [
  { text: "POKEBLOCK", codes: [0x55, 0x56, 0x57, 0x58, 0x59] },
  { text: "PKMN", codes: [0x53, 0x54] },
  { text: "TALL_PLUS", codes: [0xfc, 0x0c, 0xfb] },
  { text: "SUPER_ER", codes: [0x2c] },
  { text: "UNK_SPACER", codes: [0x77] },
  { text: "SUPER_E", codes: [0x84] },
  { text: "SUPER_RE", codes: [0xa0] },
]
const codes = new Map(Object.entries(textMap).map(([code, character]) => [character, Number(code)]))

export function normalizeGameText(text: string): string {
  return text.replaceAll("'", "’").replace(/(^|\s)"/g, "$1“").replaceAll('"', "”")
}

export function decodeGameText(bytes: Uint8Array): string {
  const characters: string[] = []
  for (let index = 0; index < bytes.length; index += 1) {
    const value = bytes[index]!
    if (value === 0xff) return characters.join("")
    const character = textMap[value]
    if (character !== undefined) {
      characters.push(character)
      continue
    }
    const glyph = glyphs.find(entry => entry.codes.every((code, offset) => code === bytes[index + offset]))
    if (!glyph && (value === 0x34 || value === 0x53)) {
      characters.push(value === 0x34 ? "LV" : "PK")
      continue
    }
    if (!glyph) throw new Error("游戏文本包含未知字符。")
    characters.push(glyph.text)
    index += glyph.codes.length - 1
  }
  throw new Error("游戏文本缺少终止符。")
}

export function encodeGameText(text: string): Uint8Array {
  const bytes: number[] = []
  for (let index = 0; index < text.length; index += 1) {
    const glyph = glyphs.find(entry => text.startsWith(entry.text, index))
    if (glyph) {
      bytes.push(...glyph.codes)
      index += glyph.text.length - 1
      continue
    }
    const code = codes.get(text[index]!)
    if (code === undefined) throw new Error(`当前底版无法编码字符「${String.fromCodePoint(text.codePointAt(index)!)}」。`)
    bytes.push(code)
  }
  bytes.push(0xff)
  return Uint8Array.from(bytes)
}

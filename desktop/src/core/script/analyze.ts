import { romPointerBase } from "../rom/free-space.js"
import { hex } from "../rom/graphics.js"
import { decodeGameText } from "../text/game-text.js"
import { battlePointers } from "./templates.js"

const instructions: Record<number, string> = {
  0: "nop", 1: "nop1", 2: "end", 3: "return", 4: "call s", 5: "goto s", 6: "goto_if bs", 7: "call_if bs",
  8: "gotostd b", 9: "callstd b", 10: "gotostd_if bb", 11: "callstd_if bb", 12: "returnram", 13: "endram",
  14: "setmysteryeventstatus b", 15: "loadword bt", 16: "loadbyte bb", 17: "setptr bd", 18: "loadbytefromptr bd",
  19: "setptrbyte bd", 20: "copylocal bb", 21: "copybyte dd", 22: "setvar ww", 23: "addvar ww", 24: "subvar ww",
  25: "copyvar ww", 26: "setorcopyvar ww", 33: "compare ww", 34: "comparevars ww", 35: "callnative d", 36: "gotonative d",
  37: "special w", 38: "specialvar ww", 39: "waitstate", 40: "delay w", 41: "setflag w", 42: "clearflag w", 43: "checkflag w",
  45: "dotimebasedevents", 46: "gettime", 47: "playse w", 48: "waitse", 49: "playfanfare w", 50: "waitfanfare", 51: "playbgm wb",
  53: "fadedefaultbgm", 57: "warp bbbww", 58: "warpsilent bbbww", 59: "warpdoor bbbww", 60: "warphole bb",
  61: "warpteleport bbbww", 62: "setwarp bbbww", 63: "setdynamicwarp bbbww", 64: "setdivewarp bbbww", 65: "setholewarp bbbww",
  66: "getplayerxy ww", 67: "getpartysize", 68: "additem ww", 69: "removeitem ww", 70: "checkitemspace ww", 71: "checkitem ww",
  72: "checkitemtype w", 79: "applymovement wd", 80: "applymovementat wdbb", 81: "waitmovement w", 83: "removeobject w",
  85: "addobject w", 87: "setobjectxy www", 90: "faceplayer", 91: "turnobject wb", 93: "dotrainerbattle", 94: "gotopostbattlescript",
  95: "gotobeatenscript", 96: "checktrainerflag w", 97: "settrainerflag w", 98: "cleartrainerflag w", 99: "setobjectxyperm www",
  100: "copyobjectxytoperm w", 101: "setobjectmovementtype wb", 102: "waitmessage", 103: "message t", 104: "closemessage",
  105: "lockall", 106: "lock", 107: "releaseall", 108: "release", 109: "waitbuttonpress", 110: "yesnobox bb", 111: "multichoice bbbb",
  112: "multichoicedefault bbbbb", 118: "hidemonpic", 120: "braillemessage t", 121: "givemon wbwddb", 122: "giveegg w",
  123: "setmonmove bbw", 124: "checkpartymove w", 125: "bufferspeciesname bw", 128: "bufferitemname bw", 130: "buffermovename bw",
  132: "bufferstdstring bw", 133: "bufferstring bt", 134: "pokemart d", 139: "choosecontestmon", 141: "showcontestresults",
  142: "contestlinktransfer", 143: "random w", 144: "addmoney db", 145: "removemoney db", 146: "checkmoney db", 148: "hidemoneybox",
  151: "fadescreen b", 153: "setflashlevel w", 155: "messageautoscroll t", 156: "dofieldeffect w", 157: "setfieldeffectargument bw",
  158: "waitfieldeffect w", 159: "setrespawn w", 160: "checkplayergender", 161: "playmoncry ww", 162: "setmetatile wwww",
  163: "resetweather", 164: "setweather w", 165: "doweather", 166: "setstepcallback b", 167: "setmaplayoutindex w",
  172: "opendoor ww", 173: "closedoor ww", 174: "waitdooranim", 175: "setdooropen ww", 176: "setdoorclosed ww",
  178: "showelevmenu", 179: "checkcoins w", 180: "addcoins w", 181: "removecoins w", 182: "setwildbattle wbw", 183: "dowildbattle",
  184: "setvaddress d", 185: "vgoto s", 186: "vcall s", 189: "vmessage t", 190: "vbuffermessage t", 191: "vbufferstring bt",
  195: "incrementgamestat b", 197: "waitmoncry", 205: "setmoneventlegal w", 206: "checkmoneventlegal w", 207: "trywondercardscript",
  209: "warpspinenter bbbww", 210: "setmonmetlocation wb", 211: "moverotatingtileobjects w", 212: "turnrotatingtileobjects",
  213: "initrotatingtileobjects w", 214: "freerotatingtilepuzzle", 216: "selectapproachingtrainer", 217: "lockfortrainer", 218: "closebraillemessage",
  219: "messageinstant t", 220: "fadescreenswapbuffers b", 221: "buffertrainerclassname bw", 222: "buffertrainername bw", 223: "pokenavcall t",
  225: "buffercontestname bw", 226: "bufferitemnameplural bww",
}

export function hexAddress(value: number): string {
  return `0x${value.toString(16).padStart(8, "0").toUpperCase()}`
}

function previewText(bytes: Uint8Array, start: number): string {
  const sample = bytes.subarray(start, start + 512)
  const end = sample.indexOf(255)
  if (end < 0) return "未找到文本终止符"
  try {
    return decodeGameText(sample)
  } catch {
    return Array.from(sample.subarray(0, end), byte => {
      try {
        return decodeGameText(Uint8Array.of(byte, 255))
      } catch {
        return `<${byte.toString(16)}>`
      }
    }).join("")
  }
}

export function analyzeScript(bytes: Uint8Array, address: number) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const start = address - romPointerBase
  if (!Number.isInteger(address) || start < 0 || start >= bytes.length) throw new RangeError("脚本指针不在 ROM 范围内。")
  const lines: { address: number; command: string; links: number[]; raw: string }[] = []
  const texts = new Map<number, string>()
  let cursor = start
  let warning = "达到解析上限或 ROM 末尾"
  while (cursor < bytes.length && lines.length < 128) {
    const offset = cursor
    const opcode = bytes[cursor++]!
    let spec = instructions[opcode]
    if (opcode === 92) {
      const mode = bytes[cursor]!
      const count = battlePointers[mode]
      if (count) spec = `trainerbattle bww${"t".repeat(count - 1)}${[1, 2, 6, 8].includes(mode) ? "s" : "t"}`
    }
    const [name, format = ""] = (spec ?? `未知指令 0x${opcode.toString(16)}`).split(" ")
    const links: number[] = []
    const args: string[] = []
    if (spec) for (const type of format) {
      const size = type === "b" ? 1 : type === "w" ? 2 : 4
      if (cursor + size > bytes.length) {
        warning = "指令参数截断"
        spec = undefined
        break
      }
      const value = size === 1 ? view.getUint8(cursor) : size === 2 ? view.getUint16(cursor, true) : view.getUint32(cursor, true)
      cursor += size
      args.push(size === 4 ? hexAddress(value) : value.toString())
      if (value >= romPointerBase && value - romPointerBase < bytes.length) {
        if (type === "s") links.push(value)
        if (type === "t") texts.set(value, previewText(bytes, value - romPointerBase))
      }
    }
    lines.push({ address: offset + romPointerBase, command: [name, ...args].join(" "), links, raw: hex(bytes.subarray(offset, cursor)).toUpperCase() })
    if (!spec) {
      if (warning !== "指令参数截断") warning = "遇到未识别的指令，停止解析"
      break
    }
    if ([2, 3, 5, 8, 12, 13, 36].includes(opcode)) {
      warning = ""
      break
    }
  }
  return { address, lines, texts: Array.from(texts, ([pointer, text]) => ({ pointer, text })), warning }
}

export type ScriptPreview = ReturnType<typeof analyzeScript>

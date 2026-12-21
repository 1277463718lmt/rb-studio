import { mapProfile } from "../profiles/run-bun-map.js"
import { profile } from "../profiles/run-bun.js"
import { checkKeys, integer } from "../rom/fields.js"
import { romPointerBase, type FreeSpace } from "../rom/free-space.js"
import { encodeGameText } from "../text/game-text.js"

export const templates = {
  pickup: "道具拾取", stone: "进化石拾取", gift: "赠送宝可梦", randomGift: "随机赠送宝可梦",
  tutor: "单技能教学师", menu: "多技能教学师", battle: "单打训练家", prize: "战后赠送道具", reward: "战后赠送宝可梦",
}
export type TemplateKind = keyof typeof templates
export interface ScriptTemplate {
  kind: TemplateKind
  flag: number
  item: number
  quantity: number
  level: number
  choices: number[]
  intro: string
  defeat: string
  after: string
}

export function templateOptions(kind: TemplateKind) {
  const battle = kind === "battle" || kind === "prize" || kind === "reward"
  const pickup = kind === "pickup" || kind === "stone"
  const gift = kind === "gift" || kind === "randomGift" || kind === "reward"
  const teach = kind === "tutor" || kind === "menu"
  return { battle, pickup, gift, teach, multiple: kind === "randomGift" || kind === "menu", flag: gift || kind === "prize" }
}

export function newTemplate(kind: TemplateKind): ScriptTemplate {
  const options = templateOptions(kind)
  return {
    kind, flag: 0, item: options.gift ? 0 : 1, quantity: 1, level: 5, choices: options.multiple ? [1, 2] : [1],
    intro: options.battle ? "Time to battle!" : options.teach ? "Learn a move?" : "Take this!", defeat: "Well done!",
    after: options.teach ? "Teach this move?" : "Good luck!",
  }
}

export function validateTemplate(value: ScriptTemplate, trainer: number, eventFlag: number): void {
  checkKeys(value, Object.keys(newTemplate("gift")))
  if (typeof value.kind !== "string" || !Object.hasOwn(templates, value.kind)) throw new Error("脚本模板无效。")
  const options = templateOptions(value.kind)
  if (options.battle !== Boolean(trainer)) throw new Error("训练家编号与模板不匹配。")
  integer(eventFlag, options.pickup ? 1 : 0, 0xfff, "事件 Flag")
  integer(value.flag, options.flag ? 1 : 0, 0xfff, "领取 Flag")
  if (options.flag && value.flag === eventFlag) throw new Error("领取 Flag 和事件 Flag 不能相同。")
  integer(value.item, options.pickup || value.kind === "prize" ? 1 : 0, profile.itemCount - 1, "道具")
  integer(value.quantity, 1, 999, "数量")
  integer(value.level, 1, 100, "等级")
  if (!Array.isArray(value.choices)) throw new Error("模板选项格式无效。")
  integer(value.choices.length, 1, options.multiple ? (options.teach ? 10 : 32) : 1, "模板选项数量")
  for (const choice of value.choices) integer(choice, 1, options.teach ? profile.moveCount : profile.speciesCount, "模板选项")
  for (const text of [value.intro, value.defeat, value.after]) {
    if (typeof text !== "string" || !text.trim() || encodeGameText(text).length > 256) throw new Error("对话需要 1–255 个游戏编码字节。")
  }
}

export const battlePointers = [2, 3, 3, 1, 3, 2, 4, 3, 4, 2, 2, 2, 2]
const word = (value: number) => [value & 255, value >> 8 & 255]
const address = (value: number) => [...word(value), ...word(value >>> 16)]

export function scriptWriter(view: DataView, space: FreeSpace) {
  const { menuTable, menuReferences, tutorScript, exitText } = mapProfile
  let menus = 0
  let nextMenu = 127
  function createMenu(choices: number[]): number {
    if (!menus) {
      if (menuReferences.some(offset => view.getUint32(offset, true) !== menuTable + romPointerBase)) throw new Error("教学菜单表引用不匹配。")
      const table = new Uint8Array(256 * 8)
      table.set(new Uint8Array(view.buffer, view.byteOffset + menuTable, 127 * 8))
      const target = space.write(table)
      menus = target - romPointerBase
      for (const offset of menuReferences) view.setUint32(offset, target, true)
    }
    if (nextMenu > 255) throw new Error("教学菜单数量超限。")
    const entries = new Uint8Array((choices.length + 1) * 8)
    const data = new DataView(entries.buffer)
    choices.forEach((move, index) => data.setUint32(index * 8, romPointerBase + profile.moveNameStart + move * profile.moveNameStride, true))
    data.setUint32(choices.length * 8, romPointerBase + exitText, true)
    view.setUint32(menus + nextMenu * 8, space.write(entries), true)
    view.setUint8(menus + nextMenu * 8 + 4, choices.length + 1)
    return nextMenu++
  }
  return (template: ScriptTemplate, trainer: number, local: number): number => {
    const { kind, flag, item, quantity, level, choices, intro, defeat, after } = template
    const code: number[] = []
    const labels = new Map<string, number>()
    const refs = new Map<number, string>()
    function branch(label: string, ...prefix: number[]) {
      code.push(...prefix)
      refs.set(code.length, label)
      code.push(0, 0, 0, 0)
    }
    const text = (value: string) => address(space.write(encodeGameText(value)))
    const message = (value: string, mode = 4) => code.push(15, 0, ...text(value), 9, mode)
    const give = (species: number) => code.push(0x79, ...word(species), level, ...word(item), ...Array(9).fill(0))
    const giveItem = (mode: number) => code.push(26, ...word(0x8000), ...word(item), 26, ...word(0x8001), ...word(quantity), 9, mode)
    const teach = (move: number) => code.push(22, ...word(0x8005), ...word(move), 4, ...address(tutorScript))
    const check = () => branch("received", 43, ...word(flag), 6, 1)
    const compare = (index: number, label: string) => branch(label, 33, ...word(0x800d), ...word(index), 6, 1)
    if (kind === "pickup" || kind === "stone") {
      giveItem(1)
      code.push(2)
    } else if (trainer) {
      code.push(92, kind === "battle" ? 3 : 1, ...word(trainer), ...word(local))
      if (kind !== "battle") code.push(...text(intro))
      code.push(...text(defeat))
      if (kind !== "battle") {
        branch("continue")
        labels.set("continue", code.length)
        check()
        if (kind === "prize") giveItem(0)
        else give(choices[0]!)
        code.push(41, ...word(flag), 2)
        labels.set("received", code.length)
      }
      message(after, 6)
      code.push(2)
    } else {
      code.push(106, 90)
      if (kind === "tutor") {
        message(intro)
        teach(choices[0]!)
      } else if (kind === "menu") {
        message(intro, 6)
        labels.set("menu", code.length)
        code.push(111, 18, 0, createMenu(choices), 0)
        choices.forEach((_, index) => compare(index, String(index)))
        branch("exit", 5)
        choices.forEach((move, index) => {
          labels.set(String(index), code.length)
          message(after)
          teach(move)
          compare(0, "exit")
          branch("menu", 5)
        })
        labels.set("exit", code.length)
      } else {
        check()
        message(intro)
        if (kind === "randomGift") {
          code.push(143, ...word(choices.length))
          choices.forEach((_, index) => compare(index, String(index)))
        }
        choices.forEach((species, index) => {
          labels.set(String(index), code.length)
          give(species)
          code.push(41, ...word(flag), 108, 2)
        })
        labels.set("received", code.length)
        message(after)
      }
      code.push(108, 2)
    }
    const start = space.write(Uint8Array.from(code))
    for (const [offset, label] of refs) {
      const target = labels.get(label)
      if (target === undefined) throw new Error("脚本分支缺少目标。")
      view.setUint32(start - romPointerBase + offset, start + target, true)
    }
    return start
  }
}

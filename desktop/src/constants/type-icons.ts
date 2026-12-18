import type { typeNames } from "@/core/pokemon/type-chart"

export const typeIcons = {
  一般: "type-normal", 格斗: "type-fighting", 飞行: "type-flying", 毒: "type-poison",
  地面: "type-ground", 岩石: "type-rock", 虫: "type-bug", 幽灵: "type-ghost",
  钢: "type-steel", 无: null, 火: "type-fire", 水: "type-water", 草: "type-grass",
  电: "type-electric", 超能力: "type-psychic", 冰: "type-ice", 龙: "type-dragon",
  恶: "type-dark", 妖精: "type-fairy",
} as const satisfies Record<typeof typeNames[number], string | null>

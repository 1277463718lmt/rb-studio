export const shops = [
  ["凯那市中药店", 0x21160f], ["古辰镇友好商店 A", 0x231bfd], ["古辰镇友好商店 B", 0x231c18],
  ["釜炎镇中药店", 0x234113], ["釜炎镇友好商店", 0x2354d6], ["秋叶镇友好商店", 0x2357ce],
  ["绿荫镇友好商店", 0x2380dc], ["橙华市友好商店 A", 0x23d725], ["橙华市友好商店 B", 0x23d742],
  ["凯那市友好商店", 0x243d5e], ["紫堇市友好商店", 0x24761b], ["卡那兹市友好商店 A", 0x24ba1a],
  ["卡那兹市友好商店 B", 0x24ba3c], ["茵郁市友好商店", 0x24e008], ["水静百货商店 2F", 0x255e14],
  ["水静百货商店 3F", 0x255e42], ["水静百货商店 4F", 0x255f2f], ["水静百货商店 5F", 0x255f60],
  ["水静百货商店 6F-A", 0x256069], ["水静百货商店 6F-B", 0x25608e], ["绿岭市友好商店", 0x2586bf],
  ["琉璃市友好商店", 0x25ca63], ["彩幽市宝可梦联盟 1F", 0x25feac], ["对战开拓区接待大厅", 0x29e7fa],
  ["对战开拓区商店 A", 0x29f0cc], ["对战开拓区商店 B", 0x29f0f6],
] as const

const prizeBadges = ["拳击", "岩石", "电力", "天秤", "烈焰", "飞羽", "心灵", "雨滴"]
const prizeLabels = [3, 2, 2, 2, 2, 3, 4, 4].flatMap((count, badge) =>
  Array.from({ length: count }, (_, slot) => `${prizeBadges[badge]}徽章 ${slot + 1}`),
)

export const fixedGroups = [
  { name: "初始宝可梦", start: 0x6b265c, stride: 2, labels: ["左侧", "中间", "右侧"] },
  { name: "化石复活", start: 0x248285, stride: 0x8b, labels: ["贝壳", "甲壳", "秘密琥珀", "根状", "爪子", "头盖", "盾甲", "盖子", "羽毛", "颚之", "鳍之"] },
  { name: "釜炎镇礼物蛋", start: 0x21ee99, stride: 5, labels: ["礼物蛋 1", "礼物蛋 2", "礼物蛋 3"] },
  { name: "游戏厅奖品", start: 0x2462e5, stride: 0x10, labels: prizeLabels },
  { name: "绿岭市礼物", start: 0x219469, stride: 0, labels: ["赠送宝可梦"] },
  { name: "天气研究所礼物", start: 0x2a58f2, stride: 0, labels: ["赠送宝可梦"] },
]

export const roamingSlots = [
  { offset: 0x1923ee, half: true }, { offset: 0x192530, half: false }, { offset: 0x19240c, half: true },
  { offset: 0x192534, half: false }, { offset: 0x192538, half: false }, { offset: 0x19253c, half: false },
  { offset: 0x192540, half: false },
]

export const roamingRateOffset = 0x1925ea
export const tradeLocations = ["卡那兹市 1", "卡那兹市 2", "暮水镇 1", "暮水镇 2", "茵郁市"]
export const tradeTable = { start: 0x404168, stride: 0x3c, wanted: 0x30, offered: 4 }
export const levelUpPointers = 0x3ec740
export const excludedEncounters = [
  [906, 955], [1009, 1019], [1022, 1053], [1061, 1063], [1069, 1071], [1073, 1089], [1092, 1099],
  [1106, 1111], [1113, 1140], [1142, 1167], [1172, 1172], [1175, 1206], [1210, 1224], [1226, 1226], [1231, 1231],
] as const

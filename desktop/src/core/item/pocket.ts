export const ballPocket = 6

export const pockets = [
  { id: 1, name: "普通道具" },
  { id: 2, name: "药品" },
  { id: 3, name: "携带道具" },
  { id: 4, name: "招式学习器" },
  { id: 5, name: "树果" },
  { id: ballPocket, name: "精灵球" },
  { id: 7, name: "重要道具" },
  { id: 8, name: "超级石" },
] as const

export const itemUseTypes = new Map([
  [0, "0 · 邮件"],
  [1, "1 · 队伍菜单"],
  [2, "2 · 场外使用"],
  [3, "3 · 宝可方块盒"],
  [4, "4 · 背包菜单"],
])

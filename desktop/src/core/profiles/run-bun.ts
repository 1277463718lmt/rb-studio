/**
 * Run&Bun 1.07 底版的 ROM 布局配置。
 *
 * 地址字段均以 ROM 文件第一个字节为 0 计算；`sha256` 标识可安全应用这些地址的底版。
 */
export const profile = Object.freeze({
  name: "Run&Bun 1.07",
  sha256: "68ec5b0c02e6def8da8dc2b1857b269505418803d44cc2b816fb7471587bf89d",
  size: 0x2000000, // 底版文件总字节数。
  speciesStart: 0x003b7d04, // 第一条物种记录相对于 ROM 文件起点的字节偏移。
  speciesCount: 1233, // 当前配置支持的物种记录数。
  speciesStride: 0x24, // 相邻物种记录之间的字节间距。
  speciesNameStart: 0x003a0f80,
  speciesNameStride: 11,
  hoennMapping: 0x003b4c04,
  hoennCount: 211,
  dexMapping: 0x003b55a6,
  speciesFlagsOffset: 0x20,
  megaMask: 0x04,
  dexStart: 0x00653b3c,
  dexStride: 0x24,
  dexCount: 905,
  abilityCount: 268,
  evolutionStart: 0x003d45ec,
  evolutionSlots: 10,
  evolutionStride: 8,
  teachPointers: 0x003eda88,
  frontSprites: 0x00377740,
  backSprites: 0x00360d28,
  frontPalettes: 0x00364ff8,
  shinyPalettes: 0x003692c8,
  pokemonIcons: 0x00669f30,
  iconPaletteIndices: 0x0066c098,
  iconPalettes: 0x0066c8f4,
  iconPaletteCount: 6,
  moveNameStart: 0x003a4486,
  moveNameStride: 13,
  moveStart: 0x003b0c5c,
  moveStride: 0x14,
  moveCount: 778,
  moveAnimationStart: 0x002ffdf4,
  moveAnimationCount: 872,
  trainerStart: 0x398880,
  trainerStride: 0x28,
  trainerCount: 864,
  trainerPortraits: 0x0036da04,
  trainerPalettes: 0x0036dcfc,
  trainerPortraitCount: 95,
  trainerPortraitStride: 8,
  memberStride: 0x2c,
  typeChartStart: 0x003adee2,
  typeCount: 19,
  itemStart: 0x00678d60, // 第一条道具记录相对于 ROM 文件起点的字节偏移。
  itemCount: 758, // 当前配置支持的道具记录数。
  itemStride: 0x2c, // 相邻道具记录之间的字节间距。
  itemIconStart: 0x00729b1c,
  itemIconStride: 8,
  berryStart: 0x006843d4,
  berryStride: 0x1c,
  berryFirstItem: 514,
  berryCount: 68,
  freeStart: 0x01800000, // 0x017C0140–0x017FFFFF 预留给 Bug 修复与自定义补丁，其后 8 MiB 作为统一空闲区。
  freeEnd: 0x02000000,
})

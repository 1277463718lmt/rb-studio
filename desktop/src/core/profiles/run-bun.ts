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
  moveNameStart: 0x003a4486,
  moveNameStride: 13,
  moveStart: 0x003b0c5c,
  moveStride: 0x14,
  moveCount: 778,
  itemStart: 0x00678d60, // 第一条道具记录相对于 ROM 文件起点的字节偏移。
  itemCount: 758, // 当前配置支持的道具记录数。
  itemStride: 0x2c, // 相邻道具记录之间的字节间距。
  itemIconStart: 0x00729b1c,
  itemIconStride: 8,
  berryStart: 0x006843d4,
  berryStride: 0x1c,
  berryFirstItem: 514,
  berryCount: 68,
  freeStart: 0x018a0000,
  freeEnd: 0x018f0000,
})

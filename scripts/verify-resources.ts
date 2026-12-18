import { loadBase } from "#electron/services/project-files.js"
import { artworkFields } from "#core/pokemon/artwork.js"
import { profile } from "#core/profiles/run-bun.js"

loadBase().then(({ species, items, moves, typeChart, world }) => {
  const iconCount = items.filter(item => item.icon !== null).length
  if (species.some(entry => (entry.id <= profile.dexCount && entry.dex !== entry.id) || entry.details.hoennId > profile.hoennCount)) {
    throw new Error("底版物种与图鉴编号映射异常。")
  }
  const incomplete = species.find(entry => !entry.iconPalette || artworkFields.some(field => !entry.details[field]))
  if (incomplete) throw new Error(`物种 #${incomplete.id} 图片或色板不完整。`)
  console.log(`已读取 ${new Set(species.map(entry => entry.dex)).size} 条图鉴，解码 ${species.length} 套宝可梦图片与色板。`)
  console.log(`内置底版校验通过，已读取 ${species.length} 条物种记录、${moves.length} 条技能记录和 ${items.length} 条道具记录，已解码 ${iconCount} 个道具图标。`)
  console.log(`已读取 ${world.stocks.length} 家商店，定点、游走和交换共 ${Object.keys(world.encounters).length} 个字段，随机候选 ${world.randomPool.length} 个。`)
  console.log(`已读取 ${typeChart.length} 个属性克制倍率。`)
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

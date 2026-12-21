import { loadBase } from "#electron/services/project-files.js"
import { artworkFields } from "#core/pokemon/artwork.js"
import { encodeSpeciesText, growthFields, isGrowthField, validateSpeciesChange } from "#core/pokemon/details.js"
import { profile } from "#core/profiles/run-bun.js"
import { mapProfile } from "#core/profiles/run-bun-map.js"
import { MapIndex } from "#core/map/map-repository.js"
import { renderMap } from "#core/map/map-renderer.js"
import { validateMapChange } from "#core/map/changes.js"
import { eventKinds } from "#core/event/events.js"
import { validateTrainer } from "#core/world/trainers.js"

loadBase().then(({ species, items, moves, typeChart, world, maps, wild, trainers = [], sprites = [] }) => {
  const locations = new Set(wild.map(table => table.id & 65535))
  if (locations.size !== 123 || new Set(wild.map(table => table.id)).size !== 131 || wild.length !== 227) throw new Error("底版遭遇表数量异常。")
  console.log(`已解析 ${locations.size} 张地图的 ${wild.length} 张野生遭遇类型表。`)
  const index = new MapIndex(maps)
  if (index.byId.size !== mapProfile.expectedMaps || index.byRegion.size !== mapProfile.expectedRegions) {
    throw new Error("地图或区域索引数量异常。")
  }
  console.log(`已读取 ${mapProfile.groupCount} 个地图组，${index.byRegion.size} 个区域，共 ${index.byId.size} 张地图。`)
  const battles = maps.flatMap(entry => entry.events.object.filter(event => event.trainer))
  const counts = eventKinds.map(kind => maps.reduce((sum, entry) => sum + entry.events[kind].length, 0))
  const connections = maps.reduce((sum, entry) => sum + entry.connections.length, 0)
  const linked = new Set(battles.map(event => event.trainer)).size
  if (trainers.length !== profile.trainerCount - 1 || battles.length !== 538 || linked !== 452 || sprites.filter(Boolean).length !== 236 ||
    index.layouts.size !== 407 || counts.join() !== "3012,1301,388,703" || connections !== 148) throw new Error("训练家、形象、布局、事件或连接数量异常。")
  trainers.forEach((value, index) => validateTrainer({ id: index + 1, field: "trainer", value }, value))
  console.log(`已读取 ${trainers.length} 位训练家，${battles.length} 个直接战斗事件关联 ${linked} 位训练家，${connections} 条地图连接。`)
  const tilesets = new Set(maps.flatMap(entry => [entry.primary, entry.secondary]))
  for (const entry of maps) {
    for (const field of eventKinds) validateMapChange(index, { id: entry.id, field, value: entry.events[field] })
    validateMapChange(index, { id: entry.id, field: "connections", value: entry.connections })
    const { missing } = renderMap(entry)
    if (missing.length) console.warn(`地图 ${entry.mapGroup}-${entry.mapNum} 缺少静态图块 ${missing.join("、")}。`)
  }
  console.log(`已解码 ${tilesets.size} 套图块资源并渲染 ${maps.length} 张地图。`)
  const iconCount = items.filter(item => item.icon !== null).length
  if (species.some(entry => (entry.id <= profile.dexCount && entry.dex !== entry.id) || entry.details.hoennId > profile.hoennCount)) {
    throw new Error("底版物种与图鉴编号映射异常。")
  }
  const incomplete = species.find(entry => !entry.iconPalette || artworkFields.some(field => !entry.details[field]))
  if (incomplete) throw new Error(`物种 #${incomplete.id} 图片或色板不完整。`)
  for (const field of Object.keys(growthFields).filter(isGrowthField)) {
    for (const { id, details } of species) validateSpeciesChange({ id, field, value: details[field] })
  }
  console.log(`已校验 ${species.length} 个物种的成长和繁育资料。`)
  for (const entry of species.slice(0, profile.dexCount)) encodeSpeciesText("dexDescription", entry.details.dexDescription)
  console.log(`已读取 ${new Set(species.map(entry => entry.dex)).size} 条图鉴，解码 ${species.length} 套宝可梦图片与色板。`)
  console.log(`内置底版校验通过，已读取 ${species.length} 条物种记录、${moves.length} 条技能记录和 ${items.length} 条道具记录，已解码 ${iconCount} 个道具图标。`)
  console.log(`已读取 ${world.stocks.length} 家商店，定点、游走和交换共 ${Object.keys(world.encounters).length} 个字段，随机候选 ${world.randomPool.length} 个。`)
  console.log(`已读取 ${typeChart.length} 个属性克制倍率。`)
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

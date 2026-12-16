import { loadBase } from "#electron/services/project-files.js"

loadBase().then(({ species, items, moves }) => {
  const iconCount = items.filter(item => item.icon !== null).length
  console.log(`内置底版校验通过，已读取 ${species.length} 条物种记录、${moves.length} 条技能记录和 ${items.length} 条道具记录，已解码 ${iconCount} 个道具图标。`)
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

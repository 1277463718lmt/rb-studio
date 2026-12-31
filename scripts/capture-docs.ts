import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { app, BrowserWindow } from "electron"
import { registerProject } from "#electron/ipc/project.js"
import { registerUpdater } from "#electron/ipc/updater.js"
import { registerWindowTheme } from "#electron/ipc/window-theme.js"
import { appPaths } from "#electron/paths.js"
import { createWindowOptions } from "#electron/window-options.js"

app.disableHardwareAcceleration()
app.commandLine.appendSwitch("force-device-scale-factor", "1")
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows")

const root = path.resolve(import.meta.dirname, "../../..")
const assets = path.join(root, "docs/assets")
const helpers = `
  const find = selector => document.querySelector(selector)
  const wait = async condition => {
    const deadline = performance.now() + 20000
    while (!condition()) {
      if (performance.now() > deadline) throw new Error('等待超时：' + condition + ' / ' + find('.statusbar')?.textContent)
      await new Promise(resolve => setTimeout(resolve, 40))
    }
  }
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
  const click = (selector, label) => {
    const button = label ? Array.from(document.querySelectorAll(selector)).find(entry => entry.textContent.trim() === label) : find(selector)
    if (!button || button.disabled) throw new Error('无法操作：' + (label || selector))
    button.click()
  }
  const open = async (name, selector) => {
    click('.activity-item[title="' + name + '编辑器"]')
    await wait(() => find(selector)?.clientWidth)
  }
  const select = async code => {
    if (find('.map-tree')) {
      const search = find('.search-box input')
      search.value = code
      search.dispatchEvent(new Event('input'))
      await frame()
    }
    const entry = Array.from(document.querySelectorAll('.explorer-resource')).find(button => button.querySelector('.resource-id')?.textContent === code)
    if (!entry) throw new Error('找不到 ' + code)
    entry.click()
    await wait(() => find('.explorer-resource.active .resource-id')?.textContent === code)
    if (find('.map-tree')) {
      const search = find('.search-box input')
      search.value = ''
      search.dispatchEvent(new Event('input'))
      await frame()
    }
    find('.explorer-resource.active').scrollIntoView({ block: 'center' })
  }
  const keep = () => find('.editor-tab.active .editor-tab-label').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
  const theme = async () => {
    click('.menu-trigger', '视图(V)')
    await frame()
    Array.from(document.querySelectorAll('.menu-action')).find(button => button.textContent.trim().endsWith('主题')).click()
  }
`

async function capture(window: BrowserWindow) {
  const images = new Map<string, Buffer>()
  const run = (actions: string) => window.webContents.executeJavaScript(`(async () => { ${helpers}\n${actions} })()`)
  async function shot(name: string, actions: string, panel?: string) {
    console.log(`截图：${name}`)
    const bounds = await run(`
      ${actions}
      await document.fonts.ready
      await frame()
      await frame()
      await wait(() => !document.getAnimations().some(animation => animation.playState === 'running' && animation.effect.getTiming().iterations !== Infinity))
      await frame()
      const selector = ${JSON.stringify(panel ?? "")}
      if (!selector) return
      const element = find(selector)
      if (!element?.clientWidth) throw new Error('未找到截图区域：' + selector)
      const rect = element.getBoundingClientRect()
      return { x: Math.floor(rect.x), y: Math.floor(rect.y), width: Math.ceil(rect.width), height: Math.ceil(rect.height) }
    `)
    // 隐藏窗口切换页签后，合成器可能仍返回上一帧。
    for (let attempt = 0; attempt < 5; attempt++) {
      const image = await window.capturePage(bounds)
      if (image.isEmpty()) throw new Error(`截图为空：${name}`)
      const bytes = image.toPNG()
      if (![...images.values()].some(previous => previous.equals(bytes))) {
        images.set(`${name}.png`, bytes)
        return
      }
      await run("await frame(); await frame()")
    }
    throw new Error(`截图与已采集的界面重复：${name}`)
  }

  await run(`
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', ctrlKey: true }))
    await wait(() => find('.pokemon-profile'))
    await select('#0006')
    keep()
  `)
  await shot("pokemon/profile", "")
  await shot("pokemon/artwork", "click('.pokemon-palette button', '闪光'); click('.pokemon-artwork summary')", ".pokemon-artwork")
  for (const [label, file] of [["图鉴资料", "pokedex"], ["升级技能", "level-moves"], ["可学习技能", "learnable-moves"], ["进化", "evolution"]] as const) {
    await shot(`pokemon/${file}`, `click('.pokemon-tabs button', '${label}')`, ".editor-area")
  }
  await run("click('.pokemon-tabs button', '基础资料')")
  await shot("move/overview", "await open('技能', '.move-editor'); await select('#0085'); keep()")
  await shot("map/overview", "await open('地图', '.map-sheet canvas'); keep(); click('.map-inspector-tabs button', '属性')")
  await shot("workspace/overview-dark", `
    click('[aria-label="绘制图块"]')
    await wait(() => find('.map-library')?.clientWidth)
    click('[aria-label="选择图块 #4"]')
  `)
  await shot("workspace/overview-light", "await theme()")
  await shot("map/collision", "await theme(); click('[aria-label=\"碰撞 / 高度\"]')")
  await shot("map/region", "click('.map-details nav button', '区域资料'); await wait(() => find('.region-browser'))", ".editor-area")
  await shot("map/connections", "click('.map-details nav button', '地图连接'); await wait(() => find('.connection-piece.current'))", ".editor-area")
  await shot("map/events", `
    await select('#0-17')
    click('.map-details nav button', '地图事件')
    await wait(() => find('.event-marker.trainer'))
    click('.event-marker.trainer')
    const zoom = find('.map-events [aria-label="地图缩放"]')
    zoom.value = '2'
    zoom.dispatchEvent(new Event('change'))
    await frame()
    find('.event-marker.active').scrollIntoView({ block: 'center', inline: 'center' })
  `)
  await shot("map/script", "click('.event-panel button', '查看脚本'); await wait(() => find('.script-content')); await wait(() => !find('.script-content').closest('.el-overlay').className.includes('enter')); await frame()", ".el-dialog:has(.script-content)")
  await run("click('.el-dialog__headerbtn'); await wait(() => !find('.script-content'))")
  await shot("trainer/overview", "click('.event-panel button', '编辑训练家队伍'); await wait(() => find('.trainer-party button'))")
  await shot("wild/overview", "await open('遭遇', '.wild-table'); await select('#0-17'); await wait(() => find('.wild-table tbody tr'))")
  await shot("item/overview", "await open('道具', '.item-detail'); await select('#0001')")
  await shot("type-chart/overview", "await open('属性克制', '.type-chart'); click('.explorer-resource[title=\"火 攻击 草\"]')")
  await shot("world/shop", "await open('商店', '.shop-stock'); await select('#0015')")
  await shot("world/fixed", "await open('定点宝可梦', '.world-encounters'); await select('#0002')", ".editor-area")
  await shot("world/roaming", "await open('游走宝可梦', '.world-encounters')", ".editor-area")
  await shot("world/trade", "await open('NPC 交换', '.world-trade')", ".editor-area")
  await shot("workspace/layout", `
    click('.editor-tab-label', '喷火龙')
    await wait(() => find('.species-stats input'))
    const hp = find('.species-stats input')
    hp.value = String(Number(hp.value) + 10)
    hp.dispatchEvent(new Event('change'))
    await wait(() => find('.studio-change') && find('.editor-tab.dirty'))
  `)
  await shot("workspace/tab-menu", `
    const tab = find('.editor-tab.active')
    const bounds = tab.getBoundingClientRect()
    tab.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: bounds.left + 30, clientY: bounds.bottom - 3 }))
    await wait(() => find('.tab-context-menu'))
  `, ".tab-context-menu")

  for (const [name, bytes] of images) {
    const filename = path.join(assets, "screenshots", name)
    await fs.mkdir(path.dirname(filename), { recursive: true })
    await fs.writeFile(filename, bytes)
  }
  await fs.mkdir(path.join(assets, "images"), { recursive: true })
  await fs.copyFile(path.join(root, "desktop/src/assets/icons/studio.svg"), path.join(assets, "images/logo.svg"))
  console.log(`文档截图已更新：${images.size} 张`)
}

app.whenReady().then(async () => {
  const options = createWindowOptions({ width: 1440, height: 900, show: false })
  options.webPreferences = { ...options.webPreferences, partition: "studio-docs", backgroundThrottling: false }
  const window = new BrowserWindow(options)
  registerUpdater(window, "disabled")
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "rb-studio-docs-"))
  const filename = path.join(directory, "Example.rbproj")
  try {
    registerWindowTheme(window)
    registerProject(window, {
      showSaveDialog: async () => ({ filePath: filename }),
      showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
      showMessageBoxSync: () => 0,
    })
    await window.loadFile(appPaths.renderer)
    await capture(window)
  } finally {
    window.destroy()
    await fs.rm(filename, { force: true })
    await fs.rmdir(directory)
  }
  app.quit()
}).catch(error => {
  console.error(error)
  app.exit(1)
})

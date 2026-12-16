import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { app, BrowserWindow } from "electron"
import { profile } from "#core/profiles/run-bun.js"
import { readSpecies } from "#core/pokemon/stats.js"
import { itemOffset, readItems } from "#core/item/items.js"
import { encodeMoveName, moveOffset, readMoves } from "#core/move/moves.js"
import { exportArtworkArchive, importArtworkArchive } from "#core/item/artwork-archive.js"
import { packArtwork } from "#core/item/icon.js"
import { registerWindowTheme } from "#electron/ipc/window-theme.js"
import { registerProject } from "#electron/ipc/project.js"
import { appPaths } from "#electron/paths.js"
import { createWindowOptions, windowThemes } from "#electron/window-options.js"
import type { Theme } from "#shared/ipc/desktop.js"
import { setTestDescriptions, setTestItemIcon } from "./item-fixture.js"
import { readWorld } from "#core/world/records.js"
import { setTestWorld } from "./world-fixture.js"

app.disableHardwareAcceleration()

async function checkProject(window: BrowserWindow) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "rb-studio-smoke-"))
  const filename = path.join(directory, "smoke.rbproj")
  const output = path.join(directory, "smoke.gba")
  const sourceIcon = path.join(directory, "replacement.zip")
  const exportedIcon = path.join(directory, "item-0001.zip")
  const palette = new Uint8Array(32)
  palette.set([0xe0, 3], 2)
  const replacement = packArtwork(new Uint8Array(24 * 24).fill(1), palette)
  fs.writeFileSync(sourceIcon, exportArtworkArchive(replacement))
  const base = new Uint8Array(profile.size).fill(45)
  for (let id = 1; id <= profile.moveCount; id += 1) {
    const name = id === 1 ? "Pound" : id === 614 || id === 615 ? "1000 Arrows" : `Move ${id}`
    base.set(encodeMoveName(name), moveOffset(id, "moveName"))
    const offset = profile.moveStart + id * profile.moveStride
    base.fill(0, offset, offset + profile.moveStride)
    base[offset + 2] = 40
  }
  const names = Array.from({ length: profile.speciesCount }, (_, index) => ({ id: index + 1, name: `物种 ${index + 1}`, code: `Species${index + 1}` }))
  for (let id = 0; id < profile.itemCount; id += 1) {
    const offset = profile.itemStart + id * profile.itemStride
    base.set(id === 1 ? [0xca, 0xe3, 0xdf, 0x1b, 0, 0xbc, 0xd5, 0xe0, 0xe0, 0xff] : [0xbb, 0xff], offset)
    base.set([0, 0, 6, id === 2 ? 4 : 1], offset + 0x18)
    new DataView(base.buffer).setUint32(offset + 0x1c, id === 2 ? 0x0811daa5 : 0, true)
  }
  for (let id = 514; id <= 581; id += 1) base[itemOffset(id, "pocket")] = 5
  base.set([90, 30], profile.berryStart + 0x0a)
  setTestItemIcon(base, 1)
  setTestDescriptions(base)
  setTestWorld(base)
  let closeGuardShown = false
  registerProject(window, {
    showSaveDialog: async options => ({ filePath: options.defaultPath === "item-0001.zip" ? exportedIcon : options.defaultPath?.endsWith(".gba") ? output : filename }),
    showOpenDialog: async options => ({ filePaths: [options.filters?.[0]?.extensions.includes("zip") ? sourceIcon : filename] }),
    showMessageBoxSync: () => {
      closeGuardShown = true
      return 0
    },
  }, async () => ({ base, species: readSpecies(base, names), items: readItems(base), moves: readMoves(base), world: readWorld(base) }))
  try {
    await window.webContents.executeJavaScript(`(async () => {
      const waitFor = async condition => {
        const deadline = performance.now() + 8000
        while (!condition()) {
          if (status("工程操作失败")) throw new Error("Project operation failed: " + document.querySelector(".statusbar").textContent)
          if (performance.now() > deadline) throw new Error("Project timeout: " + document.querySelector(".statusbar").textContent)
          await new Promise(resolve => setTimeout(resolve, 25))
        }
      }
      const shortcut = key => window.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey: true }))
      const status = text => document.querySelector(".statusbar").textContent.includes(text)
      const hp = () => document.querySelector('.species-stats input[aria-label="HP"]')
      document.querySelector(".workspace-start button").click()
      await waitFor(() => hp()?.value === "45")
      const tab = () => document.querySelector(".editor-tab.active")?.textContent.trim()
      const selected = () => document.querySelector(".explorer-resource.active .resource-name")?.textContent
      if (selected() !== "物种 1" || tab() !== selected() || document.querySelector(".workspace input[type=search]")) {
        throw new Error("Explorer does not own the resource list")
      }
      document.querySelector(".explorer .icon-button").click()
      await waitFor(() => !document.querySelector(".explorer").clientWidth)
      shortcut("k")
      await waitFor(() => document.activeElement.matches(".search-box input"))
      const search = document.activeElement
      function filter(text) {
        search.value = text
        search.dispatchEvent(new Event("input"))
      }
      filter("missing")
      await waitFor(() => document.querySelector(".explorer-empty"))
      filter("0025")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 1)
      document.querySelector(".explorer-resource").click()
      await waitFor(() => selected() === "物种 25" && tab() === selected())
      filter("0001")
      await waitFor(() => document.querySelector(".resource-name")?.textContent === "物种 1")
      search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }))
      await waitFor(() => tab() === "物种 1")
      hp().focus()
      hp().value = "88"
      hp().dispatchEvent(new Event("change"))
      await waitFor(() => status("未保存") && status("1 处修改"))
      await waitFor(() => document.querySelector(".explorer-resource.active .resource-modified"))
      filter("Species1233")
      await waitFor(() => document.querySelector(".resource-name")?.textContent === "物种 1233")
      document.querySelector(".explorer-resource").click()
      await waitFor(() => tab() === "物种 1233")
      document.querySelector(".studio-change").click()
      await waitFor(() => selected() === "物种 1" && !search.value && hp()?.value === "88")
      const rowHeight = document.querySelector(".explorer-resource").offsetHeight
      const openModule = async title => {
        document.querySelector('.activity-item[title="' + title + '"]').click()
        await waitFor(() => document.querySelector('.editor-area[aria-label="' + title + '"] .world-editor'))
      }
      const pick = async (button, text) => {
        button.click()
        await waitFor(() => document.querySelector('.world-picker input'))
        enterText(document.querySelector('.world-picker input'), text)
        await waitFor(() => document.querySelectorAll('.world-options button').length === 1)
        document.querySelector('.world-options button').click()
        await waitFor(() => !document.querySelector('.world-picker input'))
      }
      await openModule("商店编辑器")
      await waitFor(() => document.querySelectorAll('.shop-stock tbody tr').length === 2)
      await pick(document.querySelector('.world-primary'), "精灵球")
      await waitFor(() => status("2 处修改") && document.querySelectorAll('.shop-stock tbody tr').length === 3)
      document.querySelector('.shop-stock tr:last-child .world-actions button').click()
      await waitFor(() => document.querySelector('.shop-stock tr:nth-child(2) .world-choice').textContent.includes("精灵球"))
      shortcut("z")
      shortcut("z")
      await waitFor(() => status("1 处修改") && document.querySelectorAll('.shop-stock tbody tr').length === 2)
      await openModule("定点宝可梦编辑器")
      filter("0041")
      await waitFor(() => document.querySelectorAll('.explorer-resource').length === 1)
      document.querySelector('.explorer-resource').click()
      await waitFor(() => tab().includes("天气研究所"))
      await pick(document.querySelector('.encounter-table .world-choice'), "Species1233")
      await waitFor(() => document.querySelector('.world-selected .world-choice').textContent.includes("1233"))
      shortcut("z")
      await waitFor(() => status("1 处修改"))
      await openModule("游走宝可梦编辑器")
      const rate = document.querySelector('.encounter-table select')
      choose(rate, "0")
      await waitFor(() => rate.value === "0" && selected() === "全局出现概率" && status("2 处修改"))
      shortcut("z")
      await waitFor(() => rate.value === "240" && status("1 处修改"))
      await openModule("NPC 交换编辑器")
      await pick(document.querySelectorAll('.encounter-table .world-choice')[1], "0025")
      await waitFor(() => document.querySelector('.studio-change')?.textContent.includes("玩家获得"))
      shortcut("z")
      await waitFor(() => status("1 处修改"))
      document.querySelector('.activity-item[title="技能编辑器"]').click()
      const power = () => document.querySelector('.move-fields input[aria-label="威力"]')
      const moveName = () => document.querySelector('.move-fields input[aria-label="名称"]')
      await waitFor(() => selected() === "拍击" && tab() === "Pound" && power()?.value === "40")
      if (document.querySelector(".explorer-pocket, .studio-change")) throw new Error("Unexpected move controls")
      filter("1000 arrows")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 2)
      filter("千波激荡")
      await waitFor(() => document.querySelector(".resource-id")?.textContent === "0615")
      document.querySelector(".explorer-resource").click()
      await waitFor(() => moveName()?.value === "1000 Arrows" && selected() === "千波激荡")
      filter("拍击")
      await waitFor(() => document.querySelector(".resource-id")?.textContent === "0001")
      document.querySelector(".explorer-resource").click()
      await waitFor(() => moveName()?.value === "Pound")
      enterText(moveName(), "Hit")
      await waitFor(() => selected() === "Hit" && tab() === "Hit")
      shortcut("z")
      await waitFor(() => selected() === "拍击" && status("1 处修改"))
      enterText(power(), "120")
      await waitFor(() => status("2 处修改") && document.querySelector(".studio-change")?.textContent.includes("威力"))
      document.querySelector('.activity-item[title="道具编辑器"]').click()
      await waitFor(() => document.querySelector(".explorer .panel-heading span").textContent === "道具")
      shortcut("z")
      await waitFor(() => selected() === "拍击" && power()?.value === "40" && status("1 处修改"))
      document.querySelector('.activity-item[title="道具编辑器"]').click()
      await waitFor(() => document.querySelector(".explorer-pocket"))
      if (document.querySelector(".resource-modified, .studio-change")) throw new Error("Species changes leaked into items")
      shortcut("k")
      await waitFor(() => document.activeElement === search)
      const category = document.querySelector(".explorer-pocket")
      const berryCount = () => category.querySelector('option[value="5"]').textContent.trim()
      const minimum = () => document.querySelector('.item-fields input[aria-label="最小产量"]')
      const maximum = () => document.querySelector('.item-fields input[aria-label="最大产量"]')
      function choose(select, value) {
        select.value = value
        select.dispatchEvent(new Event("change"))
      }
      choose(category, "5")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 68 && berryCount() === "树果 (68)")
      filter("0001")
      await waitFor(() => document.querySelector(".explorer-empty"))
      filter("0514")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 1)
      document.querySelector(".explorer-resource").click()
      await waitFor(() => minimum()?.value === "30" && maximum()?.value === "90")
      minimum().value = "35"
      minimum().dispatchEvent(new Event("change"))
      await waitFor(() => status("2 处修改") && minimum().value === "35")
      shortcut("z")
      await waitFor(() => minimum().value === "30" && status("1 处修改"))
      choose(document.querySelector('select[aria-label="背包分类"]'), "1")
      await waitFor(() => berryCount() === "树果 (67)" && document.querySelector(".explorer-empty") && minimum()?.value === "30")
      shortcut("z")
      await waitFor(() => berryCount() === "树果 (68)" && selected() === "A" && status("1 处修改"))
      choose(category, "0")
      filter("0000")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 1 && document.querySelector(".resource-name")?.textContent === "A")
      const firstPixel = selector => document.querySelector(selector)?.getContext("2d").getImageData(0, 0, 1, 1).data.join(",")
      if (firstPixel(".resource-icon") !== "0,0,0,0") throw new Error("Missing icon should leave a blank space")
      for (const keyword of ["POKE", "精灵球"]) {
        filter(keyword)
        await waitFor(() => document.querySelectorAll(".explorer-resource").length === 1 && document.querySelector(".resource-name")?.textContent === "精灵球")
        if (document.querySelector(".explorer-resource").title !== "精灵球 · Poké Ball") throw new Error("Missing original item name")
        if (firstPixel(".resource-icon") !== "255,0,0,255") throw new Error("Unexpected filtered item icon")
        filter("missing")
        await waitFor(() => document.querySelector(".explorer-empty"))
      }
      filter("0001")
      await waitFor(() => document.querySelector(".resource-name")?.textContent === "精灵球")
      document.querySelector(".explorer-resource").click()
      const price = () => document.querySelector('.item-fields input[aria-label="价格"]')
      const fling = () => document.querySelector('.item-fields input[aria-label="投掷伤害"]')
      await waitFor(() => selected() === "精灵球" && tab() === "Poké Ball" && price()?.value === "11565" && fling()?.value === "45")
      const iconsMatch = () => firstPixel(".item-preview") === "255,0,0,255" && firstPixel(".explorer-resource.active .resource-icon") === "255,0,0,255"
      await waitFor(iconsMatch)
      if (document.querySelector(".explorer-resource").offsetHeight !== rowHeight) throw new Error("Icon changed resource row height")
      const pocket = document.querySelector('select[aria-label="背包分类"]')
      choose(pocket, "5")
      await waitFor(() => status("2 处修改") && pocket.value === "5" && price().value === "11565" && fling().value === "45")
      if (berryCount() !== "树果 (69)" || minimum() || maximum()) throw new Error("Pocket changed the berry slot mapping")
      shortcut("z")
      await waitFor(() => pocket.value === "6" && status("1 处修改"))
      const artworkButtons = document.querySelectorAll(".item-artwork button")
      if (artworkButtons.length !== 2) throw new Error("Unexpected icon controls")
      artworkButtons[0].click()
      await waitFor(() => firstPixel(".item-preview") === "0,255,0,255" && firstPixel(".resource-icon") === "0,255,0,255")
      artworkButtons[1].click()
      await waitFor(() => document.querySelector('.item-artwork [role="status"]')?.textContent.includes("item-0001.zip"))
      shortcut("z")
      await waitFor(iconsMatch)
      price().value = "65536"
      price().dispatchEvent(new Event("change"))
      await waitFor(() => status("65535") && price().value === "11565" && status("1 处修改"))
      price().value = "30000"
      price().dispatchEvent(new Event("change"))
      fling().value = "80"
      fling().dispatchEvent(new Event("change"))
      await waitFor(() => status("未保存") && status("3 处修改"))
      document.querySelector('.activity-item[title="宝可梦编辑器"]').click()
      await waitFor(() => hp()?.value === "88")
      if (document.querySelector(".resource-icon")) throw new Error("Item icons leaked into species")
      shortcut("z")
      await waitFor(() => fling()?.value === "45" && status("2 处修改"))
      shortcut("y")
      await waitFor(() => fling()?.value === "80" && status("3 处修改"))
      const nameInput = () => document.querySelector('.item-fields input[aria-label="名称"]')
      const description = () => document.querySelector('.item-fields textarea[aria-label="描述"]')
      function enterText(input, value) {
        input.value = value
        input.dispatchEvent(new Event("input"))
        input.dispatchEvent(new Event("change"))
      }
      await waitFor(() => nameInput()?.value === "Poké Ball" && description()?.value === "A\\nB")
      enterText(nameInput(), "New Ball")
      await waitFor(() => tab() === "New Ball" && selected() === "New Ball")
      enterText(description(), "New text!\\nSecond line.")
      await waitFor(() => status("5 处修改"))
      shortcut("z")
      await waitFor(() => description()?.value === "A\\nB")
      shortcut("y")
      await waitFor(() => description()?.value === "New text!\\nSecond line.")
      document.querySelector('.activity-item[title="技能编辑器"]').click()
      await waitFor(() => power()?.value === "40")
      enterText(power(), "120")
      await waitFor(() => status("6 处修改"))
      await openModule("商店编辑器")
      await pick(document.querySelector('.world-primary'), "New Ball")
      await waitFor(() => status("7 处修改"))
      document.querySelector(".menu-trigger").click()
      await waitFor(() => document.querySelector(".menu-action"))
      Array.from(document.querySelectorAll(".menu-action")).find(button => button.textContent.includes("保存工程")).click()
      await waitFor(() => status("工程已保存"))
      shortcut("o")
      await waitFor(() => !status("工程已保存") && !status("正在处理") && price()?.value === "30000" && fling()?.value === "80")
      await waitFor(() => selected() === "New Ball" && tab() === "New Ball" && iconsMatch() && description()?.value === "New text!\\nSecond line.")
      shortcut("e")
      await waitFor(() => status("已导出"))
      await openModule("商店编辑器")
      await waitFor(() => document.querySelector('.shop-stock tr:nth-child(3) .world-choice')?.textContent.includes("New Ball"))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })()`)
    fs.writeFileSync(path.join(os.tmpdir(), "rb-studio-shop.png"), (await window.capturePage()).toPNG())
    await window.webContents.executeJavaScript(`(async () => {
      document.querySelector('.activity-item[title="技能编辑器"]').click()
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      if (document.querySelector('.move-fields input[aria-label="威力"]')?.value !== "120") throw new Error("Missing move power")
    })()`)
    await checkTheme(window, "dark")
    if (importArtworkArchive(fs.readFileSync(exportedIcon)) !== replacement) throw new Error("Unexpected icon ZIP export")
    const bytes = fs.readFileSync(output)
    const shops = readWorld(bytes).stocks
    if (shops[0]?.join() !== "1,2,1" || shops[1]?.join() !== "1,2") throw new Error("Unexpected shop export")
    const stockOffset = bytes.readUInt32LE(0x211610) - 0x08000000
    if (stockOffset !== profile.freeStart + 24) throw new Error("Shop overlaps the description")
    bytes.set(base.subarray(0x211610, 0x211614), 0x211610)
    bytes.set(base.subarray(stockOffset, stockOffset + 8), stockOffset)
    const movePower = moveOffset(1, "power")
    if (bytes.readUInt16LE(movePower) !== 120) throw new Error("Unexpected move export")
    bytes[movePower] = base[movePower]!
    if (bytes[profile.speciesStart] !== 88 ||
      (bytes[itemOffset(1, "price")]! | (bytes[itemOffset(1, "price") + 1]! << 8)) !== 30000 ||
      bytes[itemOffset(1, "flingPower")] !== 80 || fs.statSync(filename).size > 1024) throw new Error("Unexpected project export")
    const items = readItems(bytes)
    if (items[1]?.name !== "New Ball" || items[1]?.description !== "New text!\nSecond line." || items[0]?.description !== "A\nB") {
      throw new Error("Unexpected item text export")
    }
    for (const [offset, size] of [[itemOffset(1, "name"), 14], [itemOffset(1, "description"), 4], [profile.freeStart, 23]] as const) {
      bytes.set(base.subarray(offset, offset + size), offset)
    }
    bytes[profile.speciesStart] = 45
    bytes[itemOffset(1, "price")] = 45
    bytes[itemOffset(1, "price") + 1] = 45
    bytes[itemOffset(1, "flingPower")] = 45
    if (!bytes.equals(base)) throw new Error("Unexpected extra changes")
    fs.writeFileSync(path.join(os.tmpdir(), "rb-studio-project.png"), (await window.capturePage()).toPNG())
    await window.webContents.executeJavaScript('document.querySelector(".move-fields button").click()')
    window.close()
    await new Promise(resolve => setTimeout(resolve, 350))
    if (!closeGuardShown || window.isDestroyed()) throw new Error("Unsaved project closed without confirmation")
    await window.webContents.executeJavaScript('window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }))')
    const clean = await window.webContents.executeJavaScript('document.querySelector(".statusbar").textContent.includes("已保存")')
    if (!clean) throw new Error("Undo did not restore saved revision")
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
}

async function checkTheme(window: BrowserWindow, name: Theme) {
  const appearance = await window.webContents.executeJavaScript(`(() => {
    const root = document.documentElement
    const value = key => getComputedStyle(root).getPropertyValue(key).trim()
    const fontSize = selector => getComputedStyle(document.querySelector(selector)).fontSize
    return {
      theme: root.dataset.theme,
      background: value("--surface-canvas"),
      color: value("--surface-chrome"),
      symbolColor: value("--text-primary"),
      consistent: [".menu-trigger", ".panel-heading", ".tree-item", ".editor-tab", ".search-box input"].every(
        selector => !document.querySelector(selector) || fontSize(selector) === value("--font-body")
      )
    }
  })()`)
  const expected = windowThemes[name]
  if (appearance.theme !== name || !appearance.consistent || appearance.background !== expected.background ||
    appearance.color !== expected.color || appearance.symbolColor !== expected.symbolColor ||
    window.getBackgroundColor().toLowerCase() !== expected.background) {
    throw new Error(`Unexpected ${name} theme: ${JSON.stringify(appearance)}`)
  }
}

app.whenReady().then(async () => {
  const options = createWindowOptions({
    width: 1440,
    height: 900,
    show: false,
  })
  options.webPreferences = { ...options.webPreferences, partition: "studio-smoke", backgroundThrottling: false }
  const window = new BrowserWindow(options)
  registerWindowTheme(window)

  const errors: string[] = []
  window.webContents.on("console-message", event => {
    if (event.level === "error") errors.push(event.message)
  })

  function loadStudio() {
    if (process.env.RB_STUDIO_URL) return window.loadURL(process.env.RB_STUDIO_URL)
    return window.loadFile(appPaths.renderer)
  }
  await loadStudio()
  await new Promise(resolve => setTimeout(resolve, 700))

  const result = await window.webContents.executeJavaScript(`({
    title: document.title,
    menus: document.querySelectorAll(".menu-trigger").length,
    modules: document.querySelectorAll(".activity-main .activity-item").length,
    workspace: document.querySelector(".explorer-empty")?.textContent.trim(),
    hasWorkspace: document.querySelector(".editor-area .workspace")?.clientHeight > 0,
    hasRuntime: Boolean(window.RBStudioDesktop?.versions?.electron)
  })`)

  if (result.title !== "RB Studio" || result.menus !== 4 || result.modules < 10 ||
    result.workspace !== "未打开工程" || !result.hasWorkspace || !result.hasRuntime) {
    throw new Error(`Unexpected shell state: ${JSON.stringify(result)}`)
  }

  await checkTheme(window, "dark")
  const screenshot = path.join(os.tmpdir(), "rb-studio-smoke.png")
  fs.writeFileSync(screenshot, (await window.capturePage()).toPNG())

  const switchTheme = async () => window.webContents.executeJavaScript(`(async () => {
    const viewMenu = Array.from(document.querySelectorAll(".menu-trigger")).find(button => button.textContent.trim() === "视图")
    viewMenu.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    const themeAction = Array.from(document.querySelectorAll(".menu-action")).find(button => button.textContent.trim().endsWith("主题"))
    themeAction.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })()`)

  await window.webContents.executeJavaScript(`(async () => {
    const afterUpdate = () => new Promise(resolve => setTimeout(resolve, 0))
    const modules = document.querySelectorAll(".activity-main .activity-item")
    const initial = document.querySelector(".activity-main .active")
    const other = Array.from(modules).find(button => button !== initial)
    other.click()
    await afterUpdate()
    if (document.querySelector(".explorer .panel-heading span").textContent !== other.textContent.trim() ||
      document.querySelector(".editor-tab, .explorer .tree-item, .search-box")) {
      throw new Error("Unexpected navigation before opening a project")
    }
    initial.click()
    document.querySelector(".explorer .icon-button").click()
    await afterUpdate()
    document.querySelector(".inspector .icon-button").click()
    const viewMenu = Array.from(document.querySelectorAll(".menu-trigger")).find(button => button.textContent.trim() === "视图")
    viewMenu.click()
    await afterUpdate()
    const reset = Array.from(document.querySelectorAll(".menu-action")).find(button => button.textContent.trim() === "重置布局")
    reset.click()
    await afterUpdate()
    if (!document.querySelector(".inspector").clientWidth || !document.querySelector(".explorer").clientWidth) {
      throw new Error("Reset layout did not restore both panels")
    }
  })()`)
  await switchTheme()
  await checkTheme(window, "light")
  await loadStudio()
  await checkTheme(window, "light")
  await window.webContents.executeJavaScript(`(async () => {
    document.querySelector(".activity-footer button").click()
    const deadline = performance.now() + 3000
    while (performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 50))
      const dialog = document.querySelector(".el-dialog")
      if (!dialog?.clientWidth || dialog.closest(".el-overlay").getAnimations({ subtree: true }).length) continue
      const panel = getComputedStyle(document.querySelector(".explorer"))
      if (getComputedStyle(dialog).backgroundColor !== panel.backgroundColor) {
        throw new Error("Dialog does not match the active theme")
      }
      return
    }
    throw new Error("About dialog did not open")
  })()`)
  const lightScreenshot = path.join(os.tmpdir(), "rb-studio-smoke-light.png")
  fs.writeFileSync(lightScreenshot, (await window.capturePage()).toPNG())
  await loadStudio()
  await switchTheme()
  await checkTheme(window, "dark")
  if (!process.env.RB_STUDIO_URL) await checkProject(window)
  if (errors.length) {
    throw new Error(`Renderer errors: ${errors.join(" | ")}`)
  }

  console.log(JSON.stringify({ ...result, screenshot, lightScreenshot }))
  app.quit()
}).catch(error => {
  console.error(error)
  app.exit(1)
})

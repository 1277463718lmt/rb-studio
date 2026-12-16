import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { app, BrowserWindow } from "electron"
import { profile } from "#core/profiles/run-bun.js"
import { readSpecies } from "#core/pokemon/stats.js"
import { itemOffset, readItems } from "#core/item/items.js"
import { registerWindowTheme } from "#electron/ipc/window-theme.js"
import { registerProject } from "#electron/ipc/project.js"
import { appPaths } from "#electron/paths.js"
import { createWindowOptions, windowThemes } from "#electron/window-options.js"
import type { Theme } from "#shared/ipc/desktop.js"
import { setTestItemIcon } from "./item-fixture.js"

app.disableHardwareAcceleration()

async function checkProject(window: BrowserWindow) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "rb-studio-smoke-"))
  const filename = path.join(directory, "smoke.rbproj")
  const output = path.join(directory, "smoke.gba")
  const base = new Uint8Array(profile.size).fill(45)
  const names = Array.from({ length: profile.speciesCount }, (_, index) => ({ id: index + 1, name: `物种 ${index + 1}`, code: `Species${index + 1}` }))
  for (let id = 0; id < profile.itemCount; id += 1) {
    const offset = profile.itemStart + id * profile.itemStride
    base.set(id === 1 ? [0xca, 0xe3, 0xdf, 0x1b, 0, 0xbc, 0xd5, 0xe0, 0xe0, 0xff] : [0xbb, 0xff], offset)
  }
  setTestItemIcon(base, 1)
  let closeGuardShown = false
  registerProject(window, {
    showSaveDialog: async options => ({ filePath: options.defaultPath?.endsWith(".gba") ? output : filename }),
    showOpenDialog: async () => ({ filePaths: [filename] }),
    showMessageBoxSync: () => {
      closeGuardShown = true
      return 0
    },
  }, async () => ({ base, species: readSpecies(base, names), items: readItems(base) }))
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
      document.querySelector('.activity-item[title="道具编辑器"]').click()
      await waitFor(() => document.querySelector(".explorer .panel-heading span").textContent === "道具")
      if (document.querySelector(".resource-modified, .studio-change")) throw new Error("Species changes leaked into items")
      shortcut("k")
      await waitFor(() => document.activeElement === search)
      filter("0000")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 1 && document.querySelector(".resource-name")?.textContent === "A")
      for (const keyword of ["POKE", "精灵球"]) {
        filter(keyword)
        await waitFor(() => document.querySelectorAll(".explorer-resource").length === 1 && document.querySelector(".resource-name")?.textContent === "精灵球")
        if (document.querySelector(".explorer-resource").title !== "精灵球 · Poké Ball") throw new Error("Missing original item name")
        filter("missing")
        await waitFor(() => document.querySelector(".explorer-empty"))
      }
      filter("0001")
      await waitFor(() => document.querySelector(".resource-name")?.textContent === "精灵球")
      document.querySelector(".explorer-resource").click()
      const price = () => document.querySelector('.item-fields input[aria-label="价格"]')
      const fling = () => document.querySelector('.item-fields input[aria-label="投掷伤害"]')
      await waitFor(() => selected() === "精灵球" && tab() === "Poké Ball" && price()?.value === "11565" && fling()?.value === "45")
      const preview = () => document.querySelector(".item-preview")?.getContext("2d").getImageData(0, 0, 1, 1).data.join(",")
      await waitFor(() => preview() === "255,0,0,255")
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
      shortcut("z")
      await waitFor(() => fling()?.value === "45" && status("2 处修改"))
      shortcut("y")
      await waitFor(() => fling()?.value === "80" && status("3 处修改"))
      document.querySelector(".menu-trigger").click()
      await waitFor(() => document.querySelector(".menu-action"))
      Array.from(document.querySelectorAll(".menu-action")).find(button => button.textContent.includes("保存工程")).click()
      await waitFor(() => status("工程已保存"))
      shortcut("o")
      await waitFor(() => !status("工程已保存") && !status("正在处理") && price()?.value === "30000" && fling()?.value === "80")
      await waitFor(() => selected() === "精灵球" && tab() === "Poké Ball" && preview() === "255,0,0,255")
      shortcut("e")
      await waitFor(() => status("已导出"))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })()`)
    await checkTheme(window, "dark")
    const bytes = fs.readFileSync(output)
    if (bytes[profile.speciesStart] !== 88 ||
      (bytes[itemOffset(1, "price")]! | (bytes[itemOffset(1, "price") + 1]! << 8)) !== 30000 ||
      bytes[itemOffset(1, "flingPower")] !== 80 || fs.statSync(filename).size > 512) throw new Error("Unexpected project export")
    bytes[profile.speciesStart] = 45
    bytes[itemOffset(1, "price")] = 45
    bytes[itemOffset(1, "price") + 1] = 45
    bytes[itemOffset(1, "flingPower")] = 45
    if (!bytes.equals(base)) throw new Error("Unexpected extra changes")
    fs.writeFileSync(path.join(os.tmpdir(), "rb-studio-project.png"), (await window.capturePage()).toPNG())
    await window.webContents.executeJavaScript('document.querySelector(".item-fields button").click()')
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

  if (result.title !== "RB Studio" || result.menus !== 4 || result.modules < 6 ||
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

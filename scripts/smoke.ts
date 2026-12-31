import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { app, BrowserWindow } from "electron"
import { profile } from "#core/profiles/run-bun.js"
import { formatVersion } from "#core/project/document.js"
import { readSpecies } from "#core/pokemon/stats.js"
import { selectArtwork } from "#core/pokemon/artwork.js"
import { exportPokemonArchive, importPokemonArchive } from "#core/pokemon/artwork-archive.js"
import { readTypeChart } from "#core/pokemon/type-chart.js"
import { itemOffset, readItems } from "#core/item/items.js"
import { encodeMoveName, moveOffset, readMoves } from "#core/move/moves.js"
import { exportArtworkArchive, importArtworkArchive } from "#core/item/artwork-archive.js"
import { packArtwork } from "#core/item/icon.js"
import { registerWindowTheme } from "#electron/ipc/window-theme.js"
import { registerUpdateCommands } from "#electron/ipc/updater.js"
import { registerProject } from "#electron/ipc/project.js"
import { appPaths } from "#electron/paths.js"
import { createWindowOptions, windowThemes } from "#electron/window-options.js"
import type { Theme } from "#shared/ipc/desktop.js"
import { setTestDescriptions, setTestItemIcon } from "./item-fixture.js"
import { readWorld } from "#core/world/records.js"
import { readMaps } from "#core/map/map-repository.js"
import { readTrainer, readTrainerPortraits } from "#core/world/trainers.js"
import { createEditorFixture, setTestTrainer, setTestWild } from "./map-fixture.js"
import { readWild } from "#core/wild/encounters.js"
import { setTestWorld } from "./world-fixture.js"
import { setTestPokemon, setTestPokemonArtwork } from "./pokemon-fixture.js"
import { createUpdateSimulation, packageVersion, updateFixture } from "./update-fixture.js"
import { loadChangelog } from "./releases.js"

app.disableHardwareAcceleration()
app.commandLine.appendSwitch("disable-renderer-backgrounding")
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows")

async function checkStudio(window: BrowserWindow) {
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
  base[moveOffset(4, "moveType")] = 11
  base[moveOffset(4, "split")] = 1
  base[moveOffset(3, "moveType")] = 11
  setTestPokemon(base)
  new DataView(base.buffer).setUint16(profile.speciesStart + 28, 65, true)
  setTestPokemonArtwork(base)
  const sourcePokemon = path.join(directory, "replacement-pokemon.zip")
  const exportedPokemon = path.join(directory, "pokemon-0001.zip")
  const { details, iconPalette } = readSpecies(base)[0]!
  const artwork = { ...selectArtwork(details), frontSprite: "22".repeat(4096), partyIcon: "22".repeat(1024) }
  fs.writeFileSync(sourcePokemon, exportPokemonArchive(artwork, details, iconPalette))
  for (let id = 0; id < profile.itemCount; id += 1) {
    const offset = profile.itemStart + id * profile.itemStride
    base.set(id === 1 ? [0xca, 0xe3, 0xdf, 0x1b, 0, 0xbc, 0xd5, 0xe0, 0xe0, 0xff] : [0xbb, 0xff], offset)
    base.set([0, 0, id === 0 ? 1 : 6, id === 2 ? 4 : 1], offset + 0x18)
    new DataView(base.buffer).setUint32(offset + 0x1c, id === 2 ? 0x0811daa5 : 0, true)
  }
  for (let id = 514; id <= 581; id += 1) base[itemOffset(id, "pocket")] = 5
  base.set([90, 30], profile.berryStart + 0x0a)
  setTestItemIcon(base, 1)
  setTestDescriptions(base)
  setTestWorld(base)
  setTestWild(base)
  setTestTrainer(base)
  base.fill(0, profile.typeChartStart, profile.typeChartStart + profile.typeCount ** 2 * 2)
  new DataView(base.buffer).setUint16(profile.typeChartStart + (10 * 19 + 12) * 2, 8192, true)
  const leaveChoices = [2, 2, 1, 0]
  const tabChoices = [2, 1, 1, 0, 2, 1]
  let canceledOpens = 2
  let updateAvailable = false
  let installAttempted = false
  registerUpdateCommands(window, "installer", {
    checkForUpdates: async () => updateFixture(updateAvailable),
    downloadUpdate: async () => ["installer.exe"],
    quitAndInstall: () => { installAttempted = true },
  })
  registerProject(window, {
    showSaveDialog: async options => ({ filePath: options.defaultPath === "pokemon-0001.zip" ? exportedPokemon :
      options.defaultPath === "item-0001.zip" ? exportedIcon : options.defaultPath?.endsWith(".gba") ? output : filename }),
    showOpenDialog: async options => {
      if (options.title === "打开工程" && canceledOpens > 0) {
        canceledOpens--
        return { canceled: true, filePaths: [] }
      }
      return { filePaths: [options.title === "替换宝可梦图片" ? sourcePokemon :
        options.filters?.[0]?.extensions.includes("zip") ? sourceIcon : filename] }
    },
    showMessageBoxSync: options => {
      if (options.buttons?.join() !== "保存,不保存,取消" || options.defaultId !== 0 || options.cancelId !== 2) throw new Error("Unexpected leave dialog")
      const choice = options.message.includes("标签") ? tabChoices.shift() : leaveChoices.shift()
      if (choice === undefined) throw new Error("Duplicate leave dialog")
      return choice
    },
  }, async () => ({
    base, species: readSpecies(base), items: readItems(base), moves: readMoves(base), typeChart: readTypeChart(base), world: readWorld(base),
    maps: readMaps(createEditorFixture()), wild: readWild(new DataView(base.buffer)),
    trainers: [readTrainer(new DataView(base.buffer), 1), { ...readTrainer(new DataView(base.buffer), 1), name: "Bob" }],
    trainerPortraits: readTrainerPortraits(new DataView(base.buffer)),
    sprites: [{ width: 16, height: 32, pixels: new Uint8ClampedArray(16 * 32 * 4).fill(255, 11 * 16 * 4, 31 * 16 * 4) }],
  }))
  try {
    const shell = await checkShell(window)
    if (process.env.RB_STUDIO_URL) return shell
    await window.webContents.executeJavaScript(`(async () => {
      const waitFor = async condition => {
        const deadline = performance.now() + 8000
        while (!condition()) {
          if (status("工程操作失败")) throw new Error("Project operation failed: " + document.querySelector(".statusbar").textContent)
          if (performance.now() > deadline) throw new Error("Project timeout: " + condition + " / " + document.querySelector(".statusbar").textContent)
          await new Promise(resolve => setTimeout(resolve, 25))
        }
      }
      const shortcut = (key, shiftKey = false) => window.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey: true, shiftKey }))
      const redo = () => shortcut("Z", true)
      const status = text => document.querySelector(".statusbar").textContent.includes(text)
      const statusColumn = (selector, modified) => {
        const row = document.querySelector(selector)
        const column = row?.lastElementChild
        if (!column?.classList.contains('resource-status') || Boolean(column.querySelector('.resource-modified')) !== modified) return false
        const bounds = column.getBoundingClientRect()
        const style = getComputedStyle(row)
        const width = parseFloat(style.getPropertyValue('--space-2'))
        const rightInset = parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth)
        return bounds.width === width && Math.abs(row.getBoundingClientRect().right - bounds.right - rightInset) < 1
      }
      const fileAction = async label => {
        document.querySelector('.menu-trigger').click()
        await waitFor(() => document.querySelector('.menu-action'))
        return Array.from(document.querySelectorAll('.menu-action')).find(button => button.textContent.includes(label))
      }
      if (!(await fileAction('关闭工程')).disabled) throw new Error('Close enabled without a project')
      if (document.querySelector('.menu-popover').textContent.includes('最近打开')) throw new Error('Unexpected recent projects submenu with no history')
      document.querySelector('.menu-trigger').click()
      const hp = () => document.querySelector('.species-stats input[aria-label="HP"]')
      document.querySelector(".workspace-start button").click()
      await waitFor(() => hp()?.value === "45")
      await waitFor(() => statusColumn('.explorer-resource', false))
      const root = document.documentElement
      const originalTheme = root.dataset.theme
      const pokemonName = () => document.querySelector('.pokemon-details input[aria-label="名称"]')
      const searchBox = document.querySelector(".search-box")
      if (searchBox.querySelector('kbd')?.textContent !== 'Ctrl+F') throw new Error('Incorrect resource search shortcut hint')
      const controls = [pokemonName(), hp(), document.querySelector(".pokemon-type-choice"), document.querySelector(".pokemon-choice"), searchBox]
      const settleStyles = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      for (const theme of ["light", "dark"]) {
        root.dataset.theme = theme
        await settleStyles()
        const tokens = getComputedStyle(root)
        const height = tokens.getPropertyValue("--control-height").trim()
        const { backgroundColor, borderColor } = getComputedStyle(searchBox)
        for (const control of controls) {
          const style = getComputedStyle(control)
          if (style.height !== height || style.backgroundColor !== backgroundColor || style.borderColor !== borderColor) {
            throw new Error("Inconsistent " + theme + " control style for " + control.outerHTML.slice(0, 120))
          }
        }
        for (const control of [pokemonName(), searchBox]) {
          const input = control.querySelector("input") || control
          input.focus()
          await settleStyles()
          const style = getComputedStyle(control)
          if (style.borderColor === borderColor || style.borderColor !== tokens.accentColor || style.outlineStyle === "none") {
            throw new Error("Missing " + theme + " focus indicator on " + control.tagName + ': ' + [document.hasFocus(), input.matches(':focus'), style.borderColor, tokens.accentColor, style.outlineStyle])
          }
          input.blur()
        }
        shortcut("f")
        await waitFor(() => searchBox.contains(document.activeElement))
        document.activeElement.blur()
      }
      root.dataset.theme = originalTheme
      const tab = () => document.querySelector(".editor-tab.active")?.textContent.trim()
      const tabCount = () => document.querySelectorAll('.editor-tab').length
      const tabMenu = () => document.querySelector('.tab-context-menu')
      const tabAction = label => Array.from(tabMenu().querySelectorAll('button')).find(button => button.firstChild.textContent.trim() === label)
      async function openTabMenu(target) {
        target.dispatchEvent(new MouseEvent('contextmenu', {
          bubbles: true, cancelable: true, button: 2, clientX: innerWidth - 1, clientY: innerHeight - 1,
        }))
        await waitFor(() => tabMenu()?.contains(document.activeElement))
        const bounds = tabMenu().getBoundingClientRect()
        if (bounds.right > innerWidth || bounds.bottom > innerHeight) throw new Error('Tab menu extends outside the window')
      }
      const doubleClick = element => element.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      const selected = () => document.querySelector(".explorer-resource.active .resource-name")?.textContent
      if (selected() !== "妙蛙种子" || tab() !== selected() || document.querySelector(".workspace input[type=search]")) {
        throw new Error("Explorer does not own the resource list")
      }
      document.querySelector('.explorer [aria-label="关闭资源管理器"]').click()
      await waitFor(() => !document.querySelector(".explorer").clientWidth)
      shortcut("f")
      await waitFor(() => document.activeElement.matches(".search-box input"))
      const search = () => document.querySelector(".search-box input")
      function filter(text) {
        enterText(search(), text)
      }
      filter("missing")
      await waitFor(() => document.querySelector(".explorer-empty"))
      filter("Pikachu")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 2 && document.querySelector(".explorer-tree").textContent.includes("皮卡丘-Alola"))
      filter("0025")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 1)
      document.querySelector(".explorer-resource").click()
      await waitFor(() => selected() === "皮卡丘" && tab() === selected())
      if (tabCount() !== 1 || !document.querySelector('.editor-tab.preview')) throw new Error('Preview tab was not reused')
      doubleClick(document.querySelector('.explorer-resource.active'))
      await waitFor(() => !document.querySelector('.editor-tab.preview'))
      const pokemonTab = label => Array.from(document.querySelectorAll('.pokemon-tabs button')).find(button => button.textContent === label).click()
      pokemonTab('升级技能')
      await waitFor(() => document.querySelector('.pokemon-levels'))
      filter("#0001")
      await waitFor(() => document.querySelector(".resource-name")?.textContent === "妙蛙种子" && document.querySelector('.resource-id')?.textContent === '#0001')
      search().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }))
      await waitFor(() => tab() === "妙蛙种子")
      if (tabCount() !== 2 || !hp()) throw new Error('Kept tab lost its own view')
      shortcut('Tab')
      await waitFor(() => tab() === '皮卡丘')
      await waitFor(() => selected() === tab())
      await waitFor(() => document.querySelector('.pokemon-levels'))
      document.querySelector('.editor-tab.preview .editor-tab-label').click()
      await waitFor(() => tab() === '妙蛙种子' && hp())
      const backgroundLabel = document.querySelector('.editor-tab:not(.active) .editor-tab-label')
      await openTabMenu(backgroundLabel)
      if (tab() !== '妙蛙种子' || !tabAction('关闭左侧标签').disabled || tabAction('关闭右侧标签').disabled) {
        throw new Error('Tab menu did not target the background tab')
      }
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await waitFor(() => !tabMenu() && document.activeElement === backgroundLabel)
      document.querySelector('.editor-tab:not(.active)').dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true }))
      await waitFor(() => tabCount() === 1 && tab() === '妙蛙种子')
      hp().focus()
      hp().value = "88"
      hp().dispatchEvent(new Event("change"))
      await waitFor(() => status("未保存") && status("1 处修改"))
      if (!document.querySelector('.editor-tab.dirty:not(.preview)')) throw new Error('Editing did not keep the preview')
      document.querySelector('.editor-tab.active .editor-tab-close').click()
      await Promise.resolve()
      await waitFor(() => !status('正在处理') && hp()?.value === '88' && tabCount() === 1 && document.querySelector('.editor-tab.dirty'))
      shortcut('w')
      await waitFor(() => !tabCount() && !selected() && document.querySelector('.workspace-empty') && status('已保存'))
      shortcut('z')
      await waitFor(() => hp()?.value === '88' && tabCount() === 1 && document.querySelector('.editor-tab.dirty'))
      document.querySelector('.editor-tab.active').dispatchEvent(new MouseEvent('auxclick', { button: 1, bubbles: true }))
      await waitFor(() => !tabCount() && status('已保存'))
      shortcut('z')
      await waitFor(() => hp()?.value === '88' && document.querySelector('.editor-tab.dirty'))
      enterText(hp(), '89')
      const closeTabAction = await fileAction('关闭当前标签')
      closeTabAction.click()
      await waitFor(() => !tabCount() && status('已保存'))
      document.querySelector('.studio-change').click()
      await waitFor(() => hp()?.value === '89' && !document.querySelector('.editor-tab.dirty'))
      shortcut('z')
      await waitFor(() => hp()?.value === '88' && status('未保存') && document.querySelector('.editor-tab.dirty'))
      await waitFor(() => document.querySelector('.species-stats h2 strong')?.textContent === '313' && document.querySelector('.species-stats meter')?.value === 88)
      await waitFor(() => statusColumn('.explorer-resource.active', true))
      filter("Test1233")
      await waitFor(() => document.querySelector(".resource-name")?.textContent === "Test1233")
      document.querySelector(".explorer-resource").click()
      await waitFor(() => tab() === "Test1233")
      await openTabMenu(document.querySelector('.editor-tab.preview'))
      tabAction('保留标签').click()
      await waitFor(() => !tabMenu() && !document.querySelector('.editor-tab.preview'))
      filter('0025')
      await waitFor(() => document.querySelector('.resource-name')?.textContent === '皮卡丘')
      document.querySelector('.explorer-resource').click()
      await waitFor(() => tabCount() === 3 && tab() === '皮卡丘')
      await openTabMenu(document.querySelector('.tab-strip'))
      tabAction('关闭已保存的标签').click()
      await waitFor(() => tabCount() === 1 && tab() === '妙蛙种子' && hp()?.value === '88' && status('未保存'))
      await openTabMenu(document.querySelector('.editor-tab'))
      if (!tabAction('关闭已保存的标签').disabled) throw new Error('Unsaved tab treated as saved')
      tabAction('关闭所有标签').click()
      await waitFor(() => !tabMenu() && !status('正在处理') && tabCount() === 1 && status('未保存'))
      await openTabMenu(document.querySelector('.editor-tab'))
      tabAction('关闭所有标签').click()
      await waitFor(() => !tabCount() && status('已保存'))
      document.querySelector(".studio-change").click()
      await waitFor(() => hp()?.value === '89')
      shortcut('z')
      await waitFor(() => selected() === "妙蛙种子" && !search().value && hp()?.value === "88")
      const rowHeight = document.querySelector(".explorer-resource").offsetHeight
      const openModule = async title => {
        document.querySelector('.activity-item[title="' + title + '"]').click()
        await waitFor(() => document.querySelector('.editor-area[aria-label="' + title + '"] .world-editor'))
      }
      const pickerFilter = label => document.querySelector('.world-picker select[aria-label="筛选' + label + '"]')
      const pick = async (button, text, checkFilters) => {
        button.click()
        await waitFor(() => document.querySelector('.world-picker input'))
        if (checkFilters) await checkFilters()
        enterText(document.querySelector('.world-picker input'), text)
        await waitFor(() => document.querySelectorAll('.world-options button').length === 1)
        document.querySelector('.world-options button').click()
        await waitFor(() => !document.querySelector('.world-picker input'))
      }
      if (pokemonName()?.value !== "Bulbasaur") throw new Error("Translated name replaced the ROM text")
      const icons = selector => Array.from(document.querySelectorAll(selector), icon => icon.dataset.icon).join(',')
      const resourceTypes = () => icons('.explorer-resource.active .type-icon')
      const typeFilter = () => document.querySelector('.explorer select[aria-label="筛选属性"]')
      const splitFilter = () => document.querySelector('.explorer select[aria-label="筛选分类"]')
      const resetFilter = select => choose(select, select.options[0].value)
      const resultCount = () => document.querySelectorAll('.explorer-resource').length
      const filterChanges = () => document.querySelector('.explorer-changes').click()
      if (typeFilter().options.length !== 19 || splitFilter()) throw new Error('Unexpected species filters')
      const openTypes = async () => {
        document.querySelector('.pokemon-type-choice').click()
        await waitFor(() => document.querySelector('.pokemon-type-picker')?.clientWidth)
        return document.querySelector('.pokemon-type-picker')
      }
      const pickTypes = async ids => {
        const picker = await openTypes()
        for (const checkbox of Array.from(picker.querySelectorAll('input:checked'))) {
          checkbox.click()
          await settleStyles()
        }
        for (const id of ids) {
          picker.querySelector('input[value="' + id + '"]').click()
          await settleStyles()
        }
        picker.closest('.el-dialog').querySelector('.pokemon-type-picker-actions .primary').click()
        await waitFor(() => !picker.clientWidth)
      }
      const typePicker = await openTypes()
      if (resourceTypes() !== 'type-normal' || typePicker.querySelectorAll('input').length !== 18 || typePicker.querySelector('input[value="9"]')) {
        throw new Error('Unexpected species type choices')
      }
      typePicker.querySelector('input:checked').click()
      await settleStyles()
      if (!typePicker.closest('.el-dialog').querySelector('.pokemon-type-picker-actions .primary').disabled) {
        throw new Error('Empty type selection can be confirmed')
      }
      for (const id of [12, 0]) {
        typePicker.querySelector('input[value="' + id + '"]').click()
        await settleStyles()
      }
      const thirdType = typePicker.querySelector('input[value="13"]')
      thirdType.click()
      if (!thirdType.disabled || typePicker.querySelectorAll('input:checked').length !== 2 || resourceTypes() !== 'type-normal') {
        throw new Error('Type picker does not limit or defer changes')
      }
      typePicker.closest('.el-dialog').querySelector('.pokemon-type-picker-actions button').click()
      await waitFor(() => !typePicker.clientWidth)
      if (resourceTypes() !== 'type-normal') throw new Error('Canceled type changes were applied')
      await pickTypes([12, 0])
      await waitFor(() => resourceTypes() === 'type-grass,type-normal' && icons('.pokemon-type-choice .type-icon') === 'type-grass,type-normal')
      choose(typeFilter(), '0')
      await waitFor(() => selected() === '妙蛙种子' && icons('.explorer .resource-filter > .type-icon') === 'type-normal')
      choose(typeFilter(), '12')
      filter('妙蛙种子')
      await waitFor(() => selected() === '妙蛙种子' && resultCount() === 1 && typeFilter().querySelector('option[value="12"]').dataset.count === '1')
      filterChanges()
      await waitFor(() => document.querySelector('.explorer-changes').ariaPressed === 'true' && selected() === '妙蛙种子' && resultCount() === 1)
      shortcut('z')
      await waitFor(() => document.querySelector('.explorer-empty') && typeFilter().querySelector('option[value="12"]').dataset.count === '0')
      filterChanges()
      resetFilter(typeFilter())
      filter('')
      await waitFor(() => resourceTypes() === 'type-normal' && status('1 处修改'))
      const dexCategory = () => document.querySelector('.pokemon-dex input[aria-label="图鉴分类"]')
      const assertRestoreIcon = button => {
        if (!button?.querySelector('[data-icon="undo"]') || button.textContent.trim() || button.disabled) {
          throw new Error('Expected an enabled icon-only restore action')
        }
        const probe = document.createElement('span')
        probe.style.color = 'var(--accent)'
        document.body.append(probe)
        const accent = getComputedStyle(probe).color
        probe.remove()
        if (getComputedStyle(button).color !== accent) {
          throw new Error('Incorrect restore color: ' + button.title)
        }
      }
      const resetField = input => {
        const button = input.closest('.editor-field').querySelector('.editor-reset')
        assertRestoreIcon(button)
        button.click()
      }
      const growthControl = label => document.querySelector('.pokemon-growth [aria-label="' + label + '"]')
      const growthValues = [
        ['捕获率', '45', '255'], ['基础经验值', '64', '608'], ['初始亲密度', '70', '0'], ['经验成长类型', '3', '0'],
        ['性别比例', '31', '255'], ['第一蛋组', '1', '9'], ['第二蛋组', '7', '12'], ['孵化周期', '20', '120'],
      ]
      if (!growthValues.every(([label, original]) => growthControl(label)?.value === original)) throw new Error('Unexpected growth defaults')
      enterText(growthControl('基础经验值'), '65536')
      await waitFor(() => growthControl('基础经验值').value === '64' && status('65535'))
      for (const [label, , value] of growthValues) {
        const control = growthControl(label)
        if (control.tagName === 'SELECT') choose(control, value)
        else enterText(control, value)
      }
      await waitFor(() => status('9 处修改') && document.querySelectorAll('.pokemon-growth .editor-reset').length === 8)
      if (growthControl('第一蛋组').selectedOptions[0].textContent !== '水中 3' || growthControl('第二蛋组').selectedOptions[0].textContent !== '水中 2') {
        throw new Error('Unexpected water egg group mapping')
      }
      for (const [label] of growthValues) resetField(growthControl(label))
      await waitFor(() => status('1 处修改') && growthValues.every(([label, original]) => growthControl(label).value === original))
      const mega = document.querySelector('.pokemon-details input[aria-label="Mega 形态"]')
      mega.click()
      await waitFor(() => status("2 处修改") && mega.checked && mega.closest('.editor-field').title === '原值：关闭')
      resetField(mega)
      await waitFor(() => !mega.checked && status('1 处修改'))
      if (dexCategory()) throw new Error('Dex fields duplicated in the profile')
      pokemonTab('图鉴资料')
      const dexDescription = () => document.querySelector('.pokemon-dex textarea[aria-label="图鉴描述"]')
      const linked = () => document.querySelectorAll('.pokemon-dex-links li')
      await waitFor(() => dexDescription()?.value === 'A seed.\\nIt grows.' && linked().length === 2)
      document.querySelector('.pokemon-dex-links summary').click()
      await waitFor(() => linked()[1].clientHeight && linked()[1].textContent.includes('#0906'))
      await pick(document.querySelector('.pokemon-choice[aria-label="全国图鉴编号"]'), "皮卡丘")
      await waitFor(() => dexCategory()?.value === "Mouse" && document.querySelector('.pokemon-choice[aria-label="全国图鉴编号"]').textContent.includes("#0025 皮卡丘") && linked().length === 4)
      if (dexDescription().value !== 'An electric mouse.') throw new Error('Dex text did not follow the mapping')
      enterText(dexDescription(), 'One\\nTwo')
      await waitFor(() => status('3 处修改') && document.querySelector('#text-dexDescription-hint').textContent.includes('2 / 4 行'))
      shortcut('z')
      await waitFor(() => dexDescription()?.value === 'An electric mouse.')
      shortcut('y')
      await settleStyles()
      if (dexDescription()?.value !== 'An electric mouse.') throw new Error('Ctrl+Y should not redo project changes')
      redo()
      await waitFor(() => dexDescription()?.value === 'One\\nTwo')
      resetField(dexDescription())
      await waitFor(() => status('2 处修改') && dexDescription()?.value === 'An electric mouse.')
      enterText(dexCategory(), "Spark")
      await waitFor(() => document.querySelector('.studio-change:last-child')?.textContent.includes("全国图鉴 #0025"))
      shortcut("z")
      await waitFor(() => selected() === "妙蛙种子" && dexCategory()?.value === "Mouse")
      const hoenn = document.querySelector('.pokemon-dex input[aria-label="丰缘图鉴编号"]')
      hoenn.value = "149"
      hoenn.dispatchEvent(new Event("change"))
      await waitFor(() => status('3 处修改') && hoenn.value === '149')
      resetField(hoenn)
      await waitFor(() => hoenn.value === "0")
      resetField(document.querySelector('.pokemon-choice[aria-label="全国图鉴编号"]'))
      await waitFor(() => status("1 处修改") && dexCategory()?.value === "Seed")
      pokemonTab('基础资料')
      await waitFor(() => pokemonName() && !dexDescription())
      enterText(pokemonName(), "Leaf")
      await waitFor(() => selected() === "Leaf" && tab() === "Leaf" && document.querySelector('.pokemon-details strong').textContent === '妙蛙种子')
      await openModule("定点宝可梦编辑器")
      await waitFor(() => document.querySelector('.world-choice').textContent.includes("Leaf"))
      shortcut("z")
      await waitFor(() => selected() === "妙蛙种子" && pokemonName()?.value === "Bulbasaur")
      await pick(document.querySelector('.pokemon-choice[aria-label="第一特性"]'), "#0001")
      await waitFor(() => document.querySelector('.pokemon-choice[aria-label="第一特性"]').textContent.includes("恶臭"))
      shortcut("z")
      await waitFor(() => status("1 处修改"))
      const heldItem = document.querySelector('.pokemon-choice[aria-label="常见道具"]')
      await pick(heldItem, "0001")
      await waitFor(() => heldItem.querySelector('canvas') && status("2 处修改"))
      resetField(heldItem)
      await waitFor(() => !heldItem.querySelector('canvas') && status("1 处修改"))
      pokemonTab("升级技能")
      await waitFor(() => icons('.pokemon-levels .type-icon') === 'type-normal,type-normal')
      if (!document.querySelector('.pokemon-tabs + .pokemon-body')) throw new Error('Unexpected duplicate Pokémon header')
      await pick(document.querySelector('.pokemon-choice[aria-label="添加技能"]'), "拍击", async () => {
        choose(pickerFilter('属性'), '11')
        await waitFor(() => document.querySelectorAll('.world-options button').length === 2)
        choose(pickerFilter('分类'), '1')
        await waitFor(() => icons('.world-options .move-split-icon') === 'move-special' && document.querySelector('.world-options small').textContent === '#0004')
        document.querySelector('.resource-picker-summary button').click()
        await waitFor(() => !pickerFilter('属性').selectedIndex && !pickerFilter('分类').selectedIndex)
      })
      await waitFor(() => document.querySelectorAll('.pokemon-levels tbody tr').length === 3)
      shortcut("z")
      pokemonTab("可学习技能")
      await waitFor(() => document.querySelector('.pokemon-checks .type-icon'))
      const learnsetType = document.querySelector('.pokemon-lists select[aria-label="筛选属性"]')
      choose(learnsetType, '11')
      await waitFor(() => document.querySelectorAll('.pokemon-checks input').length === 2)
      resetFilter(learnsetType)
      await waitFor(() => document.querySelectorAll('.pokemon-checks input').length === ${profile.moveCount})
      document.querySelector('.pokemon-checks input').click()
      await waitFor(() => status("2 处修改"))
      shortcut("z")
      pokemonTab("进化")
      await waitFor(() => document.querySelectorAll('.pokemon-evolutions tbody tr').length === 10)
      choose(document.querySelector('.pokemon-evolutions select'), "4")
      await waitFor(() => document.querySelector('.world-picker input'))
      enterText(document.querySelector('.world-picker input'), "0025")
      await waitFor(() => document.querySelectorAll('.world-options button').length === 1)
      document.querySelector('.world-options button').click()
      await waitFor(() => document.querySelector('.pokemon-evolutions .pokemon-choice')?.textContent.includes("皮卡丘"))
      shortcut("z")
      await waitFor(() => status("1 处修改"))
      pokemonTab('分布地点')
      await waitFor(() => document.querySelector('.wild-distribution button'))
      const distribution = document.querySelector('.wild-distribution')
      const distributionStyle = getComputedStyle(distribution)
      if (!parseFloat(distributionStyle.paddingTop) || !parseFloat(distributionStyle.paddingInlineStart) || !parseFloat(getComputedStyle(distribution.querySelector('button')).paddingInlineStart)) {
        throw new Error('Encounter distribution needs panel and row padding')
      }
      pokemonTab("基础资料")
      await waitFor(() => hp() && pokemonName() && document.querySelectorAll('.pokemon-frames canvas').length === 2 && document.querySelectorAll('.pokemon-party canvas').length === 2)
      if (Array.from(document.querySelectorAll('.pokemon-tabs button')).some(button => button.textContent === "图片")) throw new Error("Unexpected artwork tab")
      const editor = document.querySelector('.pokemon-editor')
      const body = editor.querySelector('.pokemon-body')
      const profile = editor.querySelector('.pokemon-profile')
      const artwork = editor.querySelector('.pokemon-artwork')
      const details = editor.querySelector('.pokemon-details')
      const stats = editor.querySelector('.species-stats')
      const traits = editor.querySelector('.pokemon-traits')
      const growth = editor.querySelector('.pokemon-growth')
      const typeChoice = details.querySelector('.pokemon-type-choice')
      await pickTypes([13, 14])
      await waitFor(() => typeChoice.closest('.editor-field').querySelector('.editor-reset'))
      for (const width of [404, 744, 844]) {
        editor.style.width = width + 'px'
        await settleStyles()
        if (typeChoice.scrollWidth > typeChoice.clientWidth || typeChoice.getBoundingClientRect().right > details.getBoundingClientRect().right) {
          throw new Error('Unexpected Pokémon type layout at ' + width + 'px: ' + [typeChoice.scrollWidth, typeChoice.clientWidth])
        }
        const aligned = width < 744 ? details.offsetLeft === artwork.offsetLeft && details.offsetTop < artwork.offsetTop :
          details.offsetLeft < artwork.offsetLeft && details.offsetTop === artwork.offsetTop && stats.offsetTop === traits.offsetTop
        if (!aligned || stats.offsetLeft !== details.offsetLeft || traits.offsetLeft !== artwork.offsetLeft || growth.offsetTop <= traits.offsetTop ||
          body.scrollWidth > body.clientWidth || profile.scrollWidth > profile.clientWidth) {
          throw new Error('Unexpected profile layout at ' + width + 'px: ' + [aligned, editor.clientWidth, body.clientWidth, body.scrollWidth, profile.clientWidth, profile.scrollWidth, details.offsetLeft, artwork.offsetLeft, stats.offsetLeft, traits.offsetLeft])
        }
      }
      editor.style.removeProperty('width')
      resetField(typeChoice)
      await waitFor(() => icons('.pokemon-type-choice .type-icon') === 'type-normal' && status('1 处修改'))
      await pickTypes([11])
      await waitFor(() => resourceTypes() === 'type-water' && status('3 处修改'))
      shortcut('z')
      await waitFor(() => resourceTypes() === 'type-normal' && status('1 处修改'))
      const artButton = label => Array.from(document.querySelectorAll('.pokemon-artwork button')).find(button => button.textContent === label)
      const firstPixel = selector => document.querySelector(selector)?.getContext("2d").getImageData(0, 0, 1, 1).data.join(",")
      const nextFrame = document.querySelector('.pokemon-frames figcaption button')
      nextFrame.click()
      await waitFor(() => firstPixel('.pokemon-frames canvas') === '0,255,0,255' && nextFrame.textContent === '2/2')
      nextFrame.click()
      artButton("闪光").click()
      await waitFor(() => firstPixel('.pokemon-frames canvas') === '0,0,255,255')
      const originalConfirm = window.confirm
      window.confirm = () => true
      artButton("替换图片").click()
      await waitFor(() => status("3 处修改") && firstPixel('.pokemon-frames canvas') === '0,255,0,255' && firstPixel('.explorer-resource.active canvas') === '0,255,0,255')
      artButton("导出图片").click()
      await waitFor(() => document.querySelector('.pokemon-artwork [role="status"]')?.textContent.includes("pokemon-0001.zip"))
      const textAction = (selector, label) => {
        const button = document.querySelector(selector)
        if (button?.innerText.trim() !== label || button.querySelector('.app-icon')) throw new Error('Expected text-only action: ' + label)
        return button
      }
      textAction('.pokemon-artwork .restore-button', '还原').click()
      artButton("普通").click()
      window.confirm = originalConfirm
      await waitFor(() => status("1 处修改") && firstPixel('.pokemon-frames canvas') === '255,0,0,255' && hp()?.value === "88")
      document.querySelector('.activity-item[title="属性克制编辑器"]').click()
      await waitFor(() => document.querySelectorAll('.type-chart tbody button').length === 361)
      const columns = icons('.type-chart thead .type-icon')
      if (columns !== icons('.type-chart tbody th .type-icon') || new Set(columns.split(',')).size !== 18 ||
        document.querySelector('.type-chart thead th:nth-child(11) .type-icon')) throw new Error('Incorrect type chart headers')
      filter("火 草")
      await waitFor(() => document.querySelectorAll('.explorer-resource').length === 1)
      document.querySelector('.explorer-resource').click()
      const activeCell = () => document.querySelector('.type-chart [aria-current="true"]')
      await waitFor(() => activeCell()?.textContent === "2" && selected() === "火 → 草")
      const chartControlsWidth = () => document.querySelector('.type-chart-controls').offsetWidth
      const originalControlsWidth = chartControlsWidth()
      if (document.querySelector('.type-chart-reset')) throw new Error('Unmodified cell should not show restore')
      if (icons('.type-chart-tools .type-icon') !== 'type-fire,type-grass') throw new Error('Incorrect attack or defense type')
      activeCell().click()
      await waitFor(() => activeCell().textContent === "0" && status("2 处修改"))
      activeCell().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true }))
      await waitFor(() => activeCell().textContent === "2" && status("1 处修改"))
      document.querySelector('.type-chart-options [value="0.5"]').click()
      await waitFor(() => document.querySelector('.studio-change')?.textContent.includes("火 → 草"))
      activeCell().dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }))
      await waitFor(() => selected() === "火 → 电" && document.activeElement === activeCell())
      document.querySelector('.studio-change').click()
      await waitFor(() => activeCell().textContent === "0.5")
      const resetCell = document.querySelector('.type-chart-reset[aria-label="还原此格"]')
      assertRestoreIcon(resetCell)
      if (chartControlsWidth() !== originalControlsWidth) throw new Error('Restore should not resize type chart controls')
      resetCell.click()
      await waitFor(() => status("1 处修改") && activeCell().textContent === "2" && !document.querySelector('.type-chart-reset'))
      document.querySelector('.activity-item[title="地图编辑器"]').click()
      await waitFor(() => tab() === "橙华市 · #0-0" && document.querySelectorAll('.map-group').length === 3)
      shortcut("f")
      await waitFor(() => document.activeElement.matches('input[aria-label="搜索地图"]'))
      const mapSearch = document.activeElement
      enterText(mapSearch, "Granite Cave")
      await waitFor(() => document.querySelectorAll('.map-tree .explorer-resource').length === 3)
      enterText(mapSearch, "石之洞窟B2F")
      await waitFor(() => document.querySelectorAll('.map-tree .explorer-resource').length === 1)
      enterText(mapSearch, "#5")
      await waitFor(() => document.querySelector(".explorer-empty"))
      enterText(mapSearch, "#55")
      await waitFor(() => document.querySelectorAll('.map-tree .explorer-resource').length === 3)
      enterText(mapSearch, "#24-9")
      await waitFor(() => document.querySelectorAll('.map-tree .explorer-resource').length === 1)
      mapSearch.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }))
      await waitFor(() => selected() === "石之洞窟B2F" && tab() === "石之洞窟B2F · #24-9")
      const mapCanvas = () => document.querySelector('.map-sheet canvas')
      await waitFor(() => mapCanvas()?.width === 480 && mapCanvas().clientHeight > 0)
      const sample = () => mapCanvas().getContext('2d').getImageData(17, 0, 1, 1).data.join(',')
      await waitFor(() => sample() === '0,0,255,255')
      mapCanvas().dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowRight'}))
      await waitFor(() => document.querySelector('.map-readout')?.textContent.includes('图块 #512'))
      const brushButton = () => document.querySelector('.map-toolbar [aria-label="绘制图块"]')
      const activeBrush = () => document.querySelector('.map-library-sheet [aria-pressed="true"]')?.getAttribute('aria-label')
      await waitFor(() => document.querySelector('.inspector .map-library')?.clientHeight && activeBrush() === '选择图块 #0')
      const libraryTile = id => document.querySelector('.map-library [aria-label="选择图块 #' + id + '"]')
      const chosenTiles = () => Array.from(document.querySelectorAll('.map-library-sheet [aria-pressed="true"]'), tile => tile.title).join(',')
      if (document.querySelector('.map-library [aria-label="缩略图大小"]')) throw new Error('Unexpected tile size control')
      const extendBrush = id => libraryTile(id).dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
      if (document.querySelectorAll('.map-library-sheet').length !== 1 || document.querySelector('.map-library .tree-heading')) {
        throw new Error('Expected one continuous tile library')
      }
      libraryTile(0).click()
      extendBrush(520)
      await waitFor(() => chosenTiles() === '图块 #0,图块 #512,图块 #519,图块 #520')
      libraryTile(512).click()
      await waitFor(() => chosenTiles() === '图块 #512')
      extendBrush(521)
      await waitFor(() => document.querySelector('.map-pattern')?.textContent.includes('2 × 2'))
      extendBrush(522)
      libraryTile(522).closest('.map-library-sheet').dispatchEvent(new MouseEvent('mouseleave'))
      await waitFor(() => document.querySelector('.map-pattern')?.textContent.includes('3 × 2'))
      const stampPreview = document.querySelector('.map-pattern canvas')
      if (stampPreview.width !== 48 || stampPreview.height !== 32 || !libraryTile(522).matches('.edge-right.edge-bottom') ||
          chosenTiles() !== '图块 #512,图块 #513,图块 #514,图块 #520,图块 #521,图块 #522') {
        throw new Error('The active stamp should retain its six tiles, outline and 3 × 2 preview')
      }
      document.querySelector('.map-library [aria-label="选择图块 #512"]').click()
      await waitFor(() => chosenTiles() === '图块 #512' && !document.querySelector('.map-pattern') && brushButton().getAttribute('aria-pressed') === 'true')
      document.querySelector('.map-library [aria-label="选择图块 #0"]').click()
      await waitFor(() => activeBrush() === '选择图块 #0')
      document.querySelector('.map-readout button').click()
      await waitFor(() => activeBrush() === '选择图块 #512')
      document.querySelector('.inspector [aria-label="关闭属性检查器"]').click()
      await waitFor(() => !document.querySelector('.inspector').clientWidth)
      brushButton().click()
      await waitFor(() => document.querySelector('.map-library')?.clientWidth && activeBrush() === '选择图块 #512')
      const collisionTool = () => document.querySelector('.map-toolbar [aria-label="碰撞 / 高度"]')
      collisionTool().click()
      await waitFor(() => document.querySelector('.inspector .map-collision')?.clientWidth && !document.querySelector('.map-library').clientWidth)
      document.querySelector('.map-subnav [aria-label="更多操作"]').click()
      await waitFor(() => document.querySelector('.map-subnav .context-popup:popover-open'))
      document.querySelector('.map-subnav .context-popup button').click()
      await waitFor(() => document.querySelector('.inspector-scoped .inspector-body')?.clientWidth && !document.querySelector('.map-collision').clientWidth)
      document.querySelector('[aria-label="返回属性检查器"]').click()
      await waitFor(() => document.querySelector('.map-collision').clientWidth)
      if (document.querySelectorAll('.map-heights button').length !== 16) throw new Error('Incomplete collision heights')
      await waitFor(() => document.querySelector('.map-collision-status').textContent.includes('原始碰撞值 2'))
      const paintAction = label => Array.from(document.querySelectorAll('.map-modes button')).find(button => button.textContent.trim() === label)
      paintAction('仅高度').click()
      await waitFor(() => paintAction('可通行').disabled)
      document.querySelector('.map-heights [aria-label="高度 15"]').click()
      await waitFor(() => document.querySelector('.map-collision-status').textContent.includes('高度 15'))
      paintAction('同时').click()
      await waitFor(() => !paintAction('不可通行').disabled)
      paintAction('不可通行').click()
      document.querySelector('.map-heights [aria-label="高度 0"]').click()
      await waitFor(() => document.querySelector('.map-collision-status').textContent.includes('不可通行 · 高度 0'))
      document.querySelector('.map-readout button').click()
      await waitFor(() => document.querySelector('.map-readout').textContent.includes('原始碰撞值 2') && status('1 处修改'))
      document.querySelector('.map-inspector-tabs button:first-child').click()
      await waitFor(() => document.querySelector('.map-library')?.clientWidth && collisionTool().getAttribute('aria-pressed') === 'false')
      document.querySelector('.map-inspector-tabs button:nth-child(2)').click()
      await waitFor(() => collisionTool().getAttribute('aria-pressed') === 'true')
      document.querySelector('.map-toolbar [aria-label="查看"]').click()
      document.querySelector('.map-inspector-tabs button:last-child').click()
      await waitFor(() => document.querySelector('.map-parts')?.clientWidth && !document.querySelector('.map-library').clientWidth)
      document.querySelectorAll('.map-parts button')[4].click()
      await waitFor(() => document.querySelector('.map-colors').textContent.includes('色板 #6') && document.querySelectorAll('.map-swatches span').length === 16)
      choose(document.querySelector('[aria-label="地图图层"]'), 'lower')
      await waitFor(() => sample() === '0,255,0,255' && document.querySelector('.map-colors').textContent.includes('色板 #0'))
      document.querySelector('.map-inspector-tabs button:first-child').click()
      document.querySelector('.map-toolbar [aria-label="网格"]').click()
      const zoomControl = document.querySelector('[aria-label="地图缩放"]')
      const fitIcon = () => document.querySelector('.map-zoom > [data-icon="map-fit"]')
      if (!zoomControl.querySelector('option[value="0"][aria-label="适应窗口"] [data-icon="map-fit"]')) {
        throw new Error('Missing fit-to-window option icon')
      }
      choose(zoomControl, '2')
      await waitFor(() => !fitIcon() && document.querySelector('.map-sheet.show-grid') && mapCanvas().clientWidth === 960)
      await settleStyles()
      const bounds = mapCanvas().getBoundingClientRect()
      const clientX = Math.round(bounds.left + 320)
      const clientY = Math.round(bounds.top + 256)
      const zoomView = document.querySelector('.map-viewport')
      const timeline = []
      zoomView.addEventListener('scroll', () => timeline.push([zoomView.scrollLeft, zoomView.scrollTop]))
      function wheelMap(deltaY) {
        const event = new WheelEvent('wheel', { clientX, clientY, deltaY, bubbles: true, cancelable: true })
        mapCanvas().dispatchEvent(event)
        if (!event.defaultPrevented) throw new Error('Map wheel leaked into page scrolling')
      }
      wheelMap(-100)
      await waitFor(() => zoomControl.value === '2.5' && mapCanvas().clientWidth === 1200)
      await settleStyles()
      const enlarged = mapCanvas().getBoundingClientRect()
      if (Math.abs(clientX - enlarged.left - (clientX - bounds.left) * 1.25) > 1 ||
          Math.abs(clientY - enlarged.top - (clientY - bounds.top) * 1.25) > 1) {
        throw new Error('Map zoom lost its pointer anchor: ' + [bounds.left, bounds.top, enlarged.left, enlarged.top, clientX, clientY, zoomView.clientHeight, zoomView.scrollHeight, zoomView.clientWidth, zoomView.scrollWidth, zoomView.scrollLeft, zoomView.scrollTop, JSON.stringify(timeline)])
      }
      wheelMap(100)
      await waitFor(() => zoomControl.value === '2' && Math.abs(mapCanvas().getBoundingClientRect().left - bounds.left) <= 1)
      const zoomKey = key => mapCanvas().dispatchEvent(new KeyboardEvent('keydown', { key }))
      zoomKey('+')
      await waitFor(() => zoomControl.value === '2.5')
      zoomKey('-')
      await waitFor(() => zoomControl.value === '2')
      zoomKey('0')
      await waitFor(() => zoomControl.value === '0' && fitIcon()?.clientWidth && mapCanvas().clientWidth < 960)
      if (!document.querySelector('.map-readout').textContent.includes('图块 #512')) throw new Error('Zoom changed map selection')
      doubleClick(document.querySelector('.map-tree .explorer-resource.active'))
      choose(zoomControl, '3')
      await waitFor(() => mapCanvas().clientWidth === 1440 && !document.querySelector('.editor-tab.active.preview'))
      document.querySelector('.map-viewport').scrollTo(120, 100)
      const mapTabCount = tabCount()
      enterText(mapSearch, '0-0')
      await waitFor(() => document.querySelector('.map-tree .explorer-resource')?.textContent.includes('橙华市'))
      document.querySelector('.map-tree .explorer-resource').click()
      await waitFor(() => tab() === '橙华市 · #0-0' && tabCount() === mapTabCount + 1 && document.querySelector('[aria-label="地图缩放"]').value === '0')
      await waitFor(() => document.querySelectorAll('.map-library').length === 1 && activeBrush() === '选择图块 #0')
      document.querySelector('.editor-tab.active .editor-tab-close').click()
      await waitFor(() => tab() === '石之洞窟B2F · #24-9' && selected() === '石之洞窟B2F' && mapCanvas()?.clientWidth === 1440)
      const viewport = document.querySelector('.map-viewport')
      if (viewport.scrollLeft !== 120 || viewport.scrollTop !== 100 || sample() !== '0,255,0,255' || !document.querySelector('.map-sheet.show-grid') ||
          !document.querySelector('.map-readout').textContent.includes('图块 #512') || activeBrush() !== '选择图块 #512') {
        throw new Error('Switching tabs lost map state ' + [viewport.scrollLeft, viewport.scrollTop, sample(), document.querySelector('.map-sheet').className, document.querySelector('.map-readout').textContent])
      }
      document.querySelector('.map-details nav button:last-of-type').click()
      await waitFor(() => document.querySelector('.map-information button') && !document.querySelector('.map-library') && document.querySelector('.map-properties')?.clientWidth)
      const weatherSelect = document.querySelector('.region-weather select')
      const weatherIcon = () => document.querySelector('.region-weather > .app-icon')
      const weatherBounds = weatherIcon().getBoundingClientRect()
      if (document.elementFromPoint(weatherBounds.left + weatherBounds.width / 2, weatherBounds.top + weatherBounds.height / 2) !== weatherSelect ||
          weatherSelect.querySelectorAll('option .app-icon').length !== weatherSelect.options.length ||
          !weatherSelect.querySelector('option[value="5"] [data-icon="weather-rain"]') || !weatherSelect.querySelector('option[value="6"] [data-icon="weather-cloud"]')) {
        throw new Error('Expected clickable inline weather icon and matching icons in the dropdown')
      }
      choose(weatherSelect, '3')
      await waitFor(() => status('2 处修改') && weatherIcon().dataset.icon === 'weather-rain' && document.querySelector('.map-properties dd:nth-of-type(4)').textContent === '#3')
      filterChanges()
      await waitFor(() => document.querySelector('.map-subnav .editor-change-count')?.textContent.trim() === '1 处修改' && resultCount() === 1)
      await waitFor(() => statusColumn('.map-tree .explorer-resource', true))
      filterChanges()
      shortcut('z')
      await waitFor(() => status('1 处修改') && weatherSelect.value === '0' && weatherIcon().dataset.icon === 'weather-cloud')
      document.querySelector('.region-browser button').click()
      await waitFor(() => !mapSearch.value && selected() === "石之洞窟1F" && status("1 处修改"))
      if (!document.querySelector('.map-properties')) throw new Error("Missing map details")
      document.querySelector('.map-details nav button:nth-child(2)').click()
      await waitFor(() => document.querySelectorAll('.wild-table tbody tr').length === 12)
      if (document.querySelector('.wild-editor .wild-heading, .wild-editor .wild-context-bar')) {
        throw new Error('Embedded encounters should not repeat the map heading')
      }
      const wildMenuAction = async (selector, label) => {
        document.querySelector('[aria-label="更多遭遇操作"]').click()
        const item = '.context-popup:popover-open ' + selector
        await waitFor(() => document.querySelector(item))
        textAction(item, label).click()
      }
      await wildMenuAction('.wild-levels', '批量调整等级')
      await waitFor(() => document.querySelector('.wild-level-batch'))
      await wildMenuAction('.wild-replace', '批量替换物种')
      await waitFor(() => document.querySelector('.wild-batch') && !document.querySelector('.wild-level-batch'))
      if (document.querySelector('.wild-batch').textContent.includes('随机化非空槽位')) throw new Error('Wild randomization should be hidden')
      await pick(document.querySelector('.wild-batch [aria-label="原物种"]'), '0001')
      await pick(document.querySelector('.wild-batch [aria-label="目标物种"]'), 'Test1233')
      window.confirm = () => true
      document.querySelector('.wild-batch .editor-action').click()
      await waitFor(() => status('2 处修改') && document.querySelector('.wild-table .changed'))
      const changedSlots = () => document.querySelectorAll('.wild-table tbody tr.changed').length
      const slotCount = changedSlots()
      const resetSlot = document.querySelector('.wild-table .changed button[aria-label^="还原槽位"]')
      assertRestoreIcon(resetSlot)
      resetSlot.click()
      await waitFor(() => changedSlots() === slotCount - 1)
      shortcut('z')
      await waitFor(() => changedSlots() === slotCount)
      shortcut('z')
      await waitFor(() => status('1 处修改') && !document.querySelector('.wild-table .changed'))
      await wildMenuAction('.wild-replace', '收起物种替换')
      document.querySelector('.wild-kinds button:nth-child(2)').click()
      await waitFor(() => document.querySelector('.wild-empty') && document.querySelector('.wild-levels').disabled && !document.querySelector('.wild-batch'))
      const wildHint = document.querySelector('.wild-empty strong [title]')
      if (!wildHint?.querySelector('[data-icon="info-small"]') || !wildHint.title.includes('5 个固定槽位') || document.querySelector('.wild-empty').textContent.includes('固定槽位')) {
        throw new Error('Expected the wild encounter slot instructions only in the info tooltip')
      }
      await pick(document.querySelector('.wild-empty .pokemon-choice'), 'Test1233')
      document.querySelector('.wild-empty .editor-action').click()
      await waitFor(() => document.querySelectorAll('.wild-table tbody tr').length === 5 && status('2 处修改'))
      document.querySelector('.wild-clipboard-actions .restore-button').click()
      await waitFor(() => document.querySelector('.wild-empty') && status('1 处修改'))
      shortcut('z')
      await waitFor(() => document.querySelectorAll('.wild-table tbody tr').length === 5 && status('2 处修改'))
      document.querySelector('.wild-kinds [aria-label="在遭遇编辑器打开"]').click()
      await waitFor(() => document.querySelector('.wild-filters') && document.querySelectorAll('.wild-table tbody tr').length === 5)
      if (document.querySelector('.wild-editor .wild-context-bar')) throw new Error('Unexpected duplicate encounter map heading')
      enterText(document.querySelector('[aria-label="搜索遭遇"]'), 'Test1233')
      await waitFor(() => document.querySelectorAll('.map-tree .explorer-resource').length === 1)
      document.querySelector('.map-tree .explorer-resource').click()
      await waitFor(() => document.querySelector('.wild-table .located'))
      await wildMenuAction('.wild-remove-type', '删除当前水面遭遇')
      await waitFor(() => document.querySelector('.wild-empty') && status('1 处修改'))
      shortcut('z')
      await waitFor(() => document.querySelectorAll('.wild-table tbody tr').length === 5 && status('2 处修改'))
      await wildMenuAction('.wild-remove-map', '删除全部遭遇')
      await waitFor(() => document.querySelector('.wild-empty') && status('2 处修改'))
      filter('')
      filterChanges()
      await waitFor(() => resultCount() === 1 && statusColumn('.map-tree .explorer-resource', true))
      const encounterKind = document.querySelector('[aria-label="筛选遭遇类型"]')
      choose(encounterKind, encounterKind.options[2].value)
      await waitFor(() => document.querySelector('.explorer-empty')?.textContent === '未找到匹配结果')
      choose(encounterKind, '')
      await waitFor(() => resultCount() === 1)
      filterChanges()
      textAction('.wild-heading .wild-restore-map', '还原').click()
      await waitFor(() => status('1 处修改') && !document.querySelector('.wild-restore-map, .wild-clipboard-actions .restore-button'))
      const wildMap = () => document.querySelector('[aria-label="切换同区域地图"]')
      const currentGroup = () => wildMap().selectedOptions[0]?.parentElement.label
      const originalMap = wildMap().value
      const selectedMapOption = wildMap().selectedOptions[0]
      if (selectedMapOption.querySelector('span')?.textContent !== '石之洞窟1F' || selectedMapOption.querySelector('code')?.textContent !== '#24-7') {
        throw new Error('Expected separate map name and number in encounter options')
      }
      const emptyMap = wildMap().querySelector('optgroup[label="未配置遭遇"] option').value
      document.querySelector('.wild-kinds button').click()
      await waitFor(() => document.querySelectorAll('.wild-table tbody tr').length === 12)
      textAction('.wild-clipboard-actions button', '复制整表').click()
      choose(wildMap(), emptyMap)
      await waitFor(() => currentGroup() === '未配置遭遇' && document.querySelector('.wild-empty') && status('1 处修改'))
      document.querySelector('.wild-clipboard-actions button:last-child').click()
      await waitFor(() => currentGroup() === '已有遭遇' && wildMap().value === emptyMap && status('2 处修改'))
      document.querySelector('[aria-label="上一张有遭遇的地图"]').click()
      await waitFor(() => wildMap().value === originalMap)
      document.querySelector('[aria-label="下一张有遭遇的地图"]').click()
      await waitFor(() => wildMap().value === emptyMap)
      shortcut('z')
      await waitFor(() => currentGroup() === '未配置遭遇' && wildMap().value === emptyMap && status('1 处修改'))
      choose(wildMap(), originalMap)
      await waitFor(() => document.querySelectorAll('.wild-table tbody tr').length === 12)
      window.confirm = originalConfirm
      document.querySelector('.wild-heading [aria-label="查看地图"]').click()
      await waitFor(() => tab().includes('24-7') && document.querySelector('.map-sheet canvas')?.clientWidth > 0)
      document.querySelector('.activity-item[title="训练家编辑器"]').click()
      await waitFor(() => document.querySelector('.trainer-party button') && tab().includes('Alice'))
      const portraitPixel = () => firstPixel('.trainer-portrait canvas')
      const selectPortrait = id => choose(document.querySelector('.trainer-header select[aria-label="立绘"]'), id)
      await waitFor(() => portraitPixel() === '255,0,0,255')
      selectPortrait('1')
      await waitFor(() => portraitPixel() === '0,255,0,255' && status('2 处修改'))
      filterChanges()
      await waitFor(() => document.querySelector('.trainer-tree .resource-modified') && document.querySelector('.trainer-title .editor-change-count'))
      await waitFor(() => statusColumn('.trainer-tree .explorer-resource', true))
      filterChanges()
      selectPortrait('2')
      await waitFor(() => document.querySelector('.trainer-portrait small')?.textContent === '暂无立绘')
      shortcut('z')
      await waitFor(() => portraitPixel() === '0,255,0,255')
      const restoreTrainer = '.trainer-title .editor-change-count + .restore-button'
      window.confirm = () => true
      textAction(restoreTrainer, '还原').click()
      window.confirm = originalConfirm
      await waitFor(() => portraitPixel() === '255,0,0,255' && !document.querySelector('.trainer-title .restore-button'))
      shortcut('z')
      await waitFor(() => portraitPixel() === '0,255,0,255' && document.querySelector(restoreTrainer))
      redo()
      await waitFor(() => portraitPixel() === '255,0,0,255' && status('1 处修改'))
      const trainerGroups = () => Array.from(document.querySelectorAll('.trainer-group .resource-name'), entry => entry.textContent)
      await waitFor(() => trainerGroups().join(',') === '橙华市,未关联区域' && selected()?.includes('Alice'))
      if (document.querySelector('.explorer select') || !document.querySelector('.trainer-editor header').textContent.includes('橙华市')) {
        throw new Error('Trainer navigation should use map regions without progress filters')
      }
      document.querySelector('.trainer-group').click()
      await waitFor(() => !document.querySelector('.trainer-tree .explorer-resource'))
      shortcut('f')
      await waitFor(() => document.activeElement.matches('input[aria-label="搜索训练家"]'))
      filter('Petalburg City')
      await waitFor(() => trainerGroups().join() === '橙华市' && selected()?.includes('Alice'))
      filter('#0002')
      await waitFor(() => trainerGroups().join() === '未关联区域' && document.querySelector('.trainer-tree .explorer-resource')?.textContent.includes('Bob'))
      search().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      await waitFor(() => tab().includes('Bob') && document.querySelector('.trainer-editor header').textContent.includes('未关联区域'))
      filter('橙华市')
      await waitFor(() => trainerGroups().join() === '橙华市')
      document.querySelector('.trainer-tree .explorer-resource').click()
      await waitFor(() => tab().includes('Alice') && selected()?.includes('Alice'))
      const teamSize = () => document.querySelectorAll('.trainer-member').length
      if (document.querySelector('.trainer-party').children.length !== 6 || document.querySelectorAll('.trainer-stats meter').length !== 6) {
        throw new Error('Trainer editor should display six party positions and six base stats')
      }
      const trainerNature = document.querySelector('.trainer-detail select[aria-label="性格"]')
      if (trainerNature.options.length !== 25 || !trainerNature.options[0].textContent.includes('无修正') ||
          !trainerNature.options[3].textContent.includes('攻击↑ 特攻↓') || !trainerNature.options[11].textContent.includes('速度↑ 防御↓')) {
        throw new Error('Nature options do not show the correct modifiers')
      }
      if (!document.querySelector('.trainer-detail .pokemon-choice[aria-label="队员宝可梦"] .type-icon') ||
          document.querySelector('.trainer-detail h2 .type-icon')) throw new Error('Expected type icons inside the species picker only')
      if (document.querySelector('.trainer-toolbar button, .trainer-member-remove')) {
        throw new Error('Expected no toolbar actions or removal when only one member remains')
      }
      document.querySelector('.trainer-party [aria-label="添加队员"]').click()
      await waitFor(() => status('2 处修改') && teamSize() === 2 && document.querySelector('.trainer-tree .resource-modified'))
      const trainerCards = () => Array.from(document.querySelectorAll('.trainer-member'))
      const cardLevels = () => trainerCards().map(card => card.querySelector('small').textContent).join(',')
      const drag = new DataTransfer()
      trainerCards()[1].dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: drag }))
      trainerCards()[0].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: drag }))
      await waitFor(() => trainerCards()[0].parentElement.classList.contains('is-drop-target'))
      trainerCards()[0].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: drag }))
      await waitFor(() => cardLevels() === 'Lv.5,Lv.25' && trainerCards()[0].getAttribute('aria-pressed') === 'true')
      shortcut('z')
      await waitFor(() => cardLevels() === 'Lv.25,Lv.5' && status('2 处修改'))
      const originalTrainerConfirm = window.confirm
      try {
        window.confirm = message => message.startsWith('移除队员 #2')
        trainerCards()[1].parentElement.querySelector('.trainer-member-remove').click()
        await waitFor(() => teamSize() === 1 && cardLevels() === 'Lv.25' && !document.querySelector('.trainer-member-remove'))
      } finally {
        window.confirm = originalTrainerConfirm
      }
      shortcut('z')
      await waitFor(() => cardLevels() === 'Lv.25,Lv.5')
      shortcut('z')
      await waitFor(() => status('1 处修改') && teamSize() === 1)
      const trainerAbility = () => document.querySelector('.trainer-detail select[aria-label="特性"]')
      const trainerChoice = label => document.querySelector('.trainer-detail .pokemon-choice[aria-label="' + label + '"]')
      const detachedPicker = () => {
        if (document.querySelector('.world-picker').closest('label')) throw new Error('Trainer picker remains inside a field label')
      }
      choose(trainerAbility(), 2)
      await waitFor(() => trainerAbility().value === '2' && status('2 处修改'))
      await pick(trainerChoice('队员宝可梦'), '#0025', detachedPicker)
      await waitFor(() => trainerChoice('队员宝可梦').textContent.includes('皮卡丘') && trainerAbility().value === '0')
      if (trainerAbility().querySelector('option[value="2"]')) throw new Error('Unavailable hidden ability was kept after replacement')
      await pick(trainerChoice('技能 3'), '#0001', async () => {
        detachedPicker()
        const scope = pickerFilter('技能')
        const type = pickerFilter('属性')
        const split = pickerFilter('分类')
        const codes = () => Array.from(document.querySelectorAll('.world-options button > small:first-child'), cell => cell.textContent).join(',')
        if (!scope || scope.parentElement.parentElement !== split.parentElement.parentElement || scope.selectedIndex !== 0) {
          throw new Error('Expected an unfiltered skill scope dropdown in the filter bar')
        }
        choose(scope, '1')
        await waitFor(() => codes() === '#0000,#0001,#0002,#0015')
        choose(type, '11')
        await waitFor(() => document.querySelector('.world-options p') && scope.options[1].dataset.count === '0')
        choose(scope, scope.options[0].value)
        await waitFor(() => codes() === '#0003,#0004')
        choose(split, '1')
        await waitFor(() => codes() === '#0004')
        choose(scope, '1')
        await waitFor(() => document.querySelector('.world-options p'))
        document.querySelector('.resource-picker-summary button').click()
        await waitFor(() => [scope, type, split].every(select => select.selectedIndex === 0) && codes().includes('#0004'))
      })
      await waitFor(() => !trainerChoice('技能 1').textContent.includes('无') && trainerChoice('技能 3').textContent.includes('无'))
      for (let index = 0; index < 3; index++) shortcut('z')
      await waitFor(() => status('1 处修改') && trainerChoice('队员宝可梦').textContent.includes('妙蛙种子'))
      document.querySelector('.trainer-links button').click()
      await waitFor(() => document.querySelector('.event-marker.active.trainer') && tab().includes('#0-0'))
      const battleBadge = () => document.querySelector('.event-marker.active.trainer [data-icon="event-battle"]')
      if (!battleBadge()) throw new Error('Missing B marker for a trainer without a sprite')
      for (const theme of ["light", "dark"]) {
        root.dataset.theme = theme
        await settleStyles()
        const badge = battleBadge()
        if (getComputedStyle(badge.parentElement).backgroundColor !== 'rgb(220, 38, 38)' || getComputedStyle(badge).backgroundColor !== 'rgb(255, 255, 255)') {
          throw new Error('Expected a white B on a red trainer marker in ' + theme + ' mode')
        }
      }
      root.dataset.theme = originalTheme
      const graphicInput = document.querySelector('.event-graphic input')
      graphicInput.value = '0'
      graphicInput.dispatchEvent(new Event('change', { bubbles: true }))
      await waitFor(() => document.querySelector('.event-marker.active.trainer canvas') && !document.querySelector('.event-marker.active .event-badge'))
      const graphicButton = document.querySelector('.event-graphic button')
      if (!graphicButton.querySelector('canvas') || graphicButton.textContent.trim() || graphicInput.offsetTop !== graphicButton.offsetTop) {
        throw new Error('Expected a single graphic number with an inline sprite preview')
      }
      const spriteBounds = graphicButton.querySelector('canvas').getBoundingClientRect()
      const arrowBounds = graphicButton.querySelector('.app-icon').getBoundingClientRect()
      const visibleCenter = spriteBounds.top + spriteBounds.height * 21 / 32
      if (Math.abs(visibleCenter - arrowBounds.top - arrowBounds.height / 2) > 0.5) {
        throw new Error('Expected visible sprite pixels to be centered beside the picker arrow')
      }
      shortcut('z')
      await waitFor(() => battleBadge() && status('1 处修改'))
      graphicButton.click()
      await waitFor(() => document.querySelector('.event-sprites button')?.clientHeight)
      document.querySelector('.event-sprites button').click()
      await waitFor(() => graphicInput.value === '0' && graphicButton.querySelector('canvas') && !document.querySelector('.event-sprites')?.clientHeight)
      shortcut('z')
      await waitFor(() => battleBadge() && status('1 处修改'))
      const action = (container, label) => Array.from(document.querySelectorAll(container + ' button')).find(button => button.textContent.trim() === label)
      const eventRow = () => document.querySelector('.event-list button[aria-pressed="true"]')
      if (!document.querySelector('.inspector .event-panel') || !eventRow()) throw new Error('Missing event inspector or selection')
      const initialPosition = eventRow().textContent
      eventRow().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      await waitFor(() => eventRow().textContent !== initialPosition && status('2 处修改'))
      shortcut('z')
      await waitFor(() => eventRow().textContent === initialPosition && status('1 处修改'))
      eventRow().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 350, clientY: 400 }))
      await waitFor(() => action('.context-popup:popover-open', '编辑训练家队伍'))
      document.querySelector('.context-popup:popover-open').hidePopover()
      action('.event-panel', '用模板').click()
      await waitFor(() => document.querySelector('.el-dialog .trainer-fields select'))
      choose(document.querySelector('.el-dialog .trainer-fields select'), 'battle')
      await waitFor(() => document.querySelector('.el-dialog [aria-label="模板训练家"]'))
      action('.el-dialog', '创建对象').click()
      await waitFor(() => status('2 处修改') && document.querySelectorAll('.event-marker.trainer').length === 2)
      shortcut('z')
      await waitFor(() => status('1 处修改') && document.querySelectorAll('.event-marker.trainer').length === 1)
      document.querySelector('.event-list button').click()
      await waitFor(() => action('.event-panel', '编辑训练家队伍'))
      action('.event-panel', '编辑训练家队伍').click()
      await waitFor(() => tab().includes('Alice'))
      document.querySelector('.trainer-editor .studio-line:last-child button').click()
      await waitFor(() => document.querySelector('.event-marker.active.trainer'))
      action('.map-details nav', '地图连接').click()
      await waitFor(() => document.querySelector('.connection-piece.current'))
      textAction('.connection-add', '新增连接').click()
      await waitFor(() => action('.map-add-link', '确认新增') && status('1 处修改'))
      const draftDirection = document.querySelector('.map-add-link .connection-direction select')
      if (draftDirection.querySelectorAll('option .app-icon').length !== 6) throw new Error('Missing direction option icons')
      choose(draftDirection, '5')
      await waitFor(() => draftDirection.parentElement.querySelector(':scope > [data-icon="map-depth"]'))
      action('.map-add-link', '取消').click()
      await waitFor(() => !document.querySelector('.map-add-link')?.clientHeight && status('1 处修改'))
      action('.map-links', '新增连接').click()
      await waitFor(() => action('.map-add-link', '确认新增')?.clientHeight)
      action('.map-add-link', '确认新增').click()
      await waitFor(() => status('2 处修改') && document.querySelectorAll('.connection-piece').length === 2)
      assertRestoreIcon(document.querySelector('.connection-bar [aria-label="还原连接"]'))
      const mainCanvas = document.querySelector('.connection-piece.current canvas')
      const eastCanvas = document.querySelector('.connection-piece:not(.current) canvas')
      if (mainCanvas.width !== 480 || mainCanvas.height !== 320 || eastCanvas.width !== 48 || eastCanvas.height !== 320) {
        throw new Error('Expected a full 30 × 20 map and a 3 × 20 eastern strip')
      }
      const eastPiece = eastCanvas.closest('.connection-piece')
      if (Array.from(document.querySelectorAll('.connection-piece')).some(piece => piece.textContent.trim())) {
        throw new Error('Map previews should not overlay labels on tiles')
      }
      const eastSeam = eastPiece.querySelector('.connection-seam.left')
      if (!eastSeam || getComputedStyle(eastSeam).borderWidth !== '0px 0px 0px 2px' || getComputedStyle(mainCanvas).filter !== 'none') {
        throw new Error('Expected a straight left seam without end ticks and an undimmed main map')
      }
      const linkRow = document.querySelector('.connection-row')
      const directionSelect = linkRow.querySelector('.connection-direction select')
      const directionIcon = linkRow.querySelector('.connection-direction > .app-icon')
      await waitFor(() => {
        const bounds = directionIcon.getBoundingClientRect()
        return document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2) === directionSelect
      })
      linkRow.dispatchEvent(new MouseEvent('mouseenter'))
      await waitFor(() => eastPiece.classList.contains('highlighted') && getComputedStyle(eastCanvas).filter === 'none')
      linkRow.dispatchEvent(new MouseEvent('mouseleave'))
      await waitFor(() => getComputedStyle(eastCanvas).filter === 'brightness(0.6)')
      eastPiece.dispatchEvent(new MouseEvent('mouseenter'))
      await waitFor(() => linkRow.classList.contains('highlighted') && document.querySelector('.connection-target').textContent === eastPiece.title)
      eastPiece.dispatchEvent(new MouseEvent('mouseleave'))
      const [gridToggle, seamToggle] = document.querySelectorAll('.connection-toolbar button')
      gridToggle.click()
      seamToggle.click()
      await waitFor(() => document.querySelector('.connection-sheet.show-grid') && !document.querySelector('.connection-seam'))
      if (getComputedStyle(eastCanvas).filter !== 'none') throw new Error('Seamless preview should restore neighbour brightness')
      seamToggle.click()
      gridToggle.click()
      await waitFor(() => eastPiece.querySelector('.connection-seam.left'))
      const linksPanel = document.querySelector('.connection-panel')
      const linksDivider = document.querySelector('.connection-splitter')
      const originalHeight = linksPanel.clientHeight
      linksDivider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
      await waitFor(() => linksPanel.clientHeight > originalHeight)
      linksDivider.dispatchEvent(new MouseEvent('dblclick'))
      await waitFor(() => linksPanel.clientHeight === originalHeight)
      const linkZoom = document.querySelector('.connection-toolbar [aria-label="地图连接缩放"]')
      const linkStage = document.querySelector('.connection-stage')
      const linkSheet = document.querySelector('.connection-sheet')
      const fitsStage = () => linkSheet.clientWidth <= linkStage.clientWidth && linkSheet.clientHeight <= linkStage.clientHeight
      await waitFor(() => linkZoom.value === '0' && fitsStage())
      choose(linkZoom, '2')
      await waitFor(() => mainCanvas.clientWidth === 960 && eastCanvas.clientWidth === 96 && linksPanel.clientHeight === originalHeight)
      eastPiece.setPointerCapture = () => {}
      eastPiece.dispatchEvent(new PointerEvent('pointerdown', { button: 0, clientY: 100, bubbles: true }))
      eastPiece.dispatchEvent(new PointerEvent('pointermove', { clientY: 132, bubbles: true }))
      await waitFor(() => document.querySelector('.connection-target').textContent.includes('偏移 1 ·'))
      eastPiece.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      delete eastPiece.setPointerCapture
      await waitFor(() => eastCanvas.clientHeight === 640 && !document.querySelector('.connection-target').textContent.includes('偏移'))
      const linkBounds = linkStage.getBoundingClientRect()
      linkStage.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, clientX: linkBounds.left + 100, clientY: linkBounds.top + 100, cancelable: true }))
      await waitFor(() => linkZoom.value === '1.5' && mainCanvas.clientWidth === 720 && eastCanvas.clientWidth === 72)
      linkStage.dispatchEvent(new KeyboardEvent('keydown', { key: '0' }))
      await waitFor(() => linkZoom.value === '0' && fitsStage() && linksPanel.clientHeight === originalHeight)
      const [outgoingTab, incomingTab] = document.querySelectorAll('.connection-bar > button')
      incomingTab.click()
      await waitFor(() => document.querySelector('.connection-head.inbound') && !document.querySelector('.connection-add'))
      outgoingTab.click()
      await waitFor(() => document.querySelector('.connection-row .connection-map'))
      document.querySelector('.connection-row [aria-label="更多操作"]').click()
      await waitFor(() => document.querySelector('.connection-menu:popover-open'))
      document.querySelector('.connection-menu:popover-open').hidePopover()
      const targetButton = document.querySelector('.connection-row .connection-map')
      targetButton.click()
      await waitFor(() => document.querySelector('.world-picker input:focus'))
      const targetSearch = document.querySelector('.world-picker input')
      enterText(targetSearch, targetButton.querySelector('small').textContent)
      await waitFor(() => document.querySelector('.world-options button small')?.textContent === targetSearch.value)
      document.querySelector('.world-options button').click()
      await waitFor(() => !document.querySelector('.world-picker'))
      shortcut('z')
      await waitFor(() => status('1 处修改') && document.querySelectorAll('.connection-piece').length === 1)
      await openModule("商店编辑器")
      await waitFor(() => document.querySelectorAll('.shop-stock tbody tr').length === 2)
      const compareWorld = () => document.querySelector('.world-toolbar button[aria-pressed]').click()
      if (document.querySelector('.shop-stock .editor-original')) throw new Error('Shop comparison should start hidden')
      compareWorld()
      await waitFor(() => document.querySelector('.world-toolbar .editor-compare').ariaPressed === 'true')
      if (document.querySelector('.shop-stock .editor-original')) throw new Error('Unchanged products should not repeat original values')
      await pick(textAction('.world-primary', '添加商品'), "精灵球", async () => {
        choose(pickerFilter('背包分类'), '5')
        await waitFor(() => document.querySelectorAll('.world-options button').length === 68 && document.querySelector('.world-options canvas'))
        enterText(document.querySelector('.world-picker input'), '#0001')
        await waitFor(() => document.querySelector('.world-options p'))
        document.querySelector('.resource-picker-summary button').click()
        await waitFor(() => pickerFilter('背包分类').value === '0' && !document.querySelector('.world-picker input').value)
        choose(pickerFilter('背包分类'), '6')
      })
      await waitFor(() => status("2 处修改") && document.querySelectorAll('.shop-stock tbody tr').length === 3 && document.querySelector('.world-toolbar .editor-change-count')?.textContent.trim() === '1 处修改' && document.querySelectorAll('.shop-stock .editor-original').length === 1)
      document.querySelector('.shop-stock tbody tr:last-child button[aria-label="上移商品"]').click()
      await waitFor(() => document.querySelector('.shop-stock tr:nth-child(2) .world-choice').textContent.includes("精灵球"))
      shortcut("z")
      shortcut("z")
      await waitFor(() => status("1 处修改") && document.querySelectorAll('.shop-stock tbody tr').length === 2)
      document.querySelector('.shop-stock tbody tr:last-child button[aria-label="移除商品"]').click()
      await waitFor(() => document.querySelector('.shop-stock .world-base-slot .editor-original'))
      shortcut('z')
      await waitFor(() => status('1 处修改') && !document.querySelector('.shop-stock .world-base-slot'))
      await openModule("定点宝可梦编辑器")
      if (document.querySelector('.world-toolbar').textContent.includes('随机全部定点')) throw new Error('Fixed encounter randomization should be hidden')
      await waitFor(() => resultCount() === 6 && selected() === '初始宝可梦' && tab() === selected())
      filter('右侧')
      await waitFor(() => resultCount() === 1)
      search().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      await waitFor(() => document.querySelector('.world-selected .editor-field > span')?.textContent.trim() === '右侧' && document.querySelectorAll('.world-encounters .world-record').length === 3)
      await pick(document.querySelector('.world-selected .world-choice'), 'Test1233')
      await waitFor(() => document.querySelector('.explorer-resource.active .resource-modified') && tab() === '初始宝可梦')
      filter('Test1233')
      await waitFor(() => resultCount() === 1 && selected() === '初始宝可梦')
      filter('化石复活')
      await waitFor(() => document.querySelector('.resource-name')?.textContent === '化石复活')
      document.querySelector('.explorer-resource').click()
      await waitFor(() => selected() === '化石复活' && tab() === selected() && document.querySelectorAll('.world-encounters .world-record').length === 11)
      document.querySelector('.studio-change').click()
      await waitFor(() => selected() === '初始宝可梦' && document.querySelector('.world-selected .editor-field > span')?.textContent.trim() === '右侧')
      shortcut('z')
      await waitFor(() => status('1 处修改') && !document.querySelector('.resource-modified'))
      filter("#0006")
      await waitFor(() => resultCount() === 1 && document.querySelector('.resource-name')?.textContent === '天气研究所礼物')
      document.querySelector('.explorer-resource').click()
      await waitFor(() => tab() === '天气研究所礼物' && selected() === tab())
      await pick(document.querySelector('.world-encounters .world-choice'), "Test1233", async () => {
        choose(pickerFilter('属性'), '12')
        await waitFor(() => document.querySelector('.world-options p'))
        choose(pickerFilter('属性'), '0')
        await waitFor(() => document.querySelector('.world-options canvas') && document.querySelector('.world-options .type-icon'))
      })
      await waitFor(() => document.querySelector('.world-selected .world-choice').textContent.includes("1233"))
      shortcut("z")
      await waitFor(() => status("1 处修改"))
      await openModule("游走宝可梦编辑器")
      await waitFor(() => resultCount() === 8 && document.querySelectorAll('.world-encounters .world-record').length === 1 && !document.querySelector('select[aria-label="游走出现概率"]'))
      filter("全局出现概率")
      await waitFor(() => resultCount() === 1)
      document.querySelector('.explorer-resource').click()
      await waitFor(() => document.querySelector('select[aria-label="游走出现概率"]') && !document.querySelector('.world-encounters .world-record'))
      const rate = document.querySelector('select[aria-label="游走出现概率"]')
      compareWorld()
      choose(rate, "0")
      await waitFor(() => rate.value === "0" && selected() === "全局出现概率" && status("2 处修改") &&
        rate.closest('.editor-field').querySelector('.editor-original')?.textContent === '1/16')
      shortcut("z")
      await waitFor(() => rate.value === "240" && status("1 处修改"))
      await openModule("NPC 交换编辑器")
      if (document.querySelector('.world-toolbar').textContent.includes('随机全部交换')) throw new Error('Trade randomization should be hidden')
      await waitFor(() => resultCount() === 3 && selected() === '卡那兹市' && tab() === '卡那兹市' && document.querySelectorAll('.world-trade').length === 2)
      const trade = document.querySelector('.world-trade')
      if (trade.querySelectorAll('.world-choice').length !== 2) throw new Error('Trade should group both parties by location')
      if (document.querySelector('.world-trade .world-locate-btn, .world-trade .editor-reset, .world-trade-reset')) {
        throw new Error('Unexpected trade navigation or restore controls before editing')
      }
      const originalTrade = Array.from(trade.querySelectorAll('.world-choice code'), code => code.textContent).join()
      await pick(trade.querySelectorAll('.world-choice')[1], "0025")
      await waitFor(() => document.querySelector('.studio-change')?.textContent.includes("玩家获得"))
      await pick(trade.querySelector('.world-choice'), "0026")
      await waitFor(() => trade.querySelectorAll('.world-trade-reset').length === 1 && status('3 处修改'))
      assertRestoreIcon(trade.querySelector('.world-trade-reset'))
      const changeCount = () => document.querySelector('.world-toolbar .editor-change-count')
      await waitFor(() => changeCount()?.textContent.trim() === '2 处修改')
      changeCount().click()
      await waitFor(() => document.querySelectorAll('.inspector-scoped .studio-change').length === 2)
      document.querySelector('[aria-label="返回属性检查器"]').click()
      filterChanges()
      await waitFor(() => resultCount() === 1 && selected() === '卡那兹市')
      const editedTrade = Array.from(trade.querySelectorAll('.world-choice code'), code => code.textContent).join()
      const worldEditor = document.querySelector('.world-editor')
      for (const width of [404, 640, 900]) {
        worldEditor.style.width = width + 'px'
        await settleStyles()
        const reset = trade.querySelector('.world-trade-reset')
        if (trade.scrollWidth > trade.clientWidth || reset.getBoundingClientRect().right > trade.getBoundingClientRect().right) {
          throw new Error('Trade row controls overflow at ' + width + 'px')
        }
      }
      worldEditor.style.removeProperty('width')
      trade.querySelector('.world-trade-reset').click()
      await waitFor(() => !trade.querySelector('.world-trade-reset') && status('1 处修改'))
      await waitFor(() => !changeCount() && document.querySelector('.explorer-empty')?.textContent === '暂无修改')
      document.querySelector('.explorer [aria-label="重置筛选"]').click()
      await waitFor(() => resultCount() === 3)
      if (Array.from(trade.querySelectorAll('.world-choice code'), code => code.textContent).join() !== originalTrade) {
        throw new Error('Trade row restore did not restore both sides')
      }
      shortcut('z')
      await waitFor(() => Array.from(trade.querySelectorAll('.world-choice code'), code => code.textContent).join() === editedTrade && status('3 处修改'))
      redo()
      await waitFor(() => !trade.querySelector('.world-trade-reset') && status('1 处修改'))
      trade.querySelector('.world-trade-swap').click()
      await waitFor(() => Array.from(trade.querySelectorAll('.world-choice code'), code => code.textContent).reverse().join() === originalTrade)
      shortcut('z')
      await waitFor(() => status("1 处修改"))
      filter("茵郁市")
      await waitFor(() => resultCount() === 1)
      document.querySelector('.explorer-resource').click()
      await waitFor(() => selected() === '茵郁市' && tab() === '茵郁市' && document.querySelectorAll('.world-trade').length === 1)
      document.querySelector('.activity-item[title="技能编辑器"]').click()
      const power = () => document.querySelector('.move-fields input[aria-label="威力"]')
      const moveName = () => document.querySelector('.move-fields input[aria-label="名称"]')
      await waitFor(() => selected() === "拍击" && tab() === selected() && power()?.value === "40")
      choose(typeFilter(), '11')
      await waitFor(() => resultCount() === 2 && splitFilter().querySelector('option[value="1"]').dataset.count === '1')
      choose(splitFilter(), '0')
      await waitFor(() => resultCount() === 1 && document.querySelector('.resource-id').textContent === '#0003')
      filter('#0004')
      await waitFor(() => document.querySelector('.explorer-empty'))
      choose(splitFilter(), '1')
      await waitFor(() => resultCount() === 1 && document.querySelector('.resource-id').textContent === '#0004' && icons('.explorer .resource-filter > .move-split-icon') === 'move-special')
      filter('')
      resetFilter(typeFilter())
      resetFilter(splitFilter())
      await waitFor(() => selected() === '拍击' && resultCount() === ${profile.moveCount})
      const compareMove = textAction('.move-detail .editor-compare', '对比原值')
      if (compareMove.ariaPressed !== 'false' || document.querySelector('.move-fields .editor-original')) throw new Error('Unexpected initial comparison')
      compareMove.click()
      const splitIcons = () => icons('.move-fields .move-split-label > .move-split-icon, .move-fields .move-split-select > .move-split-icon')
      await waitFor(() => icons('.move-split-select option .move-split-icon') === 'move-physical,move-special,move-status' && splitIcons() === 'move-physical')
      choose(document.querySelector('.move-fields select[aria-label="分类"]'), '1')
      await waitFor(() => splitIcons() === 'move-special,move-physical' && status('2 处修改'))
      shortcut('z')
      await waitFor(() => splitIcons() === 'move-physical' && status('1 处修改'))
      choose(document.querySelector('.move-fields select[aria-label="属性"]'), '11')
      await waitFor(() => resourceTypes() === 'type-water' && icons('.move-fields .type-label > .type-icon, .move-fields .type-select > .type-icon') === 'type-water,type-normal')
      shortcut('z')
      await waitFor(() => resourceTypes() === 'type-normal' && status('1 处修改'))
      compareMove.click()
      const advanced = document.querySelector('.move-fields details')
      if (advanced.open) throw new Error('Advanced move fields should start collapsed')
      advanced.querySelector('summary').click()
      const flags = advanced.querySelector('input[aria-label="标志位"]')
      if (advanced.querySelectorAll('.move-flags-options input[type="checkbox"]').length !== 28) throw new Error('Move flags should expose 28 bits')
      const punchFlag = advanced.querySelector('input[aria-label="拳类 · 铁拳强化"]')
      if (!punchFlag || punchFlag.checked) throw new Error('Pound should not have the Iron Fist flag')
      const baseFlags = flags.value
      enterText(flags, baseFlags === '255' ? '256' : '255')
      await waitFor(() => advanced.querySelector('.move-flags').textContent === (baseFlags === '255' ? '0x00000100' : '0x000000FF'))
      advanced.querySelector('summary').click()
      await waitFor(() => !advanced.open && advanced.querySelector('.editor-modified').offsetWidth > 0)
      advanced.querySelector('summary').click()
      resetField(flags)
      await waitFor(() => flags.value === baseFlags && !advanced.querySelector('.changed') && status('1 处修改'))
      punchFlag.click()
      await waitFor(() => flags.value === String((Number(baseFlags) | 0x100) >>> 0) && status('2 处修改'))
      punchFlag.click()
      await waitFor(() => flags.value === baseFlags && status('1 处修改'))
      if (document.querySelector('.explorer select[aria-label="筛选背包分类"], .studio-change')) throw new Error("Unexpected move controls")
      const effectChoice = document.querySelector('.move-fields .pokemon-choice[aria-label="选择技能效果"]')
      const effectBounds = effectChoice.getBoundingClientRect()
      const effectText = effectChoice.querySelector('span:not(.app-icon)').getBoundingClientRect()
      const effectArrow = effectChoice.querySelector('[data-icon="chevron-down"]').getBoundingClientRect()
      if (effectText.right > effectArrow.left || effectArrow.bottom > effectBounds.bottom || effectArrow.right > effectBounds.right) {
        throw new Error('Move effect dropdown arrow must follow the label inside the control')
      }
      const animationChoice = () => document.querySelector('.move-fields .pokemon-choice[aria-label="选择技能动画"]')
      if (!animationChoice()?.textContent.includes('#0001')) throw new Error('Missing move animation source')
      await pick(animationChoice(), '#0004')
      await waitFor(() => animationChoice().textContent.includes('#0004') && status('2 处修改'))
      enterText(moveName(), 'Hit')
      await waitFor(() => status('3 处修改') && tab() === 'Hit')
      const restoreMove = '.move-detail .editor-compare + .restore-button'
      window.confirm = () => false
      textAction(restoreMove, '还原').click()
      await settleStyles()
      if (!status('3 处修改') || tab() !== 'Hit') throw new Error('Canceled move restore changed the project')
      window.confirm = () => true
      textAction(restoreMove, '还原').click()
      window.confirm = originalConfirm
      await waitFor(() => !document.querySelector(restoreMove) && tab() === '拍击' && animationChoice().textContent.includes('#0001') && status('1 处修改'))
      shortcut('z')
      await waitFor(() => tab() === 'Hit' && animationChoice().textContent.includes('#0004') && status('3 处修改'))
      redo()
      await waitFor(() => animationChoice().textContent.includes('#0001') && status('1 处修改'))
      filter("1000 arrows")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 2)
      filter("千波激荡")
      await waitFor(() => document.querySelector(".resource-id")?.textContent === "#0615")
      document.querySelector(".explorer-resource").click()
      await waitFor(() => moveName()?.value === "1000 Arrows" && selected() === "千波激荡" && tab() === selected())
      document.querySelector('.move-detail .editor-compare').click()
      await waitFor(() => document.querySelector('.move-detail .editor-compare').ariaPressed === 'true')
      filter("拍击")
      await waitFor(() => document.querySelector(".resource-id")?.textContent === "#0001")
      document.querySelector(".explorer-resource").click()
      await waitFor(() => moveName()?.value === "Pound")
      if (document.querySelector('.move-detail .editor-compare').ariaPressed !== 'true') throw new Error('Comparison did not follow the module')
      document.querySelector('.move-detail .editor-compare').click()
      enterText(moveName(), "Hit")
      await waitFor(() => selected() === "Hit" && tab() === "Hit")
      shortcut("z")
      await waitFor(() => selected() === "拍击" && tab() === selected() && status("1 处修改"))
      enterText(power(), "120")
      await waitFor(() => status("2 处修改") && document.querySelector(".studio-change")?.textContent.includes("威力"))
      document.querySelector('.activity-item[title="道具编辑器"]').click()
      await waitFor(() => document.querySelector(".explorer .panel-heading span").textContent === "道具")
      shortcut("z")
      await waitFor(() => selected() === "拍击" && power()?.value === "40" && status("1 处修改"))
      document.querySelector('.activity-item[title="道具编辑器"]').click()
      await waitFor(() => document.querySelector('.explorer select[aria-label="筛选背包分类"]'))
      if (document.querySelector(".resource-modified, .studio-change")) throw new Error("Species changes leaked into items")
      shortcut("f")
      await waitFor(() => document.activeElement === search())
      const category = document.querySelector('.explorer select[aria-label="筛选背包分类"]')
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
      filter("#0000")
      await waitFor(() => document.querySelectorAll(".explorer-resource").length === 1 && document.querySelector(".resource-name")?.textContent === "A")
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
      await waitFor(() => selected() === "精灵球" && tab() === "精灵球" && price()?.value === "11565" && fling()?.value === "45")
      const itemCode = document.querySelector('.explorer-resource.active .resource-id')?.textContent
      if (itemCode !== '#0001' || document.querySelector('.item-detail h2 small')?.textContent !== itemCode) {
        throw new Error('Inconsistent item code in explorer and editor')
      }
      const iconsMatch = () => firstPixel(".item-preview") === "255,0,0,255" && firstPixel(".explorer-resource.active .resource-icon") === "255,0,0,255"
      await waitFor(iconsMatch)
      if (document.querySelector(".explorer-resource").offsetHeight !== rowHeight) throw new Error("Icon changed resource row height")
      const pocket = document.querySelector('select[aria-label="背包分类"]')
      const useType = document.querySelector('select[aria-label="使用类型"]')
      const typeLabel = () => useType.selectedOptions[0]?.textContent
      if (typeLabel() !== "1 · 精灵球") throw new Error("Missing ball type label")
      document.querySelector('.item-detail .editor-compare').click()
      choose(pocket, "5")
      await waitFor(() => status("2 处修改") && pocket.value === "5" && price().value === "11565" && fling().value === "45")
      if (useType.value !== "1" || typeLabel() !== "1 · 队伍菜单" || useType.closest(".editor-field").querySelector(".editor-original").textContent !== "1 · 精灵球") {
        throw new Error("Item use type did not follow its own pocket")
      }
      if (berryCount() !== "树果 (69)" || minimum() || maximum()) throw new Error("Pocket changed the berry slot mapping")
      shortcut("z")
      await waitFor(() => pocket.value === "6" && status("1 处修改"))
      if (typeLabel() !== "1 · 精灵球") throw new Error("Undo did not restore ball type labels")
      const artworkPanel = document.querySelector('.item-profile .item-artwork')
      const artworkButtons = artworkPanel.querySelectorAll('button')
      if (artworkButtons.length !== 2 || !artworkPanel.querySelector('.item-preview') || document.querySelector('.item-detail .editor-heading canvas')) {
        throw new Error('Item icon preview and tools should share one panel')
      }
      artworkButtons[0].click()
      await waitFor(() => firstPixel(".item-preview") === "0,255,0,255" && firstPixel(".resource-icon") === "0,255,0,255")
      if (firstPixel('.item-original-icon') !== '255,0,0,255') throw new Error('Original artwork changed after replacement')
      artworkButtons[1].click()
      await waitFor(() => document.querySelector('.item-artwork [role="status"]')?.textContent.includes("item-0001.zip"))
      textAction('.item-icon-actions .restore-button', '还原').click()
      await waitFor(() => iconsMatch() && !artworkPanel.querySelector('.restore-button, .item-original-icon'))
      shortcut("z")
      await waitFor(() => firstPixel(".item-preview") === "0,255,0,255")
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
      if (document.querySelector(".resource-icon")?.width !== 32 || firstPixel(".resource-icon") !== "255,255,255,255") {
        throw new Error("Species did not restore the party icon after switching modules")
      }
      shortcut("z")
      await waitFor(() => fling()?.value === "45" && status("2 处修改"))
      redo()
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
      shortcut("z")
      await waitFor(() => tab() === "精灵球" && selected() === "精灵球" && nameInput()?.value === "Poké Ball")
      redo()
      await waitFor(() => tab() === "New Ball" && selected() === "New Ball" && nameInput()?.value === "New Ball")
      enterText(description(), "New text!\\nSecond line.")
      await waitFor(() => status("5 处修改"))
      shortcut("z")
      await waitFor(() => description()?.value === "A\\nB")
      redo()
      await waitFor(() => description()?.value === "New text!\\nSecond line.")
      const restoreItem = '.item-detail .editor-heading .restore-button'
      window.confirm = () => false
      textAction(restoreItem, '还原').click()
      await settleStyles()
      if (!status('5 处修改') || nameInput().value !== 'New Ball') throw new Error('Canceled item restore changed the project')
      window.confirm = () => true
      textAction(restoreItem, '还原').click()
      window.confirm = originalConfirm
      await waitFor(() => status('1 处修改') && !document.querySelector(restoreItem) && nameInput()?.value === 'Poké Ball' && price().value === '11565')
      shortcut('z')
      await waitFor(() => status('5 处修改') && nameInput()?.value === 'New Ball' && price().value === '30000' && fling().value === '80')
      document.querySelector('.activity-item[title="技能编辑器"]').click()
      await waitFor(() => power()?.value === "40")
      enterText(power(), "120")
      await waitFor(() => status("6 处修改"))
      await openModule("商店编辑器")
      await pick(document.querySelector('.world-primary'), "New Ball")
      await waitFor(() => status("7 处修改"))
      const tabsBeforeClose = tabCount()
      const closeProject = await fileAction('关闭工程')
      if (closeProject.disabled) throw new Error('Close disabled with an open project')
      if (closeProject.querySelector('.menu-shortcut')?.textContent !== 'Ctrl+K') throw new Error('Incorrect close project shortcut')
      shortcut("k")
      await waitFor(() => !document.querySelector('.menu-action') && status('未保存') && status('7 处修改') && tabCount() === tabsBeforeClose)
      shortcut("n")
      await Promise.resolve()
      await waitFor(() => !status("正在处理") && status("未保存") && tabCount() === tabsBeforeClose)
      shortcut("o")
      await Promise.resolve()
      await waitFor(() => !status("正在处理") && status("未保存") && tabCount() === tabsBeforeClose)
      shortcut("o")
      await waitFor(() => !status("正在处理") && status("已保存") && tabCount() === tabsBeforeClose)
      const saveProject = await fileAction('保存工程')
      saveProject.click()
      await waitFor(() => status("工程已保存"))
      if (document.querySelector('.editor-tab.dirty')) throw new Error('Saving the project left dirty tabs')
      if (document.querySelector('.statusbar')?.textContent.includes('smoke.rbproj')) throw new Error('Statusbar repeats the project filename')
      if (!document.querySelector('.status-project')?.textContent.includes('已保存')) throw new Error('Missing project save status')
      const closeSaved = await fileAction('关闭工程')
      closeSaved.click()
      await waitFor(() => status('未打开工程') && !tabCount() && document.querySelectorAll('.workspace-start button').length === 2)
      await waitFor(() => document.querySelector('.workspace-recent-item')?.textContent.includes('smoke.rbproj'))
      const recentTrigger = await fileAction('最近打开')
      if (!recentTrigger || document.querySelector('.menu-submenu')) throw new Error('Expected a collapsed recent projects submenu')
      const recentGroup = recentTrigger.closest('.menu-group')
      recentGroup.dispatchEvent(new MouseEvent('mouseenter'))
      await waitFor(() => recentTrigger.getAttribute('aria-expanded') === 'true')
      const recentBounds = document.querySelector('.menu-submenu').getBoundingClientRect()
      if (recentBounds.left < recentTrigger.getBoundingClientRect().right || recentBounds.right > innerWidth) throw new Error('Recent projects submenu misplaced')
      recentGroup.dispatchEvent(new MouseEvent('mouseleave'))
      await waitFor(() => !document.querySelector('.menu-submenu'))
      recentTrigger.click()
      await waitFor(() => document.querySelector('.menu-submenu .menu-action'))
      const recentEntry = document.querySelector('.menu-submenu .menu-action')
      if (recentEntry.textContent.trim() !== 'smoke.rbproj' || !recentEntry.title.endsWith('smoke.rbproj')) throw new Error('Incorrect recent project entry')
      recentEntry.click()
      await waitFor(() => !document.querySelector('.menu-action') && !status('正在处理') && price()?.value === '30000')
      shortcut("k")
      await waitFor(() => status('未打开工程') && !tabCount())
      shortcut("o")
      await waitFor(() => !status("工程已保存") && !status("正在处理") && price()?.value === "30000" && fling()?.value === "80")
      await waitFor(() => selected() === "New Ball" && tab() === "New Ball" && iconsMatch() && description()?.value === "New text!\\nSecond line.")
      if (tabCount() !== 1) throw new Error('Tabs leaked between projects')
      shortcut("e")
      await waitFor(() => status("已导出"))
      await openModule("商店编辑器")
      await waitFor(() => document.querySelector('.shop-stock tr:nth-child(3) .world-choice')?.textContent.includes("New Ball"))
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })()`)
    fs.writeFileSync(path.join(os.tmpdir(), "rb-studio-shop.png"), (await window.capturePage()).toPNG())
    await window.webContents.executeJavaScript(`(async () => {
      const waitFor = async condition => {
        const deadline = performance.now() + 8000
        while (!condition()) {
          if (performance.now() > deadline) throw new Error("Smoke dialog timeout: " + condition)
          await new Promise(resolve => setTimeout(resolve, 25))
        }
      }
      document.querySelector('.activity-item[title="技能编辑器"]').click()
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      if (document.querySelector('.move-fields input[aria-label="威力"]')?.value !== "120") throw new Error("Missing move power")
      await waitFor(() => document.querySelector('.status-space')?.textContent.includes('预留空间'))
      document.querySelector('.status-space').click()
      await waitFor(() => document.querySelectorAll('.overview-row').length === 7 && document.querySelector('.overview-space-bar')?.clientWidth > 0)
      document.querySelector('.overview-dialog')?.closest('.el-dialog')?.querySelector('.el-dialog__headerbtn')?.click()
      await waitFor(() => !document.querySelector('.overview-dialog')?.clientWidth)
      const helpKey = new KeyboardEvent('keydown', { key: 'F1', cancelable: true })
      window.dispatchEvent(helpKey)
      await Promise.resolve()
      if (helpKey.defaultPrevented || document.querySelector('.guide-dialog')?.clientWidth) throw new Error('F1 still opens the guide')
      const helpMenu = Array.from(document.querySelectorAll('.menu-trigger')).find(button => button.textContent.trim() === '帮助(H)')
      helpMenu.click()
      await waitFor(() => document.querySelector('.menu-action'))
      Array.from(document.querySelectorAll('.menu-action')).find(button => button.textContent.trim() === '使用指南').click()
      await waitFor(() => document.querySelector('.guide-steps'))
      const chapters = Array.from(document.querySelectorAll('.guide-nav-item'))
      if (chapters.some(chapter => chapter.textContent.trim() === '更新日志')) throw new Error('Changelog nested in guide')
      for (const chapter of chapters) {
        chapter.click()
        await waitFor(() => chapter.getAttribute('aria-current') === 'page')
        const content = document.querySelector('.guide-content')
        if (!content.querySelector('h3') || content.scrollTop || content.scrollWidth > content.clientWidth) {
          throw new Error('Unexpected guide layout: ' + chapter.textContent)
        }
        if (chapter.textContent.includes('快捷键') && !content.textContent.includes('Ctrl + Shift + M')) throw new Error('Missing overview shortcut')
        content.scrollTop = content.scrollHeight
      }
      document.querySelector('.guide-dialog')?.closest('.el-dialog')?.querySelector('.el-dialog__headerbtn')?.click()
      await waitFor(() => !document.querySelector('.guide-dialog')?.clientWidth)
      helpMenu.click()
      await waitFor(() => document.querySelector('.menu-action'))
      Array.from(document.querySelectorAll('.menu-action')).find(button => button.textContent.trim() === '更新日志').click()
      await waitFor(() => document.querySelector('.changelog-dialog')?.clientWidth)
      const changelog = document.querySelector('.changelog-dialog')
      const overlay = changelog.closest('.el-overlay')
      await waitFor(() => getComputedStyle(overlay).opacity === '1' && !overlay.getAnimations({ subtree: true }).length)
      const titleHeight = getComputedStyle(document.documentElement).getPropertyValue('--titlebar-height').trim()
      if (!overlay.contains(document.elementFromPoint(4, 8)) || !getComputedStyle(overlay).backgroundImage.includes('rgba(0, 0, 0, 0) ' + titleHeight)) {
        throw new Error('Changelog overlay must intercept clicks while leaving the title bar clear')
      }
      const version = ${JSON.stringify(packageVersion)}
      if (!changelog.querySelector('.changelog-build').textContent.includes(version) || document.querySelector('.guide-dialog')?.clientWidth ||
        /内测|框架预览|早期版本|0[.]9[.]0|0[.]1[.]0|开发构建|本地构建|发布构建|未发布|当前安装版本/.test(changelog.textContent)) {
        throw new Error('Unexpected version or pre-release history in changelog')
      }
      const records = Array.from(changelog.querySelectorAll('.changelog-entry'))
      const current = ${JSON.stringify(loadChangelog(formatVersion)[0])}
      const date = current.version === version ? current.date : undefined
      if (!records[0].open || records.slice(1).some(row => row.open) || changelog.scrollWidth > changelog.clientWidth ||
        changelog.querySelector('.changelog-build time')?.dateTime !== date || records[0].querySelector('time') ||
        Boolean(changelog.querySelector('.changelog-compatibility')) !== Boolean(current.compatibility.length)) {
        throw new Error('Incorrect changelog layout or build metadata')
      }
      const section = records[0].querySelector('.changelog-more')
      if (section) {
        section.querySelector('summary').click()
        if (!section.open || !section.querySelector('ul').clientWidth) throw new Error('Cannot expand release notes')
      }
      changelog.closest('.el-dialog').querySelector('.el-dialog__headerbtn').click()
      await waitFor(() => !document.querySelector('.changelog-dialog'))
      helpMenu.click()
      await waitFor(() => document.querySelector('.menu-action'))
      Array.from(document.querySelectorAll('.menu-action')).find(button => button.textContent.trim() === '关于 RB Studio').click()
      await waitFor(() => document.querySelector('.about-dialog')?.clientWidth)
      const about = document.querySelector('.about-dialog')
      const versionInfo = about.querySelector('.about-version').textContent
      if (!versionInfo.includes(version) || !versionInfo.includes(version.startsWith('0.') ? '内测版' : '正式版')) {
        throw new Error('Unexpected application version')
      }
      const technical = about.querySelector('.about-technical')
      if (technical.open || !about.querySelector('.about-meta').textContent.includes('Run&Bun 1.07')) throw new Error('Unexpected about details')
      technical.querySelector('summary').click()
      if (!technical.open || !technical.textContent.includes('v${formatVersion}') || !technical.textContent.includes('Chromium') ||
        !technical.textContent.includes('当前构建') || about.scrollWidth > about.clientWidth) throw new Error('Invalid technical information')
      about.querySelector('.about-links button').click()
      await waitFor(() => !document.querySelector('.about-dialog') && document.querySelector('.changelog-dialog')?.clientWidth)
      document.querySelector('.changelog-dialog').closest('.el-dialog').querySelector('.el-dialog__headerbtn').click()
      await waitFor(() => !document.querySelector('.changelog-dialog'))
    })()`)
    await checkTheme(window, "dark")
    if (importArtworkArchive(fs.readFileSync(exportedIcon)) !== replacement) throw new Error("Unexpected icon ZIP export")
    const exported = importPokemonArchive(fs.readFileSync(exportedPokemon), details)
    if (exported.frontSprite !== artwork.frontSprite || exported.partyIcon !== artwork.partyIcon) throw new Error("Unexpected Pokémon ZIP export")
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
    if (tabChoices.length || leaveChoices.length || canceledOpens) throw new Error("Incomplete tab or project switch checks")
    leaveChoices.push(2)
    await window.webContents.executeJavaScript("document.querySelector('.move-fields button[aria-label=还原威力]').click()")
    window.close()
    await new Promise(resolve => setTimeout(resolve, 350))
    if (leaveChoices.length || window.isDestroyed()) throw new Error("Unsaved project closed without confirmation")
    updateAvailable = true
    fs.appendFileSync(filename, "\n")
    leaveChoices.push(0)
    await window.webContents.executeJavaScript(`(async () => {
      const waitFor = async condition => {
        const deadline = performance.now() + 8000
        while (!condition()) {
          if (performance.now() > deadline) throw new Error("Update dialog timeout: " + condition)
          await new Promise(resolve => setTimeout(resolve, 25))
        }
      }
      document.querySelector('.menu-trigger').click()
      await waitFor(() => document.querySelector('.menu-action'))
      Array.from(document.querySelectorAll('.menu-action')).find(button => button.textContent.includes('退出')).click()
      await waitFor(() => document.querySelector('.statusbar').textContent.includes('其他程序修改'))
      const action = label => Array.from(document.querySelectorAll('.studio-update button')).find(button => button.textContent.trim() === label)
      Array.from(document.querySelectorAll('.menu-trigger')).find(button => button.textContent.trim() === '帮助(H)').click()
      await waitFor(() => document.querySelector('.menu-action'))
      Array.from(document.querySelectorAll('.menu-action')).find(button => button.textContent.trim() === '关于 RB Studio').click()
      await waitFor(() => document.querySelector('.about-update')?.clientWidth)
      document.querySelector('.about-update').click()
      await waitFor(() => document.querySelector('.studio-update-notes')?.clientWidth)
      const notes = document.querySelector('.studio-update-notes')
      if (notes.querySelector('a, script, img') || notes.querySelectorAll('h3').length !== 2 ||
        notes.querySelectorAll('.is-bullet').length !== 2 || notes.textContent !== '更新测试工程 & ROM修复技能说明') {
        throw new Error('Unexpected remote release notes')
      }
      action('立即下载').click()
      await waitFor(() => action('稍后安装'))
      action('稍后安装').click()
      await waitFor(() => !document.querySelector('.studio-update'))
      Array.from(document.querySelectorAll('.statusbar button')).find(button => button.textContent.includes('重启以完成更新')).click()
      await waitFor(() => action('保存工程并重启'))
      action('保存工程并重启').click()
      await waitFor(() => document.querySelector('.studio-update-warning')?.textContent.includes('其他程序修改'))
      action('稍后安装').click()
      await waitFor(() => !document.querySelector('.studio-update'))
    })()`)
    if (installAttempted) throw new Error("Installer launched after a failed save")
    await window.webContents.executeJavaScript('window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }))')
    const clean = await window.webContents.executeJavaScript('document.querySelector(".statusbar").textContent.includes("已保存")')
    if (!clean) throw new Error("Undo did not restore saved revision")
    await window.loadFile(appPaths.renderer)
    await window.webContents.executeJavaScript(`(async () => {
      const deadline = performance.now() + 8000
      while (performance.now() < deadline) {
        const statusText = document.querySelector(".statusbar")?.textContent ?? ""
        if (document.querySelector(".status-project") && statusText.includes("已保存") && !statusText.includes("正在处理")) return
        await new Promise(resolve => setTimeout(resolve, 25))
      }
      throw new Error("Last project did not auto-open on startup: " + document.querySelector(".statusbar")?.textContent)
    })()`)
    if (leaveChoices.length) throw new Error("Quit did not ask to save")
    leaveChoices.push(0)
    await window.webContents.executeJavaScript(`(() => {
      const price = document.querySelector('.item-fields input[aria-label="价格"]')
      price.value = "31000"
      price.dispatchEvent(new Event("input"))
      price.dispatchEvent(new Event("change"))
    })()`)
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Save on exit timed out")), 8000)
      app.once("window-all-closed", () => {
        clearTimeout(timeout)
        resolve()
      })
      window.close()
    })
    const saved = JSON.parse(fs.readFileSync(filename, "utf8"))
    if (leaveChoices.length || !saved.itemChanges.some((entry: { field: string; value: number }) => entry.field === "price" && entry.value === 31000)) {
      throw new Error("Closing the window did not save the final change")
    }
    return shell
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
}

async function checkUpdateSimulation() {
  const options = createWindowOptions()
  options.webPreferences = { ...options.webPreferences, partition: "studio-update-smoke", backgroundThrottling: false }
  const preview = new BrowserWindow(options)
  const client = createUpdateSimulation(percent => service.progress(percent), 12)
  const service = registerUpdateCommands(preview, "simulation", client)
  registerWindowTheme(preview)
  registerProject(preview)
  try {
    await preview.loadFile(appPaths.renderer)
    await preview.webContents.executeJavaScript(`(async () => {
      const waitFor = async condition => {
        const deadline = performance.now() + 10000
        while (!condition()) {
          if (performance.now() > deadline) throw new Error("Update simulation timeout: " + condition)
          await new Promise(resolve => setTimeout(resolve, 25))
        }
      }
      const action = label => Array.from(document.querySelectorAll('.studio-update button')).find(button => button.textContent.trim() === label)
      await waitFor(() => action('立即下载') && document.querySelector('.studio-update-notes')?.textContent.includes('本地模拟'))
      action('立即下载').click()
      const progress = () => document.querySelector('.studio-update [role="progressbar"]')
      for (const threshold of [10, 55]) {
        await waitFor(() => Number(progress()?.getAttribute('aria-valuenow')) >= threshold)
        const track = progress()
        const fill = track.firstElementChild
        const percent = Number(track.getAttribute('aria-valuenow'))
        const expected = track.clientWidth * percent / 100
        if (!fill.clientHeight || !fill.clientWidth || Math.abs(fill.clientWidth - expected) > 1 ||
          getComputedStyle(fill).backgroundColor === getComputedStyle(track).backgroundColor ||
          !document.querySelector('.studio-update h2').textContent.includes(percent + '%')) {
          throw new Error('Update progress bar does not match ' + percent + '%')
        }
      }
      action('取消下载').click()
      await waitFor(() => action('立即下载'))
      action('立即下载').click()
      await waitFor(() => action('后台下载'))
      action('后台下载').click()
      const ready = () => Array.from(document.querySelectorAll('.statusbar button')).find(button => button.textContent.includes('模拟重启'))
      await waitFor(() => !document.querySelector('.studio-update') && ready())
      ready().click()
      await waitFor(() => action('模拟重启并安装'))
      action('模拟重启并安装').click()
      await waitFor(() => action('再次模拟'))
      action('再次模拟').click()
      await waitFor(() => action('跳过此版本'))
      action('跳过此版本').click()
      await waitFor(() => !document.querySelector('.studio-update') && !document.querySelector('.statusbar')?.textContent.includes('发现新版本'))
    })()`)
  } finally {
    preview.destroy()
  }
}

async function checkActivityOverflow(window: BrowserWindow) {
  await window.webContents.executeJavaScript(`(async () => {
    const shell = document.querySelector('.app-shell')
    const main = document.querySelector('.activity-main')
    if (main.closest('.activity-bar').querySelector('button[aria-label="关于"]')) {
      throw new Error('Unexpected About entry in the activity bar')
    }
    const initial = main.querySelector('.active')
    const all = Array.from(main.children, button => button.title)
    const afterLayout = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const key = value => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true }))
    const menu = () => main.querySelector('.activity-menu')
    const waitForResize = async overflow => {
      const deadline = performance.now() + 3000
      do {
        await afterLayout()
      } while (Boolean(main.querySelector('.activity-more')) !== overflow && performance.now() < deadline)
    }
    shell.style.height = '620px'
    await waitForResize(true)
    const more = main.querySelector('.activity-more button')
    if (!more || main.scrollHeight > main.clientHeight || more.getBoundingClientRect().bottom > main.getBoundingClientRect().bottom) {
      throw new Error('Activity modules overflow the available height: ' + [!!more, main.scrollHeight, main.clientHeight, all.length, initial.offsetHeight, shell.offsetHeight])
    }
    more.click()
    await afterLayout()
    const hidden = Array.from(menu().children)
    const labels = [...Array.from(main.querySelectorAll(':scope > button'), button => button.title), ...hidden.map(button => button.textContent.trim())]
    if (labels.join() !== all.join() || menu().getBoundingClientRect().top < main.getBoundingClientRect().top || document.activeElement !== hidden[0]) {
      throw new Error('Unexpected activity menu order, position or focus')
    }
    key('ArrowUp')
    if (document.activeElement !== hidden.at(-1)) throw new Error('Activity menu keyboard navigation failed')
    key('Escape')
    await afterLayout()
    if (menu() || document.activeElement !== more) throw new Error('Activity menu did not restore focus')
    more.click()
    await afterLayout()
    menu().lastElementChild.click()
    await afterLayout()
    if (menu() || !more.classList.contains('active')) throw new Error('Hidden module did not become active')
    more.click()
    await afterLayout()
    if (menu().lastElementChild.getAttribute('aria-checked') !== 'true') throw new Error('Missing active module in menu')
    document.querySelector('.workspace').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await afterLayout()
    if (menu()) throw new Error('Activity menu did not close on outside click')
    shell.style.removeProperty('height')
    await waitForResize(false)
    if (main.querySelector('.activity-more') || main.querySelector('.active')?.title !== all.at(-1)) {
      throw new Error('Resizing lost the active module')
    }
    initial.click()
  })()`)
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

  const result = await checkStudio(window)
  if (!process.env.RB_STUDIO_URL) await checkUpdateSimulation()
  if (errors.length) {
    throw new Error(`Renderer errors: ${errors.join(" | ")}`)
  }

  console.log(JSON.stringify(result))
  app.quit()
}).catch(error => {
  console.error(error)
  app.exit(1)
})

async function checkShell(window: BrowserWindow) {
  function loadStudio() {
    if (process.env.RB_STUDIO_URL) return window.loadURL(process.env.RB_STUDIO_URL)
    return window.loadFile(appPaths.renderer)
  }
  await loadStudio()
  window.webContents.debugger.attach()
  await window.webContents.debugger.sendCommand("Emulation.setFocusEmulationEnabled", { enabled: true })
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
  await checkActivityOverflow(window)
  const screenshot = path.join(os.tmpdir(), "rb-studio-smoke.png")
  fs.writeFileSync(screenshot, (await window.capturePage()).toPNG())

  const switchTheme = async () => window.webContents.executeJavaScript(`(async () => {
    const viewMenu = Array.from(document.querySelectorAll(".menu-trigger")).find(button => button.textContent.trim() === "视图(V)")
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
    document.querySelector('.explorer [aria-label="关闭资源管理器"]').click()
    await afterUpdate()
    document.querySelector(".inspector .icon-button").click()
    const viewMenu = Array.from(document.querySelectorAll(".menu-trigger")).find(button => button.textContent.trim() === "视图(V)")
    viewMenu.click()
    await afterUpdate()
    const overview = Array.from(document.querySelectorAll(".menu-action")).find(button => button.firstElementChild?.textContent === "工程修改总览与空间监控")
    const label = overview?.firstElementChild
    const shortcut = overview?.querySelector(".menu-shortcut")
    if (!label || !shortcut) throw new Error("Missing overview menu label or shortcut")
    const labelText = document.createRange()
    labelText.selectNodeContents(label)
    const shortcutBounds = shortcut.getBoundingClientRect()
    if (labelText.getClientRects().length !== 1 || labelText.getBoundingClientRect().right >= shortcutBounds.left ||
      shortcutBounds.right >= overview.getBoundingClientRect().right) {
      throw new Error("Overview menu label and shortcut do not fit on one line")
    }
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
  const captureTitlebarBackground = async () => (await window.capturePage({ x: 4, y: 8, width: 4, height: 4 })).toBitmap()
  const titlebarBackground = await captureTitlebarBackground()
  await window.webContents.executeJavaScript(`(async () => {
    const helpMenu = Array.from(document.querySelectorAll(".menu-trigger")).find(button => button.textContent.trim() === "帮助(H)")
    helpMenu.click()
    await new Promise(resolve => setTimeout(resolve, 0))
    const aboutAction = Array.from(document.querySelectorAll(".menu-action")).find(button => button.textContent.trim() === "关于 RB Studio")
    aboutAction.click()
    const deadline = performance.now() + 8000
    while (performance.now() < deadline) {
      await new Promise(resolve => setTimeout(resolve, 50))
      const dialog = document.querySelector(".about-dialog")?.closest(".el-dialog")
      if (!dialog?.clientWidth) continue
      const overlay = dialog.closest(".el-overlay")
      if (getComputedStyle(overlay).opacity !== "1" || overlay.getAnimations({ subtree: true }).length) continue
      const panel = getComputedStyle(document.querySelector(".explorer"))
      if (getComputedStyle(dialog).backgroundColor !== panel.backgroundColor) {
        throw new Error("Dialog does not match the active theme")
      }
      if (!overlay.contains(document.elementFromPoint(4, 8))) {
        throw new Error("Dialog allows clicks through to the title bar")
      }
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return
    }
    throw new Error("About dialog did not open")
  })()`)
  const lightScreenshot = path.join(os.tmpdir(), "rb-studio-smoke-light.png")
  fs.writeFileSync(lightScreenshot, (await window.capturePage()).toPNG())
  if (!titlebarBackground.length || !titlebarBackground.equals(await captureTitlebarBackground())) {
    throw new Error("Opening About changed the light title bar background")
  }
  await loadStudio()
  await switchTheme()
  await checkTheme(window, "dark")
  return { ...result, screenshot, lightScreenshot }
}

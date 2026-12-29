import path from "node:path"
import { app, BrowserWindow, Menu, shell } from "electron"
import { registerWindowTheme } from "./ipc/window-theme.js"
import { registerProject } from "./ipc/project.js"
import { registerUpdater } from "./ipc/updater.js"
import { createRecentProjects } from "./services/recent-projects.js"
import { appPaths } from "./paths.js"
import { createWindowOptions } from "./window-options.js"

app.setAppUserModelId("com.rbstudio.desktop")

function extractProjectArg(argv: string[]): string | null {
  const args = argv.slice(app.isPackaged ? 1 : 2)
  for (const arg of args) {
    if (!arg || arg.startsWith("-")) continue
    if (path.extname(arg).toLowerCase() === ".rbproj") return path.resolve(arg)
  }
  return null
}

let mainWindow: BrowserWindow | null = null
let pendingProjectPath: string | null = extractProjectArg(process.argv)

function queueExternalProject(filePath: string | null): void {
  if (!filePath || path.extname(filePath).toLowerCase() !== ".rbproj") return
  pendingProjectPath = path.resolve(filePath)
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
    mainWindow.webContents.send("project:external-open:v1")
  }
}

function createWindow() {
  const window = new BrowserWindow(createWindowOptions())
  mainWindow = window
  const recent = createRecentProjects(path.join(app.getPath("userData"), "recent-projects.json"))
  registerWindowTheme(window)
  registerUpdater(window)
  registerProject(window, undefined, undefined, {
    recent,
    takePendingPath: () => {
      const next = pendingProjectPath
      pendingProjectPath = null
      return next
    },
  })

  window.once("ready-to-show", () => window.show())
  window.on("closed", () => {
    if (mainWindow === window) mainWindow = null
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url)
    return { action: "deny" }
  })

  window.webContents.on("will-navigate", event => event.preventDefault())

  window.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F12") {
      window.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  if (app.isPackaged) {
    window.loadFile(appPaths.renderer)
  } else {
    const devUrl = process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173"
    window.loadURL(devUrl)
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("second-instance", (_event, commandLine) => {
    const target = extractProjectArg(commandLine)
    if (target) {
      queueExternalProject(target)
    } else if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.on("open-file", (event, filePath) => {
    event.preventDefault()
    queueExternalProject(filePath)
  })

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null)
    createWindow()

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit()
})

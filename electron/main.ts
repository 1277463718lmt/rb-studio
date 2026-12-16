import path from "node:path"
import { app, BrowserWindow, Menu, shell } from "electron"
import { registerWindowTheme } from "./ipc/window-theme.js"
import { registerProject } from "./ipc/project.js"
import { createWindowOptions } from "./window-options.js"

app.setAppUserModelId("com.rbstudio.desktop")

function createWindow() {
  const window = new BrowserWindow(createWindowOptions())
  registerWindowTheme(window)
  registerProject(window)

  window.once("ready-to-show", () => window.show())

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
    window.loadFile(path.join(app.getAppPath(), "dist", "index.html"))
  } else {
    const devUrl = process.env.VITE_DEV_SERVER_URL || "http://127.0.0.1:5173"
    window.loadURL(devUrl)
  }
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  createWindow()

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit()
})

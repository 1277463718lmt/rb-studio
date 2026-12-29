import { app, BrowserWindow, Menu } from "electron"
import { registerProject } from "#electron/ipc/project.js"
import { registerUpdateCommands } from "#electron/ipc/updater.js"
import { registerWindowTheme } from "#electron/ipc/window-theme.js"
import { createWindowOptions } from "#electron/window-options.js"
import { createUpdateSimulation } from "./update-fixture.js"

app.on("window-all-closed", () => app.quit())
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null)
  const options = createWindowOptions()
  options.webPreferences = { ...options.webPreferences, partition: "studio-update-preview" }
  const window = new BrowserWindow(options)
  const client = createUpdateSimulation(percent => service.progress(percent))
  const service = registerUpdateCommands(window, "simulation", client)
  window.once("closed", () => { void service.run("cancel") })
  registerWindowTheme(window)
  registerProject(window)
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }))
  window.webContents.on("will-navigate", event => event.preventDefault())
  window.once("ready-to-show", () => window.show())
  await window.loadURL("http://127.0.0.1:5174")
}).catch(error => {
  console.error(error)
  app.exit(1)
})

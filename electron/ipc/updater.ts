import { existsSync } from "node:fs"
import path from "node:path"
import { app, shell, type BrowserWindow } from "electron"
import updater from "electron-updater"
import { updateCommands, type UpdateMode } from "#shared/ipc/updater.js"
import { createUpdater, type UpdateClient } from "../services/updater.js"

function updateMode(): Exclude<UpdateMode, "simulation"> {
  if (!app.isPackaged || process.platform !== "win32" || !existsSync(path.join(process.resourcesPath, "app-update.yml"))) return "disabled"
  return process.env.PORTABLE_EXECUTABLE_FILE ? "portable" : "installer"
}

export function registerUpdateCommands(window: BrowserWindow, mode: UpdateMode, client: UpdateClient | null) {
  const contents = window.webContents
  const service = createUpdater(mode, client, state => {
    if (!contents.isDestroyed()) contents.send("updater:changed:v1", state)
  }, () => shell.openExternal("https://github.com/1277463718lmt/rb-studio-releases/releases/latest"))

  for (const command of updateCommands) {
    contents.ipc.handle(`updater:${command}:v1`, (event, ...args: unknown[]) => {
      if (event.senderFrame !== contents.mainFrame || args.length) throw new Error("INVALID_REQUEST")
      return service.run(command)
    })
  }
  return service
}

export function registerUpdater(window: BrowserWindow, mode = updateMode()) {
  const client = mode === "disabled" ? null : updater.autoUpdater
  const service = registerUpdateCommands(window, mode, client)
  if (client) {
    client.logger = null
    client.autoDownload = false
    client.autoInstallOnAppQuit = false
    client.allowPrerelease = false
    client.allowDowngrade = false
    client.disableWebInstaller = true
    client.disableDifferentialDownload = false
    const progress = (data: { percent: number }) => service.progress(data.percent)
    client.on("download-progress", progress)
    client.on("error", service.installFailed)
    window.once("closed", () => {
      client.removeListener("download-progress", progress)
      client.removeListener("error", service.installFailed)
    })
  }
}

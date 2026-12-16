import type { BrowserWindow } from "electron"
import { titleBarOverlay, windowThemes } from "../window-options.js"

/** 仅接受目标窗口主框架发来的有效主题变更通知。 */
export function registerWindowTheme(window: BrowserWindow) {
  window.webContents.ipc.on("window:theme:v1", (event, theme: unknown) => {
    if (event.senderFrame !== window.webContents.mainFrame) return
    if (theme !== "dark" && theme !== "light") return

    window.setBackgroundColor(windowThemes[theme].background)
    if (process.platform === "win32") window.setTitleBarOverlay(titleBarOverlay(theme))
  })
}


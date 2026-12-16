import path from "node:path"
import type { BrowserWindowConstructorOptions } from "electron"
import type { Theme } from "#shared/ipc/desktop.js"

export const windowThemes = {
  dark: { background: "#181b20", color: "#1e2025", symbolColor: "#e3e7ed" },
  light: { background: "#ffffff", color: "#eef1f5", symbolColor: "#202833" },
}

/** 根据主题配置 Windows 原生覆盖标题栏使用的按钮颜色。 */
export function titleBarOverlay(theme: Theme) {
  const { color, symbolColor } = windowThemes[theme]
  // 该高度必须与渲染层标题栏保持一致，避免系统按钮覆盖菜单区域。
  return { color, symbolColor, height: 38 }
}

/**
 * 构造主窗口和桌面冒烟检查共用的安全选项。
 * 渲染进程保持 Node 集成关闭、上下文隔离和 sandbox 开启。
 */
export function createWindowOptions(overrides: Pick<BrowserWindowConstructorOptions, "width" | "height" | "show"> = {}) {
  const options: BrowserWindowConstructorOptions = {
    width: 1440,
    height: 920,
    minWidth: 1000,
    minHeight: 680,
    show: false,
    backgroundColor: windowThemes.dark.background,
    autoHideMenuBar: true,
    icon: path.resolve(import.meta.dirname, "../../electron/icon.ico"),
    webPreferences: {
      preload: path.join(import.meta.dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
    ...overrides,
  }

  if (process.platform === "win32") {
    options.titleBarStyle = "hidden"
    options.titleBarOverlay = titleBarOverlay("dark")
  }

  return options
}

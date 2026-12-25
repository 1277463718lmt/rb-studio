import { dialog, type BrowserWindow } from "electron"
import { artworkCommands, projectCommands, projectExtraCommands } from "#shared/ipc/desktop.js"
import { createProjectFiles, type ProjectDialogs, type ProjectFilesOptions, type loadBase } from "../services/project-files.js"

const noInputCommands = new Set<string>(["create", "open", "import-artwork", "recent", "clear-recent", "open-pending"])

/**
 * 为窗口注册白名单工程命令，并限定 IPC 调用方为该窗口的主框架。
 * 工程状态在该窗口的闭包内独立保存，关闭窗口后随之释放。
 */
export function registerProject(window: BrowserWindow, dialogs: ProjectDialogs = {
  showSaveDialog: options => dialog.showSaveDialog(window, options),
  showOpenDialog: options => dialog.showOpenDialog(window, options),
  showMessageBoxSync: options => dialog.showMessageBoxSync(window, options),
}, getBase?: typeof loadBase, options?: ProjectFilesOptions) {
  const run = createProjectFiles(dialogs, getBase, options)
  for (const command of [...projectCommands, ...projectExtraCommands, ...artworkCommands, "script"] as const) {
    const needsInput = !noInputCommands.has(command)
    window.webContents.ipc.handle(`project:${command}:v1`, (event, ...args: unknown[]) => {
      if (event.senderFrame !== window.webContents.mainFrame || args.length !== Number(needsInput)) {
        return { code: "INVALID_REQUEST", message: "无效的工程操作。" }
      }
      return run(command, args[0])
    })
  }
  window.webContents.on("will-prevent-unload", event => {
    const result = dialogs.showMessageBoxSync({
      type: "warning", buttons: ["取消", "放弃修改"], defaultId: 0, cancelId: 0,
      message: "工程尚未保存或正在写入，确定要离开吗？",
    })
    if (result === 1) event.preventDefault()
  })
}

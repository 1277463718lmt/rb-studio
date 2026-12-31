import electron = require("electron")
import type { RBStudioDesktop } from "#shared/ipc/desktop.js"
import type { UpdateState } from "#shared/ipc/updater.js"

const { contextBridge, ipcRenderer, webUtils } = electron

// 仅暴露版本化的具名能力，不向渲染层转交任意 IPC 通道访问权限。
contextBridge.exposeInMainWorld("RBStudioDesktop", {
  platform: process.platform,
  updater: {
    state: () => ipcRenderer.invoke("updater:state:v1"),
    check: () => ipcRenderer.invoke("updater:check:v1"),
    download: () => ipcRenderer.invoke("updater:download:v1"),
    cancel: () => ipcRenderer.invoke("updater:cancel:v1"),
    install: () => ipcRenderer.invoke("updater:install:v1"),
    openRelease: () => ipcRenderer.invoke("updater:open-release:v1"),
    onChanged: listener => {
      const handler = (_event: Electron.IpcRendererEvent, state: UpdateState) => listener(state)
      ipcRenderer.on("updater:changed:v1", handler)
      return () => { ipcRenderer.removeListener("updater:changed:v1", handler) }
    },
  },
  createProject: () => ipcRenderer.invoke("project:create:v1"),
  openProject: () => ipcRenderer.invoke("project:open:v1"),
  openRecentProject: filePath => ipcRenderer.invoke("project:open-recent:v1", filePath),
  openDroppedProject: file => {
    const filePath = file instanceof File ? webUtils.getPathForFile(file) : ""
    if (!filePath) return Promise.resolve({ code: "INVALID_EXTENSION", message: "请拖入本地 .rbproj 工程文件。" })
    return ipcRenderer.invoke("project:open-file:v1", filePath)
  },
  openPendingProject: () => ipcRenderer.invoke("project:open-pending:v1"),
  listRecentProjects: () => ipcRenderer.invoke("project:recent:v1"),
  removeRecentProject: filePath => ipcRenderer.invoke("project:remove-recent:v1", filePath),
  clearRecentProjects: () => ipcRenderer.invoke("project:clear-recent:v1"),
  measureRomSpace: document => ipcRenderer.invoke("project:space:v1", document),
  onExternalProject: listener => {
    const handler = () => listener()
    ipcRenderer.on("project:external-open:v1", handler)
    return () => {
      ipcRenderer.removeListener("project:external-open:v1", handler)
    }
  },
  onCloseRequested: listener => {
    const handler = () => listener()
    ipcRenderer.on("window:close-requested:v1", handler)
    return () => { ipcRenderer.removeListener("window:close-requested:v1", handler) }
  },
  prepareProjectLeave: request => ipcRenderer.invoke("project:prepare-leave:v1", request),
  closeProject: unsaved => ipcRenderer.invoke("project:close:v1", unsaved),
  saveProject: document => ipcRenderer.invoke("project:save:v1", document),
  saveProjectAs: document => ipcRenderer.invoke("project:save-as:v1", document),
  exportRom: document => ipcRenderer.invoke("project:export:v1", document),
  previewScript: request => ipcRenderer.invoke("project:script:v1", request),
  importItemArtwork: () => ipcRenderer.invoke("project:import-artwork:v1"),
  exportItemArtwork: (id, artwork) => ipcRenderer.invoke("project:export-artwork:v1", { id, artwork }),
  importPokemonArtwork: id => ipcRenderer.invoke("project:import-pokemon-artwork:v1", id),
  exportPokemonArtwork: (id, artwork) => ipcRenderer.invoke("project:export-pokemon-artwork:v1", { id, artwork }),
  setWindowTheme: theme => ipcRenderer.send("window:theme:v1", theme),
  versions: {
    chrome: process.versions.chrome,
    electron: process.versions.electron,
  },
} satisfies RBStudioDesktop)

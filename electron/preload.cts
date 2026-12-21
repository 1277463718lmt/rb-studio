import electron = require("electron")
import type { RBStudioDesktop } from "#shared/ipc/desktop.js"

const { contextBridge, ipcRenderer } = electron

// 仅暴露版本化的具名能力，不向渲染层转交任意 IPC 通道访问权限。
contextBridge.exposeInMainWorld("RBStudioDesktop", {
  platform: process.platform,
  createProject: () => ipcRenderer.invoke("project:create:v1"),
  openProject: () => ipcRenderer.invoke("project:open:v1"),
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

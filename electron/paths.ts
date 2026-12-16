import path from "node:path"

const appRoot = path.resolve(import.meta.dirname, "../../..")

export const appPaths = {
  renderer: path.join(appRoot, "output/renderer/index.html"),
  resources: path.join(appRoot, "resources"),
  icon: path.join(appRoot, "electron/icon.ico"),
}

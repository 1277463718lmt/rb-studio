import type { UpdateBridge } from "@shared/ipc/updater"
export { version as appVersion } from "../../../package.json"

export function getUpdateBridge(): UpdateBridge | undefined {
  return window.RBStudioDesktop?.updater
}

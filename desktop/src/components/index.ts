import type { App } from "vue"
import AppIcon from "./app-icon/index.vue"
import RestoreButton from "./restore-button/index.vue"

export default function registerGlobalComponents(app: App): void {
  app.component("AppIcon", AppIcon)
  app.component("RestoreButton", RestoreButton)
}

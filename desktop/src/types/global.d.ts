import type { RBStudioDesktop } from "@shared/ipc/desktop"

declare global {
  interface Window {
    RBStudioDesktop?: RBStudioDesktop
  }
}

declare module "vue" {
  interface HTMLAttributes {
    "data-icon"?: string
  }

  interface OptionHTMLAttributes {
    "data-count"?: number
  }

  interface GlobalComponents {
    AppIcon: typeof import("@/components/app-icon/index.vue")["default"]
    RestoreButton: typeof import("@/components/restore-button/index.vue")["default"]
    ElDialog: typeof import("element-plus")["ElDialog"]
  }
}

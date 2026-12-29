import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import type { UpdateState } from "@shared/ipc/updater"
import { getUpdateBridge } from "@/services/updater"

const skipKey = "rb-studio.skipped-update"

export function useUpdater(prepareInstall: () => Promise<string>) {
  const bridge = getUpdateBridge()
  const state = ref<UpdateState>({ status: "idle", mode: "disabled" })
  const visible = ref(false)
  const warning = ref("")
  const preparing = ref(false)
  let timer: number | undefined
  let unsubscribe: (() => void) | undefined
  let automatic = false
  const skipped = ref("")

  const statusLabel = computed(() => {
    const { status, release, percent } = state.value
    if (status === "available" && release && release.version !== skipped.value) return "发现新版本 " + release.version
    if (status === "downloading") return percent === undefined ? "正在下载更新…" : "正在下载更新 " + percent + "%"
    if (status === "canceling") return "正在取消更新…"
    if (status === "downloaded") return state.value.mode === "simulation" ? "模拟重启以完成更新" : "重启以完成更新"
    if (status === "error" && release) return "更新失败，点击重试"
    return ""
  })

  async function request(action: "state" | "check" | "download" | "cancel" | "install" | "openRelease") {
    if (!bridge) return
    warning.value = ""
    try {
      const previous = state.value
      const result = await bridge[action]()
      if (previous === state.value) state.value = result
    } catch (error) {
      console.warn("Update IPC failed", error)
      warning.value = "无法连接更新服务，请稍后重试。"
    }
  }

  function show(): void {
    automatic = false
    visible.value = true
  }

  function check(): void {
    window.clearTimeout(timer)
    show()
    if (["idle", "current", "error", "available", "simulated"].includes(state.value.status)) void request("check")
  }

  function skip(): void {
    if (!state.value.release) return
    skipped.value = state.value.release.version
    try {
      localStorage.setItem(skipKey, skipped.value)
    } catch (error) {
      console.warn("Cannot persist skipped version", error)
    }
    visible.value = false
  }

  async function install(): Promise<void> {
    if (preparing.value || state.value.status !== "downloaded") return
    preparing.value = true
    try {
      warning.value = await prepareInstall()
      if (!warning.value) await request("install")
    } finally {
      preparing.value = false
    }
  }

  onMounted(async () => {
    if (!bridge) return
    try {
      skipped.value = localStorage.getItem(skipKey) ?? ""
    } catch (error) {
      console.warn("Cannot read skipped version", error)
    }
    unsubscribe = bridge.onChanged(next => {
      state.value = next
      if (automatic && next.status === "available" && next.release?.version !== skipped.value &&
        !Array.from(document.querySelectorAll('[role="dialog"]')).some(dialog => dialog.clientWidth)) show()
    })
    await request("state")
    if (state.value.mode === "disabled" || state.value.status !== "idle" || !unsubscribe) return
    timer = window.setTimeout(async () => {
      if (state.value.status !== "idle") return
      automatic = true
      await request("check")
      automatic = false
    }, 4000)
  })

  onBeforeUnmount(() => {
    window.clearTimeout(timer)
    unsubscribe?.()
    unsubscribe = undefined
  })

  return { state, visible, warning, statusLabel, preparing, check, show, skip, install, request }
}

import { readonly, ref } from "vue"
import type { Theme } from "@shared/ipc/desktop"
import { setWindowTheme } from "@/services/desktop"

const storageKey = "rb-studio.theme"
const theme = ref<Theme>("dark")

function applyTheme(value: Theme): void {
  theme.value = value
  document.documentElement.dataset.theme = value
  setWindowTheme(value)
}

/** 在挂载 Vue 前恢复本地主题偏好，并同步页面和原生窗口。 */
export function initializeTheme() {
  let savedTheme: string | null = null
  try {
    savedTheme = window.localStorage.getItem(storageKey)
  } catch (error) {
    console.warn("无法读取主题偏好，使用默认主题", error)
  }
  applyTheme(savedTheme === "light" ? "light" : "dark")
}

function toggleTheme(): void {
  applyTheme(theme.value === "dark" ? "light" : "dark")
  try {
    window.localStorage.setItem(storageKey, theme.value)
  } catch (error) {
    console.warn("无法保存主题偏好，仅在当前窗口生效", error)
  }
}

export function useTheme() {
  return { theme: readonly(theme), toggleTheme }
}

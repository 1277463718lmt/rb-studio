import type { ProjectCommand } from "@shared/ipc/desktop"

export interface EditorModule {
  id: string
  label: string
  short: string
  icon: string
}

export interface EditorResource {
  id: string
  label: string
  icon: string
  preview: boolean
  dirty: boolean
}

export interface MenuActionItem {
  id: string
  label: string
  shortcut?: string
  reason?: string
  separator?: false
}

export interface EditorMenu {
  id: string
  label: string
  items: (MenuActionItem | { id: string; separator: true })[]
}

export interface ProjectAction extends MenuActionItem {
  id: ProjectCommand | "undo" | "redo"
  shortcut: string
}

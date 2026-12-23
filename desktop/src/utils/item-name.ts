import translations from "@/assets/translations/zh-CN/items.json"
import type { ProjectSession } from "@/core/project/session"

const names = new Map<string, string>(Object.entries(translations))

export function translatedItemName(name: string): string {
  return names.get(name) || name
}

export function itemLabel(session: ProjectSession, id: number): string {
  const original = session.getItem(id).name
  const current = session.itemText(id, "name")
  return current === original ? translatedItemName(original) : current
}

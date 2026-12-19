import translations from "@/assets/translations/zh-CN/moves.json"
import type { ProjectSession } from "@/core/project/session"

const names = new Map<string, string | Record<number, string>>(Object.entries(translations))

export function translatedMoveName(name: string, id: number): string {
  const translation = names.get(name)
  return (typeof translation === "string" ? translation : translation?.[id]) || name
}

export function moveLabel(session: ProjectSession, id: number): string {
  const original = session.getMove(id).name
  const current = session.moveName(id)
  return current === original ? translatedMoveName(original, id) : current
}

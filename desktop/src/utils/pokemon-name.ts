import translations from "@/assets/translations/zh-CN/pokemon.json"
import type { ProjectSession } from "@/core/project/session"

const names = new Map<string, string | Record<number, string>>(Object.entries(translations))

export function translatedPokemonName(name: string, id: number): string {
  const translation = names.get(name)
  return (typeof translation === "string" ? translation : translation?.[id]) || name
}

export function pokemonLabel(session: ProjectSession, id: number): string {
  const original = session.getSpecies(id).name
  const current = session.speciesValue(id, "speciesName")
  return current === original ? translatedPokemonName(original, id) : current
}

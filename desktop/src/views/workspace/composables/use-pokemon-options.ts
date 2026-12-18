import { computed } from "vue"
import abilities from "@/assets/translations/zh-CN/abilities.json"
import { typeNames } from "@/core/pokemon/type-chart"
import { profile } from "@/core/profiles/run-bun"
import type { ProjectSession } from "@/core/project/session"
import { translatedMoveName } from "@/utils/move-name"
import { translatedItemName } from "@/utils/item-name"
import { pokemonLabel, translatedPokemonName } from "@/utils/pokemon-name"

export interface PokemonOption {
  id: number
  label: string
  name: string
  keywords: string
  typeId?: number
}

export function normalizeSearch(text: string): string {
  return text.toLowerCase().replaceAll("é", "e").replaceAll("’", "'")
}

function option(id: number, label: string, name = "", alias = ""): PokemonOption {
  return { id, label, name, keywords: normalizeSearch(`${String(id).padStart(4, "0")} ${label} ${name} ${alias}`) }
}

export function usePokemonOptions(props: { session: ProjectSession }) {
  const types = typeNames.map((name, id) => option(id, name))
  const ability = Object.entries(abilities).map(([id, name]) => option(Number(id), name))
  const species = computed(() => [option(0, "无"), ...props.session.species.map(({ id, name }) =>
    option(id, pokemonLabel(props.session, id), name, translatedPokemonName(name, id)))])
  const nationalDex = computed(() => [option(0, ""), ...props.session.species.slice(0, profile.dexCount).map(({ id, name }) =>
    option(id, `#${id} ${translatedPokemonName(name, id)}`, name))])
  const items = computed(() => props.session.items.map(({ id, name }) => {
    const current = props.session.itemText(id, "name")
    const translation = translatedItemName(name)
    return option(id, id === 0 ? "无" : current === name ? translation : current, name, translation)
  }))
  const moves = computed(() => [option(0, "请选择技能"), ...props.session.moves.map(({ id, name }) => {
    const current = props.session.moveName(id)
    const translation = translatedMoveName(name, id)
    return { ...option(id, current === name ? translation : current, name, translation), typeId: props.session.moveValue(id, "moveType") }
  })])
  return { types, ability, species, nationalDex, items, moves }
}

import { computed } from "vue"
import abilities from "@/assets/translations/zh-CN/abilities.json"
import { normalizeSearch, resourceTraits, type FilterableResource, type ResourceKind } from "@/composables/use-resource-filters"
import { typeNames } from "@/core/pokemon/type-chart"
import { profile } from "@/core/profiles/run-bun"
import type { ProjectSession } from "@/core/project/session"
import { translatedMoveName } from "@/utils/move-name"
import { translatedItemName } from "@/utils/item-name"
import { pokemonLabel, translatedPokemonName } from "@/utils/pokemon-name"
import { resourceCode } from "@/utils/resource-code"

export interface PokemonOption extends FilterableResource {
  id: number
  label: string
  name: string
  kind?: ResourceKind
  icon?: () => Uint8ClampedArray<ArrayBuffer> | null
}

function option(id: number, label: string, name = "", alias = ""): PokemonOption {
  return { id, label, name, keywords: normalizeSearch(`${resourceCode(id)} ${label} ${name} ${alias}`) }
}

export function usePokemonOptions(props: { session: ProjectSession }) {
  function resource(kind: ResourceKind, id: number, label: string, name = "", alias = ""): PokemonOption {
    const entry = { ...option(id, label, name, alias), kind }
    if (!id) return entry
    const icon = kind === "item" ? () => props.session.itemIcon(id) : kind === "pokemon" ? () => props.session.pokemonIcon(id) : undefined
    return { ...entry, ...resourceTraits(props.session, kind, id), icon }
  }

  const types = typeNames.map((name, id) => option(id, name))
  const ability = Object.entries(abilities).map(([id, name]) => option(Number(id), name))
  const species = computed(() => [resource("pokemon", 0, "无"), ...props.session.species.map(({ id, name }) =>
    resource("pokemon", id, pokemonLabel(props.session, id), name, translatedPokemonName(name, id)))])
  const nationalDex = computed(() => [resource("pokemon", 0, ""), ...props.session.species.slice(0, profile.dexCount).map(({ id, name }) =>
    resource("pokemon", id, translatedPokemonName(name, id), name))])
  const items = computed(() => props.session.items.map(({ id, name }) => {
    const current = props.session.itemText(id, "name")
    const translation = translatedItemName(name)
    return resource("item", id, id === 0 ? "无" : current === name ? translation : current, name, translation)
  }))
  const moves = computed(() => [resource("move", 0, "请选择技能"), ...props.session.moves.map(({ id, name }) => {
    const current = props.session.moveName(id)
    const translation = translatedMoveName(name, id)
    return resource("move", id, current === name ? translation : current, name, translation)
  })])
  return { types, ability, species, nationalDex, items, moves }
}

import { computed, ref } from "vue"
import type { ProjectSession } from "@/core/project/session"

export type ResourceKind = "item" | "pokemon" | "move"
export interface ResourceFilters {
  pocket: number
  type: number | null
  split: number | null
}

export interface FilterableResource {
  keywords: string
  pocket?: number
  types?: number[]
  split?: number
}

export function resourceTraits(session: ProjectSession, kind: ResourceKind, id: number) {
  if (kind === "item") return { pocket: session.itemValue(id, "pocket") }
  if (kind === "move") return { types: [session.moveValue(id, "moveType")], split: session.moveValue(id, "split") }
  return { types: [...new Set([session.speciesValue(id, "type1"), session.speciesValue(id, "type2")])] }
}

export function normalizeSearch(text: string): string {
  return text.toLowerCase().replaceAll("é", "e").replaceAll("’", "'")
}

function countChoice(counts: Map<number | null, number>, id: number | null): void {
  counts.set(id, (counts.get(id) ?? 0) + 1)
}

export function useResourceFilters<Entry extends FilterableResource>(entries: () => readonly Entry[]) {
  const searchQuery = ref("")
  const query = computed(() => normalizeSearch(searchQuery.value.trim()))
  const filters = ref<ResourceFilters>({ pocket: 0, type: null, split: null })
  const hasFilters = computed(() => filters.value.pocket !== 0 || filters.value.type !== null || filters.value.split !== null)

  function matchesSearchAndPocket(entry: Entry, pocket: number): boolean {
    return entry.keywords.includes(query.value) && (!pocket || entry.pocket === pocket)
  }

  function matchesFilters(entry: Entry): boolean {
    const { pocket, type, split } = filters.value
    return matchesSearchAndPocket(entry, pocket) &&
      (type === null || !!entry.types?.includes(type)) && (split === null || entry.split === split)
  }

  const filtered = computed(() => {
    const { pocket, type, split } = filters.value
    const typeCounts = new Map<number | null, number>()
    const splitCounts = new Map<number | null, number>()
    const pocketCounts = new Map<number | null, number>()
    const source = entries()
    const results = source.filter(entry => {
      if (entry.pocket !== undefined) countChoice(pocketCounts, entry.pocket)
      if (!matchesSearchAndPocket(entry, pocket)) return false
      const matchesType = type === null || !!entry.types?.includes(type)
      const matchesSplit = split === null || entry.split === split
      if (matchesSplit && entry.types) {
        countChoice(typeCounts, null)
        for (const id of entry.types) countChoice(typeCounts, id)
      }
      if (matchesType && entry.split !== undefined) {
        countChoice(splitCounts, null)
        countChoice(splitCounts, entry.split)
      }
      return matchesType && matchesSplit
    })
    return { results, total: source.length, pocketCounts, typeCounts, splitCounts }
  })
  const results = computed(() => filtered.value.results)

  function updateFilters(changes: Partial<ResourceFilters>): void {
    filters.value = { ...filters.value, ...changes }
  }

  function resetFilters(): void {
    searchQuery.value = ""
    filters.value = { pocket: 0, type: null, split: null }
  }

  return { searchQuery, query, filters, hasFilters, filtered, results, updateFilters, resetFilters, matchesFilters }
}

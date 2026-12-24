import { computed, ref } from "vue"
import type { ProjectSession } from "@/core/project/session"
import type { WildKind } from "@/core/wild/encounters"

export interface WildClipboardEntry {
  session: ProjectSession
  field: WildKind
  source: string
  sourceId: number
  data: number[]
}

const stored = ref<WildClipboardEntry | null>(null)

export function useWildClipboard(session: () => ProjectSession) {
  const clipboard = computed(() => stored.value?.session === session() ? stored.value : null)

  function copy(entry: Omit<WildClipboardEntry, "session">): void {
    stored.value = { session: session(), ...entry, data: [...entry.data] }
  }

  return { clipboard, copy }
}

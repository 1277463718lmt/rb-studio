import type { WildKind } from "@/core/wild/encounters"
import type { EventKind } from "@/core/event/events"

export interface WildLocation {
  module: "map" | "wild" | "trainer"
  event?: EventKind
  connections?: boolean
  id: number
  field?: WildKind
  slot?: number
}

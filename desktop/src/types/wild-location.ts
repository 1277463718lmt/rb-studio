import type { WildKind } from "@/core/wild/encounters"
import type { EventKind } from "@/core/event/events"

export interface WildLocation {
  module: "map" | "wild" | "trainer" | "pokemon" | "item" | "move"
  event?: EventKind
  connections?: boolean
  mapPage?: "map" | "wild" | "events" | "region" | "connections"
  id: number
  field?: WildKind
  slot?: number
}

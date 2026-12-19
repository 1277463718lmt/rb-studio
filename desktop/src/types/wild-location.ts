import type { WildKind } from "@/core/wild/encounters"

export interface WildLocation {
  module: "map" | "wild"
  id: number
  field?: WildKind
  slot?: number
}

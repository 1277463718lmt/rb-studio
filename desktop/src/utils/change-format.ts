import { allItemFields } from "@/core/item/items.js"
import { isMapChange, mapLabels } from "@/core/map/changes"
import { moveFields, moveNameField } from "@/core/move/moves.js"
import { isArtworkField } from "@/core/pokemon/artwork"
import { growthFields, isDexField, isGrowthField, isSpeciesChange, speciesLabels } from "@/core/pokemon/details"
import { stats } from "@/core/pokemon/stats.js"
import { typeCells } from "@/core/pokemon/type-chart"
import { profile } from "@/core/profiles/run-bun.js"
import { changeModule, type ProjectChange, type SpaceCategoryKey } from "@/core/project/document"
import type { ProjectSession } from "@/core/project/session"
import { romFreeSpaceTotal } from "@/core/rom/free-space.js"
import { isWildChange, wildKey, wildKinds, wildTypes } from "@/core/wild/encounters"
import { isWorldModule, roamingRates, worldLabels, worldResources } from "@/core/world/records"
import { mapCode, mapName } from "@/utils/map-name"
import { moveLabel } from "@/utils/move-name"
import { pokemonLabel } from "@/utils/pokemon-name"
import { resourceCode } from "@/utils/resource-code"

export const changeLabels: Record<string, string> = {
  ...Object.fromEntries([...stats, ...allItemFields, ...moveFields, moveNameField].map(field => [field.key, field.label])),
  ...worldLabels,
  ...Object.fromEntries(wildKinds.map(field => [field, wildTypes[field].label])),
  ...speciesLabels,
  ...mapLabels,
  trainer: "训练家",
  multiplier: "倍率",
  animation: "战斗动画",
}

export const spaceCategoryLabels: Record<SpaceCategoryKey, string> = {
  pokemon: "宝可梦",
  item: "道具",
  shop: "商店",
  wild: "野生遭遇",
  trainer: "训练家",
  map: "地图",
}

export function changeResourceName(session: ProjectSession, change: ProjectChange): string {
  const { id } = change
  if (change.field === "trainer") return `${resourceCode(id)} ${change.value.name}`
  if (isMapChange(change)) {
    return change.field === "regionName"
      ? `区域 #${session.baseMaps.byId.get(id)!.region.id}`
      : mapCode(session.maps.byId.get(id)!)
  }
  if (isWildChange(change)) {
    const entry = session.maps.byId.get(id & 65535)!
    return `${mapCode(entry)} ${mapName(entry)}${id >> 16 ? ` · 状态 ${id >> 16}` : ""}`
  }
  if (isSpeciesChange(change) && isDexField(change.field)) return `全国图鉴 ${resourceCode(id)}`
  const moduleId = changeModule(change)
  if (moduleId === "type-chart") return typeCells[id - 1]!.label
  if (isWorldModule(moduleId)) return worldResources[moduleId][id - 1]!.name
  if (moduleId === "move") return session.moveName(id)
  return moduleId === "item" ? session.itemText(id, "name") : pokemonLabel(session, id)
}

export function changeTitle(session: ProjectSession, change: ProjectChange): string {
  if (change.field === "trainer" || change.field === "artwork" || isArtworkField(change.field) || Array.isArray(change.value)) {
    return changeLabels[change.field]!
  }
  const original = session.original(change).value
  if (change.field === "animation") {
    return `${moveLabel(session, Number(original))} → ${moveLabel(session, Number(change.value))}`
  }
  if (isGrowthField(change.field)) {
    const definition = growthFields[change.field]
    if ("choices" in definition) return `${definition.choices.get(Number(original))} → ${definition.choices.get(Number(change.value))}`
  }
  return `${original} → ${change.value}`
}

export function changeSummaryText(session: ProjectSession, change: ProjectChange): string {
  if (isWildChange(change)) {
    return !change.value.length ? "已删除" : session.wild.has(wildKey(change)) ? "已修改" : "已新增"
  }
  if (change.field === "trainer") return `${change.value.party.length} 只`
  if (change.field === "mega") return change.value ? "开启" : "关闭"
  if (isGrowthField(change.field) || change.field === "animation") return changeTitle(session, change)
  if (change.field === "stock") return `${change.value.length} 件`
  if (Array.isArray(change.value)) return "已修改"
  if (change.field === "roamingRate") return roamingRates.get(change.value) ?? String(change.value)
  if (typeof change.value === "string") return "已修改"
  return `${session.original(change).value} → ${change.value}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes >= 1024 * 1024) {
    const mib = bytes / (1024 * 1024)
    return `${Number.isInteger(mib) ? mib : mib.toFixed(2)} MB`
  }
  const kib = bytes / 1024
  return `${kib >= 100 ? kib.toFixed(0) : kib.toFixed(1)} KB`
}

const formatOffset = (offset: number) => `0x${offset.toString(16).toUpperCase().padStart(8, "0")}`
export const romFreeSpaceRange = `${formatOffset(profile.freeStart)} – ${formatOffset(profile.freeEnd)}`
export const romFreeSpaceCapacity = formatBytes(romFreeSpaceTotal)

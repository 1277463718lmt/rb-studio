import translations from "@/assets/translations/zh-CN/maps.json"
import type { MapEntry, MapRegion } from "@/core/map/map-repository"

const regions = new Map(Object.entries(translations.regions))
const locations = new Map(Object.entries(translations.locations))

function mapKey(entry: MapEntry): string {
  return `${entry.mapGroup}-${entry.mapNum}`
}

export function mapCode(entry: MapEntry): string {
  return `#${mapKey(entry)}`
}

export function regionName(region: MapRegion): string {
  return regions.get(region.name) || region.name || `未命名区域 #${region.id}`
}

export function mapName(entry: MapEntry): string {
  return locations.get(mapKey(entry)) ?? regionName(entry.region)
}

import { mapProfile } from "../profiles/run-bun-map.js"
import { decodeGameText } from "../text/game-text.js"
import { createTilesetReader, type Tileset } from "../tileset/tileset.js"
import { pointer } from "./map-pointer.js"
import { readEvents, type EventTables } from "../event/events.js"
import { readConnections, type Connection } from "./connections.js"

export interface MapRegion {
  id: number
  name: string
  x: number
  y: number
  width: number
  height: number
}

export interface MapEntry {
  id: number
  mapGroup: number
  mapNum: number
  region: MapRegion
  width: number
  height: number
  layoutId: number
  mapType: number
  weather: number
  music: number
  headerOffset: number
  layoutOffset: number
  eventsOffset: number
  events: EventTables
  connections: Connection[]
  blocksOffset: number
  cells: Uint16Array
  primary: Tileset
  secondary: Tileset
}

export function mapId(mapGroup: number, mapNum: number): number {
  return mapGroup * 256 + mapNum
}

export class MapIndex {
  readonly byId = new Map<number, MapEntry>()
  readonly byRegion = new Map<number, MapEntry[]>()
  readonly regions = new Map<number, MapRegion>()
  readonly layouts = new Map<number, MapEntry[]>()

  constructor(entries: readonly MapEntry[]) {
    for (const entry of entries) {
      const regionId = entry.region.id
      this.regions.set(regionId, entry.region)
      const shared = this.layouts.get(entry.blocksOffset)
      if (shared) shared.push(entry)
      else this.layouts.set(entry.blocksOffset, [entry])
      this.byId.set(entry.id, entry)
      const group = this.byRegion.get(regionId)
      if (group) group.push(entry)
      else this.byRegion.set(regionId, [entry])
    }
  }
}

function readRegion(view: DataView, id: number): MapRegion {
  if (id >= mapProfile.regionCount) throw new RangeError(`地图区域编号 ${id} 超出范围。`)
  const offset = mapProfile.regionStart + id * mapProfile.regionStride
  const start = pointer(view, offset + 4, 1, 1)
  const bytes = new Uint8Array(view.buffer, view.byteOffset + start, Math.min(view.byteLength - start, mapProfile.maxNameBytes))
  return {
    id, name: decodeGameText(bytes),
    x: view.getUint8(offset), y: view.getUint8(offset + 1),
    width: view.getUint8(offset + 2), height: view.getUint8(offset + 3),
  }
}

export function readMaps(base: Uint8Array): MapEntry[] {
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength)
  const { groupsStart, groupCount, headerSize, layoutSize, maxDimension } = mapProfile
  const groups = Array.from({ length: groupCount }, (_, index) => pointer(view, groupsStart + index * 4, 4))
  groups.push(groupsStart)
  const regions = new Map<number, MapRegion>()
  const readTileset = createTilesetReader(view)
  const maps: MapEntry[] = []
  for (let mapGroup = 0; mapGroup < groupCount; mapGroup++) {
    const start = groups[mapGroup]!
    const count = (groups[mapGroup + 1]! - start) / 4
    if (count < 1 || count > 256) throw new RangeError(`地图组 ${mapGroup} 的范围异常。`)
    for (let mapNum = 0; mapNum < count; mapNum++) {
      const headerOffset = pointer(view, start + mapNum * 4, headerSize)
      const layoutOffset = pointer(view, headerOffset, layoutSize)
      const width = view.getUint32(layoutOffset, true)
      const height = view.getUint32(layoutOffset + 4, true)
      if (!width || !height || width > maxDimension || height > maxDimension) {
        throw new RangeError(`地图 ${mapGroup}-${mapNum} 的尺寸异常。`)
      }
      const regionId = view.getUint8(headerOffset + 0x14)
      const region = regions.get(regionId) ?? readRegion(view, regionId)
      regions.set(regionId, region)
      const blocksOffset = pointer(view, layoutOffset + 0x0c, width * height * 2, 2)
      const cells = new Uint16Array(width * height)
      for (let index = 0; index < cells.length; index++) cells[index] = view.getUint16(blocksOffset + index * 2, true)
      const eventsOffset = pointer(view, headerOffset + 4, 0x14)
      maps.push({
        id: mapId(mapGroup, mapNum), mapGroup, mapNum, region, width, height, headerOffset, layoutOffset,
        eventsOffset, events: readEvents(view, eventsOffset), connections: readConnections(view, headerOffset),
        blocksOffset, cells,
        primary: readTileset(layoutOffset + 0x10, false),
        secondary: readTileset(layoutOffset + 0x14, true),
        music: view.getUint16(headerOffset + 0x10, true),
        layoutId: view.getUint16(headerOffset + 0x12, true),
        weather: view.getUint8(headerOffset + 0x16),
        mapType: view.getUint8(headerOffset + 0x17),
      })
    }
  }
  return maps
}

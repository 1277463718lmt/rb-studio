import { changeModule, createDocument, isItemChange, isMoveChange, validateChange, validateItemChange, type ProjectChange, type ProjectDocument } from "./document.js"
import { isMoveAnimationChange, moveAnimationField, validateMoveChange, type Move, type MoveField } from "../move/moves.js"
import { validateMoveAnimationChange } from "../move/animations.js"
import { originalItemValue, type Item, type ItemField, type ItemTextField } from "../item/items.js"
import { isBerryField, validateYield } from "../item/berry.js"
import { renderArtwork } from "../item/icon.js"
import type { PokemonStatKey, Species } from "../pokemon/stats.js"
import { artworkFields, pokemonIconSize, renderFrame, type PokemonArtwork } from "../pokemon/artwork.js"
import { isDexField, isSpeciesChange, validateSpeciesChange, type SpeciesDetails, type SpeciesField, type SpeciesChange } from "../pokemon/details.js"
import { validateTypeChange, type Multiplier } from "../pokemon/type-chart.js"
import { isWorldChange, sameValue, validateWorldChange, worldFields, worldModules, type EncounterField, type WorldData } from "../world/records.js"
import { MapIndex, type MapEntry, type MapRegion } from "../map/map-repository.js"
import { trainerAreaHints, trainerRegionOrder } from "../profiles/trainer-groups.js"
import type { Connection } from "../map/connections.js"
import { applyMapChange, isMapChange, mapOriginal, validateMapChange } from "../map/changes.js"
import { validateTrainer, type Trainer } from "../world/trainers.js"
import type { ObjectSprite } from "../event/sprites.js"
import { isWildChange, validateWildBatch, wildIds, wildKey, wildKinds, type WildChange, type WildKind } from "../wild/encounters.js"

export interface SessionData {
  name: string
  species: Species[]
  items: Item[]
  moves: Move[]
  typeChart: Multiplier[]
  world: WorldData
  maps: MapEntry[]
  trainers?: Trainer[]
  trainerPortraits?: (Uint8ClampedArray<ArrayBuffer> | null)[]
  sprites?: (ObjectSprite | null)[]
  wild?: WildChange[]
  document: ProjectDocument
}

export type ConnectionEdit = { id: number; field: "connections"; value: Connection[] }
export type ConnectionBatch = { id: number; field: "connectionBatch"; value: ConnectionEdit[] }
export type ProjectEdit = ProjectChange | ConnectionBatch | { id: number; field: "pokemonArtwork"; value: PokemonArtwork }
  | { id: number; field: "pokemonTypes"; value: readonly number[] } | { id: number; field: "wildBatch"; value: WildChange[] }
  | { id: number; field: "tradePair"; value: { wanted: number; offered: number } }
  | { id: number; field: "restoreItem" }
  | { id: number; field: "restoreMove" }

interface TrainerArea {
  region: MapRegion
  maps: MapEntry[]
  hint?: string
}

interface EditOperation {
  before: ProjectChange[]
  after: ProjectChange[]
}

function copyChange(change: ProjectChange): ProjectChange {
  if (change.field === "trainer" || isMapChange(change)) return JSON.parse(JSON.stringify(change))
  if (isWildChange(change)) return { ...change, value: [...change.value] }
  if (change.field === "stock") return { ...change, value: [...change.value] }
  if (isSpeciesChange(change) && Array.isArray(change.value)) return { ...change, value: [...change.value] }
  return { ...change }
}

/** 一个工程窗口唯一的可编辑会话，集中保存净差异、保存快照和撤销历史。 */
export class ProjectSession {
  name: string
  species: Species[]
  items: Item[]
  moves: Move[]
  typeChart: Multiplier[]
  world: WorldData
  readonly maps: MapIndex
  readonly baseMaps: MapIndex
  readonly trainers: Trainer[]
  readonly trainerPortraits: (Uint8ClampedArray<ArrayBuffer> | null)[]
  readonly sprites: (ObjectSprite | null)[]
  readonly wild: Map<string, number[]>
  changes: Map<string, ProjectChange>
  undoStack: EditOperation[]
  redoStack: EditOperation[]
  saved = new Map<string, ProjectChange>()

  constructor({ name, species, items, moves, typeChart, world, maps, trainers = [], trainerPortraits = [], sprites = [], wild = [], document }: SessionData) {
    this.name = name
    this.species = species
    this.items = items
    this.moves = moves
    this.typeChart = typeChart
    this.world = world
    this.trainers = trainers
    this.trainerPortraits = trainerPortraits
    this.sprites = sprites
    this.baseMaps = new MapIndex(maps)
    const regions = new Map(Array.from(this.baseMaps.regions, ([id, region]) => [id, { ...region }]))
    this.maps = new MapIndex(maps.map(entry => ({ ...entry, region: regions.get(entry.region.id)!, events: { ...entry.events } })))
    this.wild = new Map(wild.map(record => [wildKey(record), record.value]))
    this.changes = new Map()
    this.undoStack = []
    this.redoStack = []
    for (const change of [...document.changes, ...document.speciesChanges, ...document.itemChanges, ...document.moveChanges, ...document.worldChanges, ...document.typeChanges, ...document.wildChanges]) this.apply(change)
    for (const change of [...document.trainerChanges, ...document.mapChanges]) this.apply(change)
    this.markSaved(name)
  }

  /** 当前差异是否与最近一次成功保存的快照不同。 */
  get dirty() {
    if (this.saved.size !== this.changes.size) return true
    for (const [key, change] of this.changes) {
      if (!sameValue(this.saved.get(key)?.value, change.value)) return true
    }
    return false
  }

  /** 仅在磁盘保存成功后调用，更新文件名和已保存差异快照。 */
  markSaved(name: string, snapshot: ReadonlyMap<string, ProjectChange> = this.changes) {
    this.name = name
    this.saved = new Map(snapshot)
  }

  /** 仅把选中的差异合入上次保存的快照，包含已还原到底版而从 changes 移除的字段。 */
  snapshotFor(keys: ReadonlySet<string>): Map<string, ProjectChange> {
    const snapshot = new Map(this.saved)
    for (const key of keys) {
      const current = this.changes.get(key)
      if (current) snapshot.set(key, current)
      else snapshot.delete(key)
    }
    return snapshot
  }

  /** 成组恢复选中字段的上次保存值，允许一次撤销整组放弃操作。 */
  discardUnsaved(keys: ReadonlySet<string>): void {
    const operation: EditOperation = { before: [], after: [] }
    for (const key of keys) {
      const current = this.changes.get(key)
      const saved = this.saved.get(key)
      if (sameValue(current?.value, saved?.value)) continue
      operation.before.push(current ?? this.original(saved!))
      operation.after.push(saved ?? this.original(current!))
    }
    this.record(operation)
  }

  /** 创建可持久化的工程文档副本，不暴露会话内部的修改记录对象。 */
  serialize(snapshot: ReadonlyMap<string, ProjectChange> = this.changes): ProjectDocument {
    const document = createDocument()
    for (const entry of snapshot.values()) {
      const change = copyChange(entry)
      if (isMapChange(change)) document.mapChanges.push(change)
      else if (change.field === "trainer") document.trainerChanges.push(change)
      else if (isWildChange(change)) document.wildChanges.push(change)
      else if (isSpeciesChange(change)) document.speciesChanges.push(change)
      else if (isItemChange(change)) document.itemChanges.push(change)
      else if (isMoveChange(change)) document.moveChanges.push(change)
      else if (change.field === "multiplier") document.typeChanges.push(change)
      else if (isWorldChange(change)) document.worldChanges.push(change)
      else document.changes.push(change)
    }
    return document
  }

  /** 按从 1 开始的物种编号取得底版记录，编号越界时抛出 RangeError。 */
  getSpecies(id: number): Species {
    const species = this.species[id - 1]
    if (!species) throw new RangeError("宝可梦编号超出范围。")
    return species
  }

  value(id: number, field: PokemonStatKey): number {
    const change = this.changes.get(`pokemon:${id}:${field}`)
    return typeof change?.value === "number" ? change.value : this.getSpecies(id).original[field]
  }

  nationalId(id: number): number {
    const value = this.changes.get(`pokemon:${id}:nationalId`)?.value
    return typeof value === "number" ? value : this.getSpecies(id).dex
  }

  speciesKey(id: number, field: SpeciesField): number {
    return isDexField(field) ? this.nationalId(id) : id
  }

  speciesValue<Field extends SpeciesField>(id: number, field: Field): SpeciesDetails[Field] {
    const key = this.speciesKey(id, field)
    return (this.changes.get(`pokemon:${key}:${field}`)?.value ?? this.getSpecies(key).details[field]) as SpeciesDetails[Field]
  }

  changeTarget(change: ProjectChange, preferred?: number): number | undefined {
    if (isMapChange(change)) {
      const targets = this.mapTargets(change)
      return preferred !== undefined && targets.includes(preferred) ? preferred : targets[0] ?? change.id
    }
    if (isWildChange(change)) return change.id & 65535
    if (!isSpeciesChange(change) || !isDexField(change.field)) return change.id
    if (preferred && this.species[preferred - 1] && this.nationalId(preferred) === change.id) return preferred
    return this.species.find(entry => this.nationalId(entry.id) === change.id)?.id
  }

  mapTargets(change: ProjectChange): number[] {
    if (change.field === "regionName") {
      const region = this.baseMaps.byId.get(change.id)!.region.id
      return (this.maps.byRegion.get(region) ?? []).map(entry => entry.id)
    }
    if (change.field === "cells") return this.maps.layouts.get(this.maps.byId.get(change.id)!.blocksOffset)!.map(entry => entry.id)
    return [change.id]
  }

  trainer(id: number): Trainer {
    const change = this.changes.get(`trainer:${id}:trainer`)
    return change?.field === "trainer" ? change.value : this.trainers[id - 1]!
  }

  get trainerLinks() {
    const links = new Map<number, { entry: MapEntry; slot: number }[]>()
    for (const entry of this.maps.byId.values()) {
      entry.events.object.forEach((event, slot) => {
        if (!event.trainer) return
        const locations = links.get(event.trainer) ?? []
        locations.push({ entry, slot })
        links.set(event.trainer, locations)
      })
    }
    return links
  }

  trainerAreas(id: number, links: readonly { entry: MapEntry }[]): TrainerArea[] {
    if (!links.length) {
      const hint = trainerAreaHints.get(id)
      const region = hint && this.maps.regions.get(hint.regionId)
      return region ? [{ region, maps: [], hint: hint.area }] : []
    }
    const areas = new Map<number, TrainerArea>()
    for (const { entry } of links) {
      const region = entry.region
      const area: TrainerArea = areas.get(region.id) ?? { region, maps: [] }
      if (!area.maps.includes(entry)) area.maps.push(entry)
      areas.set(region.id, area)
    }
    return [...areas.values()]
  }

  get trainerDistribution() {
    const links = this.trainerLinks
    const groups = new Map<number, { id: number; maps: MapEntry[]; hint?: string }[]>()
    const regionIds = new Set([...trainerRegionOrder, ...this.maps.regions.keys(), -1])
    for (const regionId of regionIds) groups.set(regionId, [])
    for (let id = 1; id <= this.trainers.length; id++) {
      const areas = this.trainerAreas(id, links.get(id) ?? [])
      if (!areas.length) groups.get(-1)!.push({ id, maps: [] })
      for (const { region, maps, hint } of areas) groups.get(region.id)!.push({ id, maps, hint })
    }
    return Array.from(groups, ([id, entries]) => ({ id, region: this.maps.regions.get(id), entries }))
      .filter(group => group.entries.length)
  }

  pokemonArtwork(id: number): PokemonArtwork {
    return Object.fromEntries(artworkFields.map(field => [field, this.speciesValue(id, field)])) as PokemonArtwork
  }

  pokemonIcon(id: number) {
    const species = this.getSpecies(id)
    const tiles = this.speciesValue(id, "partyIcon")
    return tiles === species.details.partyIcon ? species.iconPreview : renderFrame(tiles, species.iconPalette, 0, pokemonIconSize)
  }

  replacePokemonArtwork(id: number, artwork: PokemonArtwork): void {
    const operation: EditOperation = { before: [], after: [] }
    const original = this.getSpecies(id).details
    for (const field of artworkFields) {
      const entry = { id, field, value: artwork[field] }
      validateSpeciesChange(entry, original[field])
      const value = this.speciesValue(id, field)
      if (value === entry.value) continue
      operation.before.push({ id, field, value })
      operation.after.push(entry)
    }
    this.record(operation)
  }

  replacePokemonTypes(id: number, types: readonly number[]): void {
    if (!Array.isArray(types) || types.length < 1 || types.length > 2) throw new RangeError("请选择一到两种属性。")
    const original = this.getSpecies(id).details
    const operation: EditOperation = { before: [], after: [] }
    for (const [index, field] of (["type1", "type2"] as const).entries()) {
      const entry = { id, field, value: types[types.length === 1 ? 0 : index]! }
      validateSpeciesChange(entry, original[field])
      const value = this.speciesValue(id, field)
      if (value === entry.value) continue
      operation.before.push({ id, field, value })
      operation.after.push(entry)
    }
    this.record(operation)
  }

  fillLevelMoves(entries: SpeciesChange[]): void {
    const operation: EditOperation = { before: [], after: [] }
    for (const entry of entries) {
      if (entry.field !== "levelMoves" || this.speciesValue(entry.id, "levelMoves").length) continue
      validateSpeciesChange(entry)
      operation.before.push({ ...entry, value: [] })
      operation.after.push(copyChange(entry))
    }
    this.record(operation)
  }

  /** 道具编号从 0 开始，包含底版的空道具记录。 */
  getItem(id: number): Item {
    const item = this.items[id]
    if (!item) throw new RangeError("道具编号超出范围。")
    return item
  }

  itemValue(id: number, field: ItemField): number {
    const value = this.changes.get(`item:${id}:${field}`)?.value
    return typeof value === "number" ? value : originalItemValue(this.getItem(id), field)
  }

  itemText(id: number, field: ItemTextField): string {
    const value = this.changes.get(`item:${id}:${field}`)?.value
    return typeof value === "string" ? value : this.getItem(id)[field]
  }

  itemArtwork(id: number): string {
    const change = this.changes.get(`item:${id}:artwork`)
    return change?.field === "artwork" ? change.value : this.getItem(id).artwork
  }

  itemIcon(id: number) {
    const change = this.changes.get(`item:${id}:artwork`)
    return change?.field === "artwork" ? renderArtwork(change.value) : this.getItem(id).icon
  }

  getMove(id: number): Move {
    const move = this.moves[id - 1]
    if (!move) throw new RangeError("技能编号超出范围。")
    return move
  }

  moveName(id: number): string {
    const value = this.changes.get(`move:${id}:moveName`)?.value
    return typeof value === "string" ? value : this.getMove(id).name
  }

  moveValue(id: number, field: MoveField): number {
    const value = this.changes.get(`move:${id}:${field}`)?.value
    return typeof value === "number" ? value : this.getMove(id).original[field]
  }

  moveAnimation(id: number): number {
    const change = this.changes.get(`move:${id}:${moveAnimationField}`)
    return change && isMoveAnimationChange(change) ? change.value : id
  }

  multiplier(id: number): Multiplier {
    const change = this.changes.get(`type-chart:${id}:multiplier`)
    return change?.field === "multiplier" ? change.value : this.typeChart[id - 1]!
  }

  stock(id: number): readonly number[] {
    const change = this.changes.get(`shop:${id}:stock`)
    return change?.field === "stock" ? change.value : this.world.stocks[id - 1]!
  }

  encounter(id: number, field: EncounterField): number {
    const value = this.changes.get(`${worldModules[field]}:${id}:${field}`)?.value
    return typeof value === "number" ? value : this.world.encounters[`${field}:${id}`]!
  }

  randomize(module: "fixed" | "trade"): void {
    const pool = this.world.randomPool
    if (!pool.length) throw new Error("底版没有可随机选择的宝可梦。")
    const operation: EditOperation = { before: [], after: [] }
    for (const { id, field } of worldFields) {
      if (worldModules[field] !== module) continue
      const current = this.encounter(id, field)
      const value = pool[Math.floor(Math.random() * pool.length)]!
      if (value === current) continue
      validateWorldChange({ id, field, value })
      operation.before.push({ id, field, value: current })
      operation.after.push({ id, field, value })
    }
    this.record(operation)
  }

  wildValue(id: number, field: WildKind): number[] {
    const key = `wild:${id}:${field}`
    const change = this.changes.get(key)
    return change && isWildChange(change) ? change.value : this.wild.get(key) ?? []
  }

  wildTables(location: number): WildChange[] {
    return wildIds(location).flatMap(id => wildKinds.map(field => ({ id, field, value: this.wildValue(id, field) })).filter(table => table.value.length))
  }

  editWild(batch: WildChange[]): void {
    const operation: EditOperation = { before: [], after: [] }
    for (const change of validateWildBatch(batch, this.wild, location => this.maps.byId.has(location))) {
      const value = this.wildValue(change.id, change.field)
      if (sameValue(value, change.value)) continue
      operation.before.push({ ...change, value: [...value] })
      operation.after.push(copyChange(change))
    }
    this.record(operation)
  }

  original(change: ProjectChange): ProjectChange {
    const { id } = change
    if (isMapChange(change)) return mapOriginal(this.baseMaps, change)
    if (change.field === "trainer") return { ...change, value: this.trainers[id - 1]! }
    if (isWildChange(change)) return { ...change, value: this.wild.get(wildKey(change)) ?? [] }
    if (isSpeciesChange(change)) return { ...change, value: this.getSpecies(id).details[change.field] }
    if (change.field === "multiplier") return { ...change, value: this.typeChart[id - 1]! }
    if (change.field === "stock") return { ...change, value: this.world.stocks[id - 1]! }
    if (isWorldChange(change)) return { ...change, value: this.world.encounters[`${change.field}:${id}`]! }
    if (isMoveChange(change)) {
      const move = this.getMove(id)
      if (isMoveAnimationChange(change)) return { ...change, value: id }
      if (change.field === "moveName") return { ...change, value: move.name }
      return { ...change, value: move.original[change.field] }
    }
    if (isItemChange(change)) {
      if (change.field === "name" || change.field === "description" || change.field === "artwork") {
        return { ...change, value: this.getItem(id)[change.field] }
      }
      return { ...change, value: originalItemValue(this.getItem(id), change.field) }
    }
    return { ...change, value: this.getSpecies(id).original[change.field] }
  }

  /** 将值折叠到相对底版的净差异；还原为原值时移除该差异。 */
  apply(change: ProjectChange): void {
    const { id, field, value } = change
    const key = `${changeModule(change)}:${id}:${field}`
    if (isMapChange(change)) applyMapChange(this.maps, this.baseMaps, change)
    if (sameValue(this.original(change).value, value)) this.changes.delete(key)
    else this.changes.set(key, copyChange(change))
  }

  /** 验证并记录一次编辑；新编辑会清除已有的重做历史。 */
  edit(change: ProjectEdit): void {
    if (change.field === "restoreItem" || change.field === "restoreMove") {
      const module = change.field === "restoreItem" ? "item" : "move"
      if (module === "item") this.getItem(change.id)
      else this.getMove(change.id)
      const before = Array.from(this.changes.values()).filter(entry => entry.id === change.id && changeModule(entry) === module)
      return this.record({ before, after: before.map(entry => this.original(entry)) })
    }
    if (change.field === "tradePair") {
      const operation: EditOperation = { before: [], after: [] }
      for (const field of ["wanted", "offered"] as const) {
        const entry = { id: change.id, field, value: change.value[field] }
        validateWorldChange(entry)
        const value = this.encounter(change.id, field)
        if (value === entry.value) continue
        operation.before.push({ id: change.id, field, value })
        operation.after.push(entry)
      }
      return this.record(operation)
    }
    if (change.field === "pokemonTypes") return this.replacePokemonTypes(change.id, change.value)
    if (change.field === "connectionBatch") {
      const operation: EditOperation = { before: [], after: [] }
      const ids = new Set<number>()
      for (const edit of change.value) {
        if (ids.has(edit.id)) throw new Error("同一地图的连接不能重复提交。")
        ids.add(edit.id)
        validateMapChange(this.baseMaps, edit)
        const before = this.changes.get("map:" + edit.id + ":connections") ?? this.original(edit)
        if (sameValue(before.value, edit.value)) continue
        operation.before.push(copyChange(before))
        operation.after.push(copyChange(edit))
      }
      return this.record(operation)
    }
    if (change.field === "wildBatch") return this.editWild(change.value)
    if (isWildChange(change)) return this.editWild([change])
    if (change.field === "pokemonArtwork") return this.replacePokemonArtwork(change.id, change.value)
    const key = `${changeModule(change)}:${change.id}:${change.field}`
    const original = this.original(change)
    if (isMapChange(change)) validateMapChange(this.baseMaps, change)
    else if (change.field === "trainer") validateTrainer(change, this.trainers[change.id - 1]!)
    else if (isSpeciesChange(change)) validateSpeciesChange(change, original.value)
    else if (change.field === "multiplier") validateTypeChange(change)
    else if (isWorldChange(change)) validateWorldChange(change)
    else if (change.value !== original.value) {
      if (isMoveAnimationChange(change)) validateMoveAnimationChange(change)
      else if (isMoveChange(change)) validateMoveChange(change)
      else if (isItemChange(change)) validateItemChange(change)
      else validateChange(change)
      if (change.field === "fieldUseFunc" && change.value !== 0 && !this.items.some(item => item.original.fieldUseFunc === change.value)) {
        throw new Error("场外使用函数必须来自底版。")
      }
    }
    const before = this.changes.get(key) ?? original
    if (sameValue(before.value, change.value)) return
    if (isBerryField(change.field) && typeof change.value === "number") {
      validateYield({
        minYield: change.field === "minYield" ? change.value : this.itemValue(change.id, "minYield"),
        maxYield: change.field === "maxYield" ? change.value : this.itemValue(change.id, "maxYield"),
      })
    }
    const after = copyChange(change)
    this.record({ before: [before], after: [after] })
  }

  record(operation: EditOperation): void {
    if (!operation.after.length) return
    this.undoStack.push(operation)
    this.redoStack.length = 0
    for (const change of operation.after) this.apply(change)
  }

  /** 撤销最近一次编辑，并保留该操作供重做使用。无可撤销项时不做任何修改。 */
  undo() {
    const operation = this.undoStack.pop()
    if (!operation) return
    for (const change of operation.before) this.apply(change)
    this.redoStack.push(operation)
  }

  /** 重做最近一次撤销。无可重做项时不做任何修改。 */
  redo() {
    const operation = this.redoStack.pop()
    if (!operation) return
    for (const change of operation.after) this.apply(change)
    this.undoStack.push(operation)
  }
}

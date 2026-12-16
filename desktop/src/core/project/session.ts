import { changeModule, createDocument, isItemChange, isMoveChange, validateChange, validateItemChange, type ProjectChange, type ProjectDocument } from "./document.js"
import { validateMoveChange, type Move, type MoveField } from "../move/moves.js"
import { originalItemValue, type Item, type ItemField, type ItemTextField } from "../item/items.js"
import { isBerryField, validateYield } from "../item/berry.js"
import { renderArtwork } from "../item/icon.js"
import type { PokemonStatKey, Species } from "../pokemon/stats.js"
import { isWorldChange, sameValue, validateWorldChange, worldFields, worldModules, type EncounterField, type WorldData } from "../world/records.js"

export interface SessionData {
  name: string
  species: Species[]
  items: Item[]
  moves: Move[]
  world: WorldData
  document: ProjectDocument
}

interface EditOperation {
  before: ProjectChange[]
  after: ProjectChange[]
}

/** 一个工程窗口唯一的可编辑会话，集中保存净差异、保存快照和撤销历史。 */
export class ProjectSession {
  name: string
  species: Species[]
  items: Item[]
  moves: Move[]
  world: WorldData
  changes: Map<string, ProjectChange>
  undoStack: EditOperation[]
  redoStack: EditOperation[]
  saved = new Map<string, ProjectChange>()

  constructor({ name, species, items, moves, world, document }: SessionData) {
    this.name = name
    this.species = species
    this.items = items
    this.moves = moves
    this.world = world
    this.changes = new Map()
    this.undoStack = []
    this.redoStack = []
    for (const change of [...document.changes, ...document.itemChanges, ...document.moveChanges, ...document.worldChanges]) this.apply(change)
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
  markSaved(name: string) {
    this.name = name
    this.saved = new Map(this.changes)
  }

  /** 创建可持久化的工程文档副本，不暴露会话内部的修改记录对象。 */
  serialize(): ProjectDocument {
    const document = createDocument()
    for (const change of this.changes.values()) {
      if (isItemChange(change)) document.itemChanges.push({ ...change })
      else if (isMoveChange(change)) document.moveChanges.push({ ...change })
      else if (change.field === "stock") document.worldChanges.push({ ...change, value: [...change.value] })
      else if (isWorldChange(change)) document.worldChanges.push({ ...change })
      else document.changes.push({ ...change })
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

  original(change: ProjectChange): ProjectChange {
    const { id } = change
    if (change.field === "stock") return { ...change, value: this.world.stocks[id - 1]! }
    if (isWorldChange(change)) return { ...change, value: this.world.encounters[`${change.field}:${id}`]! }
    if (isMoveChange(change)) {
      const move = this.getMove(id)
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
    if (sameValue(this.original(change).value, value)) this.changes.delete(key)
    else this.changes.set(key, change.field === "stock" ? { ...change, value: [...change.value] } : change)
  }

  /** 验证并记录一次编辑；新编辑会清除已有的重做历史。 */
  edit(change: ProjectChange): void {
    const key = `${changeModule(change)}:${change.id}:${change.field}`
    const original = this.original(change)
    if (isWorldChange(change)) validateWorldChange(change)
    else if (change.value !== original.value) {
      if (isMoveChange(change)) validateMoveChange(change)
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
    const after = change.field === "stock" ? { ...change, value: [...change.value] } : change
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

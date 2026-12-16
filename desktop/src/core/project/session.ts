import { changeModule, createDocument, isItemChange, isMoveChange, validateChange, validateItemChange, type ProjectChange, type ProjectDocument } from "./document.js"
import { validateMoveChange, type Move, type MoveField } from "../move/moves.js"
import { originalItemValue, type Item, type ItemField, type ItemTextField } from "../item/items.js"
import { isBerryField, validateYield } from "../item/berry.js"
import { renderArtwork } from "../item/icon.js"
import type { PokemonStatKey, Species } from "../pokemon/stats.js"

export interface SessionData {
  name: string
  species: Species[]
  items: Item[]
  moves: Move[]
  document: ProjectDocument
}

interface EditOperation {
  before: ProjectChange
  after: ProjectChange
}

/** 一个工程窗口唯一的可编辑会话，集中保存净差异、保存快照和撤销历史。 */
export class ProjectSession {
  name: string
  species: Species[]
  items: Item[]
  moves: Move[]
  changes: Map<string, ProjectChange>
  undoStack: EditOperation[]
  redoStack: EditOperation[]
  saved = new Map<string, ProjectChange>()

  constructor({ name, species, items, moves, document }: SessionData) {
    this.name = name
    this.species = species
    this.items = items
    this.moves = moves
    this.changes = new Map()
    this.undoStack = []
    this.redoStack = []
    for (const change of [...document.changes, ...document.itemChanges, ...document.moveChanges]) this.apply(change)
    this.markSaved(name)
  }

  /** 当前差异是否与最近一次成功保存的快照不同。 */
  get dirty() {
    if (this.saved.size !== this.changes.size) return true
    for (const [key, change] of this.changes) {
      if (this.saved.get(key)?.value !== change.value) return true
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

  original(change: ProjectChange): ProjectChange {
    const { id } = change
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
    if (this.original(change).value === value) this.changes.delete(key)
    else this.changes.set(key, change)
  }

  /** 验证并记录一次编辑；新编辑会清除已有的重做历史。 */
  edit(change: ProjectChange): void {
    const key = `${changeModule(change)}:${change.id}:${change.field}`
    const original = this.original(change)
    if (change.value !== original.value) {
      if (isMoveChange(change)) validateMoveChange(change)
      else if (isItemChange(change)) validateItemChange(change)
      else validateChange(change)
      if (change.field === "fieldUseFunc" && change.value !== 0 && !this.items.some(item => item.original.fieldUseFunc === change.value)) {
        throw new Error("场外使用函数必须来自底版。")
      }
    }
    const before = this.changes.get(key) ?? original
    if (before.value === change.value) return
    if (isBerryField(change.field) && typeof change.value === "number") {
      validateYield({
        minYield: change.field === "minYield" ? change.value : this.itemValue(change.id, "minYield"),
        maxYield: change.field === "maxYield" ? change.value : this.itemValue(change.id, "maxYield"),
      })
    }
    this.undoStack.push({ before, after: change })
    this.redoStack.length = 0
    this.apply(change)
  }

  /** 撤销最近一次编辑，并保留该操作供重做使用。无可撤销项时不做任何修改。 */
  undo() {
    const operation = this.undoStack.pop()
    if (!operation) return
    this.apply(operation.before)
    this.redoStack.push(operation)
  }

  /** 重做最近一次撤销。无可重做项时不做任何修改。 */
  redo() {
    const operation = this.redoStack.pop()
    if (!operation) return
    this.apply(operation.after)
    this.undoStack.push(operation)
  }
}

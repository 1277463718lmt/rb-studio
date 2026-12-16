import { createDocument, isItemChange, validateChange, validateItemChange, type ProjectChange, type ProjectDocument } from "./document.js"
import type { Item, ItemField } from "../item/items.js"
import type { PokemonStatKey, Species } from "../pokemon/stats.js"

export interface SessionData {
  name: string
  species: Species[]
  items: Item[]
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
  changes: Map<string, ProjectChange>
  undoStack: EditOperation[]
  redoStack: EditOperation[]
  saved = new Map<string, ProjectChange>()

  constructor({ name, species, items, document }: SessionData) {
    this.name = name
    this.species = species
    this.items = items
    this.changes = new Map()
    this.undoStack = []
    this.redoStack = []
    for (const change of [...document.changes, ...document.itemChanges]) this.apply(change)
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
    return change?.value ?? this.getSpecies(id).original[field]
  }

  /** 道具编号从 0 开始，包含底版的空道具记录。 */
  getItem(id: number): Item {
    const item = this.items[id]
    if (!item) throw new RangeError("道具编号超出范围。")
    return item
  }

  itemValue(id: number, field: ItemField): number {
    return this.changes.get(`item:${id}:${field}`)?.value ?? this.getItem(id).original[field]
  }

  /** 将值折叠到相对底版的净差异；还原为原值时移除该差异。 */
  apply(change: ProjectChange): void {
    const { id, field, value } = change
    const isItem = isItemChange(change)
    const key = `${isItem ? "item" : "pokemon"}:${id}:${field}`
    const original = isItem ? this.getItem(id).original[change.field] : this.getSpecies(id).original[change.field]
    if (original === value) this.changes.delete(key)
    else this.changes.set(key, change)
  }

  /** 验证并记录一次编辑；新编辑会清除已有的重做历史。 */
  edit(change: ProjectChange): void {
    const isItem = isItemChange(change)
    if (isItem) validateItemChange(change)
    else validateChange(change)
    const { id, value } = change
    const previous = isItem
      ? this.itemValue(id, change.field)
      : this.value(id, change.field)
    if (previous === value) return
    this.undoStack.push({ before: { ...change, value: previous }, after: change })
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

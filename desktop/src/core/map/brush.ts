import type { MapEntry } from "./map-repository.js"

type Surface = Pick<MapEntry, "width" | "height" | "cells">
export interface Stamp { width: number; cells: Uint16Array; attributes: boolean }

export function rectangle(width: number, first: number, last: number) {
  const left = Math.min(first % width, last % width)
  const top = Math.floor(Math.min(first, last) / width)
  const columns = Math.abs(first % width - last % width) + 1
  const rows = Math.abs(Math.floor(first / width) - Math.floor(last / width)) + 1
  const indices = Array.from({ length: columns * rows }, (_, index) =>
    (top + Math.floor(index / columns)) * width + left + index % columns)
  return { width: columns, indices }
}

export function line(width: number, first: number, last: number) {
  const column = first % width
  const row = Math.floor(first / width)
  const across = last % width - column
  const down = Math.floor(last / width) - row
  const steps = Math.max(1, Math.abs(across), Math.abs(down))
  return Array.from({ length: steps + 1 }, (_, step) =>
    (row + Math.round(down * step / steps)) * width + column + Math.round(across * step / steps))
}

export function fillArea(entry: Surface, start: number) {
  const { cells, width } = entry
  const pending = new Set([start])
  const match = cells[start]! & 1023
  function visit(index: number) {
    if (cells[index] !== undefined && (cells[index]! & 1023) === match) pending.add(index)
  }
  for (const index of pending) {
    if (index % width > 0) visit(index - 1)
    if (index % width < width - 1) visit(index + 1)
    visit(index - width)
    visit(index + width)
  }
  return pending
}

export function stampCells(entry: Surface, origin: number, stamp: Stamp) {
  const values = new Map<number, number>()
  stamp.cells.forEach((value, index) => {
    const across = index % stamp.width
    const dest = origin + Math.floor(index / stamp.width) * entry.width + across
    if (origin % entry.width + across < entry.width && dest < entry.cells.length) values.set(dest, value)
  })
  return values
}

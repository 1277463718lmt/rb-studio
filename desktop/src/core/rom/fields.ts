export function integer(value: number, min: number, max: number, label: string): void {
  if (!Number.isInteger(value) || value < min || value > max) throw new RangeError(`${label}必须是 ${min}–${max} 的整数。`)
}

export function checkKeys(value: unknown, keys: string[]): void {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== keys.length ||
    keys.some(key => !Object.hasOwn(value, key))) throw new Error("工程记录字段不完整或含未知字段。")
}

import { profile } from "../profiles/run-bun.js"
import { shops } from "../profiles/run-bun-world.js"
import { romPointerBase, type FreeSpace } from "../rom/free-space.js"

export const shopLimit = 25
export type ShopChange = { id: number; field: "stock"; value: readonly number[] }

export function shopPointer(id: number): number {
  const shop = shops[id - 1]
  if (!Number.isInteger(id) || !shop) throw new RangeError("商店编号超出范围。")
  return shop[1] + 1
}

export function validateStock(value: readonly number[]): void {
  if (!Array.isArray(value) || value.length > shopLimit) throw new RangeError(`每家商店最多 ${shopLimit} 件商品。`)
  for (const item of value) {
    if (!Number.isInteger(item) || item < 1 || item >= profile.itemCount) throw new RangeError("商品编号无效。")
  }
}

export function readStock(view: DataView, id: number): number[] {
  const pointer = shopPointer(id)
  const start = view.getUint32(pointer, true) - romPointerBase
  if (view.getUint8(pointer - 1) !== 0x86 || start < 0 || start % 2 || start + 2 > view.byteLength) {
    throw new RangeError("商店指令或商品列表指针无效。")
  }
  const stock: number[] = []
  for (let offset = start; stock.length <= shopLimit && offset + 2 <= view.byteLength; offset += 2) {
    const item = view.getUint16(offset, true)
    if (!item) {
      validateStock(stock)
      return stock
    }
    stock.push(item)
  }
  throw new RangeError("商品列表缺少终止符。")
}

export function writeStock(view: DataView, space: FreeSpace, change: ShopChange): void {
  const bytes = new Uint8Array((change.value.length + 1) * 2)
  const stock = new DataView(bytes.buffer)
  change.value.forEach((item, index) => stock.setUint16(index * 2, item, true))
  view.setUint32(shopPointer(change.id), space.write(bytes), true)
}

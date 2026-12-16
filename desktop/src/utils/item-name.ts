import translations from "@/assets/translations/zh-CN/items.json"

const names = new Map<string, string>(Object.entries(translations))

export function translatedItemName(name: string): string {
  return names.get(name) || name
}

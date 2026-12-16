import translations from "@/assets/translations/zh-CN/moves.json"

const names = new Map<string, string | Record<number, string>>(Object.entries(translations))

export function translatedMoveName(name: string, id: number): string {
  const translation = names.get(name)
  return (typeof translation === "string" ? translation : translation?.[id]) || name
}

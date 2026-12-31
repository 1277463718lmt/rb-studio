const entities: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", bull: "•",
}

function decodeEntity(original: string, key: string): string {
  if (!key.startsWith("#")) return Object.hasOwn(entities, key) ? entities[key]! : original
  const code = key.startsWith("#x") ? parseInt(key.slice(2), 16) : Number(key.slice(1))
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : original
}

/** GitHub 可能返回 HTML 或 Markdown。只提取可见文字和分组，链接、图片和属性不能进入页面。 */
export function releaseNoteLines(source: string) {
  const text = source
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|svg|iframe)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    .replace(/<([/]?)([a-z][\w-]*)\b[^<>]*>/gi, (_, close: string, tag: string) => {
      const name = tag.toLowerCase()
      if (name === "li" && !close) return "\n- "
      if (/^h[1-6]$/.test(name) && !close) return "\n## "
      if (name === "br" || name === "hr" || (close && /^(p|li|div|h[1-6]|pre|tr|blockquote)$/.test(name))) return "\n"
      return ""
    })
    .replace(/&(#x[\da-fA-F]+|#\d+|[a-z]+);/g, decodeEntity)
    .replace(/!?\[([^\n[\]]*)\]\([^\n)]*\)/g, "$1")
    .replace(/(\*\*|__|`)([^\n]+?)\1/g, "$2")

  return text.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const heading = /^#{1,6}\s+/.test(line)
    const bullet = /^[-*+•]\s+/.test(line)
    return { heading, bullet, text: line.replace(/^(?:#{1,6}|[-*+•])\s+/, "") }
  })
}

import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import type { ReleaseSummary, StudioChangelog } from "../shared/changelog.js"

function parseHeading(title: string): Pick<ReleaseSummary, "version" | "edition" | "date"> {
  const match = /^([1-9]\d*\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)) · 正式版(?: · (\d{4}-\d{2}-\d{2}))?$/.exec(title)
  if (!match) throw new Error("发布记录版本标题无效：" + title)
  const date = match[2]
  if (date) {
    const time = Date.parse(date)
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) {
      throw new Error("请核对发布日期：" + title)
    }
  }
  return { version: match[1]!, edition: "正式版", date }
}

function parseEntry(section: string): ReleaseSummary {
  const [heading, ...groups] = section.trim().split(/^### /m)
  const [title = "", ...metadataLines] = heading!.trim().split("\n")
  const metadata = parseHeading(title)
  const format = /^<!-- 工程格式 v([1-9]\d*) -->$/.exec(metadataLines.join("\n").trim())
  if (!format) throw new Error(title + " 缺少有效的工程格式标记")
  const blocks = groups.map(group => {
    const [label, ...lines] = group.trim().split("\n")
    const items = lines.map(line => line.trim()).filter(Boolean).map(line => {
      if (!line.startsWith("- ")) throw new Error(title + " 摘要必须使用单行列表：" + line)
      return line.slice(2).trim()
    })
    if (!items.length) throw new Error(title + " 缺少内容：" + label)
    return { title: label!.trim(), items }
  })
  const [highlights, ...changes] = blocks
  if (highlights?.title !== "版本亮点" || highlights.items.length > 5) {
    throw new Error(title + " 需要 1 至 5 条版本亮点")
  }
  const compatibility = changes[0]?.title === "工程兼容性" ? changes.shift()!.items : []
  const labels = changes.map(group => group.title)
  const allowed = ["编辑功能", "工程管理", "工作区体验", "新增功能", "操作变化", "功能优化", "问题修复"]
  if (new Set(labels).size !== labels.length || labels.some(label => !allowed.includes(label))) {
    throw new Error(title + " 包含重复或未知的摘要分组")
  }
  return {
    ...metadata, format: Number(format[1]),
    highlights: highlights.items, compatibility, changes,
  }
}

/** 只解析约定的摘要区。缺失、重复或版本顺序错误时中止构建，防止错误归档。 */
export function parseChangelog(source: string, formatVersion: number): StudioChangelog["entries"] {
  const entries = source.replaceAll("\r\n", "\n").split(/^## /m).slice(1).map(parseEntry)
  for (const [index, entry] of entries.entries()) {
    const older = entries[index + 1]
    if (older && older.format !== entry.format && !entry.compatibility.length) {
      throw new Error(entry.version + " 变更了工程格式，请补充工程兼容性说明")
    }
    const previous = entries[index - 1]
    if (previous && !entry.date) throw new Error(entry.version + " 缺少发布日期，只有首条记录可暂缓填写")
    if (previous?.date && entry.date && previous.date < entry.date) throw new Error("请核对发布日期顺序：" + entry.version)
    if (previous && previous.version.localeCompare(entry.version, "en", { numeric: true }) <= 0) {
      throw new Error("版本号必须唯一且从新到旧排列：" + entry.version)
    }
  }
  const [current, ...history] = entries
  if (!current || current.format !== formatVersion) throw new Error("请核对最新摘要中的工程格式，应为 v" + formatVersion)
  return [current, ...history]
}

export function loadChangelog(formatVersion: number): StudioChangelog["entries"] {
  const entries = parseChangelog(readFileSync("RELEASES.md", "utf8"), formatVersion)
  const { version } = JSON.parse(readFileSync("package.json", "utf8"))
  if (entries[0].version !== version) throw new Error("RELEASES.md 首条版本应与软件版本一致：" + version)
  return entries
}

/** 只有显式发布构建才读取 Git，普通源码包和本地 EXE 一律按未发布构建处理。 */
export function studioChangelog(command: string, mode: string, formatVersion: number): StudioChangelog {
  const entries = loadChangelog(formatVersion)
  if (command === "serve") return { build: "development", entries }
  if (mode !== "release") return { build: "local", entries }

  const { version, date } = entries[0]
  if (!date) throw new Error("发布构建要求在 RELEASES.md 中填写发布日期")
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", windowsHide: true }).trim()
  const tag = "refs/tags/v" + version
  if (git("status", "--porcelain", "--untracked-files=normal") || git("cat-file", "-t", tag) !== "tag" ||
    git("rev-parse", "HEAD") !== git("rev-parse", tag + "^{commit}")) {
    throw new Error("请在干净的 v" + version + " 注释标签对应提交上构建发布包")
  }
  return { build: "release", entries }
}

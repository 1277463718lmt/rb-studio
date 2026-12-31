import { mkdirSync, writeFileSync } from "node:fs"
import { formatVersion } from "#core/project/document.js"
import { loadChangelog } from "./releases.js"

const version = process.argv[2]
const entries = loadChangelog(formatVersion)
if (version === "--check") {
  console.log("发布记录校验通过，当前版本 " + entries[0].version)
  process.exit(0)
}
const entry = version ? entries.find(item => item.version === version) : entries[0]
if (!entry) throw new Error("没有可生成的发布说明：" + version)

const title = ["RB Studio " + entry.version, entry.edition, entry.date].filter(Boolean).join(" · ")
const sections = [
  ...(entry.compatibility.length ? [{ title: "工程兼容性", items: entry.compatibility }] : []),
  { title: "版本亮点", items: entry.highlights },
  ...entry.changes,
]
const body = sections.map(section => "## " + section.title + "\n\n" + section.items.map(item => "- " + item).join("\n"))
const output = "output/notes/" + (entry.date ? entry.version : "unreleased") + ".md"
mkdirSync("output/notes", { recursive: true })
writeFileSync(output, ["# " + title, ...body].join("\n\n") + "\n")
console.log("已生成 " + output)

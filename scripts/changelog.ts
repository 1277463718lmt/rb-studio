import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { formatVersion } from "#core/project/document.js"
import { changelogPath, changelogSeries } from "#shared/changelog.js"
import { loadChangelog } from "./releases.js"

const releases = loadChangelog(formatVersion)
const directory = "docs/changelogs"

function renderIndex(): string {
  const files = new Set(readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter(name => name.endsWith(".md"))
    .map(name => directory + "/" + name.replaceAll("\\", "/")))
  for (const file of ["unreleased.md", "template.md"]) {
    if (!files.delete(directory + "/" + file)) throw new Error("缺少开发日志文件：" + file)
  }

  const lines = [
    "# RB Studio 更新日志", "",
    "[项目首页](README.md) · [版本发布记录](RELEASES.md) · [使用指南](docs/user-guide.md)", "",
    "## 开发中", "",
    "- **[未发布的更改](docs/changelogs/unreleased.md) — 🚧 开发中**",
  ]
  let series = ""
  for (const { version } of releases) {
    const file = changelogPath(version)
    if (!files.delete(file)) throw new Error("缺少对应版本的开发日志：" + file)
    const content = readFileSync(file, "utf8")
    const prefix = "# RB Studio " + version + " · "
    const heading = content.split("\n", 1)[0]!.trim()
    if (!heading.startsWith(prefix) || !/^- \S/m.test(content)) {
      throw new Error(file + " 需要版本标题、发布类型和改动列表")
    }
    const group = changelogSeries(version)
    if (series !== group) {
      series = group
      lines.push("", "## " + series, "")
    }
    lines.push(`- **[Version ${version}](${file}) — ${heading.slice(prefix.length)}**`)
  }
  if (files.size) throw new Error("请核对开发日志路径和 RELEASES.md 中的版本：" + [...files].join("、"))
  return lines.join("\n") + "\n"
}

const index = renderIndex()
if (process.argv[2] === "--generate") {
  writeFileSync("CHANGELOG.md", index)
  console.log("已生成 CHANGELOG.md")
} else if (readFileSync("CHANGELOG.md", "utf8") !== index) {
  throw new Error("开发日志索引已过期，请运行 npm run changelog:generate")
} else {
  console.log("开发日志索引与发布记录一致，共 " + releases.length + " 个版本。")
}

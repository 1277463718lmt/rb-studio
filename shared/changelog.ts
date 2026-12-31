/** 仅包含离线展示和发布说明所需的纯文本，详细开发记录保留在仓库。 */
export interface ReleaseSummary {
  version: string
  edition: string
  date?: string
  format: number
  highlights: string[]
  compatibility: string[]
  changes: { title: string; items: string[] }[]
}

export interface StudioChangelog {
  build: "development" | "local" | "release"
  entries: [ReleaseSummary, ...ReleaseSummary[]]
}

export function changelogSeries(version: string): string {
  return version.slice(0, version.lastIndexOf(".")) + ".x"
}

/** 归档索引和桌面端的完整记录链接共用同一路径。 */
export function changelogPath(version: string): string {
  return `docs/changelogs/${changelogSeries(version)}/${version}.md`
}

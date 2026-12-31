import type { StudioChangelog } from "@shared/changelog"
import { author, description, version } from "../../../package.json"

declare const __STUDIO_CHANGELOG__: StudioChangelog

export const changelog = __STUDIO_CHANGELOG__
export const edition = version.startsWith("0.") ? "内测版" : "正式版"
export const buildLabel = {
  development: "开发构建",
  local: "本地构建 · 未发布",
  release: "发布构建",
}[changelog.build]

export const applicationInfo = {
  author,
  description,
  repositoryUrl: "https://github.com/1277463718lmt/rb-studio",
  issuesUrl: "https://github.com/1277463718lmt/rb-studio/issues",
} as const

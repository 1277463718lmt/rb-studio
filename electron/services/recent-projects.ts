import fs from "node:fs/promises"
import path from "node:path"
import type { RecentProject } from "#shared/ipc/desktop.js"

const maxRecentProjects = 8

function normalizeKey(filePath: string): string {
  const resolved = path.resolve(filePath)
  return process.platform === "win32" ? resolved.toLowerCase() : resolved
}

function isValidEntry(value: unknown): value is RecentProject {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  const item = value as Partial<RecentProject>
  return typeof item.path === "string" && path.isAbsolute(item.path) &&
    path.extname(item.path).toLowerCase() === ".rbproj" &&
    typeof item.name === "string" && item.name.length > 0 &&
    typeof item.directory === "string" &&
    typeof item.openedAt === "number" && Number.isFinite(item.openedAt)
}

export interface RecentProjectsStore {
  list(): Promise<RecentProject[]>
  record(filePath: string): Promise<RecentProject[]>
  remove(filePath: string): Promise<RecentProject[]>
  clear(): Promise<RecentProject[]>
  find(filePath: string): Promise<RecentProject | null>
}

/**
 * 持久化维护最近打开的 .rbproj 工程列表（最多 8 项）。
 * 传入 null 时仅保留在内存中，用于自动化测试隔离本地用户目录。
 */
export function createRecentProjects(storagePath: string | null): RecentProjectsStore {
  let cache: RecentProject[] | null = null

  async function load(): Promise<RecentProject[]> {
    if (cache) return cache
    if (!storagePath) {
      cache = []
      return cache
    }
    try {
      const raw = await fs.readFile(storagePath, "utf8")
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) {
        cache = []
        return cache
      }
      const seen = new Set<string>()
      const entries: RecentProject[] = []
      for (const item of parsed) {
        if (!isValidEntry(item)) continue
        const key = normalizeKey(item.path)
        if (seen.has(key)) continue
        seen.add(key)
        entries.push({
          path: path.resolve(item.path),
          name: path.basename(item.path),
          directory: path.dirname(path.resolve(item.path)),
          openedAt: item.openedAt,
        })
        if (entries.length >= maxRecentProjects) break
      }
      cache = entries
    } catch {
      cache = []
    }
    return cache
  }

  async function persist(entries: RecentProject[]): Promise<RecentProject[]> {
    cache = entries.slice(0, maxRecentProjects)
    if (storagePath) {
      try {
        await fs.mkdir(path.dirname(storagePath), { recursive: true })
        await fs.writeFile(storagePath, JSON.stringify(cache, null, 2) + "\n", "utf8")
      } catch (cause) {
        console.warn("RECENT_PROJECTS_SAVE_FAILED", cause instanceof Error ? cause.name : "UnknownError")
      }
    }
    return [...cache]
  }

  return {
    async list() {
      return [...await load()]
    },
    async record(filePath: string) {
      const resolved = path.resolve(filePath)
      if (path.extname(resolved).toLowerCase() !== ".rbproj") return [...await load()]
      const key = normalizeKey(resolved)
      const current = (await load()).filter(item => normalizeKey(item.path) !== key)
      const next: RecentProject = {
        path: resolved,
        name: path.basename(resolved),
        directory: path.dirname(resolved),
        openedAt: Date.now(),
      }
      return persist([next, ...current].slice(0, maxRecentProjects))
    },
    async remove(filePath: string) {
      const key = normalizeKey(filePath)
      const current = await load()
      const filtered = current.filter(item => normalizeKey(item.path) !== key)
      return persist(filtered)
    },
    async clear() {
      return persist([])
    },
    async find(filePath: string) {
      if (typeof filePath !== "string" || !filePath) return null
      const key = normalizeKey(filePath)
      return (await load()).find(item => normalizeKey(item.path) === key) ?? null
    },
  }
}

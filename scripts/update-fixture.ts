import { readFileSync } from "node:fs"
import { setTimeout as delay } from "node:timers/promises"
import type { UpdateCheckResult } from "electron-updater"
import type { UpdateClient } from "#electron/services/updater.js"

export const packageVersion: string = JSON.parse(readFileSync("package.json", "utf8")).version

export function updateFixture(isUpdateAvailable = true, version = "0.2.0"): UpdateCheckResult {
  const path = `RB-Studio-Setup-${version}.exe`
  const sha512 = Buffer.alloc(64).toString("base64")
  const updateInfo = {
    version, releaseDate: "2026-01-01T00:00:00Z",
    releaseNotes: "<h2>更新测试</h2><ul><li>工程 &amp; ROM</li></ul><script>隐藏内容</script>\n## 修复\n- **技能**\n[说明](https://example.org)",
    path, sha512, files: [{ url: path, sha512 }],
  }
  return { isUpdateAvailable, updateInfo, versionInfo: updateInfo }
}

export function createUpdateSimulation(progress: (percent: number) => void, tickMs = 100): UpdateClient {
  const nextVersion = packageVersion.replace(/\d+$/, patch => String(Number(patch) + 1))
  return {
    async checkForUpdates() {
      await delay(5 * tickMs)
      const result = updateFixture(true, nextVersion)
      const updateInfo = {
        ...result.updateInfo,
        releaseDate: new Date().toISOString(),
        releaseNotes: "本地模拟更新\n• 可取消下载或收起窗口，在状态栏查看进度。\n• 模拟重启后可在当前窗口继续编辑。",
      }
      return { ...result, updateInfo, versionInfo: updateInfo }
    },
    async downloadUpdate(token) {
      for (let percent = 0; percent < 100; percent++) {
        if (token?.cancelled) return []
        progress(percent)
        await delay(tickMs)
      }
      return ["simulated-download"]
    },
    quitAndInstall() {
      throw new Error("Installation is disabled in update simulation")
    },
  }
}

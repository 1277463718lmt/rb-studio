import updater, { type AppUpdater, type CancellationToken } from "electron-updater"
import type { UpdateCommand, UpdateMode, UpdateState } from "#shared/ipc/updater.js"

export type UpdateClient = Pick<AppUpdater, "checkForUpdates" | "downloadUpdate" | "quitAndInstall">

export function createUpdater(
  mode: UpdateMode,
  client: UpdateClient | null,
  notify: (state: UpdateState) => void,
  openRelease: () => Promise<void>,
) {
  let state: UpdateState = { mode, status: "idle" }
  let token: CancellationToken | undefined

  function set(next: Omit<UpdateState, "mode">): void {
    state = { mode, ...next }
    notify(state)
  }

  function progress(percent: number): void {
    if (state.status !== "downloading" || !Number.isFinite(percent)) return
    const value = Math.min(99, Math.max(0, Math.floor(percent)))
    if (value !== state.percent) set({ ...state, percent: value })
  }

  function installFailed(): void {
    if (state.status === "installing") set({ status: "error", error: "INSTALL_FAILED", release: state.release })
  }

  async function run(command: UpdateCommand): Promise<UpdateState> {
    if (!client || mode === "disabled" || command === "state") return state
    const { status, release } = state
    if (command === "check" && ["idle", "current", "error", "available", "simulated"].includes(status)) {
      set({ status: "checking" })
      try {
        const result = await client.checkForUpdates()
        if (!result) throw new Error("Updater unavailable")
        const { version, releaseNotes, releaseDate, files } = result.updateInfo
        if (!result.isUpdateAvailable) {
          set({ status: "current" })
        } else {
          const installer = files[0]
          if (!/^\d+\.\d+\.\d+$/.test(version) || files.length !== 1 || !installer ||
            installer.url !== "RB-Studio-Setup-" + version + ".exe" || !/^[A-Za-z0-9+/]{86}==$/.test(installer.sha512)) {
            throw new Error("Invalid release manifest")
          }
          const notes = Array.isArray(releaseNotes)
            ? releaseNotes.flatMap(entry => typeof entry?.note === "string" ? [entry.note] : []).join("\n")
            : releaseNotes
          set({ status: "available", release: {
            version, date: typeof releaseDate === "string" ? releaseDate : "", notes: typeof notes === "string" ? notes.slice(0, 32000) : "",
          } })
        }
      } catch {
        set({ status: "error", error: "CHECK_FAILED" })
      }
    } else if (command === "download" && (mode === "installer" || mode === "simulation") && status === "available" && release) {
      const download = new updater.CancellationToken()
      token = download
      set({ status: "downloading", release })
      try {
        const files = await client.downloadUpdate(download)
        if (!files.length) throw new Error("No downloaded installer")
        set({ status: download.cancelled ? "available" : "downloaded", release })
      } catch {
        if (download.cancelled) {
          set({ status: "available", release })
        } else {
          set({ status: "error", error: "DOWNLOAD_FAILED", release })
        }
      } finally {
        token = undefined
      }
    } else if (command === "cancel" && status === "downloading" && token) {
      set({ status: "canceling", release })
      token.cancel()
    } else if (command === "open-release" && mode === "portable" && status === "available") {
      try {
        await openRelease()
      } catch (error) {
        console.warn("Could not open release page", error)
        set({ status: "error", error: "OPEN_FAILED", release })
      }
    } else if (command === "install" && mode === "simulation" && status === "downloaded") {
      set({ status: "simulated", release })
    } else if (command === "install" && mode === "installer" && status === "downloaded") {
      set({ status: "installing", release })
      try {
        client.quitAndInstall(false, true)
      } catch (error) {
        console.warn("Could not launch installer", error)
        installFailed()
      }
    }
    return state
  }

  return { run, progress, installFailed }
}

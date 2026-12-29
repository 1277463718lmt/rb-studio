export const updateCommands = ["state", "check", "download", "cancel", "install", "open-release"] as const
export type UpdateCommand = typeof updateCommands[number]
export type UpdateMode = "installer" | "portable" | "simulation" | "disabled"
export type UpdateStatus = "idle" | "checking" | "current" | "available" | "downloading" | "canceling" | "downloaded" | "installing" | "simulated" | "error"

export interface UpdateRelease {
  version: string
  notes: string
  date: string
}

export interface UpdateState {
  mode: UpdateMode
  status: UpdateStatus
  release?: UpdateRelease
  percent?: number
  error?: "CHECK_FAILED" | "DOWNLOAD_FAILED" | "INSTALL_FAILED" | "OPEN_FAILED"
}

export interface UpdateBridge {
  state(): Promise<UpdateState>
  check(): Promise<UpdateState>
  download(): Promise<UpdateState>
  cancel(): Promise<UpdateState>
  install(): Promise<UpdateState>
  openRelease(): Promise<UpdateState>
  onChanged(listener: (state: UpdateState) => void): () => void
}

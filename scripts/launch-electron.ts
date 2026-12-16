import path from "node:path"
import { spawn } from "node:child_process"
import electron from "electron"

const executable: unknown = electron
if (typeof executable !== "string") throw new Error("Electron executable unavailable")

const target = path.resolve(process.argv[2] || ".")
const env = { ...process.env }

delete env.ELECTRON_RUN_AS_NODE
if (process.argv.includes("--dist")) delete env.RB_STUDIO_URL

const child = spawn(executable, [target], {
  env,
  stdio: "inherit",
  windowsHide: false,
})

child.on("error", error => {
  console.error(error)
  process.exit(1)
})

child.on("exit", code => {
  process.exit(code ?? 1)
})

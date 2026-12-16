const fs = require("node:fs")
const path = require("node:path")

const source = path.resolve(__dirname, "../desktop/src")
const kebabCase = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const errors = []

if (require("../package.json").type !== "module") {
  errors.push('Expected "type": "module" in package.json')
}

for (const directory of ["desktop/src", "electron", "scripts", "shared"]) {
  const root = path.resolve(__dirname, "..", directory)
  for (const file of fs.readdirSync(root, { recursive: true })) {
    if (directory === "scripts" && file === "check-structure.cjs") continue
    const extension = directory === "electron" && file === "preload.cts" ? ".cts" : ".ts"
    if (/\.[cm]?[jt]s$/i.test(file) && path.extname(file) !== extension) {
      errors.push(`Expected ${extension} module at ${directory}/${file}`)
    }
    if (file.endsWith(".vue") && !/<script\b[^>]*\blang="ts"/.test(fs.readFileSync(path.join(root, file), "utf8"))) {
      errors.push(`Expected TypeScript in ${directory}/${file}`)
    }
  }
}

function entries(directory) {
  return fs.readdirSync(path.join(source, directory), { withFileTypes: true })
}

function requireFile(directory, filename) {
  if (!entries(directory).some(entry => entry.isFile() && entry.name === filename)) {
    errors.push(`Missing ${directory}/${filename}`)
  }
}

for (const view of entries("views")) {
  const directory = `views/${view.name}`
  if (!view.isDirectory() || !kebabCase.test(view.name)) {
    errors.push(`Expected a kebab-case module directory at ${directory}`)
    continue
  }
  requireFile(directory, "index.vue")
  const children = entries(directory)
  if (children.some(entry => entry.name === "style" && entry.isDirectory())) {
    requireFile(`${directory}/style`, "index.scss")
  } else {
    errors.push(`Missing ${directory}/style/index.scss`)
  }
  for (const child of children) {
    if (child.name.endsWith(".vue") && child.name !== "index.vue") {
      errors.push(`Move ${directory}/${child.name} into ${directory}/components/`)
    }
    if (child.name !== "components" || !child.isDirectory()) continue
    for (const component of entries(`${directory}/components`)) {
      if (!component.isFile() || !component.name.endsWith(".vue") || !kebabCase.test(component.name.slice(0, -4))) {
        errors.push(`Expected a kebab-case .vue file at ${directory}/components/${component.name}`)
      }
    }
  }
}

for (const component of entries("components")) {
  if (component.isFile() && component.name === "index.ts") continue
  if (!component.isDirectory() || !kebabCase.test(component.name)) {
    errors.push(`Expected a shared component directory at components/${component.name}`)
    continue
  }
  requireFile(`components/${component.name}`, "index.vue")
}

const iconNames = new Set()
for (const icon of entries("assets/icons")) {
  const { name, ext } = path.parse(icon.name)
  if (!icon.isFile() || !kebabCase.test(name) || ![".svg", ".png", ".webp"].includes(ext)) {
    errors.push(`Invalid icon at assets/icons/${icon.name}`)
  }
  if (iconNames.has(name)) errors.push(`Duplicate AppIcon name: ${name}`)
  iconNames.add(name)
}

if (errors.length) {
  console.error(errors.join("\n"))
  process.exitCode = 1
} else {
  console.log("Component, view and icon structure checks passed.")
}

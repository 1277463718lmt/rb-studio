import assert from "node:assert/strict"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { ProjectSession } from "#core/project/session.js"
import { createDocument, buildRom, validateDocument, type PokemonStatChange } from "#core/project/document.js"
import { profile } from "#core/profiles/run-bun.js"
import { readItems, type Item } from "#core/item/items.js"
import { createProjectFiles } from "#electron/services/project-files.js"
import { setTestItemIcon } from "./item-fixture.js"

const change: PokemonStatChange = { id: 1, field: "hp", value: 100 }

test("session keeps only net differences and tracks the saved revision", () => {
  const original = { hp: 50, attack: 50, defense: 50, speed: 50, spAttack: 50, spDefense: 50 }
  const species = [{ id: 1, name: "Test", code: "Species1", original }]
  const session = new ProjectSession({ name: "test", document: createDocument(), species, items: [] })
  session.edit(change)
  session.markSaved("test")
  session.edit({ ...change, value: 255 })
  assert.equal(session.dirty, true)
  session.undo()
  assert.equal(session.dirty, false)
  session.redo()
  assert.equal(session.value(1, "hp"), 255)
  session.edit({ ...change, value: 50 })
  assert.deepEqual(session.serialize().changes, [])
  assert.equal(session.dirty, true)
})

test("item changes validate, undo, migrate, and export without changing adjacent bytes", () => {
  const base = new Uint8Array(profile.size).fill(45)
  const item: Item = { id: 1, name: "Test Item", icon: null, original: { price: 11565, flingPower: 45 } }
  const session = new ProjectSession({ name: "items", species: [], items: [{ ...item, id: 0 }, item], document: createDocument() })
  session.edit({ id: 1, field: "price", value: 30000 })
  session.edit({ id: 1, field: "flingPower", value: 80 })
  assert.equal(session.itemValue(1, "price"), 30000)
  session.undo()
  assert.equal(session.itemValue(1, "flingPower"), 45)
  session.redo()
  assert.deepEqual(session.serialize().itemChanges, [
    { id: 1, field: "price", value: 30000 }, { id: 1, field: "flingPower", value: 80 },
  ])
  const snapshot = session.serialize()
  const output = buildRom(snapshot, base)
  const offset = 0x00678d60 + 0x2c
  assert.equal(output[offset + 0x10], 0x30)
  assert.equal(output[offset + 0x11], 0x75)
  assert.equal(output[offset + 0x29], 80)
  output.fill(45, offset + 0x10, offset + 0x12)
  output[offset + 0x29] = 45
  assert.ok(Buffer.from(output.buffer).equals(base))
  snapshot.itemChanges[0]!.value = 0
  assert.equal(session.itemValue(1, "price"), 30000)
  session.edit({ id: 1, field: "price", value: 11565 })
  session.edit({ id: 1, field: "flingPower", value: 45 })
  assert.equal(session.dirty, false)
  const legacy = { format: "rb-studio", version: 1, baseSha256: profile.sha256, changes: [change] }
  assert.deepEqual(validateDocument(legacy, base), createDocument([change]))
  assert.equal(buildRom(legacy, base)[profile.speciesStart], 100)
})

test("item names come from the ROM slot and boundary values round trip", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  base.set([0xac, 0xac, 0xff, 0xbb], profile.itemStart)
  base.set([0xca, 0xe3, 0xdf, 0x1b, 0, 0xbc, 0xd5, 0xe0, 0xe0, 0xff], profile.itemStart + profile.itemStride)
  const document = createDocument([], [
    { id: 0, field: "price", value: 0 }, { id: 0, field: "flingPower", value: 0 },
    { id: 757, field: "price", value: 65535 }, { id: 757, field: "flingPower", value: 255 },
  ])
  assert.equal(validateDocument(document, base).itemChanges.length, 2)
  const items = readItems(buildRom(document, base))
  assert.equal(items[0]?.name, "??")
  assert.equal(items[1]?.name, "Poké Ball")
  assert.equal(items[2]?.name, "")
  assert.deepEqual(items[0]?.original, { price: 0, flingPower: 0 })
  assert.deepEqual(items[757]?.original, { price: 65535, flingPower: 255 })
  base.set([0x53, 0x54, 0, 0xff], profile.itemStart)
  assert.equal(readItems(base)[0]?.name, "PKMN ")
  assert.throws(() => readItems(base.subarray(1)))
  base.fill(0xbb, profile.itemStart, profile.itemStart + 14)
  assert.throws(() => readItems(base), /终止符/)
})

test("item icons use tiled 4bpp pixels, transparent index zero and compressed BGR555 palettes", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestItemIcon(base, 1)
  const items = readItems(base)
  assert.equal(items[0]?.icon, null)
  const pixels = items[1]?.icon
  assert.ok(pixels)
  assert.equal(pixels.length, 24 * 24 * 4)
  assert.deepEqual([...pixels.slice(0, 12)], [255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 0])
  assert.deepEqual([...pixels.slice(32, 36)], [0, 0, 255, 255])
  const nextRow = (8 * 24 + 1) * 4
  assert.deepEqual([...pixels.slice(nextRow, nextRow + 4)], [255, 0, 0, 255])
  base[0x304] = 0x80
  assert.equal(readItems(base)[1]?.icon, null)
  setTestItemIcon(base, 1)
  base[0x101] = 0x21
  assert.equal(readItems(base)[1]?.icon, null)
})

test("invalid changes and incompatible projects are rejected before export", () => {
  const base = new Uint8Array(profile.size)
  const input = createDocument([change])
  for (const invalid of [{ id: 0 }, { id: 1234 }, { value: 256 }, { value: 0 }, { value: 1.5 }, { field: "unknown" }]) {
    assert.throws(() => buildRom({ ...input, changes: [{ ...change, ...invalid }] }, base))
  }
  assert.throws(() => buildRom(createDocument([change, change]), base))
  const price = { id: 1, field: "price", value: 65535 }
  for (const invalid of [{ id: -1 }, { id: 758 }, { value: -1 }, { value: 65536 }, { value: 1.5 },
    { field: "flingPower", value: 256 }, { field: "hp", value: 25 }]) {
    assert.throws(() => buildRom({ ...input, itemChanges: [{ ...price, ...invalid }] }, base))
  }
  assert.throws(() => buildRom({ ...input, itemChanges: [price, price] }, base))
  assert.throws(() => buildRom({ ...input, version: 1 }, base))
  assert.throws(() => buildRom({ ...input, baseSha256: "other" }, base))
  assert.throws(() => buildRom({ ...input, version: 3 }, base))
  assert.throws(() => buildRom(input, base.subarray(1)))
  assert.equal(base[profile.speciesStart], 0)
})

test("save, cancel, failed open, external change, save as and export are isolated", async context => {
  const base = new Uint8Array(profile.size).fill(30)
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "rb-studio-test-"))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
  const filename = path.join(directory, "first.rbproj")
  const copy = path.join(directory, "second.rbproj")
  const target = path.join(directory, "export.gba")
  const queue = [filename, copy, target, target]
  let cancelOpen = true
  const run = createProjectFiles({
    showSaveDialog: async () => ({ canceled: false, filePath: queue.shift() }),
    showOpenDialog: async () => ({ canceled: cancelOpen, filePaths: [filename] }),
  }, async () => ({ base, species: [], items: [] }))
  const input = createDocument([change, { id: 1233, field: "speed", value: 1 }])
  assert.equal((await run("create")).code, "OK")
  assert.equal((await run("open")).code, "CANCELED")
  cancelOpen = false
  assert.equal((await run("save", input)).code, "OK")
  const opened = await run("open")
  assert.equal(opened.code, "OK")
  assert.ok("document" in opened.data)
  assert.deepEqual(opened.data.document, input)
  await fs.writeFile(filename, "invalid")
  assert.equal((await run("open")).code, "INVALID_PROJECT")
  assert.equal((await run("save", input)).code, "PROJECT_CHANGED")
  assert.equal((await run("save-as", input)).code, "OK")
  assert.equal(await fs.readFile(filename, "utf8"), "invalid")
  assert.deepEqual(JSON.parse(await fs.readFile(copy, "utf8")), input)
  assert.equal((await run("export", input)).code, "OK")
  assert.equal((await run("export", createDocument())).code, "EXISTS")
  const bytes = await fs.readFile(target)
  assert.equal(bytes[0x003b7d04], 100)
  assert.equal(bytes[0x003c2a68 - 36 + 3], 1)
  bytes[0x003b7d04] = 30
  bytes[0x003c2a68 - 36 + 3] = 30
  assert.ok(bytes.equals(base))
  assert.equal(base[0x003b7d04], 30)
})

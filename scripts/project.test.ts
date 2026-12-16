import assert from "node:assert/strict"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { decode, encode } from "fast-png"
import { strToU8, unzipSync, zipSync } from "fflate"
import { ProjectSession } from "#core/project/session.js"
import { createDocument, buildRom, validateDocument, type PokemonStatChange } from "#core/project/document.js"
import { profile } from "#core/profiles/run-bun.js"
import { encodeMoveName, moveFields, readMoves, type Move } from "#core/move/moves.js"
import { encodeItemText, itemFields, itemOffset, readItems, type Item, type ItemValues } from "#core/item/items.js"
import { exportArtworkArchive, importArtworkArchive } from "#core/item/artwork-archive.js"
import { normalizeGameText } from "#core/text/game-text.js"
import { createProjectFiles } from "#electron/services/project-files.js"
import { setTestDescriptions, setTestItemIcon } from "./item-fixture.js"
import { readWorld } from "#core/world/records.js"
import { setTestWorld } from "./world-fixture.js"

const world = { stocks: [], encounters: {}, randomPool: [] }

const change: PokemonStatChange = { id: 1, field: "hp", value: 100 }
const testItemValues: ItemValues = {
  price: 0, holdEffect: 140, holdEffectParam: 0, importance: 0, exitsBagOnUse: 0,
  pocket: 8, type: 4, fieldUseFunc: 0x0811daa5, flingPower: 80,
}

function previousDocument({ format, baseSha256, changes, itemChanges }: ReturnType<typeof createDocument>, version: number) {
  return { format, version, baseSha256, changes, itemChanges }
}

test("session keeps only net differences and tracks the saved revision", () => {
  const original = { hp: 50, attack: 50, defense: 50, speed: 50, spAttack: 50, spDefense: 50 }
  const species = [{ id: 1, name: "Test", code: "Species1", original }]
  const session = new ProjectSession({ name: "test", document: createDocument(), species, items: [], moves: [], world })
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
  const item: Item = { id: 1, name: "Test Item", description: "Test", icon: null, artwork: "", original: { ...testItemValues, price: 11565, flingPower: 45 } }
  const session = new ProjectSession({ name: "items", species: [], moves: [], world, items: [{ ...item, id: 0 }, item], document: createDocument() })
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
  setTestDescriptions(base)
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
  assert.equal(items[0]?.original.price, 0)
  assert.equal(items[0]?.original.flingPower, 0)
  assert.equal(items[757]?.original.price, 65535)
  assert.equal(items[757]?.original.flingPower, 255)
  base.set([0x53, 0x54, 0, 0xff], profile.itemStart)
  assert.equal(readItems(base)[0]?.name, "PKMN ")
  assert.throws(() => readItems(base.subarray(1)))
  base.fill(0xbb, profile.itemStart, profile.itemStart + 14)
  assert.throws(() => readItems(base), /终止符/)
})

test("item icons use tiled 4bpp pixels, transparent index zero and compressed BGR555 palettes", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestDescriptions(base)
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

test("text edits survive reopen, undo and export without modifying shared descriptions", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestDescriptions(base)
  base.set([0xbb, 0xbc, 0xff], profile.itemStart)
  const items = readItems(base)
  assert.equal(items[0]?.description, "A\nB")
  const session = new ProjectSession({ name: "text", species: [], items, moves: [], world, document: createDocument() })
  session.edit({ id: 0, field: "name", value: "Poké Ball" })
  session.edit({ id: 0, field: "description", value: "New!\nPKMN" })
  session.markSaved("text")
  session.undo()
  assert.equal(session.itemText(0, "description"), "A\nB")
  session.redo()
  assert.equal(session.dirty, false)
  session.edit({ id: 1, field: "description", value: "POKEBLOCK" })
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const output = buildRom(document, base)
  const updated = readItems(output)
  assert.equal(updated[0]?.name, "Poké Ball")
  assert.equal(updated[0]?.description, "New!\nPKMN")
  assert.equal(updated[1]?.description, "POKEBLOCK")
  assert.equal(updated[2]?.description, "A\nB")
  assert.equal(output[profile.itemStart + 14], 0xff)
  assert.deepEqual(output.slice(0x400, 0x404), base.slice(0x400, 0x404))
  assert.equal(base[profile.freeStart], 0xff)
  assert.equal(base[profile.itemStart], 0xbb)
  assert.deepEqual([...encodeItemText("name", "PKMN")], [0x53, 0x54, 0xff])
  assert.deepEqual([...encodeItemText("description", "A\nB")], [0xbb, 0xfe, 0xbc, 0xff])
  session.edit({ id: 0, field: "name", value: "AB" })
  assert.equal(session.serialize().itemChanges.length, 2)
  assert.throws(() => validateDocument(previousDocument(document, 2), base))
  const legacy = createDocument([], [{ id: 3, field: "price", value: 100 }])
  assert.deepEqual(validateDocument(previousDocument(legacy, 2), base), legacy)
  base[profile.freeStart] = 0
  assert.throws(() => buildRom(document, base), /预留空间/)
  base.fill(0, itemOffset(0, "description"), itemOffset(0, "description") + 4)
  assert.throws(() => readItems(base), /指针/)
})

test("item attributes undo individually and preserve nearby bytes", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestDescriptions(base)
  new DataView(base.buffer).setUint32(itemOffset(2, "fieldUseFunc"), testItemValues.fieldUseFunc, true)
  const items = readItems(base)
  const session = new ProjectSession({ name: "stone", species: [], items, moves: [], world, document: createDocument() })
  for (const { key } of itemFields) session.edit({ id: 1, field: key, value: testItemValues[key] })
  session.undo()
  assert.equal(session.itemValue(1, "flingPower"), 255)
  assert.equal(session.itemValue(1, "pocket"), 8)
  session.redo()
  const document = session.serialize()
  assert.throws(() => validateDocument(previousDocument(document, 3), base))
  assert.deepEqual(validateDocument(previousDocument(document, 4), base), document)
  const output = buildRom(document, base)
  const start = profile.itemStart + profile.itemStride
  assert.deepEqual(readItems(output)[1]?.original, testItemValues)
  assert.deepEqual([...output.slice(start + 0x10, start + 0x14)], [0, 0, 140, 0])
  assert.deepEqual([...output.slice(start + 0x18, start + 0x20)], [0, 0, 8, 4, 0xa5, 0xda, 0x11, 8])
  assert.deepEqual([...output.slice(start + 0x28, start + 0x2b)], [255, 80, 255])
  assert.throws(() => session.edit({ id: 1, field: "pocket", value: 0 }))
  assert.equal(session.itemValue(1, "pocket"), 8)
  assert.throws(() => buildRom(createDocument([], [{ id: 1, field: "fieldUseFunc", value: 123 }]), base))
  const legacy = createDocument([], [{ id: 1, field: "name", value: "Stone" }])
  assert.deepEqual(validateDocument(previousDocument(legacy, 3), base), legacy)
})

test("berry yields follow ROM slots across pocket edits, undo, reopen and export", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestDescriptions(base)
  const first = 0x006843d4 + 0x0a
  const last = first + 67 * 0x1c
  base.set([90, 30], first)
  base.set([3, 1], last)
  base[itemOffset(514, "pocket")] = 5
  const items = readItems(base)
  assert.equal(items.filter(item => item.berry).length, 68)
  assert.equal(items[513]?.berry, undefined)
  assert.deepEqual(items[514]?.berry, { minYield: 30, maxYield: 90 })
  assert.deepEqual(items[581]?.berry, { minYield: 1, maxYield: 3 })
  assert.equal(items[582]?.berry, undefined)
  const data = { name: "berries", species: [], items, moves: [], world }
  const session = new ProjectSession({ ...data, document: createDocument() })
  session.edit({ id: 1, field: "pocket", value: 5 })
  session.edit({ id: 514, field: "pocket", value: 1 })
  assert.throws(() => session.edit({ id: 1, field: "minYield", value: 1 }), /没有对应/)
  assert.throws(() => session.edit({ id: 514, field: "minYield", value: 91 }), /不能超过/)
  assert.throws(() => session.edit({ id: 514, field: "maxYield", value: 29 }), /不能超过/)
  session.edit({ id: 514, field: "maxYield", value: 120 })
  session.edit({ id: 514, field: "minYield", value: 100 })
  assert.throws(() => session.edit({ id: 514, field: "maxYield", value: 90 }), /不能超过/)
  session.undo()
  assert.equal(session.itemValue(514, "minYield"), 30)
  session.redo()
  session.edit({ id: 581, field: "minYield", value: 0 })
  session.edit({ id: 581, field: "maxYield", value: 255 })
  const snapshot = session.serialize()
  snapshot.itemChanges.reverse()
  assert.throws(() => validateDocument(previousDocument(snapshot, 4), base), /版本/)
  assert.deepEqual(validateDocument(previousDocument(snapshot, 5), base), snapshot)
  const document = validateDocument(JSON.parse(JSON.stringify(snapshot)), base)
  const reopened = new ProjectSession({ ...data, document })
  assert.equal(reopened.itemValue(514, "minYield"), 100)
  assert.equal(reopened.itemValue(514, "maxYield"), 120)
  assert.equal(reopened.itemValue(514, "pocket"), 1)
  const output = buildRom(reopened.serialize(), base)
  assert.deepEqual([...output.slice(first, first + 2)], [120, 100])
  assert.deepEqual([...output.slice(last, last + 2)], [255, 0])
  for (const offset of [first, first + 1, last, last + 1, itemOffset(1, "pocket"), itemOffset(514, "pocket")]) {
    output[offset] = base[offset]!
  }
  assert.ok(Buffer.from(output.buffer).equals(base))
  reopened.edit({ id: 514, field: "minYield", value: 30 })
  reopened.edit({ id: 514, field: "maxYield", value: 90 })
  assert.deepEqual(reopened.serialize().itemChanges.filter(entry => entry.id === 514), [{ id: 514, field: "pocket", value: 1 }])
  for (const value of [-1, 1.5, 91, 256]) {
    assert.throws(() => buildRom(createDocument([], [{ id: 514, field: "minYield", value }]), base))
  }
  assert.throws(() => buildRom(createDocument([], [{ id: 582, field: "maxYield", value: 10 }]), base), /没有对应/)
})

test("indexed PNG and PAL edits persist without replacing shared icon data", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestDescriptions(base)
  setTestItemIcon(base, 1)
  setTestItemIcon(base, 2)
  const items = readItems(base)
  const data = new Uint8Array(24 * 24)
  data[1] = 1
  data[24 * 8 + 16] = 1
  const png = encode({ width: 24, height: 24, depth: 8, channels: 1, data, palette: [[0, 0, 0], [255, 0, 0]] })
  const pal = ["JASC-PAL", "0100", "16", "0 0 0", "0 255 0", ...Array(14).fill("0 0 0")].join("\n")
  const value = importArtworkArchive(zipSync({ "icon.png": png, "icon.pal": strToU8(pal) }))
  const archive = exportArtworkArchive(value)
  const files = unzipSync(archive)
  assert.deepEqual(Object.keys(files).sort(), ["icon.pal", "icon.png"])
  const image = decode(files["icon.png"]!, { checkCrc: true })
  assert.deepEqual(image.data, data)
  assert.equal(image.palette?.length, 16)
  assert.deepEqual(image.palette?.[0], [0, 0, 0, 0])
  assert.deepEqual(image.palette?.[1], [0, 255, 0, 255])
  assert.equal(importArtworkArchive(archive), value)
  const session = new ProjectSession({ name: "art", species: [], items, moves: [], world, document: createDocument() })
  session.edit({ id: 1, field: "artwork", value })
  assert.deepEqual([...session.itemIcon(1)!.slice(4, 8)], [0, 255, 0, 255])
  session.undo()
  assert.equal(session.itemArtwork(1), items[1]?.artwork)
  session.redo()
  const output = buildRom(JSON.parse(JSON.stringify(session.serialize())), base)
  const updated = readItems(output)
  assert.equal(updated[1]?.artwork, value)
  assert.deepEqual([...updated[1]!.icon!.slice(832, 836)], [0, 255, 0, 255])
  assert.equal(updated[2]?.artwork, items[2]?.artwork)
  assert.throws(() => importArtworkArchive(zipSync({ "icon.png": png })), /icon.pal/)
  assert.throws(() => importArtworkArchive(zipSync({ "icon.pal": strToU8(pal) })), /icon.png/)
  assert.throws(() => importArtworkArchive(zipSync({ "icon.png": png, "icon.pal": strToU8("invalid") })), /JASC/)
  assert.throws(() => importArtworkArchive(zipSync({ "icon.png": new Uint8Array(65537), "icon.pal": strToU8(pal) })), /64 KiB/)
  assert.throws(() => importArtworkArchive(png))
  assert.throws(() => buildRom(createDocument([], [{ id: 1, field: "artwork", value: "00" }]), base))
  base[profile.freeStart] = 0
  assert.throws(() => buildRom(session.serialize(), base), /预留空间/)
})

test("item text limits apply to encoded bytes and line breaks", () => {
  assert.equal(normalizeGameText("It's a \"Ball\"."), "It’s a “Ball”.")
  assert.equal(encodeItemText("name", "A".repeat(13)).length, 14)
  assert.equal(encodeItemText("description", "B".repeat(63)).length, 64)
  assert.throws(() => encodeItemText("name", "A".repeat(14)), /13/)
  assert.throws(() => encodeItemText("name", "A\nB"), /行/)
  assert.throws(() => encodeItemText("name", "   "))
  assert.throws(() => encodeItemText("description", "B".repeat(64)), /63/)
  assert.throws(() => encodeItemText("description", "1\n2\n3\n4"), /行/)
  assert.throws(() => encodeItemText("description", "无法编码"), /编码/)
})

test("move names and battle fields persist in separate tables and preserve padding", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  const firstName = 0x003a4486 + 13
  const last = 0x003b0c5c + 778 * 20
  base.set([0xca, 0xe3, 0xe9, 0xe2, 0xd8, 0xff], firstName)
  base.fill(0, last, last + 20)
  base[last + 11] = 0x55
  const moves = readMoves(base)
  assert.equal(moves.length, 778)
  assert.equal(moves[0]?.name, "Pound")
  const data = { name: "moves", species: [], items: [], moves, world }
  const session = new ProjectSession({ ...data, document: createDocument() })
  session.edit({ id: 1, field: "moveName", value: "Test" })
  const values: Move["original"] = {
    effect: 391, power: 65535, moveType: 18, accuracy: 100, pp: 20, secondaryEffectChance: 30, target: 272,
    priority: -128, flags: 0xfedcba98, split: 2, argument: 254, zMovePower: 190, zMoveEffect: 22,
  }
  for (const { key } of moveFields) session.edit({ id: 778, field: key, value: values[key] })
  session.markSaved("moves")
  session.undo()
  assert.equal(session.moveValue(778, "zMoveEffect"), 0)
  session.redo()
  assert.equal(session.dirty, false)
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const reopened = new ProjectSession({ ...data, document })
  assert.equal(reopened.moveName(1), "Test")
  assert.equal(reopened.moveValue(778, "priority"), -128)
  const output = buildRom(document, base)
  const expected = Buffer.from(base)
  expected.set([0xce, 0xd9, 0xe7, 0xe8, 0xff], firstName)
  expected.set([135, 1, 255, 255, 18, 100, 20, 30, 16, 1, 128, 85, 152, 186, 220, 254, 2, 254, 190, 22], last)
  assert.ok(expected.equals(output))
  assert.deepEqual(readMoves(output).at(-1)?.original, values)
  reopened.edit({ id: 1, field: "moveName", value: "Pound" })
  assert.equal(reopened.serialize().moveChanges.length, moveFields.length)
  assert.throws(() => readMoves(base.subarray(1)))
  base.fill(0xbb, firstName, firstName + 13)
  assert.throws(() => readMoves(base), /终止符/)
})

test("invalid move changes are rejected before export", () => {
  const base = new Uint8Array(profile.size)
  const power = { id: 1, field: "power", value: 1 }
  const document = createDocument()
  for (const invalid of [{ id: 0 }, { id: 779 }, { field: "price" }, { value: 65536 }, { value: 1.5 },
    { field: "priority", value: -129 }, { field: "priority", value: 128 }, { field: "moveType", value: 9 },
    { field: "target", value: 3 }, { field: "flags", value: 0x100000000 }, { field: "moveName", value: "拍击" },
    { field: "moveName", value: "A\nB" }, { field: "effect", value: 392 }, { field: "moveName", value: 42 }]) {
    assert.throws(() => buildRom({ ...document, moveChanges: [{ ...power, ...invalid }] }, base))
  }
  assert.throws(() => buildRom({ ...document, moveChanges: [power, power] }, base), /重复/)
  assert.throws(() => buildRom({ ...document, version: 5, moveChanges: [power] }, base))
  assert.equal(encodeMoveName("A".repeat(12)).length, 13)
  assert.throws(() => encodeMoveName("A".repeat(13)), /12/)
})

test("shops, fixed encounters, roamers and trades round trip without touching shared data", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestWorld(base)
  const data = { name: "world", world: readWorld(base), species: [], items: [], moves: [] }
  assert.equal(data.world.stocks.length, 26)
  assert.equal(Object.keys(data.world.encounters).length, 59)
  const session = new ProjectSession({ ...data, document: createDocument() })
  const stock = [757, 1, 2]
  session.edit({ id: 1, field: "stock", value: stock })
  stock[0] = 0
  session.markSaved("shops")
  session.edit({ id: 1, field: "stock", value: [1, 2] })
  assert.equal(session.changes.size, 0)
  session.undo()
  assert.equal(session.dirty, false)
  assert.deepEqual(session.stock(1), [757, 1, 2])
  session.edit({ id: 26, field: "stock", value: [] })
  session.edit({ id: 41, field: "fixedSpecies", value: 1233 })
  session.edit({ id: 1, field: "roamingSpecies", value: 510 })
  session.edit({ id: 3, field: "roamingSpecies", value: 4 })
  session.edit({ id: 7, field: "roamingSpecies", value: 905 })
  session.edit({ id: 8, field: "roamingRate", value: 0 })
  session.edit({ id: 1, field: "wanted", value: 58 })
  session.edit({ id: 1, field: "offered", value: 993 })
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const reopened = new ProjectSession({ ...data, document })
  assert.deepEqual(reopened.serialize(), document)
  const output = buildRom(document, base)
  const updated = readWorld(output)
  assert.deepEqual(updated.stocks[0], [757, 1, 2])
  assert.deepEqual(updated.stocks[1], [1, 2])
  assert.deepEqual(updated.stocks[25], [])
  const expected = Buffer.from(base)
  expected.writeUInt32LE(0x08000000 + profile.freeStart, 0x211610)
  expected.writeUInt32LE(0x08000000 + profile.freeStart + 8, 0x29f0f7)
  expected.set([245, 2, 1, 0, 2, 0, 0, 0, 0, 0], profile.freeStart)
  expected.writeUInt16LE(1233, 0x2a58f2)
  expected[0x1923ee] = 255
  expected[0x19240c] = 2
  expected.writeUInt16LE(905, 0x192540)
  expected[0x1925ea] = 0
  expected.writeUInt16LE(58, 0x404198)
  expected.writeUInt16LE(993, 0x40416c)
  assert.ok(expected.equals(output))
  const legacy = { ...previousDocument(document, 6), moveChanges: [] }
  assert.deepEqual(validateDocument(legacy, base), createDocument())
  assert.throws(() => validateDocument({ ...document, version: 6 }, base))
  base[profile.freeStart] = 0
  assert.throws(() => buildRom(document, base), /预留空间/)
})

test("invalid world records and broken shop pointers are rejected", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestWorld(base)
  const input = createDocument()
  for (const [field, id, value] of [
    ["stock", 0, []], ["stock", 27, [1]], ["stock", 1, [0]], ["stock", 1, [758]], ["stock", 1, Array(26).fill(1)],
    ["fixedSpecies", 42, 1], ["fixedSpecies", 1, 1234], ["roamingSpecies", 1, 25], ["roamingSpecies", 3, 512],
    ["roamingRate", 8, 1], ["roamingRate", 1, 0], ["wanted", 6, 1], ["offered", 1, 0], ["hp", 1, 25],
  ]) assert.throws(() => validateDocument({ ...input, worldChanges: [{ id, field, value }] }, base))
  const stock = { id: 1, field: "stock", value: [1, 2] }
  assert.throws(() => validateDocument({ ...input, worldChanges: [stock, stock] }, base), /重复/)
  assert.deepEqual(validateDocument({ ...input, worldChanges: [stock] }, base), input)
  base.fill(1, 0x800, 0x840)
  assert.throws(() => readWorld(base), /终止符/)
  base.fill(0, 0x211610, 0x211614)
  assert.throws(() => readWorld(base), /指针/)
})

test("randomizing encounters is one undoable operation per module", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestWorld(base)
  const data = readWorld(base)
  assert.deepEqual(data.randomPool, [25])
  const session = new ProjectSession({ name: "random", world: data, species: [], items: [], moves: [], document: createDocument() })
  session.edit({ id: 1, field: "fixedSpecies", value: 123 })
  session.randomize("fixed")
  assert.equal(session.changes.size, 41)
  session.randomize("trade")
  assert.equal(session.changes.size, 51)
  session.undo()
  assert.equal(session.encounter(5, "offered"), 2)
  session.undo()
  assert.equal(session.encounter(1, "fixedSpecies"), 123)
  assert.equal(session.changes.size, 1)
  session.redo()
  session.redo()
  assert.ok(session.serialize().worldChanges.every(change => change.value === 25))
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
  assert.throws(() => buildRom({ ...input, version: 8 }, base))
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
  }, async () => ({ base, species: [], items: [], moves: [], world }))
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

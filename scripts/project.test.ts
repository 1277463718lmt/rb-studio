import assert from "node:assert/strict"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { decode, encode } from "fast-png"
import { strToU8, unzipSync, zipSync } from "fflate"
import { ProjectSession } from "#core/project/session.js"
import { createDocument, buildRom, formatVersion, measureRomSpace, validateDocument, type PokemonStatChange } from "#core/project/document.js"
import { profile } from "#core/profiles/run-bun.js"
import { mapProfile } from "#core/profiles/run-bun-map.js"
import { mapId, MapIndex, readMaps } from "#core/map/map-repository.js"
import { mapCell, renderMap } from "#core/map/map-renderer.js"
import { fillArea, line, rectangle, stampCells } from "#core/map/brush.js"
import { paintedCells } from "#core/map/changes.js"
import { connectionPreview, connectionStatus } from "#core/map/connections.js"
import { newEvent } from "#core/event/events.js"
import { analyzeScript } from "#core/script/analyze.js"
import { newTemplate, templateOptions, templates, type TemplateKind } from "#core/script/templates.js"
import { romFreeSpaceTotal, romPointerBase } from "#core/rom/free-space.js"
import { finalStat, hiddenPower, newMember, readTrainer } from "#core/world/trainers.js"
import { readTypeChart, typeCells } from "#core/pokemon/type-chart.js"
import { encodeMoveName, moveFields, readMoves, type Move } from "#core/move/moves.js"
import {
  moveAnimationOffset, readMoveAnimationPointer, validateMoveAnimationTable, writeMoveAnimationChange,
} from "#core/move/animations.js"
import {
  formatMoveFlags, hasMoveFlag, moveFlagDefinitions, moveFlagMaximum, setMoveFlag,
} from "#core/move/move-flags.js"
import { encodeItemText, itemFields, itemOffset, readItems, type Item, type ItemValues } from "#core/item/items.js"
import { exportArtworkArchive, importArtworkArchive } from "#core/item/artwork-archive.js"
import { encodeGameText, normalizeGameText } from "#core/text/game-text.js"
import { createProjectFiles } from "#electron/services/project-files.js"
import { createRecentProjects } from "#electron/services/recent-projects.js"
import { createUpdater } from "#electron/services/updater.js"
import { parseChangelog, studioChangelog } from "./releases.js"
import { updateFixture } from "./update-fixture.js"
import { setTestDescriptions, setTestItemIcon } from "./item-fixture.js"
import { readWorld } from "#core/world/records.js"
import { setTestWorld } from "./world-fixture.js"
import { createEditorFixture, createMapFixture, setTestWild } from "./map-fixture.js"
import { readWild, replaceWild, wildIds, wildPointers, type WildChange } from "#core/wild/encounters.js"
import { readSpecies } from "#core/pokemon/stats.js"
import type { SpeciesChange } from "#core/pokemon/details.js"
import { artworkFrames, selectArtwork } from "#core/pokemon/artwork.js"
import { exportPokemonArchive, importPokemonArchive } from "#core/pokemon/artwork-archive.js"
import { setTestPokemon, setTestPokemonArtwork } from "./pokemon-fixture.js"

const world = { stocks: [], encounters: {}, randomPool: [] }

test("changelog: only ship official history, keep each format and exclude developer details", async () => {
  const source = await fs.readFile("RELEASES.md", "utf8")
  const entries = parseChangelog(source, formatVersion)
  assert.doesNotMatch(JSON.stringify(entries), /早期版本|内测版|框架预览|0[.]9[.]0|0[.]1[.]0/)
  assert.equal(studioChangelog("serve", "release", formatVersion).build, "development")
  assert.equal(studioChangelog("build", "production", formatVersion).build, "local")
  assert.throws(() => parseChangelog(source, formatVersion + 1), /工程格式/)

  const archive = [
    "## 1.1.0 · 正式版 · 2030-02-01", "<!-- 工程格式 v2 -->",
    "### 版本亮点", "- 一", "- 二", "- 三", "### 工程兼容性", "- 另存副本",
    "## 1.0.0 · 正式版 · 2030-01-01", "<!-- 工程格式 v1 -->",
    "### 版本亮点", "- 一", "- 二", "- 三",
  ].join("\n")
  const released = parseChangelog(archive, 2)
  assert.deepEqual(released.map(item => item.format), [2, 1])
  assert.deepEqual(released.map(item => item.compatibility), [["另存副本"], []])
  const withoutNotice = archive.replace("### 工程兼容性\n- 另存副本\n", "")
  assert.throws(() => parseChangelog(withoutNotice, 2), /工程兼容性/)
  assert.deepEqual(parseChangelog(withoutNotice.replace("v2", "v1"), 1)[0].compatibility, [])
  assert.equal(parseChangelog(archive.replace(" · 2030-02-01", ""), 2)[0].date, undefined)
  assert.throws(() => parseChangelog(archive.replace(" · 2030-01-01", ""), 2), /发布日期/)
  assert.throws(() => parseChangelog(archive + "\n### 详细记录\n- 仅供开发者", 2), /摘要分组/)
  assert.throws(() => parseChangelog("## 1.0.x\n- 开发日志索引", 1), /版本标题/)
  assert.throws(() => parseChangelog(archive.replace("2030-02-01", "2030-02-30"), 2), /发布日期/)
  assert.throws(() => parseChangelog(archive.replace("1.0.0", "1.1.0"), 2), /版本号/)
  assert.throws(() => parseChangelog(archive.replace("1.0.0", "0.9.0"), 2), /版本标题/)
})

test("updater: serialize checks and downloads, cancel, retry and install only on request", async () => {
  const changes: string[] = []
  let downloads = 0
  let installs = 0
  const service = createUpdater("installer", {
    checkForUpdates: async () => updateFixture(),
    downloadUpdate: async token => {
      downloads++
      if (downloads === 1) return token!.createPromise<string[]>(() => undefined)
      if (downloads === 2) throw new Error("offline")
      return ["installer.exe"]
    },
    quitAndInstall: () => { installs++ },
  }, state => changes.push(state.status), async () => assert.fail())
  const { run } = service
  await run("download")
  await Promise.all([run("check"), run("check")])
  assert.deepEqual(changes, ["checking", "available"])
  const download = run("download")
  service.progress(43.9)
  assert.equal((await run("download")).percent, 43)
  assert.equal((await run("check")).status, "downloading")
  await run("install")
  assert.equal(installs, 0)
  await run("cancel")
  assert.equal((await download).status, "available")
  assert.equal((await run("download")).error, "DOWNLOAD_FAILED")
  await run("check")
  assert.equal((await run("download")).status, "downloaded")
  assert.equal(installs, 0)
  await Promise.all([run("install"), run("install")])
  assert.equal(installs, 1)
  service.installFailed()
  assert.equal((await run("state")).error, "INSTALL_FAILED")
})

test("updater: disabled and portable builds cannot install, invalid releases cannot download", async () => {
  let opened = 0
  let result = updateFixture(false)
  const client = {
    checkForUpdates: async () => result,
    downloadUpdate: async () => assert.fail(),
    quitAndInstall: () => assert.fail(),
  }
  const disabled = createUpdater("disabled", client, () => assert.fail(), async () => assert.fail())
  assert.equal((await disabled.run("check")).status, "idle")
  const { run } = createUpdater("portable", client, () => undefined, async () => { opened++ })
  assert.equal((await run("check")).status, "current")
  result = updateFixture()
  result.updateInfo.files[0]!.url = "wrong.exe"
  assert.equal((await run("check")).error, "CHECK_FAILED")
  await run("open-release")
  assert.equal(opened, 0)
  result = updateFixture()
  assert.equal((await run("check")).release?.version, "0.2.0")
  await run("download")
  await run("install")
  await run("open-release")
  assert.equal(opened, 1)
})

const typeChart = Array<0>(361).fill(0)

const change: PokemonStatChange = { id: 1, field: "hp", value: 100 }
const testItemValues: ItemValues = {
  price: 0, holdEffect: 140, holdEffectParam: 0, importance: 0, exitsBagOnUse: 0,
  pocket: 8, type: 4, fieldUseFunc: 0x0811daa5, flingPower: 80,
}

function previousDocument({ baseSha256, changes, itemChanges }: ReturnType<typeof createDocument>, version: number) {
  return { format: "rb-studio", version, baseSha256, changes, itemChanges }
}

function speciesDocument(version: number) {
  const { baseSha256, changes, itemChanges, moveChanges, worldChanges, typeChanges, speciesChanges } = createDocument()
  return { format: "rb-studio", version, baseSha256, changes, itemChanges, moveChanges, worldChanges, typeChanges, speciesChanges }
}

function editorFixture() {
  const base = createEditorFixture()
  const trainers = [readTrainer(new DataView(base.buffer), 1)]
  const data = { name: "editor", maps: readMaps(base), species: [], items: [], moves: [], typeChart, world, trainers }
  const document = validateDocument({ ...speciesDocument(12), wildChanges: [] }, base)
  return { base, data, session: new ProjectSession({ ...data, document }) }
}

test("trainer areas group current maps once per region and prefer events over location hints", () => {
  const { session } = editorFixture()
  const city = session.maps.byId.get(0)!
  const cave = session.maps.byId.get(mapId(24, 7))!
  const floor = session.maps.byId.get(mapId(24, 8))!
  const links = [city, city, cave, floor].map(entry => ({ entry }))
  const locations = session.trainerAreas(269, links)
  assert.deepEqual(locations.map(area => [area.region.id, area.maps.length, area.hint]), [[7, 1, undefined], [55, 2, undefined]])
  assert.equal(session.trainerAreas(269, [])[0]?.hint, "橙华道馆")
  assert.deepEqual(session.trainerAreas(1, []), [])
  session.edit({ id: city.id, field: "region", value: 55 })
  assert.deepEqual(session.trainerAreas(269, links).map(area => area.region.id), [55])
  session.undo()
  assert.deepEqual(session.trainerAreas(269, links).map(area => area.region.id), [7, 55])
})

test("trainer distribution follows first visits before other regions and unlinked trainers", () => {
  const { data } = editorFixture()
  const template = data.maps[0]!
  const maps = [7, 87, 21, 17, 19, 17, 15].map((regionId, index) => ({
    ...template, id: index, mapNum: index, region: { ...template.region, id: regionId },
    events: { ...template.events, object: [{ ...template.events.object[0]!, trainer: index + 1 }] },
  }))
  const trainers = Array.from({ length: 8 }, () => data.trainers[0]!)
  const session = new ProjectSession({ ...data, maps, trainers, document: createDocument() })
  const order = () => session.trainerDistribution.map(group => group.id)
  assert.deepEqual(order(), [17, 19, 21, 7, 15, 87, -1])
  assert.deepEqual(session.trainerDistribution[0]?.entries.map(entry => entry.id), [4, 6])
  session.edit({ id: 4, field: "region", value: 7 })
  assert.deepEqual(order(), [17, 21, 7, 15, 87, -1])
  session.undo()
  assert.deepEqual(order(), [17, 19, 21, 7, 15, 87, -1])
})

test("trainer party changes keep per-member bytes and can be undone and reopened", () => {
  const { base, data, session } = editorFixture()
  assert.equal(session.trainerLinks.get(1)?.[0]?.entry.id, 0)
  const original = session.trainer(1)
  assert.equal(original.name, "Alice")
  const member = { ...original.party[0]!, nature: 3, item: 17, ability: 2, moves: [1, 2, 3, 4], ivs: [31, 30, 29, 28, 27, 26] }
  const value = { ...original, name: "Bob", double: true, ai: 7, category: 4, portrait: 3, party: [newMember(), member] }
  assert.equal(hiddenPower(newMember()), "恶")
  assert.equal(finalStat(member, 1, 100), 68)
  session.edit({ id: 1, field: "trainer", value })
  session.undo()
  assert.equal(session.dirty, false)
  session.redo()
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const reopened = new ProjectSession({ ...data, document })
  assert.deepEqual(reopened.trainer(1), value)
  const output = buildRom(document, base)
  const view = new DataView(output.buffer)
  const start = view.getUint32(profile.trainerStart + profile.trainerStride + 36, true) - romPointerBase
  assert.equal(view.getUint16(start + profile.memberStride, true), 0)
  assert.equal(output[start + profile.memberStride + 40], 15)
  assert.deepEqual(readTrainer(view, 1), { ...value, party: value.party.map((record, source) => ({ ...record, source })) })
  assert.deepEqual(readTrainer(new DataView(base.buffer), 1), original)
  for (const party of [[], [member, member], [{ ...member, level: 0 }], Array(7).fill(newMember())]) {
    assert.throws(() => session.edit({ id: 1, field: "trainer", value: { ...value, party } }))
  }
  session.edit({ id: 1, field: "trainer", value: original })
  assert.equal(session.dirty, false)
})

test("trainer IV edits override uniform values and preserve unrelated packed flags", () => {
  const { base, session } = editorFixture()
  base[0x30000 + 39] = 0x22
  const original = session.trainer(1)
  const member = original.party[0]!
  assert.deepEqual(member.ivs, [10, 10, 10, 10, 10, 10])
  assert.equal(readTrainer(new DataView(base.buffer), 1).party[0]?.ability, 2)
  const exportedMember = () => {
    const output = new DataView(buildRom(session.serialize(), base).buffer)
    const offset = output.getUint32(profile.trainerStart + profile.trainerStride + 36, true) - romPointerBase
    return new DataView(output.buffer, offset, profile.memberStride)
  }
  session.edit({ id: 1, field: "trainer", value: { ...original, party: [{ ...member, level: 26 }] } })
  assert.equal(exportedMember().getUint16(0, true), 88)
  session.edit({ id: 1, field: "trainer", value: { ...original, party: [{ ...member, ability: 3, ivs: [0, 10, 10, 10, 10, 10] }] } })
  const edited = exportedMember()
  assert.equal(edited.getUint16(0, true), 0)
  assert.deepEqual(Array.from(new Uint8Array(edited.buffer, edited.byteOffset + 13, 6)), [0, 10, 10, 10, 10, 10])
  assert.equal(edited.getUint8(39), 0x23)
  session.undo()
  assert.equal(exportedMember().getUint16(0, true), 88)
})

test("release v1 distinguishes legacy v1 and v17 and preserves deliberately zero IVs", () => {
  const { base, session } = editorFixture()
  const current = createDocument()
  assert.equal(current.format, "rb-studio-project")
  assert.equal(current.version, 1)
  const legacy = { format: "rb-studio", version: 1, baseSha256: current.baseSha256, changes: [] }
  assert.deepEqual(validateDocument(legacy, base), current)
  assert.throws(() => validateDocument({ ...legacy, format: current.format }, base))
  assert.throws(() => validateDocument({ ...current, format: legacy.format, version: 18 }, base))
  assert.throws(() => validateDocument({ ...current, version: 17 }, base))

  const trainer = session.trainer(1)
  const member = { ...trainer.party[0]!, ivs: [0, 10, 10, 10, 10, 10] }
  current.trainerChanges.push({ id: 1, field: "trainer", value: { ...trainer, party: [member] } })
  const migrated = validateDocument({ ...current, format: legacy.format, version: 17 }, base)
  assert.deepEqual(migrated, current)
  assert.deepEqual(validateDocument(JSON.parse(JSON.stringify(migrated)), base), current)
  assert.deepEqual(readTrainer(new DataView(buildRom(current, base).buffer), 1).party[0]?.ivs, member.ivs)
})

test("legacy trainer projects restore untouched effective IVs and pack move slots", () => {
  const { base, session } = editorFixture()
  const trainer = session.trainer(1)
  const member = trainer.party[0]!
  const document = { ...createDocument(), format: "rb-studio", version: 16, trainerChanges: [
    { id: 1, field: "trainer", value: { ...trainer, party: [{ ...member, ivs: [0, 31, 0, 0, 0, 0], moves: [0, 7, 0, 2] }] } },
  ] }
  const normalized = validateDocument(document, base)
  assert.equal(normalized.version, formatVersion)
  const updated = normalized.trainerChanges[0]?.value.party[0]
  assert.deepEqual(updated?.ivs, [10, 31, 10, 10, 10, 10])
  assert.deepEqual(updated?.moves, [7, 2, 0, 0])
  const output = readTrainer(new DataView(buildRom(document, base).buffer), 1)
  assert.deepEqual(output.party[0], updated)
  const levelOnly = { ...document, trainerChanges: [{
    id: 1, field: "trainer", value: { ...trainer, party: [{ ...member, ivs: Array<number>(6).fill(0), level: 26 }] },
  }] }
  const migrated = validateDocument(levelOnly, base)
  assert.deepEqual(migrated.trainerChanges[0]?.value.party[0]?.ivs, member.ivs)
  assert.deepEqual(validateDocument(migrated, base), migrated)
})

test("map brushes preserve independent attributes, clip stamps and stop at fill boundaries", () => {
  const { data } = editorFixture()
  const map = { ...data.maps[0]!, width: 3, height: 2, cells: Uint16Array.of(0x7a00, 2, 0, 0, 2, 0) }
  const cells = new Set([0])
  assert.deepEqual(paintedCells(map, map, cells, "height", 0xf400).value, [0, 0xfa00])
  assert.deepEqual(paintedCells(map, map, cells, "passage", 0xf400).value, [0, 0x7600])
  assert.deepEqual(paintedCells(map, map, cells, "paint", 1).value, [0, 0x7801])
  assert.deepEqual([...fillArea(map, 2)], [2, 5])
  assert.deepEqual(rectangle(3, 5, 1), { width: 2, indices: [1, 2, 4, 5] })
  assert.deepEqual(line(3, 0, 5), [0, 4, 5])
  const stamp = { cells: Uint16Array.of(1, 2, 3, 4), width: 2, attributes: true }
  assert.deepEqual([...stampCells(map, 2, stamp)], [[2, 1], [5, 3]])
  assert.deepEqual(paintedCells(map, map, cells, "stamp", stampCells(map, 0, stamp)).value, [0, 1])
})

test("paired map connections validate before either side changes and undo together", () => {
  const { session, base } = editorFixture()
  const other = mapId(1, 0)
  const first = { id: 0, field: "connections" as const, value: [{ target: other, displacement: -3, direction: 2 }] }
  const second = { id: other, field: "connections" as const, value: [{ target: 0, displacement: 3, direction: 1 }] }
  const batch = { id: 0, field: "connectionBatch" as const, value: [first, second] }
  assert.throws(() => session.edit({ ...batch, value: [first, { ...second, value: Array(7).fill(second.value[0]) }] }), /最多/)
  assert.equal(session.changes.size, 0)
  assert.equal(session.undoStack.length, 0)
  session.edit(batch)
  assert.equal(session.changes.size, 2)
  const rebuilt = new MapIndex(readMaps(buildRom(validateDocument(session.serialize(), base), base)))
  assert.deepEqual(rebuilt.byId.get(other)?.connections, second.value)
  session.undo()
  assert.equal(session.changes.size, 0)
  session.redo()
  assert.deepEqual(session.maps.byId.get(0)?.connections, first.value)
  assert.deepEqual(session.maps.byId.get(other)?.connections, second.value)
})

test("maps share painted cells, isolate event tables and round-trip metadata, links and scripts", () => {
  const { base, data, session } = editorFixture()
  const current = session.maps.byId.get(0)!
  const original = data.maps[0]!
  const target = mapId(1, 0)
  const connections = [{ direction: 2, displacement: -4, target }]
  session.edit({ id: 0, field: "weather", value: 3 })
  session.edit({ id: 0, field: "regionName", value: "New City" })
  session.edit({ id: target, field: "region", value: 7 })
  session.edit({ id: 0, field: "connections", value: connections })
  session.edit(paintedCells(original, current, new Set([0, 1]), "paint", 512))
  session.edit(paintedCells(original, current, new Set([0]), "collision", 0xf400))
  assert.equal(session.maps.byId.get(target)?.cells[0], 0xf600)
  session.edit(paintedCells(original, current, new Set([0]), "restore", 0))
  assert.equal(current.cells[0], 0)
  session.undo()
  const event = { ...newEvent(), row: 1, column: 2, elevation: 3 }
  session.edit({ id: 0, field: "object", value: [{ ...current.events.object[0]!, trainer: 2, rangeX: 4, rangeY: 7 }] })
  assert.equal(session.trainerLinks.get(2)?.length, 1)
  session.edit({ id: 0, field: "warp", value: [{ ...event, target }] })
  assert.throws(() => validateDocument(session.serialize(), base), /目标传送点/)
  session.edit({ id: target, field: "warp", value: [event] })
  session.edit({ id: 0, field: "coord", value: [{ ...event, variable: 0x4000, trigger: 1, script: 0x08031000 }] })
  session.edit({ id: 0, field: "bg", value: [{ ...event, kind: 7, script: 1234 }] })
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const output = buildRom(document, base)
  const index = new MapIndex(readMaps(output))
  const first = index.byId.get(0)!
  assert.equal(first.weather, 3)
  assert.equal(first.region.name, "New City")
  assert.equal(index.byId.get(target)?.region.id, 7)
  assert.equal(first.cells[0], 0xf600)
  assert.equal(first.cells[1], 0x7a00)
  assert.equal(original.cells[0], 0)
  assert.deepEqual(first.connections, connections)
  assert.equal(first.events.warp[0]?.target, target)
  assert.equal(first.events.coord[0]?.variable, 0x4000)
  assert.equal(first.events.bg[0]?.script, 1234)
  assert.equal(index.byId.get(target)?.events.bg.length, 0)
  const battle = first.events.object[0]!
  assert.equal(battle.rangeY, 7)
  assert.equal(battle.trainer, 2)
  assert.equal(output[new DataView(output.buffer).getUint32(first.eventsOffset + 4, true) - romPointerBase + 2], 77)
  assert.equal(analyzeScript(output, battle.script).lines[1]?.links[0], 0x0803100a)
  assert.equal(base[0x31002], 1)
  session.edit({ id: 0, field: "object", value: [] })
  assert.equal(readMaps(buildRom(session.serialize(), base))[0]?.events.object.length, 0)
  assert.throws(() => session.edit({ id: 0, field: "cells", value: [0, 1] }))
  assert.throws(() => session.edit({ id: 0, field: "object", value: [{ ...event, column: 30, local: 1 }] }))
  assert.throws(() => session.edit({ id: 0, field: "object", value: [{ ...event, local: 1 }, { ...event, local: 1 }] }))
  assert.throws(() => validateDocument({ ...document, mapChanges: [...document.mapChanges, ...document.mapChanges] }, base))
})

test("all nine templates compile, link and decode without writing the base or replacing original menus", () => {
  const { base, session } = editorFixture()
  const rows = (Object.keys(templates) as TemplateKind[]).map((kind, index) => ({
    ...newEvent(), local: index + 1, trainer: templateOptions(kind).battle ? 1 : 0, flag: index + 10,
    template: { ...newTemplate(kind), flag: index + 20 },
  }))
  session.edit({ id: 0, field: "object", value: rows })
  const output = buildRom(session.serialize(), base)
  const events = readMaps(output)[0]!.events.object
  assert.equal(events.length, 9)
  for (const [index, event] of events.entries()) {
    assert.equal(event.trainer, rows[index]!.trainer)
    const preview = analyzeScript(output, event.script)
    assert.equal(preview.warning, "")
    for (const link of preview.lines.flatMap(line => line.links)) {
      if (link !== mapProfile.tutorScript) assert.equal(analyzeScript(output, link).warning, "")
    }
    if (event.trainer) assert.ok(preview.texts.some(record => record.text === "Well done!"))
  }
  const view = new DataView(output.buffer)
  const targets = mapProfile.menuReferences.map(offset => view.getUint32(offset, true) - romPointerBase)
  assert.equal(new Set(targets).size, 1)
  assert.equal(output[targets[0]! + 127 * 8 + 4], 3)
  assert.deepEqual(output.subarray(targets[0]!, targets[0]! + 127 * 8), base.subarray(mapProfile.menuTable, mapProfile.menuTable + 127 * 8))
  assert.throws(() => analyzeScript(output, 0))
  base[profile.freeStart] = 0
  assert.throws(() => buildRom(session.serialize(), base), /预留空间/)
})

test("script preview follows unsaved templates without persisting them and rejects invalid sources", async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "rb-studio-script-"))
  const filename = path.join(directory, "preview.rbproj")
  context.after(async () => {
    await fs.rm(filename, { force: true })
    await fs.rmdir(directory)
  })
  const { base, data, session } = editorFixture()
  const run = createProjectFiles({
    showSaveDialog: async () => ({ filePath: filename }),
    showOpenDialog: async () => ({ filePaths: [filename] }),
    showMessageBoxSync: () => 1,
  }, async () => ({ base, ...data, wild: [] }))
  const template = { ...newTemplate("battle"), defeat: "Try again!" }
  session.edit({ id: 0, field: "object", value: [{ ...newEvent(), local: 1, trainer: 1, template }] })
  const request = { document: session.serialize(), map: 0, kind: "object", slot: 0 }
  assert.equal((await run("script", request)).code, "NO_PROJECT")
  assert.equal((await run("create")).code, "OK")
  const result = await run("script", request)
  assert.equal(result.code, "OK")
  assert.ok("script" in result.data)
  const output = buildRom(request.document, base)
  assert.deepEqual(result.data.script, analyzeScript(output, readMaps(output)[0]!.events.object[0]!.script))
  assert.match(JSON.stringify(result.data.script), /Try again!/)
  for (const patch of [{ map: -1 }, { slot: 2 }, { kind: "warp" }, { address: -1 }, { document: null }]) {
    assert.equal((await run("script", { ...request, ...patch })).code, "INVALID_REQUEST")
  }
  assert.deepEqual(JSON.parse(await fs.readFile(filename, "utf8")), createDocument())
})

test("wild changes add and delete map headers, undo together and survive export", () => {
  const base = new Uint8Array(profile.size).fill(255)
  setTestWild(base)
  const view = new DataView(base.buffer)
  const wild = readWild(view)
  const maps = readMaps(createMapFixture())
  const data = { name: "wild", species: [], items: [], moves: [], typeChart, world, maps, wild }
  const session = new ProjectSession({ ...data, document: validateDocument(speciesDocument(11), base) })
  const remove: WildChange = { ...wild[0]!, value: [] }
  const create: WildChange = { id: 0, field: "water", value: [30, ...Array(5).fill([1, 100, 1233]).flat()] }
  session.edit({ id: 0, field: "wildBatch", value: [remove, create] })
  assert.equal(session.wildTables(remove.id).length, 0)
  assert.deepEqual(session.wildTables(0), [create])
  session.undo()
  assert.equal(session.dirty, false)
  session.redo()
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const reopened = new ProjectSession({ ...data, document })
  assert.deepEqual(reopened.wildTables(0), [create])
  assert.equal(reopened.dirty, false)
  const output = buildRom(document, base)
  assert.deepEqual(readWild(new DataView(output.buffer)), [create])
  assert.deepEqual(readWild(view), wild)
  session.edit({ ...create, value: [] })
  assert.deepEqual(readWild(new DataView(buildRom(session.serialize(), base).buffer)), [])
  session.edit(wild[0]!)
  assert.equal(session.dirty, false)
  assert.deepEqual(buildRom(session.serialize(), base), base)
})

test("wild replacement preserves empty slots and the order of all nine cave states", () => {
  const base = new Uint8Array(profile.size).fill(255)
  setTestWild(base)
  const view = new DataView(base.buffer)
  const group = mapProfile.groupsStart + 24 * 4
  const first = view.getUint32(group, true) - 0x08000000
  const expanded = first - 97 * 4
  const header = view.getUint32(first, true)
  view.setUint32(group, 0x08000000 + expanded, true)
  view.setUint32(expanded + 7 * 4, header, true)
  view.setUint32(expanded + 106 * 4, header, true)
  const original = readWild(view)[0]!
  original.value[3] = 0
  const result = replaceWild([original], undefined, () => 25)
  assert.equal(result.count, 11)
  assert.deepEqual(result.changes[0]!.value.slice(0, 7), [20, 5, 8, 0, 5, 8, 25])
  assert.equal(original.value[6], 2)
  const ids = wildIds(mapId(24, 106))
  const document = createDocument()
  document.wildChanges = [ids[0]!, ids[8]!].map(id => ({ ...original, id, value: [20, ...Array(12).fill([5, 8, 25]).flat()] }))
  const tables = readWild(new DataView(buildRom(document, base).buffer))
  assert.deepEqual(tables.slice(1), document.wildChanges)
})

test("wild changes reject malformed slots and duplicate mutations before committing", () => {
  const base = new Uint8Array(profile.size)
  setTestWild(base)
  const view = new DataView(base.buffer)
  const wild = readWild(view)
  const table = wild[0]!
  const session = new ProjectSession({ name: "wild", species: [], items: [], moves: [], typeChart, world, maps: readMaps(createMapFixture()), wild, document: createDocument() })
  for (const invalid of [{ id: 1 }, { id: 65536 }, { field: "other" }, { value: [1] }, { value: [0, ...table.value.slice(1)] },
    { value: [1, 6, 5, 1, ...table.value.slice(4)] }, { value: [1, 5, 6, 0, ...table.value.slice(4)] }]) {
    assert.throws(() => validateDocument({ ...createDocument(), wildChanges: [{ ...table, ...invalid }] }, base))
  }
  const removal = { ...table, value: [] }
  assert.throws(() => session.editWild([removal, removal]))
  assert.equal(session.dirty, false)
  view.setUint32(wildPointers[1]!, 0, true)
  assert.throws(() => readWild(view))
})

test("map index keeps floors distinct and preserves empty ROM names", () => {
  const base = createMapFixture()
  const original = base.slice()
  const entries = readMaps(base)
  const index = new MapIndex(entries)
  assert.equal(index.byId.size, 43)
  assert.equal(index.byRegion.size, 3)
  assert.equal(index.byId.get(0)?.region.name, "Petalburg City")
  assert.equal(index.byId.get(mapId(1, 0))?.region.name, "")
  const cave = index.byId.get(mapId(24, 9))!
  assert.deepEqual(index.byRegion.get(55)?.map(entry => entry.mapNum), [7, 8, 9])
  assert.equal(cave.region.name, "Granite Cave")
  assert.deepEqual([cave.width, cave.height, cave.blocksOffset], [30, 20, 0x8000])
  assert.deepEqual(base, original)
})

test("map preview combines flipped 4bpp tiles, secondary palettes and transparent overlays", () => {
  const entries = readMaps(createMapFixture())
  const entry = entries[0]!
  assert.equal(entries[1]!.primary, entry.primary)
  assert.equal(entry.secondary.tiles.length, 32)
  const cell = mapCell(entry, 1)
  assert.deepEqual([cell.block, cell.collision, cell.elevation], [512, 2, 7])
  const image = renderMap(entry)
  assert.deepEqual([image.width, image.height, image.missing], [480, 320, []])
  function pixel(column: number, row: number, source = image) {
    const start = (row * source.width + column) * 4
    return Array.from(source.pixels.subarray(start, start + 4))
  }
  for (const [column, row] of [[0, 0], [15, 0], [0, 15], [15, 15], [16, 0]] as const) {
    assert.deepEqual(pixel(column, row), [255, 0, 0, 255])
  }
  assert.deepEqual(pixel(2, 0), [0, 0, 0, 255])
  assert.deepEqual(pixel(17, 0), [0, 0, 255, 255])
  assert.deepEqual(pixel(17, 0, renderMap(entry, "lower")), [0, 255, 0, 255])
  assert.deepEqual(pixel(16, 0, renderMap(entry, "upper")), [0, 0, 0, 0])
  entry.secondary.blocks[4] = 0x6201
  assert.deepEqual(renderMap(entry).missing, [513])
  entry.cells[0] = 511
  assert.throws(() => renderMap(entry), /组合图块/)
})

test("connection status distinguishes overlap, direction, displacement and dive links", () => {
  const current = { id: 1, width: 8, height: 6 }
  const row = { direction: 1, target: 2, displacement: 3 }
  const back = { direction: 2, target: 1, displacement: -3 }
  const target = { width: 4, height: 5, connections: [back] }
  assert.equal(connectionStatus(current, target, row).kind, "paired")
  assert.equal(connectionStatus(current, { ...target, connections: [] }, row).kind, "single")
  assert.equal(connectionStatus(current, target, { ...row, direction: 3 }).label, "方向异常")
  assert.equal(connectionStatus(current, target, { ...row, displacement: -2 }).label, "偏移异常")
  assert.equal(connectionStatus(current, target, { ...row, displacement: 8 }).label, "无重叠")
  const underwater = { ...target, connections: [{ ...back, direction: 6, displacement: -10 }] }
  assert.equal(connectionStatus(current, underwater, { ...row, direction: 5, displacement: 10 }).kind, "paired")
})

test("connection previews use only the adjacent three rows or columns within the shared edge", () => {
  const current = { width: 4, height: 3 }
  const target = { width: 5, height: 4, cells: Uint16Array.from({ length: 20 }, (_, index) => index) }
  function preview(direction: number, displacement: number) {
    return connectionPreview(current, target, { direction, displacement, target: 1 })
  }
  assert.deepEqual(preview(1, 2), {
    left: 2, top: 3, width: 2, height: 3, cells: Uint16Array.of(0, 1, 5, 6, 10, 11),
  })
  assert.deepEqual(preview(2, -2), {
    left: 0, top: -3, width: 3, height: 3, cells: Uint16Array.of(7, 8, 9, 12, 13, 14, 17, 18, 19),
  })
  assert.deepEqual(preview(3, -1), {
    left: -3, top: 0, width: 3, height: 3, cells: Uint16Array.of(7, 8, 9, 12, 13, 14, 17, 18, 19),
  })
  assert.deepEqual(preview(4, 1), {
    left: 4, top: 1, width: 3, height: 2, cells: Uint16Array.of(0, 1, 2, 5, 6, 7),
  })
  assert.equal(preview(1, 4), null)
  assert.equal(preview(3, -4), null)
  assert.equal(preview(5, 0), null)
  assert.equal(preview(6, 0), null)
  const small = { width: 2, height: 1, cells: Uint16Array.of(10, 11) }
  assert.deepEqual(connectionPreview(current, small, { direction: 2, displacement: 1, target: 1 }), {
    ...small, left: 1, top: -1,
  })
})

test("map parser rejects invalid group bounds, pointers, dimensions and names", () => {
  const base = createMapFixture()
  const view = new DataView(base.buffer)
  const address = mapProfile.groupsStart
  view.setUint32(address, view.getUint32(address + 4, true), true)
  assert.throws(() => readMaps(base), /地图组/)
  for (const [offset, pattern] of [[0x1000, /指针/], [0x100, /尺寸/], [0x10c, /指针/], [mapProfile.regionStart + 7 * 8 + 4, /指针/]] as const) {
    const broken = createMapFixture()
    broken.fill(0, offset, offset + 4)
    assert.throws(() => readMaps(broken), pattern)
  }
  const missingEnd = createMapFixture()
  missingEnd.fill(0, 0x9000, 0xa000)
  assert.throws(() => readMaps(missingEnd), /终止符/)
  for (const [offset, pattern] of [[0x113, /指针/], [0x321, /标记/], [0x14000, /解压/], [0x30b, /指针/], [0x310, /范围/]] as const) {
    const broken = createMapFixture()
    broken[offset] = 0
    assert.throws(() => readMaps(broken), pattern)
  }
})

test("session keeps only net differences and tracks the saved revision", () => {
  const base = new Uint8Array(profile.size).fill(50)
  setTestPokemon(base)
  const species = readSpecies(base)
  const session = new ProjectSession({ name: "test", document: createDocument(), species, items: [], moves: [], world, typeChart, maps: [] })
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

test("tab saves isolate other edits and discarding restores the saved snapshot in one undo step", () => {
  const base = new Uint8Array(profile.size).fill(50)
  setTestPokemon(base)
  const session = new ProjectSession({ name: "tabs", document: createDocument(), species: readSpecies(base), items: [], moves: [], world, typeChart, maps: [] })
  const first = new Set(["pokemon:1:hp"])
  const both = new Set([...first, "pokemon:2:hp"])
  session.edit(change)
  session.edit({ ...change, id: 2, value: 120 })
  const snapshot = session.snapshotFor(first)
  assert.deepEqual(session.serialize(snapshot).changes, [change])
  session.markSaved("tabs", snapshot)
  assert.equal(session.dirty, true)
  session.edit({ ...change, value: 50 })
  assert.deepEqual(session.serialize(session.snapshotFor(first)).changes, [])
  session.discardUnsaved(first)
  assert.equal(session.value(1, "hp"), 100)
  assert.equal(session.value(2, "hp"), 120)
  session.undo()
  session.discardUnsaved(both)
  assert.equal(session.dirty, false)
  session.undo()
  assert.equal(session.value(1, "hp"), 50)
  assert.equal(session.value(2, "hp"), 120)
  session.redo()
  assert.equal(session.dirty, false)
})

test("item changes validate, undo, migrate, and export without changing adjacent bytes", () => {
  const base = new Uint8Array(profile.size).fill(45)
  const item: Item = { id: 1, name: "Test Item", description: "Test", icon: null, artwork: "", original: { ...testItemValues, price: 11565, flingPower: 45 } }
  const session = new ProjectSession({ name: "items", species: [], moves: [], world, typeChart, maps: [], items: [{ ...item, id: 0 }, item], document: createDocument() })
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
  const session = new ProjectSession({ name: "text", species: [], items, moves: [], world, typeChart, maps: [], document: createDocument() })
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
  const session = new ProjectSession({ name: "stone", species: [], items, moves: [], world, typeChart, maps: [], document: createDocument() })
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
  const data = { name: "berries", species: [], items, moves: [], world, typeChart, maps: [] }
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
  reopened.edit({ id: 514, field: "restoreItem" })
  assert.deepEqual(reopened.serialize().itemChanges, document.itemChanges.filter(entry => entry.id !== 514))
  assert.equal(reopened.itemValue(514, "minYield"), 30)
  assert.equal(reopened.itemValue(514, "maxYield"), 90)
  assert.equal(reopened.itemValue(514, "pocket"), 5)
  reopened.undo()
  assert.equal(reopened.dirty, false)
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
  const session = new ProjectSession({ name: "art", species: [], items, moves: [], world, typeChart, maps: [], document: createDocument() })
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
  const data = { name: "moves", species: [], items: [], moves, world, typeChart, maps: [] }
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
  reopened.edit({ id: 778, field: "restoreMove" })
  assert.deepEqual(reopened.serialize().moveChanges, [{ id: 1, field: "moveName", value: "Test" }])
  reopened.undo()
  assert.equal(reopened.dirty, false)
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
  assert.throws(() => buildRom({ ...document, format: "rb-studio", version: 5, moveChanges: [power] }, base))
  assert.equal(encodeMoveName("A".repeat(12)).length, 13)
  assert.throws(() => encodeMoveName("A".repeat(13)), /12/)
})

test("move flags map all 28 documented bits and preserve unsigned masks", () => {
  assert.deepEqual(moveFlagDefinitions.map(flag => flag.bit), Array.from({ length: 28 }, (_, bit) => bit))
  assert.equal(new Set(moveFlagDefinitions.map(flag => flag.key)).size, 28)
  assert.equal(moveFlagDefinitions[8]?.label, "拳类 · 铁拳强化")
  assert.equal(moveFlagDefinitions[10]?.label, "牙类 · 强壮之颚强化")
  assert.equal(moveFlagDefinitions[27]?.label, "连续攻击两次")
  assert.equal(moveFlagMaximum, 0xffffffff)
  assert.equal(setMoveFlag(0x33, 8, true), 0x133)
  assert.equal(setMoveFlag(0x133, 8, false), 0x33)
  assert.equal(setMoveFlag(0x80000000, 0, true), 0x80000001)
  assert.equal(setMoveFlag(0x80000001, 31, false), 1)
  assert.equal(hasMoveFlag(0xffffffff, 31), true)
  assert.equal(hasMoveFlag(0x33, 8), false)
  assert.equal(formatMoveFlags(0x33), "0x00000033")
  assert.equal(formatMoveFlags(-1), "0xFFFFFFFF")
  assert.throws(() => hasMoveFlag(0, 32), /31/)
  assert.throws(() => setMoveFlag(0, -1, true), /31/)
})

test("move animation sources copy immutable base pointers and persist as move differences", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  const view = new DataView(base.buffer)
  for (let id = 0; id < profile.moveAnimationCount; id++) {
    view.setUint32(profile.moveAnimationStart + id * 4, romPointerBase + 0x300000 + id * 4, true)
  }
  validateMoveAnimationTable(base)
  const data = { name: "moves", species: [], items: [], moves: readMoves(base), world, typeChart, maps: [] }
  const session = new ProjectSession({ ...data, document: createDocument() })
  const basePointer = (id: number) => readMoveAnimationPointer(view, id)

  session.edit({ id: 2, field: "animation", value: 3 })
  session.edit({ id: 766, field: "animation", value: 2 })
  assert.equal(session.moveAnimation(766), 2)
  assert.equal(session.original({ id: 766, field: "animation", value: 2 }).value, 766)
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const output = buildRom(document, base)
  const outputView = new DataView(output.buffer)
  assert.equal(readMoveAnimationPointer(outputView, 766), basePointer(2))
  assert.equal(readMoveAnimationPointer(outputView, 2), basePointer(3))
  assert.notEqual(readMoveAnimationPointer(outputView, 766), basePointer(3))
  assert.equal(basePointer(766), romPointerBase + 0x300000 + 766 * 4)

  session.edit({ id: 2, field: "animation", value: 2 })
  assert.equal(session.moveAnimation(2), 2)
  assert.equal(session.serialize().moveChanges.length, 1)
  session.undo()
  assert.equal(session.moveAnimation(2), 3)
  session.undo()
  assert.equal(session.moveAnimation(766), 766)
  session.undo()
  assert.equal(session.moveAnimation(2), 2)
  assert.equal(session.dirty, false)

  const legacy = validateDocument({ ...createDocument(), format: "rb-studio", version: 15 }, base)
  assert.equal(legacy.version, formatVersion)
  assert.deepEqual(legacy.moveChanges, [])
  assert.throws(() => buildRom({ ...document, moveChanges: [...document.moveChanges, document.moveChanges[0]!] }, base), /重复/)
  for (const invalid of [{ id: 0, value: 2 }, { id: 779, value: 2 }, { id: 766, value: 0 },
    { id: 766, value: 779 }, { id: 766, value: 1.5 }]) {
    assert.throws(() => buildRom({ ...document, moveChanges: [{ field: "animation", ...invalid }] }, base))
  }
  assert.throws(() => buildRom({ ...document, format: "rb-studio", version: 15 }, base), /版本/)
  const broken = new Uint8Array(base)
  new DataView(broken.buffer).setUint32(moveAnimationOffset(1), 0, true)
  assert.throws(() => writeMoveAnimationChange(new DataView(broken.buffer), new DataView(broken.buffer), {
    id: 1, field: "animation", value: 1,
  }), /指针无效/)
  assert.throws(() => validateMoveAnimationTable(broken), /指针无效/)
})

test("shops, fixed encounters, roamers and trades round trip without touching shared data", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestWorld(base)
  const data = { name: "world", world: readWorld(base), species: [], items: [], moves: [], typeChart, maps: [] }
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
  assert.throws(() => validateDocument({ ...document, format: "rb-studio", version: 6 }, base))
  base[profile.freeStart] = 0
  assert.throws(() => buildRom(document, base), /预留空间/)
})

test("trade row restore and swap validate both sides before recording grouped history", () => {
  const base = new Uint8Array(profile.size).fill(0xff)
  setTestWorld(base)
  const data = { name: "trade", world: readWorld(base), species: [], items: [], moves: [], typeChart, maps: [] }
  const session = new ProjectSession({ ...data, document: createDocument() })
  const pair = (id = 1) => ({ wanted: session.encounter(id, "wanted"), offered: session.encounter(id, "offered") })
  const original = pair()
  const edited = { wanted: 25, offered: 26 }
  session.edit({ id: 2, field: "offered", value: 27 })
  session.edit({ id: 1, field: "tradePair", value: edited })
  assert.deepEqual(pair(), edited)
  const saved = session.serialize()
  const historySize = session.undoStack.length
  assert.throws(() => session.edit({ id: 1, field: "tradePair", value: { wanted: 28, offered: 0 } }), RangeError)
  assert.throws(() => session.edit({ id: 6, field: "tradePair", value: edited }), RangeError)
  assert.deepEqual(session.serialize(), saved)
  assert.equal(session.undoStack.length, historySize)
  session.edit({ id: 1, field: "tradePair", value: original })
  assert.deepEqual(pair(), original)
  assert.equal(session.encounter(2, "offered"), 27)
  assert.equal(session.serialize().worldChanges.length, 1)
  session.undo()
  assert.deepEqual(pair(), edited)
  session.redo()
  assert.deepEqual(pair(), original)
  session.edit({ id: 1, field: "tradePair", value: original })
  assert.equal(session.undoStack.length, historySize + 1)
  const swapped = { wanted: original.offered, offered: original.wanted }
  session.edit({ id: 1, field: "tradePair", value: swapped })
  assert.deepEqual(pair(), swapped)
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const output = readWorld(buildRom(document, base))
  assert.equal(output.encounters["wanted:1"], swapped.wanted)
  assert.equal(output.encounters["offered:1"], swapped.offered)
  session.undo()
  assert.deepEqual(pair(), original)
  assert.equal(session.encounter(2, "offered"), 27)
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
  const session = new ProjectSession({ name: "random", world: data, species: [], items: [], moves: [], typeChart, maps: [], document: createDocument() })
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

test("type chart preserves attack order, history, fixed-point values and unrelated bytes", () => {
  const base = Buffer.alloc(profile.size)
  const start = 0x003adee2
  const fireGrass = 10 * 19 + 12
  const grassFire = 12 * 19 + 10
  base.writeUInt16LE(8192, start + fireGrass * 2)
  base.writeUInt16LE(2048, start + grassFire * 2)
  const data = { name: "chart", species: [], items: [], moves: [], world, maps: [], typeChart: readTypeChart(base) }
  assert.equal(data.typeChart.length, 361)
  assert.equal(typeCells[fireGrass]?.label, "火 → 草")
  assert.equal(typeCells[grassFire]?.label, "草 → 火")
  const legacy = { ...previousDocument(createDocument(), 7), moveChanges: [], worldChanges: [] }
  const session = new ProjectSession({ ...data, document: validateDocument(legacy, base) })
  assert.equal(session.multiplier(fireGrass + 1), 2)
  assert.equal(session.multiplier(grassFire + 1), 0.5)
  const cell = { id: fireGrass + 1, field: "multiplier", value: 1 } as const
  session.edit(cell)
  assert.equal(session.dirty, true)
  session.undo()
  assert.equal(session.dirty, false)
  session.redo()
  session.edit({ ...cell, value: 2 })
  assert.deepEqual(session.serialize(), createDocument())
  session.edit(cell)
  session.edit({ ...cell, id: 1, value: 0.5 })
  session.edit({ ...cell, id: 361, value: 2 })
  session.edit({ ...cell, id: grassFire + 1, value: 0 })
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const restored = new ProjectSession({ ...data, document })
  assert.equal(restored.dirty, false)
  assert.equal(restored.multiplier(fireGrass + 1), 1)
  assert.equal(restored.multiplier(grassFire + 1), 0)
  const expected = Buffer.from(base)
  expected.writeUInt16LE(2048, start)
  expected.writeUInt16LE(4096, start + fireGrass * 2)
  expected.writeUInt16LE(0, start + grassFire * 2)
  expected.writeUInt16LE(8192, start + 720)
  assert.ok(expected.equals(buildRom(restored.serialize(), base)))
  assert.equal(base.readUInt16LE(start + fireGrass * 2), 8192)
})

test("invalid type charts and malformed multiplier differences are rejected", () => {
  const base = new Uint8Array(profile.size)
  const input = createDocument()
  const cell = { id: 1, field: "multiplier", value: 0 }
  assert.deepEqual(validateDocument({ ...input, typeChanges: [cell] }, base), input)
  for (const invalid of [null, {}, [null], [cell, cell], Array(362).fill(cell), ...[
    { id: 0 }, { id: 362 }, { id: 1.5 }, { id: "1" }, { field: "power" }, { value: "1" }, { value: 4 }, { extra: 0 },
  ].map(entry => [{ ...cell, ...entry }])]) {
    assert.throws(() => validateDocument({ ...input, typeChanges: invalid }, base))
  }
  assert.throws(() => validateDocument({ ...input, format: "rb-studio", version: 7 }, base))
  assert.throws(() => readTypeChart(base.subarray(0, 0x003adee2 + 721)), /不完整/)
  base[0x003adee2] = 1
  assert.throws(() => readTypeChart(base), /倍率/)
})

test("species type selections validate atomically and round-trip with grouped history", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  const data = { name: "pokemon", species: readSpecies(base), items: [], moves: [], typeChart, world, maps: [] }
  const session = new ProjectSession({ ...data, document: createDocument() })
  const types = (project = session) => (["type1", "type2"] as const).map(field => project.speciesValue(1, field))
  const original = types()
  const selection = [10, 2]
  session.edit({ id: 1, field: "pokemonTypes", value: selection })
  selection[0] = 12
  assert.deepEqual(types(), [10, 2])
  assert.equal(session.undoStack.length, 1)
  session.undo()
  assert.deepEqual(types(), original)
  assert.equal(session.dirty, false)
  session.redo()
  assert.deepEqual(types(), [10, 2])
  session.edit({ id: 1, field: "pokemonTypes", value: [10, 2] })
  assert.equal(session.undoStack.length, 1)
  session.markSaved(data.name)
  const saved = session.serialize()
  for (const value of [[], [10, 2, 3], [11, 9], [11, 19], [-1], [1.5], [NaN]]) {
    assert.throws(() => session.edit({ id: 1, field: "pokemonTypes", value }), RangeError)
    assert.deepEqual(types(), [10, 2])
    assert.deepEqual(session.serialize(), saved)
    assert.equal(session.undoStack.length, 1)
    assert.equal(session.dirty, false)
  }
  session.edit({ id: 1, field: "pokemonTypes", value: [11] })
  assert.deepEqual(types(), [11, 11])
  assert.equal(session.undoStack.length, 2)
  session.undo()
  assert.deepEqual(types(), [10, 2])
  assert.equal(session.dirty, false)
  session.redo()
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  assert.deepEqual(document.speciesChanges, [
    { id: 1, field: "type1", value: 11 }, { id: 1, field: "type2", value: 11 },
  ])
  const reopened = new ProjectSession({ ...data, document })
  assert.deepEqual(types(reopened), [11, 11])
  const output = buildRom(reopened.serialize(), base)
  const start = profile.speciesStart
  const expected = new Uint8Array(base.subarray(start, start + profile.speciesStride * 2))
  expected.set([11, 11], 6)
  assert.deepEqual(output.subarray(start, start + expected.length), expected)
  assert.deepEqual(Array.from(base.subarray(start + 6, start + 8)), original)
  reopened.edit({ id: 1, field: "pokemonTypes", value: original })
  assert.equal(reopened.changes.size, 0)
  reopened.undo()
  assert.deepEqual(types(reopened), [11, 11])
})

test("species data preserves raw names, shared dex entries and independent move pointers", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  base.fill(255, profile.freeStart, profile.freeEnd)
  base[0x3d45ec + 6] = 78
  const species = readSpecies(base)
  assert.equal(species[0]!.name, "Bulbasaur")
  assert.equal(species[1222]!.name, "Test1223")
  const data = { name: "pokemon", species, items: [], moves: [], typeChart, world, maps: [] }
  const legacy = { ...previousDocument(createDocument(), 8), moveChanges: [], worldChanges: [], typeChanges: [] }
  const session = new ProjectSession({ ...data, document: validateDocument(legacy, base) })
  const evolutions = Array<number>(30).fill(0)
  evolutions.splice(0, 3, 4, 16, 2)
  evolutions.splice(27, 3, 65535, 292, 906)
  const entries: SpeciesChange[] = [
    { id: 1, field: "speciesName", value: "Leaf" }, { id: 25, field: "category", value: "Electric" },
    { id: 25, field: "height", value: 12 }, { id: 25, field: "weight", value: 1234 },
    { id: 1, field: "abilityHidden", value: 267 }, { id: 1, field: "type1", value: 10 },
    { id: 1, field: "itemRare", value: 757 }, { id: 1, field: "levelMoves", value: [778, 100] },
    { id: 1, field: "teachMoves", value: [15, 19] }, { id: 1, field: "evolutions", value: evolutions },
  ]
  for (const entry of entries) session.edit(entry)
  evolutions[0] = 0
  assert.equal(session.speciesValue(1, "evolutions")[0], 4)
  assert.equal(session.speciesValue(1020, "category"), "Electric")
  assert.equal(session.speciesValue(1020, "height"), 12)
  const input = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  assert.equal(input.speciesChanges.length, entries.length)
  const restored = new ProjectSession({ ...data, document: input })
  assert.equal(restored.dirty, false)
  const output = buildRom(restored.serialize(), base)
  const result = readSpecies(output)
  assert.equal(result[0]!.name, "Leaf")
  assert.equal(result[1019]!.details.weight, 1234)
  assert.deepEqual(result[1]!.details, species[1]!.details)
  assert.equal(output[0x3d45ec + 6], 78)
  assert.equal(output[0x3b7d04 + 6], 10)
  for (const { id, field } of entries) assert.deepEqual(result[id - 1]!.details[field], session.speciesValue(id, field))
  assert.deepEqual(output.slice(0x900, 0x924), new Uint8Array(base.subarray(0x900, 0x924)))
  assert.equal(base[profile.freeStart], 255)
})

test("growth and breeding fields round-trip per species without touching adjacent bytes or shared dex forms", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  const start = profile.speciesStart + 24 * profile.speciesStride
  base[start + 9] = 0xa5
  base.set([0xde, 0xad], start + 12)
  base[start + 24] = 65
  const data = { name: "growth", species: readSpecies(base), items: [], moves: [], typeChart, world, maps: [] }
  const document = validateDocument({ ...createDocument(), format: "rb-studio", version: 13 }, base)
  assert.equal(document.version, formatVersion)
  const session = new ProjectSession({ ...data, document })
  const edits = [
    ["catchRate", 45, 255], ["expYield", 64, 608], ["friendship", 70, 0], ["growthRate", 3, 5],
    ["genderRatio", 31, 255], ["eggGroup1", 1, 9], ["eggGroup2", 7, 12], ["eggCycles", 20, 120],
  ] as const
  for (const [field, original, value] of edits) {
    assert.equal(session.speciesValue(25, field), original)
    session.edit({ id: 25, field, value })
    assert.equal(session.speciesValue(1020, field), original)
    session.undo()
    assert.equal(session.speciesValue(25, field), original)
    session.redo()
    assert.equal(session.speciesValue(25, field), value)
  }
  const saved = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  assert.equal(saved.speciesChanges.length, 8)
  const reopened = new ProjectSession({ ...data, document: saved })
  assert.equal(reopened.dirty, false)
  const output = buildRom(reopened.serialize(), base)
  const record = new Uint8Array(base.subarray(start, start + profile.speciesStride))
  record.set([255, 0xa5, 0x60, 0x02], 8)
  record.set([255, 120, 0, 5, 9, 12], 18)
  assert.deepEqual(output.subarray(start, start + profile.speciesStride), record)
  assert.equal(base[start + 8], 45)
  const result = readSpecies(output)
  for (const [field, original, value] of edits) {
    assert.equal(result[24]!.details[field], value)
    reopened.edit({ id: 25, field, value: original })
  }
  assert.deepEqual(reopened.serialize().speciesChanges, [])
})

test("growth values reject unsupported enum codes, out-of-range numbers and pre-v14 documents", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  const document = createDocument()
  for (const [field, value] of [["catchRate", 256], ["expYield", 65536], ["expYield", 0.5], ["friendship", -1],
    ["eggCycles", "20"], ["eggCycles", 256], ["genderRatio", 32], ["growthRate", 6], ["eggGroup1", 0], ["eggGroup2", 16]]) {
    assert.throws(() => validateDocument({ ...document, speciesChanges: [{ id: 1, field, value }] }, base), /无效/)
  }
  const speciesChanges = [{ id: 1, field: "expYield", value: 65535 }]
  assert.throws(() => validateDocument({ ...document, format: "rb-studio", version: 13, speciesChanges }, base), /版本/)
  assert.equal(validateDocument({ ...document, speciesChanges }, base).speciesChanges[0]!.value, 65535)
})

test("dex descriptions follow the current mapping, survive reopening and only repoint edited entries", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  base.fill(255, profile.freeStart, profile.freeEnd)
  const data = { name: "dex", species: readSpecies(base), items: [], moves: [], typeChart, world, maps: [] }
  const document = validateDocument({ ...createDocument(), format: "rb-studio", version: 14 }, base)
  assert.equal(document.version, formatVersion)
  const session = new ProjectSession({ ...data, document })
  const field = "dexDescription"
  const value = "A new entry.\nLine two.\nLine three.\nLine four."
  const original = session.speciesValue(1, field)
  assert.equal(original, "A seed.\nIt grows.")
  session.edit({ id: session.speciesKey(906, field), field, value })
  assert.equal(session.speciesValue(1, field), value)
  session.undo()
  assert.equal(session.dirty, false)
  session.redo()
  session.edit({ id: 1, field: "nationalId", value: 25 })
  assert.equal(session.speciesValue(1, field), "An electric mouse.")
  assert.equal(session.speciesValue(906, field), value)
  assert.equal(session.changeTarget({ id: 1, field, value }, 1), 906)
  const saved = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  assert.deepEqual(saved.speciesChanges[0], { id: 1, field, value })
  const reopened = new ProjectSession({ ...data, document: saved })
  assert.equal(reopened.speciesValue(906, field), value)
  const output = buildRom(reopened.serialize(), base)
  const pointerOffset = profile.dexStart + profile.dexStride + 0x14
  assert.equal(new DataView(output.buffer).getUint32(pointerOffset, true), romPointerBase + profile.freeStart)
  assert.equal(base.readUInt32LE(pointerOffset), romPointerBase + 0x70000)
  assert.deepEqual(output.subarray(profile.freeStart, profile.freeStart + value.length + 1), encodeGameText(value))
  const result = readSpecies(output)
  assert.equal(result[905]!.details.dexDescription, value)
  assert.equal(result[0]!.details.dexDescription, "An electric mouse.")
  assert.equal(result[1]!.details.dexDescription, original)
  reopened.edit({ id: 1, field, value: original })
  assert.equal(reopened.serialize().speciesChanges.some(change => change.field === field), false)
})

test("dex description limits, versions, pointers and export space are checked", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  const entry = { id: 1, field: "dexDescription", value: "a".repeat(170) }
  const document = { ...createDocument(), speciesChanges: [entry] }
  assert.equal(validateDocument(document, base).speciesChanges.length, 1)
  assert.throws(() => buildRom(document, base), /预留空间/)
  assert.throws(() => validateDocument({ ...document, format: "rb-studio", version: 14 }, base), /版本/)
  for (const value of [1, "未知", "1\n2\n3\n4\n5", "a".repeat(171)]) {
    assert.throws(() => validateDocument({ ...document, speciesChanges: [{ ...entry, value }] }, base))
  }
  assert.throws(() => validateDocument({ ...document, speciesChanges: [{ ...entry, id: 906 }] }, base), /编号/)
  const pointerOffset = profile.dexStart + profile.dexStride + 0x14
  base.writeUInt32LE(romPointerBase + base.length, pointerOffset)
  assert.throws(() => readSpecies(base), /图鉴描述指针/)
  base.writeUInt32LE(romPointerBase + base.length - 1, pointerOffset)
  assert.throws(() => readSpecies(base), /终止符/)
})

test("switching national dex keeps shared edits on their dex and preserves other species flags", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  const data = { name: "forms", species: readSpecies(base), items: [], moves: [], typeChart, world, maps: [] }
  const document = validateDocument(speciesDocument(10), base)
  assert.equal(document.version, formatVersion)
  const session = new ProjectSession({ ...data, document })
  const shared = { id: 25, field: "height", value: 12 } as const
  session.edit(shared)
  session.edit({ id: 1, field: "nationalId", value: 25 })
  assert.equal(session.speciesValue(1, "category"), "Mouse")
  assert.equal(session.speciesValue(1, "height"), 12)
  assert.equal(session.speciesValue(1, "weight"), 60)
  assert.equal(session.changeTarget(shared, 1), 1)
  session.undo()
  assert.equal(session.nationalId(1), 1)
  assert.equal(session.speciesValue(1, "height"), 7)
  assert.equal(session.changeTarget(shared, 1), 25)
  session.redo()
  session.edit({ id: session.speciesKey(1, "category"), field: "category", value: "Spark" })
  assert.equal(session.speciesValue(1020, "category"), "Spark")
  session.edit({ id: 25, field: "nationalId", value: 905 })
  assert.equal(session.speciesValue(25, "category"), "Seed")
  assert.equal(session.speciesValue(1, "category"), "Spark")
  session.edit({ id: 1, field: "hoennId", value: 211 })
  session.edit({ id: 1, field: "mega", value: 1 })
  session.edit({ id: 2, field: "mega", value: 0 })
  const input = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  const reopened = new ProjectSession({ ...data, document: input })
  assert.equal(reopened.dirty, false)
  assert.equal(reopened.speciesValue(1, "height"), 12)
  const output = buildRom(reopened.serialize(), base)
  const result = readSpecies(output)
  assert.equal(result[0]!.dex, 25)
  assert.equal(result[0]!.details.category, "Spark")
  assert.equal(result[0]!.details.hoennId, 211)
  assert.equal(result[0]!.details.mega, 1)
  assert.equal(result[1]!.details.mega, 0)
  assert.equal(result[24]!.dex, 905)
  assert.equal(output[0x3b7d04 + 0x20], 0xa7)
  assert.equal(output[0x3b7d04 + 0x24 + 0x20], 0xa3)
  assert.equal(base[0x3b7d04 + 0x20], 0xa3)
  assert.deepEqual(output.subarray(0x3b4c04, 0x3b4c08), Uint8Array.of(211, 0, 0, 0))
  assert.deepEqual(output.subarray(0x3b55a6, 0x3b55aa), Uint8Array.of(25, 0, 2, 0))
  reopened.edit({ id: 1, field: "nationalId", value: 1 })
  reopened.edit({ id: 1, field: "hoennId", value: 0 })
  reopened.edit({ id: 1, field: "mega", value: 0 })
  assert.equal(reopened.serialize().speciesChanges.some(entry => entry.id === 1), false)
  assert.equal(reopened.speciesValue(1, "category"), "Seed")
  assert.equal(reopened.speciesValue(1020, "category"), "Spark")
})

test("form fields reject incompatible versions and invalid mapping values", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  for (const [field, value] of [["nationalId", 0], ["nationalId", 906], ["hoennId", -1], ["hoennId", 212],
    ["hoennId", 1.5], ["mega", 4], ["mega", true], ["mega", "1"]]) {
    assert.throws(() => validateDocument({ ...createDocument(), speciesChanges: [{ id: 1, field, value }] }, base))
  }
  for (const field of ["nationalId", "hoennId", "mega"]) {
    assert.throws(() => validateDocument({ ...speciesDocument(10), speciesChanges: [{ id: 1, field, value: 1 }] }, base), /版本/)
  }
})

test("pokemon ZIP keeps frames, shared icon palette and per-block project differences", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  setTestPokemonArtwork(base)
  base.fill(255, profile.freeStart, profile.freeEnd)
  const species = readSpecies(base)
  const data = { name: "art", species, items: [], moves: [], typeChart, world, maps: [] }
  const legacy = speciesDocument(9)
  const session = new ProjectSession({ ...data, document: validateDocument(legacy, base) })
  const original = session.pokemonArtwork(1)
  const colors = species[0]!.iconPalette
  const zip = exportPokemonArchive(original, original, colors)
  const files = unzipSync(zip)
  assert.equal(decode(files["front.png"]!).height, 128)
  assert.equal(decode(files["back.png"]!).height, 64)
  assert.equal(decode(files["icon.png"]!).height, 64)
  assert.deepEqual(decode(files["icon.png"]!).palette![1]!.slice(0, 3), [255, 255, 255])
  assert.deepEqual(importPokemonArchive(zip, original), original)
  assert.deepEqual(Array.from(artworkFrames(original, colors, true)[0]!.frames[0]!.slice(0, 4)), [0, 0, 255, 255])
  session.replacePokemonArtwork(1, importPokemonArchive(zip, original))
  assert.equal(session.undoStack.length, 0)
  const replacement = { ...original, frontSprite: "22".repeat(4096), partyIcon: "22".repeat(1024), shinyPalette: original.normalPalette }
  assert.throws(() => session.replacePokemonArtwork(1, { ...replacement, shinyPalette: "ffff".repeat(16) }))
  assert.equal(session.changes.size, 0)
  session.edit({ id: 1, field: "pokemonArtwork", value: replacement })
  assert.equal(session.changes.size, 3)
  assert.deepEqual(Array.from(session.pokemonIcon(1)!.slice(0, 4)), [0, 255, 0, 255])
  session.undo()
  assert.equal(session.dirty, false)
  session.redo()
  const document = validateDocument(JSON.parse(JSON.stringify(session.serialize())), base)
  assert.equal(document.version, formatVersion)
  assert.throws(() => validateDocument({ ...document, format: "rb-studio", version: 9 }, base))
  assert.throws(() => validateDocument({ ...document, speciesChanges: [{ id: 1, field: "frontSprite", value: original.backSprite }] }, base))
  const reopened = new ProjectSession({ ...data, document })
  assert.deepEqual(reopened.pokemonArtwork(1), replacement)
  const output = buildRom(document, base)
  const updated = readSpecies(output)
  assert.deepEqual(selectArtwork(updated[0]!.details), replacement)
  assert.deepEqual(updated[1], species[1])
  assert.deepEqual(updated[0]!.iconPalette, colors)
  assert.equal(new DataView(output.buffer).getUint32(profile.backSprites + 8, true), base.readUInt32LE(profile.backSprites + 8))
  assert.equal(base[profile.freeStart], 255)
  reopened.replacePokemonArtwork(1, original)
  assert.equal(reopened.changes.size, 0)
  reopened.undo()
  assert.equal(reopened.dirty, false)
  base[profile.freeStart] = 0
  assert.throws(() => buildRom(document, base), /预留空间/)
})

test("pokemon ZIP expands single frames and rejects missing, oversized or incompatible resources", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  setTestPokemonArtwork(base)
  const { details, iconPalette } = readSpecies(base)[0]!
  const artwork = selectArtwork(details)
  const files = unzipSync(exportPokemonArchive(artwork, details, iconPalette))
  const icon = encode({ width: 32, height: 32, depth: 8, channels: 1, data: new Uint8Array(1024).fill(1), palette: [[0, 0, 0], [255, 255, 255]] })
  const expanded = importPokemonArchive(zipSync({ ...files, "front.png": files["back.png"]!, "icon.png": icon,
    "normal.pal": strToU8("JASC-PAL\n0100\n2\n0 0 0\n255 0 0\n") }), artwork)
  assert.equal(expanded.partyIcon, "11".repeat(1024))
  assert.equal(expanded.frontSprite, artwork.backSprite.repeat(2))
  assert.equal(expanded.normalPalette, "00001f00".padEnd(64, "0"))
  assert.throws(() => importPokemonArchive(zipSync({ ...files, "shiny.pal": strToU8("bad") }), artwork), /JASC/)
  assert.throws(() => importPokemonArchive(zipSync({ ...files, "icon.png": files["front.png"]! }), artwork), /32×32/)
  assert.throws(() => importPokemonArchive(zipSync({ ...files, "back.png": new Uint8Array(65537) }), artwork), /64 KiB/)
  delete files["normal.pal"]
  assert.throws(() => importPokemonArchive(zipSync(files), artwork), /normal.pal/)
})

test("placeholder learnsets fill atomically and invalid species changes cannot export", () => {
  const base = Buffer.alloc(profile.size)
  setTestPokemon(base)
  base.set([0, 0, 1, 0, 255, 255, 0, 0], 0x900)
  const species = readSpecies(base)
  const document = createDocument()
  const session = new ProjectSession({ name: "pokemon", species, items: [], moves: [], typeChart, world, maps: [], document })
  const entry = { id: 1, field: "levelMoves" as const, value: [33, 1, 56, 7] }
  const entries = [entry, { ...entry, id: 2 }]
  assert.deepEqual(session.speciesValue(1, "levelMoves"), [])
  assert.throws(() => session.fillLevelMoves([...entries, { ...entry, id: 3, value: [999, 1] }]))
  assert.equal(session.dirty, false)
  session.fillLevelMoves(entries)
  assert.equal(session.serialize().speciesChanges.length, 2)
  session.undo()
  assert.equal(session.dirty, false)
  session.redo()
  assert.throws(() => buildRom(session.serialize(), base), /预留空间/)
  for (const [field, value] of [["speciesName", "妙蛙"], ["speciesName", "12345678901"], ["category", "12345678901234"],
    ["type2", 9], ["itemCommon", 758], ["height", -1], ["ability1", 268], ["ability2", 1.5], ["type1", "1"],
    ["levelMoves", [1]], ["levelMoves", [1, 101]], ["teachMoves", [2, 2]], ["teachMoves", [779]],
    ["evolutions", []], ["evolutions", Array(30).fill(9999)], ["unknown", 1]]) {
    assert.throws(() => validateDocument({ ...document, speciesChanges: [{ id: 1, field, value }] }, base))
  }
  assert.throws(() => validateDocument({ ...document, speciesChanges: [entry, entry] }, base), /重复/)
  assert.throws(() => validateDocument({ ...document, format: "rb-studio", version: 8 }, base))
  base.writeUInt32LE(0x08000001, 0x3ec740)
  assert.throws(() => readSpecies(base), /指针/)
  base.writeUInt32LE(0x09fffffc, 0x3ec740)
  assert.throws(() => readSpecies(base), /终止符/)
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
  assert.throws(() => buildRom({ ...input, format: "rb-studio", version: 1 }, base))
  assert.throws(() => buildRom({ ...input, baseSha256: "other" }, base))
  assert.throws(() => buildRom({ ...input, version: formatVersion + 1 }, base))
  assert.throws(() => buildRom(input, base.subarray(1)))
  assert.equal(base[profile.speciesStart], 0)
})

test("closing a project supports cancel, save, discard and protection against external changes", async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "rb-studio-close-"))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
  const filename = path.join(directory, "close.rbproj")
  const base = new Uint8Array(profile.size).fill(30)
  const responses = [2, 0, 0, 1]
  const run = createProjectFiles({
    showSaveDialog: async () => ({ filePath: filename }),
    showOpenDialog: async () => ({ filePaths: [filename] }),
    showMessageBoxSync: options => {
      assert.deepEqual(options.buttons, ["保存", "不保存", "取消"])
      assert.equal(options.cancelId, 2)
      return responses.shift() ?? assert.fail("Unexpected close prompt")
    },
  }, async () => ({ base, species: [], items: [], moves: [], world, typeChart, maps: [], wild: [] }))
  const input = createDocument([change])
  assert.equal((await run("create")).code, "OK")
  assert.equal((await run("close", input)).code, "CANCELED")
  assert.deepEqual(JSON.parse(await fs.readFile(filename, "utf8")), createDocument())
  assert.equal((await run("close", input)).code, "OK")
  assert.equal((await run("save", input)).code, "NO_PROJECT")
  assert.deepEqual(JSON.parse(await fs.readFile(filename, "utf8")), input)
  assert.equal((await run("open")).code, "OK")
  await fs.writeFile(filename, "external change")
  assert.equal((await run("close", createDocument())).code, "PROJECT_CHANGED")
  assert.equal((await run("close", createDocument())).code, "OK")
  assert.equal(await fs.readFile(filename, "utf8"), "external change")
  assert.equal((await run("export", input)).code, "NO_PROJECT")
  assert.equal(responses.length, 0)
})

test("preparing to leave preserves the active file until a switch succeeds", async context => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "rb-studio-leave-"))
  context.after(() => fs.rm(directory, { recursive: true, force: true }))
  const filename = path.join(directory, "current.rbproj")
  const invalid = path.join(directory, "invalid.rbproj")
  await fs.writeFile(invalid, "broken")
  const choices = [2, 1, 0, 0]
  const run = createProjectFiles({
    showSaveDialog: async () => ({ filePath: filename }),
    showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
    showMessageBoxSync: options => {
      assert.deepEqual(options.buttons, ["保存", "不保存", "取消"])
      assert.equal(options.defaultId, 0)
      assert.equal(options.cancelId, 2)
      assert.ok(options.message.includes("current.rbproj"))
      return choices.shift() ?? assert.fail("Unexpected leave prompt")
    },
  }, async () => ({ base: new Uint8Array(profile.size).fill(30), species: [], items: [], moves: [], world, typeChart, maps: [], wild: [] }))
  const input = createDocument([change])
  assert.equal((await run("create")).code, "OK")
  const request = { document: input }
  assert.equal((await run("prepare-leave", { ...request, tabs: { count: 0, label: "" } })).code, "INVALID_REQUEST")
  assert.equal((await run("prepare-leave", request)).code, "CANCELED")
  assert.deepEqual(await run("prepare-leave", request), { code: "OK", data: { name: "current.rbproj", saved: false } })
  assert.equal((await run("open-file", invalid)).code, "INVALID_PROJECT")
  assert.deepEqual(JSON.parse(await fs.readFile(filename, "utf8")), createDocument())
  assert.deepEqual(await run("prepare-leave", request), { code: "OK", data: { name: "current.rbproj", saved: true } })
  assert.equal((await run("open")).code, "CANCELED")
  assert.deepEqual(JSON.parse(await fs.readFile(filename, "utf8")), input)
  assert.equal((await run("save", createDocument())).code, "OK")
  await fs.writeFile(filename, "external change")
  assert.equal((await run("prepare-leave", request)).code, "PROJECT_CHANGED")
  assert.equal(await fs.readFile(filename, "utf8"), "external change")
  assert.equal(choices.length, 0)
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
    showMessageBoxSync: () => assert.fail("Unexpected prompt on clean close"),
  }, async () => ({ base, species: [], items: [], moves: [], world, typeChart, maps: [], wild: [] }))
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
  const firstExport = await fs.readFile(target)
  assert.equal(firstExport[0x003b7d04], 100)
  assert.equal(firstExport[0x003c2a68 - 36 + 3], 1)
  assert.equal((await run("export", createDocument())).code, "OK")
  assert.equal((await run("close", null)).code, "OK")
  assert.equal((await run("close", null)).code, "NO_PROJECT")
  const bytes = await fs.readFile(target)
  assert.ok(bytes.equals(base))
  assert.equal(base[0x003b7d04], 30)
})

test("measureRomSpace tracks exact free-space bytes by category and detects overflow", () => {
  const base = new Uint8Array(profile.size).fill(255)
  base[0x003b7d04] = 30
  setTestDescriptions(base)
  setTestWorld(base)
  const statOnly = createDocument([{ id: 1, field: "hp", value: 120 }])
  const zeroReport = measureRomSpace(statOnly, base)
  assert.equal(zeroReport.total, romFreeSpaceTotal)
  assert.equal(zeroReport.used, 0)
  assert.equal(zeroReport.remaining, romFreeSpaceTotal)
  assert.equal(zeroReport.overflow, false)
  assert.deepEqual(zeroReport.categories, [])

  const mixed = createDocument([], [{ id: 0, field: "description", value: "Custom item note" }])
  mixed.worldChanges = [{ id: 1, field: "stock", value: [1, 2, 3, 4] }]
  const report = measureRomSpace(mixed, base)
  assert.equal(report.overflow, false)
  assert.ok(report.used > 0)
  assert.equal(report.remaining, romFreeSpaceTotal - report.used)
  assert.deepEqual(report.categories.map(item => item.key), ["item", "shop"])
  assert.equal(report.categories.reduce((sum, item) => sum + item.bytes, 0), report.used)

  const tightBase = new Uint8Array(base)
  tightBase.fill(0, profile.freeStart + 8, profile.freeEnd)
  const overflowReport = measureRomSpace(mixed, tightBase)
  assert.equal(overflowReport.overflow, true)
  assert.equal(overflowReport.remaining, 0)
  assert.equal(overflowReport.overflowCategory, "item")
})

test("recent projects persist, deduplicate, reject unknown paths and open dropped or pending files", async t => {
  const base = new Uint8Array(profile.size).fill(255)
  base[0x003b7d04] = 30
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "rb-studio-recent-"))
  t.after(async () => {
    await fs.rm(directory, { recursive: true, force: true })
  })
  const storeFile = path.join(directory, "recent.json")
  const first = path.join(directory, "alpha.rbproj")
  const second = path.join(directory, "beta.rbproj")
  const outside = path.join(directory, "outside.rbproj")
  await fs.writeFile(outside, JSON.stringify(createDocument([{ id: 1, field: "hp", value: 99 }])) + "\n", "utf8")

  let pending: string | null = outside
  const queue = [first, second]
  const recentStore = createRecentProjects(storeFile)
  const run = createProjectFiles({
    showSaveDialog: async () => ({ canceled: false, filePath: queue.shift() }),
    showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
    showMessageBoxSync: () => 1,
  }, async () => ({ base, species: [], items: [], moves: [], world, typeChart, maps: [], wild: [] }), {
    recent: recentStore,
    takePendingPath: () => {
      const value = pending
      pending = null
      return value
    },
  })

  const openedPending = await run("open-pending")
  assert.equal(openedPending.code, "OK")
  assert.equal((await run("open-pending")).code, "CANCELED")
  const spaceRes = await run("space", createDocument([{ id: 1, field: "hp", value: 99 }]))
  assert.equal(spaceRes.code, "OK")
  assert.ok("total" in spaceRes.data && spaceRes.data.used === 0)

  assert.equal((await run("create")).code, "OK")
  assert.equal((await run("save-as", createDocument())).code, "OK")
  const listed = await run("recent")
  assert.equal(listed.code, "OK")
  assert.ok(Array.isArray(listed.data))
  assert.deepEqual(listed.data.map(item => item.name), ["beta.rbproj", "alpha.rbproj", "outside.rbproj"])

  const reloadedStore = createRecentProjects(storeFile)
  assert.deepEqual((await reloadedStore.list()).map(item => item.name), ["beta.rbproj", "alpha.rbproj", "outside.rbproj"])

  assert.equal((await run("open-recent", path.join(directory, "not-listed.rbproj"))).code, "INVALID_REQUEST")
  await fs.unlink(first)
  assert.equal((await run("open-recent", first)).code, "NOT_FOUND")
  assert.deepEqual((await recentStore.list()).map(item => item.name), ["beta.rbproj", "outside.rbproj"])

  const dropped = await run("open-file", outside)
  assert.equal(dropped.code, "OK")
  assert.equal((await run("open-file", path.join(directory, "bad.txt"))).code, "INVALID_EXTENSION")
  assert.equal((await run("remove-recent", second)).code, "OK")
  assert.deepEqual((await recentStore.list()).map(item => item.name), ["outside.rbproj"])
  assert.equal((await run("clear-recent")).code, "OK")
  assert.deepEqual(await recentStore.list(), [])
})

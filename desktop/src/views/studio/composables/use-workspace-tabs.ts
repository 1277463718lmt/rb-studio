import { computed, ref, watch, type Ref } from "vue"
import { isDexField, isSpeciesChange } from "@/core/pokemon/details"
import { changeModule, type ProjectChange } from "@/core/project/document"
import type { ProjectSession } from "@/core/project/session"
import { isWorldModule, sameValue, worldResources } from "@/core/world/records"
import type { EditorModule, EditorResource } from "@/types"
import type { WildLocation } from "@/types/wild-location"
import { isWildChange } from "@/core/wild/encounters"
import { isMapChange } from "@/core/map/changes"
import { itemLabel } from "@/utils/item-name"
import { mapCode, mapName, regionName } from "@/utils/map-name"
import { moveLabel } from "@/utils/move-name"
import { pokemonLabel } from "@/utils/pokemon-name"
import { resourceCode } from "@/utils/resource-code"

interface OpenTab {
  id: string
  module: EditorModule
  selectedId: number
  preview: boolean
  location?: WildLocation
}

function resourceKey(moduleId: string, id: number, project: ProjectSession): string {
  if (moduleId === "wild") return `wild:${project.maps.byId.get(id & 65535)!.region.id}`
  if (moduleId === "type-chart") return moduleId
  if (moduleId === "fixed" || moduleId === "trade") return `${moduleId}:${worldResources[moduleId][id - 1]!.group}`
  return `${moduleId}:${id}`
}

function resourceLabel(project: ProjectSession, tab: OpenTab): string {
  const { module, selectedId } = tab
  if (module.id === "trainer") return `${project.trainer(selectedId).name} · ${resourceCode(selectedId)}`
  if (module.id === "wild") return `${regionName(project.maps.byId.get(selectedId)!.region)} · 遭遇`
  if (module.id === "map") {
    const entry = project.maps.byId.get(selectedId)!
    return `${mapName(entry)} · ${mapCode(entry)}`
  }
  if (module.id === "type-chart") return "属性克制表"
  if (module.id === "fixed" || module.id === "trade") return worldResources[module.id][selectedId - 1]!.group
  if (isWorldModule(module.id)) return worldResources[module.id][selectedId - 1]!.name
  if (module.id === "pokemon") return pokemonLabel(project, selectedId)
  if (module.id === "item") return itemLabel(project, selectedId) || `道具 ${resourceCode(selectedId)}`
  if (module.id === "move") return moveLabel(project, selectedId) || `技能 ${resourceCode(selectedId)}`
  return module.short
}

/** 标签只保存资源定位和浏览顺序，工程数据及撤销历史始终属于当前会话。 */
export function useWorkspaceTabs(session: Ref<ProjectSession | null>, modules: [EditorModule, ...EditorModule[]]) {
  const opened = ref<OpenTab[]>([])
  const recent = ref<string[]>([])
  const activeId = ref("")
  const activeModuleId = ref(modules[0].id)
  const activeModule = computed(() => modules.find(module => module.id === activeModuleId.value) ?? modules[0])
  const active = computed(() => opened.value.find(tab => tab.id === activeId.value))
  const selectedId = computed(() => active.value?.selectedId ?? -1)
  const location = computed(() => active.value?.location)
  const generation = ref(0)
  const unsaved = computed(() => {
    const project = session.value
    const keys = new Map<string, Set<string>>()
    if (!project) return keys
    function mark(key: string, change: ProjectChange) {
      function add(resource: string) {
        const fields = keys.get(resource) ?? new Set<string>()
        fields.add(key)
        keys.set(resource, fields)
      }
      if (isMapChange(change)) for (const id of project!.mapTargets(change)) add(`map:${id}`)
      if (isSpeciesChange(change) && isDexField(change.field)) add(`dex:${change.id}`)
      else add(resourceKey(changeModule(change), change.id, project!))
      if (isWildChange(change)) add(`map:${change.id & 65535}`)
    }
    for (const [key, change] of project.changes) {
      if (!sameValue(project.saved.get(key)?.value, change.value)) mark(key, change)
    }
    for (const [key, change] of project.saved) {
      if (!project.changes.has(key)) mark(key, change)
    }
    return keys
  })

  function resourceKeys(tab: OpenTab): string[] {
    return tab.module.id === "pokemon" ? [tab.id, `dex:${session.value?.nationalId(tab.selectedId)}`] : [tab.id]
  }

  function isDirty(tab: OpenTab): boolean {
    return resourceKeys(tab).some(key => unsaved.value.has(key))
  }

  function unsavedFields(ids: readonly string[]): Set<string> {
    const fields = new Set<string>()
    for (const tab of opened.value) {
      if (!ids.includes(tab.id)) continue
      for (const resource of resourceKeys(tab)) {
        for (const key of unsaved.value.get(resource) ?? []) fields.add(key)
      }
    }
    return fields
  }

  const tabs = computed<EditorResource[]>(() => {
    const project = session.value
    return project ? opened.value.map(tab => ({
      id: tab.id, label: resourceLabel(project, tab), icon: tab.module.icon, preview: tab.preview, dirty: isDirty(tab),
    })) : []
  })

  watch(session, () => {
    generation.value++
    opened.value = []
    recent.value = []
    activeId.value = ""
  }, { flush: "sync" })

  function keep(id: string): void {
    const tab = opened.value.find(entry => entry.id === id)
    if (tab) tab.preview = false
  }

  watch(unsaved, () => {
    const preview = opened.value.find(tab => tab.preview)
    if (preview && isDirty(preview)) preview.preview = false
  })

  function activate(id: string): void {
    const tab = opened.value.find(entry => entry.id === id)
    if (!tab) return
    activeId.value = id
    activeModuleId.value = tab.module.id
    recent.value = [id, ...recent.value.filter(key => key !== id)]
  }

  function close(ids: string | string[]): void {
    const closed = new Set(typeof ids === "string" ? [ids] : ids)
    opened.value = opened.value.filter(entry => !closed.has(entry.id))
    recent.value = recent.value.filter(key => !closed.has(key))
    if (!closed.has(activeId.value)) return
    activeId.value = ""
    if (recent.value[0]) activate(recent.value[0])
  }

  function open(moduleId: string, selected: number, permanent = false): void {
    const module = modules.find(entry => entry.id === moduleId)
    if (!module) return
    activeModuleId.value = moduleId
    if (!session.value || (moduleId === "trainer" && !session.value.trainers.length) || (!isWorldModule(moduleId) && !["map", "wild", "trainer", "pokemon", "item", "move", "type-chart"].includes(moduleId))) {
      activeId.value = ""
      return
    }
    const id = resourceKey(moduleId, selected, session.value)
    const existing = opened.value.find(entry => entry.id === id)
    if (existing) {
      if (existing.selectedId !== selected) existing.location = undefined
      existing.selectedId = selected
      if (permanent || isDirty(existing)) existing.preview = false
    } else {
      const tab = { id, module, selectedId: selected, preview: !permanent }
      if (isDirty(tab)) tab.preview = false
      const index = opened.value.findIndex(entry => entry.preview)
      if (tab.preview && index >= 0) {
        const replaced = opened.value[index]!
        recent.value = recent.value.filter(key => key !== replaced.id)
        opened.value[index] = tab
      } else opened.value.push(tab)
    }
    activate(id)
  }

  function select(id: number, permanent = false): void {
    open(activeModuleId.value, id, permanent)
  }

  function locate(target: WildLocation): void {
    if (target.module === "trainer") {
      if (!session.value?.trainers[target.id - 1]) return
      keep(activeId.value)
      open("trainer", target.id, true)
      return
    }
    if (target.module === "pokemon" || target.module === "item" || target.module === "move") {
      const list = target.module === "pokemon" ? session.value?.species : target.module === "item" ? session.value?.items : session.value?.moves
      if (!list?.some(entry => entry.id === target.id)) return
      keep(activeId.value)
      open(target.module, target.id, true)
      return
    }
    if (!session.value?.maps.byId.has(target.id & 65535)) return
    keep(activeId.value)
    open(target.module, target.id & 65535, true)
    if (active.value) active.value.location = { ...target }
  }

  watch(() => opened.value.filter(tab => tab.module.id === "wild").map(tab => session.value?.maps.byId.get(tab.selectedId)?.region.id), () => {
    for (const tab of [...opened.value]) {
      if (tab.module.id !== "wild" || !session.value) continue
      const key = resourceKey("wild", tab.selectedId, session.value)
      if (key === tab.id) continue
      if (opened.value.some(other => other.id === key)) close(tab.id)
      else {
        recent.value = recent.value.map(id => id === tab.id ? key : id)
        if (activeId.value === tab.id) activeId.value = key
        tab.id = key
      }
    }
  })

  function firstResource(moduleId: string): number {
    if (moduleId === "trainer") return session.value?.trainerDistribution[0]?.entries[0]?.id ?? 1
    if (moduleId === "wild") return Array.from(session.value?.maps.byId.keys() ?? []).find(id => session.value!.wildTables(id).length) ?? 0
    return moduleId === "map" || moduleId === "item" ? 0 : 1
  }

  function switchModule(moduleId: string, change?: ProjectChange): void {
    if (change && isWildChange(change)) {
      if (activeModuleId.value === "map" && selectedId.value === (change.id & 65535)) return
      locate({ module: "wild", id: change.id, field: change.field })
      return
    }
    const previousId = recent.value.find(id => id === moduleId || id.startsWith(`${moduleId}:`))
    const previous = opened.value.find(tab => tab.id === previousId)
    const target = change && session.value?.changeTarget(change, previous?.selectedId)
    open(moduleId, target ?? previous?.selectedId ?? firstResource(moduleId), Boolean(change))
  }

  function switchRecent(): void {
    const next = recent.value.find(id => id !== activeId.value)
    if (next) activate(next)
  }

  return { tabs, activeId, activeModule, activeModuleId, selectedId, generation, location, locate, select, switchModule, switchRecent, activate, keep, close, unsavedFields }
}

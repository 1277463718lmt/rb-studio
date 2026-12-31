import { computed, type Ref } from "vue"
import { isMapChange } from "@/core/map/changes"
import { isDexField, isSpeciesChange } from "@/core/pokemon/details"
import { changeModule, type ProjectChange } from "@/core/project/document"
import type { ProjectSession } from "@/core/project/session"
import { isWildChange } from "@/core/wild/encounters"
import { worldResources } from "@/core/world/records"

export function useEditorChanges(session: Ref<ProjectSession | null>, changes: Ref<ProjectChange[]>, moduleId: Ref<string>, selectedId: Ref<number>) {
  const moduleChanges = computed(() => changes.value.filter(change => changeModule(change) === moduleId.value))
  const changesByResource = computed(() => {
    const project = session.value
    const resources = new Map<number, ProjectChange[]>()
    if (!project) return resources
    const dex = new Map<number, ProjectChange[]>()
    function append(index: Map<number, ProjectChange[]>, id: number, change: ProjectChange): void {
      const records = index.get(id)
      if (records) records.push(change)
      else index.set(id, [change])
    }
    const records = moduleId.value === "map" ? changes.value.filter(change => isMapChange(change) || isWildChange(change)) : moduleChanges.value
    for (const change of records) {
      if (isMapChange(change)) {
        for (const id of project.mapTargets(change)) append(resources, id, change)
      } else if (isSpeciesChange(change) && isDexField(change.field)) {
        append(dex, change.id, change)
      } else {
        append(resources, isWildChange(change) ? change.id & 65535 : change.id, change)
      }
    }
    if (dex.size) {
      for (const { id } of project.species) {
        const linked = dex.get(project.nationalId(id))
        if (linked) for (const change of linked) append(resources, id, change)
      }
    }
    return resources
  })

  const resourceChanges = computed(() => {
    const module = moduleId.value
    const id = selectedId.value
    if (id < 0) return []
    if (module === "type-chart") return moduleChanges.value
    if (module === "fixed" || module === "trade") {
      const rows = worldResources[module]
      const group = rows[id - 1]?.group
      return moduleChanges.value.filter(change => rows[change.id - 1]?.group === group)
    }
    return changesByResource.value.get(id) ?? []
  })
  return { moduleChanges, resourceChanges, changesByResource }
}

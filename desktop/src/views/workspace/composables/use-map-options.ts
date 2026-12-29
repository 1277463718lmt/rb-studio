import { computed } from "vue"
import { normalizeSearch } from "@/composables/use-resource-filters"
import type { ProjectSession } from "@/core/project/session"
import { mapCode, mapName } from "@/utils/map-name"
import { resourceCode } from "@/utils/resource-code"

export function useMapOptions(props: { session: ProjectSession }) {
  const maps = computed(() => Array.from(props.session.maps.byId.values()))
  const options = computed(() => maps.value.map(map => ({
    id: map.id, code: mapCode(map), label: mapName(map), name: map.region.name,
    keywords: normalizeSearch([mapCode(map), mapName(map), map.region.name].join(" ")),
  })))
  const trainers = computed(() => props.session.trainers.map((_, index) => {
    const id = index + 1
    const name = props.session.trainer(id).name
    return { id, name, label: name, keywords: normalizeSearch(resourceCode(id) + " " + name) }
  }))
  return { maps, options, trainers }
}

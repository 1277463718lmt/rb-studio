<template>
  <section class="map-details" aria-label="地图资料">
    <nav class="map-subnav" aria-label="地图视图">
      <button type="button" :aria-pressed="page === 'map'" @click="page = 'map'">地图画面</button>
      <button type="button" :aria-pressed="page === 'wild'" @click="page = 'wild'">野生遭遇 · {{ session.wildTables(entry.id).length }}</button>
      <button type="button" :aria-pressed="page === 'events'" @click="page = 'events'">地图事件</button>
      <button type="button" :aria-pressed="page === 'connections'" @click="page = 'connections'">地图连接</button>
      <button type="button" :aria-pressed="page === 'region'" @click="page = 'region'">区域资料</button>
      <span>{{ entry.width }} × {{ entry.height }}</span>
      <EditorTools :name="mapName(entry)" :code="mapCode(entry)" />
    </nav>
    <MapPreview
      v-show="page === 'map'" :entry="entry" :session="session" :busy="busy"
      :visible="page === 'map'" @show-inspector="$emit('showInspector')"
      @encounter="openTerrain" @edit="$emit('edit', $event)"
    />
    <MapEvents
      v-if="page === 'events'" :entry="entry" :session="session" :busy="busy" :location="location"
      @show-inspector="$emit('showInspector')" @edit="$emit('edit', $event)" @locate="$emit('locate', $event)"
    />
    <MapConnections
      v-if="page === 'connections'" :entry="entry" :session="session" :busy="busy"
      @edit="$emit('edit', $event)" @locate="$emit('locate', $event)"
    />
    <WildEditor
      v-if="page === 'wild'" embedded :session="session" :selected-id="entry.id"
      :busy="busy" :location="target"
      @edit="$emit('edit', $event)" @locate="$emit('locate', $event)"
    />
    <div v-if="page === 'region'" class="map-information">
      <section class="region-data">
        <header>
          <h2>{{ mapName(entry) }}</h2>
          <span>{{ entry.region.name || '区域原名为空' }}</span>
        </header>
        <dl>
          <div><dt>地图编号</dt><dd>{{ mapCode(entry) }}</dd></div>
          <div><dt>地图尺寸</dt><dd>{{ entry.width }} × {{ entry.height }}</dd></div>
          <div><dt>布局编号</dt><dd>#{{ entry.layoutId }}</dd></div>
          <div><dt>所属区域</dt><dd>{{ regionName(entry.region) }}</dd></div>
          <div><dt>区域编号</dt><dd>#{{ entry.region.id }}</dd></div>
          <div><dt>区域坐标</dt><dd>{{ entry.region.x }}, {{ entry.region.y }}</dd></div>
        </dl>
        <h3>地图设置</h3>
        <fieldset class="trainer-fields map-metadata" :disabled="busy">
          <label>天气
            <span class="region-weather">
              <AppIcon :name="weatherIcon(entry.weather)" />
              <select :value="entry.weather" @change="update('weather', $event)">
                <option v-for="weather in weatherOptions" :key="weather.id" :value="weather.id">
                  <AppIcon :name="weatherIcon(weather.id)" />#{{ weather.id }} · {{ weather.name }}
                </option>
              </select>
            </span>
          </label>
          <label>所属区域
            <PokemonChoice title="选择所属区域" :options="regionOptions" :value="entry.region.id" :busy="busy" @choose="changeRegion" />
          </label>
        </fieldset>
        <h3>共享区域设置</h3>
        <fieldset class="trainer-fields map-metadata" :disabled="busy">
          <label>区域英文名<input :value="entry.region.name" @change="rename" /></label>
        </fieldset>
        <p>区域原名由同一区域内的 {{ siblings.length }} 张地图共享。地图编号不随区域修改。</p>
      </section>
      <section class="region-browser">
        <h3>区域内地图 <span>{{ siblings.length }}</span></h3>
        <input v-model.trim="regionSearch" type="search" aria-label="搜索区域内地图" placeholder="搜索地图名称或编号" />
        <div class="map-columns"><span>编号</span><span>地图名称</span><span>尺寸</span><span>布局</span></div>
        <button
          v-for="item in filteredMaps"
          :key="item.id"
          type="button"
          class="map-columns"
          :aria-current="entry.id === item.id"
          @click="$emit('select', item.id)"
        >
          <span>{{ mapCode(item) }}</span><span>{{ mapName(item) }}</span>
          <span>{{ item.width }} × {{ item.height }}</span><span>#{{ item.layoutId }}</span>
        </button>
        <p v-if="!filteredMaps.length">无匹配地图</p>
      </section>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { weatherNames } from "@/core/map/changes"
import type { WildLocation } from "@/types/wild-location"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import type { MapEntry } from "@/core/map/map-repository"
import { mapCode, mapName, regionName } from "@/utils/map-name"
import { normalizeSearch } from "@/composables/use-resource-filters"
import EditorTools from "./editor-tools.vue"
import PokemonChoice from "./pokemon-choice.vue"
import MapPreview from "./map-preview.vue"
import MapEvents from "./map-events.vue"
import MapConnections from "./map-connections.vue"
import WildEditor from "./wild-editor.vue"

const props = defineProps<{ entry: MapEntry; siblings: readonly MapEntry[]; session: ProjectSession; busy: boolean; location?: WildLocation }>()
const emit = defineEmits<{ select: [id: number]; edit: [change: ProjectEdit]; locate: [target: WildLocation]; showInspector: [] }>()
const weatherOptions = weatherNames.map((name, id) => ({ name, id })).filter(row => row.name)
const regions = computed(() => Array.from(props.session.maps.regions.values()).sort((left, right) => left.id - right.id))
const regionSearch = ref("")
function weatherIcon(id: number) {
  if ([3, 5, 13].includes(id)) return "weather-rain"
  return [2, 12].includes(id) ? "weather-sun" : "weather-cloud"
}
const filteredMaps = computed(() => props.siblings.filter(map => normalizeSearch(mapCode(map) + " " + mapName(map)).includes(normalizeSearch(regionSearch.value))))
const regionOptions = computed(() => regions.value.map(region => ({
  id: region.id, label: regionName(region), name: region.name, code: "#" + region.id,
  keywords: normalizeSearch(["#" + region.id, regionName(region), region.name].join(" ")),
})))
function changeRegion(value: number) {
  regionSearch.value = ""
  emit("edit", { id: props.entry.id, field: "region", value })
}
function update(field: "weather" | "region", event: Event) {
  emit("edit", { id: props.entry.id, field, value: Number((event.target as HTMLSelectElement).value) })
}
function rename(event: Event) {
  const input = event.target as HTMLInputElement
  const id = props.session.baseMaps.byRegion.get(props.entry.region.id)![0]!.id
  if (input.value !== props.entry.region.name && window.confirm(`修改区域 #${props.entry.region.id} 的英文名？影响 ${props.siblings.length} 张地图。`)) {
    emit("edit", { id, field: "regionName", value: input.value })
  }
  input.value = props.entry.region.name
}
const page = ref("map")
const target = ref<WildLocation>()
watch(() => props.location, location => {
  if (!location) return
  target.value = location
  page.value = location.mapPage ?? (location.event ? "events" : location.connections ? "connections" : location.field ? "wild" : "map")
}, { immediate: true })

function openTerrain(field: "land" | "water"): void {
  target.value = { module: "map", id: props.entry.id, field }
  page.value = "wild"
}
</script>

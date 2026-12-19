<template>
  <section class="map-details" aria-label="地图资料">
    <nav aria-label="地图视图">
      <button type="button" :aria-pressed="page === 'map'" @click="page = 'map'">地图画面</button>
      <button type="button" :aria-pressed="page === 'wild'" @click="page = 'wild'">野生遭遇 · {{ session.wildTables(entry.id).length }}</button>
      <button type="button" :aria-pressed="page === 'region'" @click="page = 'region'">区域资料</button>
      <span>{{ entry.width }} × {{ entry.height }}</span>
    </nav>
    <MapPreview v-show="page === 'map'" :entry="entry" @encounter="openTerrain" />
    <WildEditor
      v-if="page === 'wild'" embedded :session="session" :selected-id="entry.id"
      :busy="busy" :location="target"
      @edit="$emit('edit', $event)" @locate="$emit('locate', $event)"
    />
    <div v-if="page === 'region'" class="map-information">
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
      <h3>区域内地图 <span>{{ siblings.length }}</span></h3>
      <div class="map-columns"><span>编号</span><span>地图名称</span><span>尺寸</span><span>布局</span></div>
      <button
        v-for="item in siblings"
        :key="item.id"
        type="button"
        class="map-columns"
        :aria-current="entry.id === item.id"
        @click="$emit('select', item.id)"
      >
        <span>{{ mapCode(item) }}</span><span>{{ mapName(item) }}</span>
        <span>{{ item.width }} × {{ item.height }}</span><span>#{{ item.layoutId }}</span>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from "vue"
import type { WildLocation } from "@/types/wild-location"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import type { MapEntry } from "@/core/map/map-repository"
import { mapCode, mapName, regionName } from "@/utils/map-name"
import MapPreview from "./map-preview.vue"
import WildEditor from "./wild-editor.vue"

const props = defineProps<{ entry: MapEntry; siblings: readonly MapEntry[]; session: ProjectSession; busy: boolean; location?: WildLocation }>()
defineEmits<{ select: [id: number]; edit: [change: ProjectEdit]; locate: [target: WildLocation] }>()
const page = ref("map")
const target = ref<WildLocation>()
watch(() => props.location, location => {
  if (!location) return
  target.value = location
  page.value = location.field ? "wild" : "map"
}, { immediate: true })

function openTerrain(field: "land" | "water"): void {
  target.value = { module: "map", id: props.entry.id, field }
  page.value = "wild"
}
</script>

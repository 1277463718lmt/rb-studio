<template>
  <aside class="inspector">
    <div class="panel-heading">
      <div id="inspector-tabs"></div>
      <span>属性检查器</span>
      <button
        class="icon-button"
        type="button"
        title="关闭属性检查器"
        aria-label="关闭属性检查器"
        @click="$emit('close')"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <div id="inspector-tools"></div>
    <div class="inspector-body">
      <template v-if="session">
        <div class="studio-project-info">
          <strong>{{ session.name }}</strong>
          <span>原始 ROM · {{ profile.name }}</span>
        </div>
        <template v-if="currentMap">
          <div class="tree-heading">地图头</div>
          <dl class="map-properties">
            <dt>地图组号</dt><dd>#{{ currentMap.mapGroup }}</dd>
            <dt>组内编号</dt><dd>#{{ currentMap.mapNum }}</dd>
            <dt>类型编号</dt><dd>#{{ currentMap.mapType }}</dd>
            <dt>天气编号</dt><dd>#{{ currentMap.weather }}</dd>
            <dt>音乐编号</dt><dd>#{{ currentMap.music }}</dd>
            <dt>区域尺寸</dt><dd>{{ currentMap.region.width }} × {{ currentMap.region.height }}</dd>
          </dl>
          <div class="tree-heading">ROM 文件偏移</div>
          <dl class="map-properties">
            <dt>地图头</dt><dd>{{ hex(currentMap.headerOffset) }}</dd>
            <dt>布局</dt><dd>{{ hex(currentMap.layoutOffset) }}</dd>
            <dt>图块</dt><dd>{{ hex(currentMap.blocksOffset) }}</dd>
            <dt>事件</dt><dd>{{ hex(currentMap.eventsOffset) }}</dd>
          </dl>
          <template v-for="(asset, index) in [currentMap.primary, currentMap.secondary]" :key="asset.offset">
            <div class="tree-heading">{{ index ? '副图块集' : '主图块集' }}<small>{{ asset.compressed ? 'LZ77' : '未压缩' }}</small></div>
            <dl class="map-properties">
              <dt>图块数据</dt><dd>{{ hex(asset.tilesOffset) }}</dd>
              <dt>调色板</dt><dd>{{ hex(asset.palettesOffset) }}</dd>
              <dt>组合图块</dt><dd>{{ hex(asset.blocksOffset) }}</dd>
            </dl>
          </template>
        </template>
        <div v-else class="tree-heading">
          <span>{{ module.short }}修改</span><small>{{ changes.length }}</small>
        </div>
        <p v-if="!currentMap && !changes.length" class="inspector-empty">当前模块与原始 ROM 一致</p>
        <button
          v-for="{ change, target } in entries"
          :key="`${change.id}:${change.field}`"
          class="tree-item studio-change"
          :title="target === undefined ? '当前没有物种关联此图鉴，点击还原此项修改' : changeTitle(change)"
          type="button"
          @click="isWildChange(change) ? emit('locate', { module: 'wild', id: change.id, field: change.field }) : target === undefined ? restore(change) : emit('select', target)"
        >
          <span>{{ resourceName(change) }} · {{ labels[change.field] }}</span>
          <span v-if="target === undefined">还原</span>
          <span v-else-if="isWildChange(change)">{{ !change.value.length ? '已删除' : session.wild.has(wildKey(change)) ? '已修改' : '已新增' }}</span>
          <span v-else-if="change.field === 'trainer'">{{ change.value.party.length }} 只</span>
          <span v-else-if="change.field === 'mega'">{{ change.value ? '开启' : '关闭' }}</span>
          <span v-else-if="isGrowthField(change.field)" class="studio-growth-change">{{ changeTitle(change) }}</span>
          <span v-else-if="change.field === 'animation'">{{ changeTitle(change) }}</span>
          <span v-else-if="change.field === 'stock'">{{ change.value.length }} 件</span>
          <span v-else-if="Array.isArray(change.value)">已修改</span>
          <span v-else-if="change.field === 'roamingRate'">{{ roamingRates.get(change.value) }}</span>
          <span v-else-if="typeof change.value === 'string'">已修改</span>
          <span v-else>{{ session.original(change).value }} → {{ change.value }}</span>
        </button>
      </template>
      <p v-else class="inspector-empty">未选择对象</p>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed } from "vue"
import { profile } from "@/core/profiles/run-bun.js"
import { stats } from "@/core/pokemon/stats.js"
import { growthFields, isDexField, isGrowthField, isSpeciesChange, speciesLabels } from "@/core/pokemon/details"
import { isArtworkField } from "@/core/pokemon/artwork"
import { pokemonLabel } from "@/utils/pokemon-name"
import { moveLabel } from "@/utils/move-name"
import { resourceCode } from "@/utils/resource-code"
import { typeCells } from "@/core/pokemon/type-chart"
import { allItemFields } from "@/core/item/items.js"
import { moveFields, moveNameField } from "@/core/move/moves.js"
import { isWorldModule, roamingRates, worldLabels, worldResources } from "@/core/world/records"
import type { ProjectSession } from "@/core/project/session"
import type { ProjectChange } from "@/core/project/document"
import type { EditorModule } from "@/types"
import type { WildLocation } from "@/types/wild-location"
import { mapCode, mapName } from "@/utils/map-name"
import { isMapChange, mapLabels } from "@/core/map/changes"
import { isWildChange, wildKey, wildKinds, wildTypes } from "@/core/wild/encounters"

defineOptions({
  name: "StudioInspector",
})

const props = defineProps<{ session: ProjectSession | null; changes: ProjectChange[]; module: EditorModule; selectedId: number }>()
const currentMap = computed(() => props.module.id === "map" ? props.session?.maps.byId.get(props.selectedId) : undefined)
const hex = (offset: number) => `0x${offset.toString(16).toUpperCase().padStart(8, "0")}`

const emit = defineEmits<{ close: []; select: [id: number]; locate: [target: WildLocation]; edit: [change: ProjectChange] }>()
const entries = computed(() => props.changes.map(change => ({ change, target: props.session?.changeTarget(change, props.selectedId) })))
const labels: Record<string, string> = {
  ...Object.fromEntries([...stats, ...allItemFields, ...moveFields, moveNameField].map(field => [field.key, field.label])),
  ...worldLabels,
  ...Object.fromEntries(wildKinds.map(field => [field, wildTypes[field].label])),
  ...speciesLabels,
  ...mapLabels,
  trainer: "训练家",
  multiplier: "倍率",
  animation: "战斗动画",
}

function changeTitle(change: ProjectChange): string {
  if (change.field === "trainer" || change.field === "artwork" || isArtworkField(change.field) || Array.isArray(change.value)) return labels[change.field]!
  const original = props.session!.original(change).value
  if (change.field === "animation") {
    return `${moveLabel(props.session!, Number(original))} → ${moveLabel(props.session!, Number(change.value))}`
  }
  if (isGrowthField(change.field)) {
    const definition = growthFields[change.field]
    if ("choices" in definition) return `${definition.choices.get(Number(original))} → ${definition.choices.get(Number(change.value))}`
  }
  return `${original} → ${change.value}`
}

function restore(change: ProjectChange): void {
  if (props.session && window.confirm(`还原全国图鉴 ${resourceCode(change.id)} 的${labels[change.field]}？可按 Ctrl+Z 撤销。`)) {
    emit("edit", props.session.original(change))
  }
}

function resourceName(change: ProjectChange): string {
  const { id } = change
  if (change.field === "trainer") return `${resourceCode(id)} ${change.value.name}`
  if (isMapChange(change)) return change.field === "regionName" ? `区域 #${props.session!.baseMaps.byId.get(id)!.region.id}` : mapCode(props.session!.maps.byId.get(id)!)
  if (isWildChange(change)) {
    const entry = props.session!.maps.byId.get(id & 65535)!
    return `${mapCode(entry)} ${mapName(entry)}${id >> 16 ? ` · 状态 ${id >> 16}` : ""}`
  }
  if (isSpeciesChange(change) && isDexField(change.field)) return `全国图鉴 ${resourceCode(id)}`
  if (props.module.id === "type-chart") return typeCells[id - 1]!.label
  if (isWorldModule(props.module.id)) return worldResources[props.module.id][id - 1]!.name
  if (props.module.id === "move") return props.session!.moveName(id)
  return props.module.id === "item" ? props.session!.itemText(id, "name") : pokemonLabel(props.session!, id)
}
</script>

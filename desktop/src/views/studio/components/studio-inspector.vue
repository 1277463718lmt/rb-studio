<template>
  <aside class="inspector" :class="{ 'inspector-scoped': scoped }">
    <div class="panel-heading">
      <div id="inspector-tabs"></div>
      <span>{{ scoped ? '修改明细' : '属性检查器' }}</span>
      <button
        v-if="scoped" type="button" class="icon-button" title="返回属性检查器" aria-label="返回属性检查器"
        @click="scoped = false"
      >
        <AppIcon name="arrow-left" />
      </button>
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
    <div ref="body" class="inspector-body">
      <template v-if="session">
        <div class="studio-project-info">
          <div class="studio-project-head">
            <strong>{{ session.name }}</strong>
            <button
              type="button"
              class="studio-overview-button"
              title="查看全工程修改总览与 ROM 预留空间 (Ctrl+Shift+M)"
              @click="$emit('openOverview')"
            >
              总览
            </button>
          </div>
          <span>底版 ROM · {{ profile.name }}</span>
        </div>
        <template v-if="currentMap && !scoped">
          <div class="tree-heading">地图头</div>
          <dl class="map-properties">
            <dt>地图组号</dt><dd>#{{ currentMap.mapGroup }}</dd>
            <dt>组内编号</dt><dd>#{{ currentMap.mapNum }}</dd>
            <dt>类型编号</dt><dd>#{{ currentMap.mapType }}</dd>
            <dt>天气编号</dt><dd>#{{ currentMap.weather }}</dd>
            <dt>音乐编号</dt><dd>#{{ currentMap.music }}</dd>
            <dt>区域尺寸</dt><dd>{{ currentMap.region.width }} × {{ currentMap.region.height }}</dd>
          </dl>
          <details class="map-addresses">
            <summary class="tree-heading">ROM 文件偏移与图块集</summary>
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
          </details>
        </template>
        <div class="tree-heading">
          <span>{{ scoped ? '当前资源' : module.short + '模块' }}</span><small>{{ changes.length }} 处修改</small>
        </div>
        <p v-if="!changes.length" class="inspector-empty">暂无修改</p>
        <button
          v-for="{ change, target } in entries"
          :key="`${change.id}:${change.field}`"
          class="tree-item studio-change"
          :disabled="target === undefined && busy"
          :title="target === undefined ? '当前没有物种关联此图鉴，点击还原此项修改' : changeTitle(session, change)"
          type="button"
          @click="isWildChange(change) ? emit('locate', { module: 'wild', id: change.id, field: change.field }) : target === undefined ? restore(change) : emit('select', target)"
        >
          <span>{{ changeResourceName(session, change) }} · {{ changeLabels[change.field] }}</span>
          <span v-if="target === undefined" class="studio-restore">还原</span>
          <span v-else :class="{ 'studio-growth-change': isGrowthField(change.field) }">{{ changeSummaryText(session, change) }}</span>
        </button>
      </template>
      <p v-else class="inspector-empty">未选择对象</p>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { profile } from "@/core/profiles/run-bun.js"
import { isGrowthField } from "@/core/pokemon/details"
import { resourceCode } from "@/utils/resource-code"
import { changeLabels, changeResourceName, changeSummaryText, changeTitle } from "@/utils/change-format"
import type { ProjectSession } from "@/core/project/session"
import type { ProjectChange } from "@/core/project/document"
import type { EditorModule } from "@/types"
import type { WildLocation } from "@/types/wild-location"
import { isWildChange } from "@/core/wild/encounters"

defineOptions({
  name: "StudioInspector",
})

const props = defineProps<{ session: ProjectSession | null; changes: ProjectChange[]; module: EditorModule; selectedId: number; busy: boolean }>()
const scoped = defineModel<boolean>("scoped", { required: true })
const body = ref<HTMLElement>()
watch(scoped, () => body.value?.scrollTo(0, 0), { flush: "post" })
const currentMap = computed(() => props.module.id === "map" ? props.session?.maps.byId.get(props.selectedId) : undefined)
const hex = (offset: number) => `0x${offset.toString(16).toUpperCase().padStart(8, "0")}`

const emit = defineEmits<{ close: []; openOverview: []; select: [id: number]; locate: [target: WildLocation]; edit: [change: ProjectChange] }>()
const entries = computed(() => props.changes.map(change => ({ change, target: props.session?.changeTarget(change, props.selectedId) })))

function restore(change: ProjectChange): void {
  if (props.session && window.confirm(`还原全国图鉴 ${resourceCode(change.id)} 的${changeLabels[change.field]}？可按 Ctrl+Z 撤销。`)) {
    emit("edit", props.session.original(change))
  }
}
</script>

<template>
  <section class="connection-panel" aria-label="连接列表">
    <header class="connection-bar">
      <button :aria-pressed="!inbound" @click="inbound = false">当前连接 <small>{{ entry.connections.length }} / 6</small></button>
      <button :aria-pressed="inbound" @click="inbound = true">指向此地图 <small>{{ incoming.length }}</small></button>
      <div v-if="!inbound" class="connection-actions">
        <button
          v-if="modified" class="icon-button" title="还原连接" aria-label="还原连接"
          :disabled="busy" @click="reset"
        >
          <AppIcon name="undo" />
        </button>
        <button class="connection-add" aria-label="新增连接" :title="addReason || '新增连接'" :disabled="!!addReason" @click="beginAdd">
          <AppIcon name="add" /><span>新增连接</span>
        </button>
      </div>
    </header>
    <div :key="String(inbound)" class="connection-list">
      <div class="connection-columns connection-head" :class="{ inbound }">
        <span>方向</span><span>{{ inbound ? "来源地图" : "目标地图" }}</span><span>偏移</span>
        <span v-if="!inbound">连接状态</span><span>操作</span>
      </div>
      <p v-if="!rows.length" class="connection-empty">{{ inbound ? "没有地图指向此处。" : "暂无连接，点击「新增连接」开始设置。" }}</p>
      <div
        v-for="({ row, map, status }, index) in rows" :key="index" class="connection-columns connection-row"
        :class="{ inbound, highlighted: !inbound && index === highlighted }"
        @mouseenter="!inbound && emit('hover', index)" @mouseleave="emit('hover', null)"
        @focusin="!inbound && emit('focusRow', index)" @focusout="emit('focusRow', null)"
      >
        <MapConnectionDirection
          :model-value="row.direction" :inbound="inbound" :busy="busy"
          @update:model-value="update(index, { direction: $event })"
        />
        <button
          class="connection-map" :disabled="!inbound && busy" :aria-label="inbound ? '跳转至来源地图' : '选择连接目标地图'"
          :title="map ? mapCode(map) + ' ' + mapName(map) : '选择连接目标地图'" @click="inbound && map ? emit('jump', map.id) : pick(index)"
        >
          <template v-if="map"><small>{{ mapCode(map) }}</small><span>{{ mapName(map) }}</span></template>
          <span v-else>重新选择地图</span>
          <AppIcon v-if="!inbound" name="chevron-down" />
        </button>
        <span v-if="inbound" class="connection-offset">{{ row.displacement }}</span>
        <input
          v-else type="number" aria-label="连接偏移" min="-32768" max="32767"
          :value="row.displacement" :disabled="busy"
          @change="update(index, { displacement: ($event.target as HTMLInputElement).valueAsNumber })"
        />
        <span v-if="status" class="connection-status" :class="status.kind" :title="status.detail">
          <AppIcon :name="status.kind === 'paired' ? 'trade' : status.kind === 'single' ? 'arrow-right' : 'warning'" />
          {{ status.label }}
        </span>
        <div class="connection-actions">
          <button class="icon-button" title="跳转" aria-label="跳转" :disabled="!map" @click="map && emit('jump', map.id)">
            <AppIcon name="open-link" />
          </button>
          <template v-if="!inbound">
            <button class="icon-button" title="更多操作" aria-label="更多操作" v-bind="{ popovertarget: menuId + index, disabled: busy }">
              <AppIcon name="more" />
            </button>
            <div v-bind="{ id: menuId + index, popover: 'auto' }" class="connection-menu" @click="closeMenu">
              <button v-if="map" :disabled="busy" @click="emit('jump', map.id)">跳转目标地图</button>
              <button v-if="map && map.id !== entry.id" :disabled="busy || status?.kind === 'paired'" @click="pair(index, false)">
                {{ status?.label === '偏移异常' ? '修正反向偏移' : '创建反向连接' }}
              </button>
              <button v-if="map && map.id !== entry.id && status?.kind === 'paired'" :disabled="busy" @click="pair(index, true)">同时删除双向连接</button>
              <button v-bind="{ popovertarget: menuId + index, popovertargetaction: 'hide', disabled: busy }" @click="remove(index)">
                <AppIcon name="trash" />删除连接
              </button>
            </div>
          </template>
        </div>
      </div>
    </div>
    <ElDialog v-model="adding" title="新增地图连接" width="min(390px, 90vw)">
      <form class="map-add-link" @submit.prevent="add">
        <label>方向<MapConnectionDirection v-model="draft.direction" :busy="busy" /></label>
        <button type="button" class="editor-action" @click="pick(-1)">{{ draftTarget ? mapCode(draftTarget) + ' ' + mapName(draftTarget) : '选择目标地图' }}</button>
        <label>偏移<input v-model.number="draft.displacement" type="number" min="-32768" max="32767" required /></label>
        <label><input v-model="both" type="checkbox" />同时创建反向连接</label>
        <small v-if="both">确认后同时修改两张地图，可一次撤销。</small>
        <p v-if="reason" role="alert">{{ reason }}</p>
        <div class="studio-line">
          <button class="editor-action" type="button" @click="adding = false">取消</button>
          <button class="editor-action primary" :disabled="busy || !!reason" type="submit">确认新增</button>
        </div>
      </form>
    </ElDialog>
    <ResourcePicker
      v-if="pickerOpen" v-model="pickerOpen" title="选择连接目标地图" :options="options" :busy="busy"
      :value="adding ? draft.target : entry.connections[pickerIndex]?.target" @choose="chooseTarget"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch } from "vue"
import { useMapOptions } from "../composables/use-map-options"
import type { MapChange } from "@/core/map/changes"
import { connectionStatus, opposite, type Connection } from "@/core/map/connections"
import type { MapEntry } from "@/core/map/map-repository"
import type { ProjectSession, ConnectionBatch } from "@/core/project/session"
import { mapCode, mapName } from "@/utils/map-name"
import MapConnectionDirection from "./map-connection-direction.vue"
import ResourcePicker from "./resource-picker.vue"

const props = defineProps<{ session: ProjectSession; entry: MapEntry; busy: boolean; highlighted: number | null }>()
const emit = defineEmits<{
  edit: [change: MapChange | ConnectionBatch]
  jump: [id: number]
  hover: [index: number | null]
  focusRow: [index: number | null]
}>()
const inbound = ref(false)
const menuId = useId() + "-connection-"
const pickerOpen = ref(false)
const pickerIndex = ref(0)
const { maps, options } = useMapOptions(props)
const incoming = computed(() => maps.value.flatMap(map => map.connections
  .filter(row => row.target === props.entry.id)
  .map(row => ({ row, map, status: null }))))
const rows = computed(() => inbound.value ? incoming.value : props.entry.connections.map(row => {
  const map = props.session.maps.byId.get(row.target)
  return { row, map, status: connectionStatus(props.entry, map, row) }
}))
const modified = computed(() => props.session.changes.has("map:" + props.entry.id + ":connections"))
const addReason = computed(() => props.busy ? "工程处理中" : props.entry.connections.length >= 6 ? "每张地图最多 6 条连接" : "")
watch([inbound, () => props.entry.id], () => {
  emit("hover", null)
  emit("focusRow", null)
  pickerOpen.value = false
})

function pick(index: number) {
  pickerIndex.value = index
  pickerOpen.value = true
}
function commit(value: Connection[]) {
  emit("edit", { id: props.entry.id, field: "connections", value })
}
const adding = ref(false)
const draft = ref<Connection>({ direction: 4, displacement: 0, target: -1 })
const both = ref(false)
const draftTarget = computed(() => props.session.maps.byId.get(draft.value.target))
const reason = computed(() => {
  const target = draftTarget.value
  if (!target) return "请选择目标地图。"
  const { direction, displacement } = draft.value
  if (props.entry.connections.some(link => link.direction === direction && link.displacement === displacement && link.target === target.id)) return "该连接已存在。"
  if (!both.value) return ""
  if (target.id === props.entry.id) return "同一张地图请分别设置连接。"
  if (target.connections.length >= 6) return "目标地图连接已满。"
  if (displacement === -32768) return "反向偏移超出范围。"
  if (reverseLinks(target, draft.value).length) return "目标已存在对应方向的连接，请单向新增后核对。"
  return ""
})
function closeMenu(event: MouseEvent) {
  if (event.currentTarget instanceof HTMLElement && event.currentTarget.matches(":popover-open")) event.currentTarget.hidePopover()
}
function beginAdd() {
  draft.value = { direction: 4, displacement: 0, target: maps.value.find(map => map.id !== props.entry.id)?.id ?? -1 }
  both.value = false
  adding.value = true
}
function chooseTarget(target: number) {
  if (adding.value) draft.value.target = target
  else update(pickerIndex.value, { target })
}
function reverseLinks(target: MapEntry, link: Connection) {
  return target.connections.filter(item => item.direction === opposite[link.direction] && item.target === props.entry.id)
}
function commitPair(value: Connection[], target: MapEntry, reverse: Connection[]) {
  emit("edit", { field: "connectionBatch", id: props.entry.id, value: [
    { id: props.entry.id, field: "connections", value }, { id: target.id, field: "connections", value: reverse },
  ] })
}
function add() {
  if (reason.value || !draftTarget.value || props.busy) return
  const link = draft.value
  const rows = [...props.entry.connections, link]
  if (both.value) commitPair(rows, draftTarget.value, [...draftTarget.value.connections, {
    direction: opposite[link.direction]!, target: props.entry.id, displacement: -link.displacement,
  }])
  else commit(rows)
  adding.value = false
}
function pair(index: number, removeBoth: boolean) {
  const link = props.entry.connections[index]!
  const target = props.session.maps.byId.get(link.target)!
  const back = reverseLinks(target, link)
  const matches = back.filter(item => item.displacement === -link.displacement)
  if (removeBoth && matches.length !== 1 || !removeBoth && back.length > 1) return window.alert("反向连接不唯一，请跳转至目标地图手动修改。")
  if (!removeBoth && matches.length) return window.alert("反向连接已存在。")
  const action = removeBoth ? "同时删除双向连接" : back.length ? "修正反向偏移" : "创建反向连接"
  if (!window.confirm(action + "？目标地图：" + mapCode(target) + " " + mapName(target) + "。可一次撤销。")) return
  if (removeBoth) return commitPair(props.entry.connections.filter((_, slot) => slot !== index), target, target.connections.filter(item => item !== matches[0]))
  const reverse = { direction: opposite[link.direction]!, target: props.entry.id, displacement: -link.displacement }
  const next = back.length ? target.connections.map(item => item === back[0] ? reverse : item) : [...target.connections, reverse]
  commitPair(props.entry.connections, target, next)
}
function update(index: number, patch: Partial<Connection>) {
  commit(props.entry.connections.map((row, slot) => index === slot ? { ...row, ...patch } : row))
}
function remove(index: number) {
  if (window.confirm("删除此连接？不会自动修改目标地图的反向连接。")) commit(props.entry.connections.filter((_, slot) => slot !== index))
}
function reset() {
  if (window.confirm("还原当前地图的全部连接？")) commit(props.session.baseMaps.byId.get(props.entry.id)!.connections)
}
</script>

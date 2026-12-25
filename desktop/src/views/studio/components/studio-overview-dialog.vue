<template>
  <ElDialog
    :model-value="modelValue"
    title="工程修改总览与空间监控"
    width="780px"
    append-to-body
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div v-if="session" class="overview-dialog">
      <section class="overview-section">
        <div class="overview-section-head">
          <div class="overview-section-title">
            <AppIcon name="database" />
            <h3>ROM 预留空间</h3>
            <span class="overview-range">{{ romFreeSpaceRange }}</span>
          </div>
          <div class="overview-space-stats" :class="spaceTone">
            <template v-if="spaceReport">
              <strong v-if="spaceReport.overflow">已超限</strong>
              <span>{{ formatBytes(spaceReport.used) }} / {{ formatBytes(spaceReport.total) }}</span>
              <span class="overview-space-percent">{{ spacePercentText }}</span>
              <span class="overview-space-remaining">剩余 {{ formatBytes(spaceReport.remaining) }}</span>
            </template>
            <span v-else class="overview-muted">计算中…</span>
          </div>
        </div>

        <div
          class="overview-space-bar"
          role="progressbar"
          aria-label="ROM 预留空间使用率"
          :aria-valuenow="spacePercent"
          aria-valuemin="0"
          aria-valuemax="100"
        >
          <div class="overview-space-fill" :class="spaceTone" :style="{ width: `${Math.min(100, spacePercent)}%` }"></div>
        </div>

        <p v-if="spaceReport?.overflow" class="overview-space-alert">
          当前修改已超出底版 {{ romFreeSpaceCapacity }} 预留区，导出 ROM 将失败。建议精简多余贴图、技能表或事件脚本修改后再导出。
        </p>
        <div v-else-if="spaceReport && spaceReport.categories.length" class="overview-space-breakdown">
          <span v-for="item in spaceReport.categories" :key="item.key" class="overview-space-chip">
            <span>{{ spaceCategoryLabels[item.key] }}</span>
            <strong>{{ formatBytes(item.bytes) }}</strong>
          </span>
        </div>
        <p v-else-if="spaceReport" class="overview-space-note">
          当前修改均直接覆写底版原表，未占用额外预留空间。
        </p>
      </section>

      <section class="overview-section overview-changes-section">
        <div class="overview-section-head">
          <div class="overview-section-title">
            <AppIcon name="compare" />
            <h3>全工程修改</h3>
            <span class="overview-count">{{ changes.length }} 处</span>
          </div>
          <label class="overview-search">
            <AppIcon name="search" />
            <input
              v-model="keyword"
              type="search"
              placeholder="搜索资源、字段或修改内容…"
              aria-label="筛选全工程修改"
            />
          </label>
        </div>

        <div v-if="moduleGroups.length" class="overview-filters" role="tablist" aria-label="按模块筛选修改">
          <button
            type="button"
            role="tab"
            class="overview-filter"
            :class="{ active: activeFilter === 'all' }"
            :aria-selected="activeFilter === 'all'"
            @click="activeFilter = 'all'"
          >
            全部 <span>{{ changes.length }}</span>
          </button>
          <button
            v-for="group in moduleGroups"
            :key="group.id"
            type="button"
            role="tab"
            class="overview-filter"
            :class="{ active: activeFilter === group.id }"
            :aria-selected="activeFilter === group.id"
            @click="activeFilter = group.id"
          >
            <AppIcon :name="group.icon" />
            {{ group.short }} <span>{{ group.count }}</span>
          </button>
        </div>

        <div v-if="filteredRows.length" class="overview-list">
          <div v-for="row in filteredRows" :key="row.key" class="overview-row">
            <span class="overview-col-module">
              <AppIcon :name="row.module.icon" />
              {{ row.module.short }}
            </span>
            <span class="overview-col-resource" :title="row.resource">{{ row.resource }}</span>
            <span class="overview-col-field">{{ row.fieldLabel }}</span>
            <span class="overview-col-summary" :title="row.title">{{ row.summary }}</span>
            <span class="overview-col-actions">
              <button
                v-if="row.locatable"
                type="button"
                class="overview-action"
                title="跳转到该资源所在编辑器"
                @click="jumpTo(row.change)"
              >
                定位
              </button>
              <button
                type="button"
                class="overview-action is-restore"
                title="还原此项修改（可按 Ctrl+Z 撤销）"
                @click="restore(row.change)"
              >
                还原
              </button>
            </span>
          </div>
        </div>
        <p v-else class="overview-empty">
          {{ changes.length ? '没有匹配当前筛选条件的修改记录。' : '当前工程与原始 ROM 一致，尚未产生任何修改。' }}
        </p>
      </section>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import { changeModule, type ProjectChange, type RomSpaceReport } from "@/core/project/document"
import type { ProjectSession } from "@/core/project/session"
import { isWildChange } from "@/core/wild/encounters"
import type { EditorModule } from "@/types"
import {
  changeLabels, changeResourceName, changeSummaryText, changeTitle, formatBytes, romFreeSpaceCapacity, romFreeSpaceRange,
  spaceCategoryLabels,
} from "@/utils/change-format"

defineOptions({
  name: "StudioOverviewDialog",
})

const props = withDefaults(defineProps<{
  modelValue?: boolean
  session: ProjectSession | null
  changes: ProjectChange[]
  modules: EditorModule[]
  spaceReport: RomSpaceReport | null
}>(), { modelValue: false })

const emit = defineEmits<{
  "update:modelValue": [visible: boolean]
  jump: [change: ProjectChange]
  edit: [change: ProjectChange]
}>()

const activeFilter = ref("all")
const keyword = ref("")

watch(() => props.modelValue, open => {
  if (open) {
    activeFilter.value = "all"
    keyword.value = ""
  }
})

const moduleMap = computed(() => new Map(props.modules.map(item => [item.id, item])))

const rows = computed(() => {
  const session = props.session
  if (!session) return []
  return props.changes.map(change => {
    const moduleId = changeModule(change)
    const mod = moduleMap.value.get(moduleId) ?? props.modules[0]!
    const resource = changeResourceName(session, change)
    const fieldLabel = changeLabels[change.field] ?? change.field
    const summary = changeSummaryText(session, change)
    const title = changeTitle(session, change)
    const locatable = isWildChange(change) || session.changeTarget(change) !== undefined
    return {
      key: `${moduleId}:${change.id}:${change.field}`,
      change,
      moduleId,
      module: mod,
      resource,
      fieldLabel,
      summary,
      title,
      locatable,
      searchable: `${mod.short} ${resource} ${fieldLabel} ${summary} ${title}`.toLowerCase(),
    }
  })
})

const moduleGroups = computed(() => {
  const counts = new Map<string, number>()
  for (const row of rows.value) counts.set(row.moduleId, (counts.get(row.moduleId) ?? 0) + 1)
  return props.modules
    .filter(item => counts.has(item.id))
    .map(item => ({ ...item, count: counts.get(item.id)! }))
})

watch(moduleGroups, groups => {
  if (activeFilter.value !== "all" && !groups.some(group => group.id === activeFilter.value)) {
    activeFilter.value = "all"
  }
})

const filteredRows = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return rows.value.filter(row => {
    if (activeFilter.value !== "all" && row.moduleId !== activeFilter.value) return false
    return !query || row.searchable.includes(query)
  })
})

const spacePercent = computed(() => {
  const report = props.spaceReport
  if (!report || !report.total) return 0
  if (report.overflow) return 100
  return Math.min(100, Number(((report.used / report.total) * 100).toFixed(1)))
})

const spacePercentText = computed(() => {
  const report = props.spaceReport
  if (!report || !report.total) return "0%"
  if (report.overflow) return "100%+"
  const ratio = (report.used / report.total) * 100
  return `${ratio > 0 && ratio < 0.1 ? "<0.1" : ratio.toFixed(1)}%`
})

const spaceTone = computed(() => {
  const report = props.spaceReport
  if (!report) return ""
  if (report.overflow || spacePercent.value >= 95) return "is-danger"
  if (spacePercent.value >= 80) return "is-warning"
  return ""
})

function jumpTo(change: ProjectChange): void {
  emit("jump", change)
  emit("update:modelValue", false)
}

function restore(change: ProjectChange): void {
  if (!props.session) return
  emit("edit", props.session.original(change))
}
</script>

<template>
  <footer class="statusbar">
    <template v-if="session">
      <span
        class="status-item status-project"
        :class="{ 'is-dirty': session.dirty }"
        :title="session.name + ' · ' + (session.dirty ? '未保存' : '已保存')"
      >
        <AppIcon name="project" />
        <span>{{ session.dirty ? '未保存' : '已保存' }}</span>
      </span>
      <button
        type="button"
        class="status-item status-button"
        :class="{ 'has-changes': session.changes.size > 0 }"
        title="查看全工程修改总览与 ROM 预留空间 (Ctrl+Shift+M)"
        @click="$emit('openOverview')"
      >
        {{ session.changes.size }} 处修改
      </button>
      <button
        v-if="spaceReport"
        type="button"
        class="status-item status-button status-space"
        :class="spaceTone"
        :title="spaceTitle"
        @click="$emit('openOverview')"
      >
        <AppIcon name="database" />
        <span>{{ spaceLabel }}</span>
      </button>
    </template>
    <span v-else class="status-muted">未打开工程</span>
    <span class="studio-notice" role="status" :title="notice">{{ notice }}</span>
    <button v-if="updateLabel" type="button" class="status-item status-button has-changes" @click="$emit('openUpdate')">
      {{ updateLabel }}
    </button>
  </footer>
</template>

<script setup lang="ts">
import { computed } from "vue"
import type { RomSpaceReport } from "@/core/project/document"
import type { ProjectSession } from "@/core/project/session"
import { formatBytes } from "@/utils/change-format"

defineOptions({
  name: "StudioStatusbar",
})

const props = withDefaults(defineProps<{
  session: ProjectSession | null
  notice?: string
  updateLabel: string
  spaceReport?: RomSpaceReport | null
}>(), { notice: "", spaceReport: null })

defineEmits<{ openOverview: []; openUpdate: [] }>()

const spaceRatio = computed(() => {
  const report = props.spaceReport
  if (!report || !report.total) return 0
  return report.overflow ? 100 : (report.used / report.total) * 100
})

const spaceTone = computed(() => {
  const report = props.spaceReport
  if (!report) return ""
  if (report.overflow || spaceRatio.value >= 95) return "is-danger"
  if (spaceRatio.value >= 80) return "is-warning"
  return ""
})

const spaceLabel = computed(() => {
  const report = props.spaceReport
  if (!report) return ""
  if (report.overflow) return "预留空间已超限"
  return `预留空间 ${formatBytes(report.used)} / ${formatBytes(report.total)}`
})

const spaceTitle = computed(() => {
  const report = props.spaceReport
  if (!report) return ""
  if (report.overflow) return `ROM 预留空间已超出 ${formatBytes(report.total)}，点击查看详情`
  return `ROM 预留空间已用 ${formatBytes(report.used)}，剩余 ${formatBytes(report.remaining)}，点击查看明细 (Ctrl+Shift+M)`
})
</script>

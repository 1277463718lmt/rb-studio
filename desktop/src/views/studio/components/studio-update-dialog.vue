<template>
  <ElDialog
    v-model="visible"
    :title="simulation ? '软件更新 · 本地模拟' : '软件更新'"
    width="min(480px, 90vw)"
    append-to-body
    destroy-on-close
    :show-close="!locked"
    :close-on-click-modal="!locked"
    :close-on-press-escape="!locked"
  >
    <div class="studio-update">
      <div class="studio-update-heading">
        <AppIcon class="brand-mark large" name="studio" />
        <div>
          <h2 role="status">{{ heading }}</h2>
          <p>当前版本 {{ appVersion }}<span v-if="date"> · 新版本发布于 {{ date }}</span></p>
        </div>
      </div>
      <p v-if="state.mode === 'disabled'">请在 Windows 安装版或便携版中检查更新。</p>
      <p v-else-if="state.error" role="alert">{{ errors[state.error] }}</p>
      <div
        v-if="state.status === 'downloading'"
        class="studio-update-progress"
        role="progressbar"
        aria-label="更新下载进度"
        :aria-valuenow="state.percent"
      >
        <span :style="{ width: state.percent === undefined ? undefined : state.percent + '%' }"></span>
      </div>
      <p v-if="state.status === 'simulated'">当前工程可继续编辑。点击「再次模拟」可重新体验更新流程。</p>
      <div v-else-if="notes.length" class="studio-update-notes" role="region" aria-label="新版本说明" tabindex="0">
        <template v-for="(line, index) in notes" :key="index">
          <h3 v-if="line.heading">{{ line.text }}</h3>
          <p v-else :class="{ 'is-bullet': line.bullet }">{{ line.text }}</p>
        </template>
      </div>
      <p v-if="state.mode === 'portable' && state.status === 'available'">便携版仅供本地测试。请在发布页下载安装版，或从源码重新构建便携版。</p>
      <p v-if="ready && busy">正在处理工程，请稍后安装。</p>
      <p v-else-if="ready && dirty">{{ simulation ? '确认后会将修改写入当前工程文件。' : '重启前将保存当前工程。选择稍后安装可继续编辑。' }}</p>
      <p v-if="warning" class="studio-update-warning" role="alert">{{ warning }}</p>
      <div class="studio-update-actions">
        <button v-if="available" type="button" class="editor-action" @click="emit('skip')">跳过此版本</button>
        <button v-if="!locked" type="button" class="editor-action" @click="visible = false">{{ dismissLabel }}</button>
        <button v-if="available" type="button" class="editor-action primary" @click="emit('request', state.mode === 'portable' ? 'openRelease' : 'download')">
          {{ state.mode === 'portable' ? '打开发布页' : '立即下载' }}
        </button>
        <button v-else-if="state.status === 'downloading'" type="button" class="editor-action" @click="emit('request', 'cancel')">取消下载</button>
        <button v-else-if="ready" type="button" class="editor-action primary" :disabled="busy || locked" @click="emit('install')">
          {{ preparing ? '正在准备…' : installLabel }}
        </button>
        <button v-else-if="state.status === 'simulated'" type="button" class="editor-action primary" @click="emit('request', 'check')">再次模拟</button>
        <button v-else-if="state.status === 'error'" type="button" class="editor-action primary" @click="emit('request', 'check')">重新检查</button>
      </div>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
import { computed } from "vue"
import type { UpdateState } from "@shared/ipc/updater"
import { appVersion } from "@/services/updater"
import { releaseNoteLines } from "@/utils/release-notes"

const visible = defineModel<boolean>({ required: true })
const props = defineProps<{ state: UpdateState; warning: string; busy: boolean; dirty: boolean; preparing: boolean }>()
const emit = defineEmits<{ request: [action: "check" | "download" | "openRelease" | "cancel"]; skip: []; install: [] }>()
const errors = {
  CHECK_FAILED: "暂时无法获取版本信息。请检查网络连接或稍后再试。",
  DOWNLOAD_FAILED: "下载安装包或校验文件失败，请重新检查更新。",
  INSTALL_FAILED: "无法启动安装程序，请重新检查更新。",
  OPEN_FAILED: "无法打开发布页，请检查系统默认浏览器。",
}
const available = computed(() => props.state.status === "available")
const simulation = computed(() => props.state.mode === "simulation")
const installLabel = computed(() => {
  if (simulation.value) return props.dirty ? "保存工程并模拟重启" : "模拟重启并安装"
  return props.dirty ? "保存工程并重启" : "重启并安装"
})
const ready = computed(() => props.state.status === "downloaded")
const locked = computed(() => props.preparing || props.state.status === "installing")
const dismissLabel = computed(() => {
  if (available.value) return "稍后提醒"
  if (ready.value) return "稍后安装"
  if (props.state.status === "downloading") return "后台下载"
  return "关闭"
})
const heading = computed(() => {
  const { status, release, percent } = props.state
  const version = release?.version ?? ""
  return {
    idle: "RB Studio",
    checking: "正在检查更新…",
    current: "已是最新版本",
    available: "发现新版本 " + version,
    downloading: percent === undefined ? "正在下载更新…" : "正在下载更新 " + percent + "%",
    canceling: "正在取消下载…",
    downloaded: "版本 " + version + " 已下载",
    installing: "正在启动安装程序…",
    simulated: "已模拟更新至 " + version,
    error: "更新失败",
  }[status]
})
const date = computed(() => {
  const time = Date.parse(props.state.release?.date ?? "")
  return Number.isFinite(time) ? new Date(time).toLocaleDateString("zh-CN") : ""
})
const notes = computed(() => releaseNoteLines(props.state.release?.notes ?? ""))
</script>

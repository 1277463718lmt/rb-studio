<template>
  <ElDialog
    :model-value="modelValue"
    title="关于 RB Studio"
    class="studio-about-window"
    width="min(760px, calc(100vw - 32px))"
    align-center
    append-to-body
    destroy-on-close
    @open="copyFailed = false"
    @closed="onClosed"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="about-dialog">
      <div class="about-brand">
        <div class="about-logo"><AppIcon class="brand-mark large" name="studio" /></div>
        <div>
          <h2>RB Studio</h2>
          <p>{{ applicationInfo.description }}</p>
          <div class="about-version">
            <span>{{ appVersion }}</span>
            <span class="about-channel">{{ edition }}</span>
          </div>
        </div>
      </div>
      <div class="about-info">
        <p class="about-intro">在同一工程中编辑宝可梦、训练家队伍与地图。<br />查看修改记录，保存工程并导出 ROM。</p>
        <dl class="about-meta">
          <dt>支持底版</dt>
          <dd>{{ profile.name }}<small>内置只读底版</small></dd>
          <dt>开发者</dt>
          <dd>{{ applicationInfo.author }}</dd>
          <dt>更新通道</dt>
          <dd>GitHub Releases · Latest</dd>
        </dl>
        <details class="about-technical">
          <summary><AppIcon name="chevron-right" />技术信息</summary>
          <dl class="about-meta">
            <dt>当前构建</dt>
            <dd>{{ buildLabel }}</dd>
            <dt>工程文件格式</dt>
            <dd>v{{ formatVersion }}</dd>
            <dt>操作系统</dt>
            <dd>{{ runtime?.system ?? "浏览器预览" }}</dd>
            <template v-if="runtime">
              <dt>Electron</dt>
              <dd>{{ runtime.electron }}</dd>
              <dt>Chromium</dt>
              <dd>{{ runtime.chromium }}</dd>
            </template>
          </dl>
        </details>
        <nav class="about-links" aria-label="项目链接">
          <a :href="applicationInfo.repositoryUrl" target="_blank" rel="noopener noreferrer">
            项目主页<AppIcon name="open-link" />
          </a>
          <a :href="applicationInfo.issuesUrl" target="_blank" rel="noopener noreferrer">
            反馈问题<AppIcon name="open-link" />
          </a>
          <button type="button" @click="navigate('changelog')">更新日志<AppIcon name="arrow-right" /></button>
        </nav>
      </div>
    </div>
    <template #footer>
      <div class="about-actions">
        <button class="editor-action" type="button" :disabled="copying" @click="copyVersionInfo">
          <AppIcon name="copy" />
          {{ copying ? "正在复制…" : "复制版本信息" }}
        </button>
        <span class="about-notice" :class="{ 'is-error': copyFailed }" role="status">
          {{ copyNotice || "便于反馈与排查问题" }}
        </span>
        <button
          class="about-update" type="button" :disabled="!runtime"
          :title="runtime ? undefined : '请在桌面端检查更新'"
          @click="navigate('update')"
        >
          检查更新<AppIcon name="arrow-right" />
        </button>
      </div>
    </template>
  </ElDialog>
</template>

<script setup lang="ts">
import { ref } from "vue"
import { applicationInfo, buildLabel, edition } from "@/constants/application"
import { profile } from "@/core/profiles/run-bun.js"
import { formatVersion } from "@/core/project/document"
import { getRuntimeInfo } from "@/services/desktop"
import { appVersion } from "@/services/updater"

defineOptions({
  name: "StudioAboutDialog",
})

withDefaults(defineProps<{ modelValue?: boolean }>(), { modelValue: false })

const emit = defineEmits<{
  "update:modelValue": [visible: boolean]
  changelog: []
  "check-update": []
}>()

const runtime = getRuntimeInfo()
const copying = ref(false)
const copyNotice = ref("")
const copyFailed = ref(false)
let destination: "changelog" | "update" | undefined

function navigate(target: "changelog" | "update"): void {
  destination = target
  emit("update:modelValue", false)
}

function onClosed(): void {
  copyNotice.value = ""
  if (destination === "changelog") emit("changelog")
  if (destination === "update") emit("check-update")
  destination = undefined
}

async function copyVersionInfo(): Promise<void> {
  if (copying.value) return
  copying.value = true
  copyFailed.value = false
  try {
    const lines = [
      `RB Studio ${appVersion} · ${edition}`,
      `${buildLabel} · 工程格式 v${formatVersion}`,
      `底版：${profile.name}`,
      `操作系统：${runtime?.system ?? "浏览器预览"}`,
      ...(runtime ? [`Electron：${runtime.electron}`, `Chromium：${runtime.chromium}`] : []),
    ]
    await navigator.clipboard.writeText(lines.join("\n"))
    copyNotice.value = "版本信息已复制，可粘贴到问题反馈中。"
  } catch {
    copyFailed.value = true
    copyNotice.value = "复制失败，请手动复制版本号和技术信息。"
  } finally {
    copying.value = false
  }
}
</script>

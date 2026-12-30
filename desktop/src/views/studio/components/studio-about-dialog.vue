<template>
  <ElDialog
    :model-value="modelValue"
    title="关于 RB Studio"
    class="studio-about-window"
    width="min(520px, calc(100vw - 32px))"
    align-center
    append-to-body
    @open="copyFailed = false"
    @closed="copyNotice = ''"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="about-dialog">
      <div class="about-brand">
        <AppIcon class="brand-mark large" name="studio" />
        <div>
          <h2>RB Studio</h2>
          <p>{{ applicationInfo.description }}</p>
          <div class="about-version">
            <span>版本 {{ appVersion }}</span>
            <span class="about-channel">{{ appVersion.startsWith("0.") ? "内测版" : "正式版" }}</span>
          </div>
        </div>
      </div>
      <dl class="about-meta">
        <dt>开发者</dt>
        <dd>{{ applicationInfo.author }}</dd>
        <dt>操作系统</dt>
        <dd>{{ runtime?.system ?? "浏览器预览" }}</dd>
        <dt>运行环境</dt>
        <dd>{{ runtime ? `Electron ${runtime.electron}` : "浏览器预览" }}</dd>
        <template v-if="runtime">
          <dt>Chromium</dt>
          <dd>{{ runtime.chromium }}</dd>
        </template>
      </dl>
      <div class="about-actions">
        <button class="editor-action" type="button" :disabled="copying" @click="copyVersionInfo">
          <AppIcon name="copy" />
          {{ copying ? "正在复制…" : "复制版本信息" }}
        </button>
        <nav class="about-links" aria-label="项目链接">
          <a :href="applicationInfo.repositoryUrl" target="_blank" rel="noopener noreferrer">
            项目主页<AppIcon name="open-link" />
          </a>
          <a :href="applicationInfo.issuesUrl" target="_blank" rel="noopener noreferrer">
            反馈问题<AppIcon name="open-link" />
          </a>
        </nav>
      </div>
      <p class="about-notice" :class="{ 'is-error': copyFailed }" role="status">
        {{ copyNotice || "反馈问题时，请附上版本信息。" }}
      </p>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
import { ref } from "vue"
import { applicationInfo } from "@/constants/application"
import { getRuntimeInfo } from "@/services/desktop"
import { appVersion } from "@/services/updater"

defineOptions({
  name: "StudioAboutDialog",
})

withDefaults(defineProps<{ modelValue?: boolean }>(), { modelValue: false })

defineEmits<{ "update:modelValue": [visible: boolean] }>()

const runtime = getRuntimeInfo()
const copying = ref(false)
const copyNotice = ref("")
const copyFailed = ref(false)

async function copyVersionInfo(): Promise<void> {
  if (copying.value) return
  copying.value = true
  copyFailed.value = false
  try {
    const lines = [
      `RB Studio ${appVersion}${appVersion.startsWith("0.") ? " · 内测版" : ""}`,
      `操作系统：${runtime?.system ?? "浏览器预览"}`,
      ...(runtime ? [`Electron：${runtime.electron}`, `Chromium：${runtime.chromium}`] : []),
    ]
    await navigator.clipboard.writeText(lines.join("\n"))
    copyNotice.value = "版本信息已复制，可粘贴到问题反馈中。"
  } catch {
    copyFailed.value = true
    copyNotice.value = "复制失败，请手动选择上方版本和运行环境信息。"
  } finally {
    copying.value = false
  }
}
</script>

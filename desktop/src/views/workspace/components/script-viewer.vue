<template>
  <ElDialog v-model="visible" title="事件脚本 · 工程预览" width="min(800px, 94vw)">
    <div class="studio-line">
      <button class="editor-action" :disabled="pending || cursor < 1" @click="navigate(-1)">返回</button>
      <button class="editor-action" :disabled="pending || cursor >= history.length - 1" @click="navigate(1)">前进</button>
      <code v-if="page">{{ hexAddress(page.address) }}</code>
      <button v-for="mode in modes" :key="mode" class="editor-action" :aria-pressed="mode === active" @click="active = mode">{{ mode }}</button>
      <button class="editor-action" :disabled="!page" @click="copy">复制当前视图</button>
    </div>
    <p v-if="pending || notice" role="status">{{ pending ? '正在解析…' : notice }}</p>
    <section v-if="page" class="script-content">
      <template v-if="active === '解析'">
        <div v-for="line in page.lines" :key="line.address">
          <code>{{ hexAddress(line.address) }}  {{ line.command }}</code>
          <button v-for="link in line.links" :key="link" :disabled="pending" @click="load(link)">跳转 {{ hexAddress(link) }}</button>
        </div>
      </template>
      <pre v-else>{{ content || '没有解析到文本。' }}</pre>
      <p v-if="page.warning">{{ page.warning }}</p>
    </section>
  </ElDialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import type { ScriptRequest } from "@shared/ipc/desktop"
import { hexAddress, type ScriptPreview } from "@/core/script/analyze"
import { previewScript } from "@/services/desktop"

const props = defineProps<{ request: ScriptRequest }>()
const visible = defineModel<boolean>({ required: true })
const modes = ["解析", "原始字节", "文本"]
const active = ref("解析")
const pending = ref(false)
const notice = ref("")
const history = ref<ScriptPreview[]>([])
const cursor = ref(-1)
const page = computed(() => history.value[cursor.value])
const content = computed(() => {
  if (active.value === "文本") return page.value?.texts.map(row => `${hexAddress(row.pointer)}\n${row.text}`).join("\n\n")
  return page.value?.lines.map(line => `${hexAddress(line.address)}  ${active.value === "解析" ? line.command : line.raw}`).join("\n")
})
async function load(address?: number) {
  pending.value = true
  notice.value = ""
  try {
    const result = await previewScript({ ...props.request, address })
    history.value.splice(cursor.value + 1, history.value.length, result)
    cursor.value++
  } catch (error) {
    notice.value = error instanceof Error ? error.message : "脚本无法读取。"
  } finally {
    pending.value = false
  }
}
function navigate(step: number) {
  cursor.value += step
  notice.value = ""
}
async function copy() {
  try {
    await navigator.clipboard.writeText(content.value ?? "")
    notice.value = "已复制"
  } catch {
    notice.value = "复制失败，请手动选择文本。"
  }
}
load()
</script>

<template>
  <ElDialog v-model="visible" append-to-body title="事件脚本 · 工程预览" width="min(800px, 94vw)">
    <div class="studio-line">
      <button class="editor-action" :disabled="pending || cursor < 1" @click="navigate(-1)">返回</button>
      <button class="editor-action" :disabled="pending || cursor >= history.length - 1" @click="navigate(1)">前进</button>
      <code v-if="page">{{ hexAddress(page.address) }}</code>
      <button v-for="mode in modes" :key="mode" class="editor-action" :aria-pressed="mode === active" @click="active = mode">{{ mode }}</button>
      <button class="editor-action" :disabled="!page" @click="copy(content)">复制当前视图</button>
    </div>
    <div class="studio-line">
      <input v-model.trim="search" type="search" placeholder="筛选指令、地址或文本" aria-label="筛选脚本" />
      <small v-if="search">{{ filtered.length }} 条匹配</small>
      <button v-if="page" class="editor-action" @click="copy(hexAddress(page.address))">复制地址</button>
    </div>
    <p v-if="pending || notice" role="status">{{ pending ? '正在解析…' : notice }}</p>
    <section v-if="page" class="script-content">
      <p v-if="!filtered.length">{{ search ? '没有匹配内容' : '没有可显示的内容' }}</p>
      <template v-else-if="active === '解析'">
        <div v-for="line in filteredLines" :key="line.address">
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
const search = ref("")
const matches = (text: string) => text.toLowerCase().includes(search.value.toLowerCase())
const filteredLines = computed(() => page.value?.lines.filter(line => matches(hexAddress(line.address) + "  " + (active.value === "解析" ? line.command : line.raw))) ?? [])
const filtered = computed(() => active.value === "文本"
  ? page.value?.texts.map(row => hexAddress(row.pointer) + "\n" + row.text).filter(matches) ?? []
  : filteredLines.value.map(line => hexAddress(line.address) + "  " + (active.value === "解析" ? line.command : line.raw)))
const content = computed(() => filtered.value.join(active.value === "文本" ? "\n\n" : "\n"))
async function load(address?: number) {
  pending.value = true
  notice.value = ""
  try {
    const result = await previewScript({ ...props.request, address })
    history.value.splice(cursor.value + 1, history.value.length, result)
    search.value = ""
    cursor.value++
  } catch (error) {
    notice.value = error instanceof Error ? error.message : "脚本无法读取。"
  } finally {
    pending.value = false
  }
}
function navigate(step: number) {
  search.value = ""
  cursor.value += step
  notice.value = ""
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    notice.value = "已复制"
  } catch {
    notice.value = "复制失败，请手动选择文本。"
  }
}
load()
</script>

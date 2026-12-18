<template>
  <div class="item-artwork">
    <button class="editor-action" type="button" :disabled="busy || !!pending" @click="run('replace')">
      {{ pending === 'replace' ? '正在替换…' : '替换图标' }}
    </button>
    <button
      class="editor-action"
      type="button"
      :disabled="busy || !!pending || !artwork"
      :title="artwork ? '导出当前图标和调色板为 ZIP' : '当前道具没有可导出的图标'"
      @click="run('export')"
    >
      {{ pending === 'export' ? '正在导出…' : '导出图标' }}
    </button>
    <small>ZIP · icon.png + icon.pal</small>
    <span v-if="error" role="alert">{{ error }}</span>
    <span v-else-if="notice" role="status">{{ notice }}</span>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue"
import { exportItemArtwork, importItemArtwork } from "@/services/desktop"

const props = defineProps<{ id: number; artwork: string; busy: boolean }>()
const emit = defineEmits<{ update: [value: string] }>()
const pending = ref<"replace" | "export" | null>(null)
const error = ref("")
const notice = ref("")
let active = true
onBeforeUnmount(() => { active = false })
watch(() => props.artwork, () => { notice.value = error.value = "" })

async function run(action: "replace" | "export"): Promise<void> {
  if (pending.value || props.busy) return
  const original = props.artwork
  pending.value = action
  notice.value = error.value = ""
  try {
    const result = action === "replace" ? await importItemArtwork() : await exportItemArtwork(props.id, original)
    if (!active || result.code === "CANCELED") return
    if (result.code !== "OK") {
      error.value = result.message
      return
    }
    if (action === "replace") {
      if (!("artwork" in result.data) || typeof result.data.artwork !== "string") throw new Error("图标数据无效。")
      if (props.busy || original !== props.artwork) throw new Error("工程状态已变化，请重新替换。")
      if (original === result.data.artwork) notice.value = "图标与当前内容一致"
      else emit("update", result.data.artwork)
    } else {
      notice.value = `已导出 ${result.data.name}`
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "图标操作失败。"
  } finally {
    pending.value = null
  }
}
</script>

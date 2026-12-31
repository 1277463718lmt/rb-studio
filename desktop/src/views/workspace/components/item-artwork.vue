<template>
  <section class="item-artwork" aria-label="图标预览">
    <h3 class="editor-group-heading">图标预览 <small v-if="changed">已修改</small></h3>
    <div class="item-icon-frames">
      <figure>
        <PixelImage v-if="icon" class="item-preview" :pixels="icon" :size="itemIconSize" aria-label="当前道具图标" />
        <small v-else>图标不可用</small>
        <figcaption v-if="compare && changed">当前</figcaption>
      </figure>
      <figure v-if="compare && changed">
        <PixelImage v-if="item.icon" class="item-original-icon" :pixels="item.icon" :size="itemIconSize" aria-label="底版图标" />
        <small v-else>图标不可用</small>
        <figcaption>底版</figcaption>
      </figure>
    </div>
    <div class="item-icon-actions">
      <button
        class="editor-action" type="button" :disabled="busy || !!pending"
        title="选择包含 icon.png 和 icon.pal 的 ZIP 文件" @click="run('replace')"
      >
        {{ pending === 'replace' ? '正在替换…' : '替换图标' }}
      </button>
      <button
        class="editor-action" type="button" :disabled="busy || !!pending || !artwork"
        :title="artwork ? '导出当前图标和调色板为 ZIP' : '当前道具没有可导出的图标'"
        @click="run('export')"
      >
        {{ pending === 'export' ? '正在导出…' : '导出图标' }}
      </button>
      <RestoreButton v-if="changed" :disabled="busy || !!pending" title="还原图标和调色板" @click="emit('update', item.artwork)" />
    </div>
    <small v-if="error" role="alert">{{ error }}</small>
    <small v-else-if="notice" role="status">{{ notice }}</small>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { itemIconSize } from "@/core/item/icon"
import type { Item } from "@/core/item/items"
import { exportItemArtwork, importItemArtwork } from "@/services/desktop"

const props = defineProps<{ item: Item; artwork: string; icon: Item["icon"]; compare: boolean; busy: boolean }>()
const emit = defineEmits<{ update: [value: string] }>()
const changed = computed(() => props.artwork !== props.item.artwork)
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
    const result = action === "replace" ? await importItemArtwork() : await exportItemArtwork(props.item.id, original)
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

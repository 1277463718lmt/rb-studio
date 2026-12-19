<template>
  <nav ref="strip" class="tab-strip" aria-label="打开的标签" @wheel="scrollTabs">
    <div
      v-for="tab in tabs"
      :key="tab.id"
      class="editor-tab"
      :class="{ active: activeId === tab.id, preview: tab.preview, dirty: tab.dirty }"
      @mousedown.middle.prevent
      @auxclick.middle.prevent="$emit('close', tab.id)"
    >
      <button
        type="button"
        class="editor-tab-label"
        :aria-current="activeId === tab.id"
        :title="tab.label + (tab.preview ? ' · 预览，双击保留' : '') + (tab.dirty ? ' · 未保存' : '')"
        @click="$emit('activate', tab.id)"
        @dblclick="$emit('keep', tab.id)"
      >
        <AppIcon :name="tab.icon" />
        <span>{{ tab.label }}</span>
      </button>
      <button
        class="editor-tab-close"
        type="button"
        :aria-label="`关闭 ${tab.label}`"
        :title="tab.dirty ? '关闭标签，保留工程修改' : '关闭标签'"
        @click="$emit('close', tab.id)"
      >
        <AppIcon name="close" />
      </button>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { ref, watchPostEffect } from "vue"
import type { EditorResource } from "@/types"
defineOptions({
  name: "WorkspaceTabs",
})

const props = defineProps<{ tabs: EditorResource[]; activeId: string }>()
defineEmits<{ activate: [id: string]; keep: [id: string]; close: [id: string] }>()
const strip = ref<HTMLElement>()

watchPostEffect(() => {
  const index = props.tabs.findIndex(tab => tab.id === props.activeId)
  if (index >= 0) strip.value?.children.item(index)?.scrollIntoView({ block: "nearest", inline: "nearest" })
})

function scrollTabs(event: WheelEvent): void {
  if (!strip.value || event.deltaX || !event.deltaY) return
  event.preventDefault()
  strip.value.scrollLeft += event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 32 : 1)
}
</script>

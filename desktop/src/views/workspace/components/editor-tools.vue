<template>
  <div class="editor-tools">
    <button v-if="count" type="button" class="editor-change-count" title="查看当前资源的修改明细" @click="showChanges">
      {{ count }} 处修改
    </button>
    <button v-if="comparable" type="button" class="editor-action editor-compare" :aria-pressed="compare" @click="compare = !compare">
      对比原值
    </button>
    <slot />
    <button
      type="button" class="icon-button" aria-label="更多操作" title="更多操作" aria-haspopup="true"
      @click="menu?.open($event)"
    >
      <AppIcon name="more" />
    </button>
    <ContextPopup ref="menu">
      <button type="button" @click="showChanges">查看修改明细</button>
      <button type="button" @click="openOverview">工程修改总览</button>
      <slot name="menu" />
      <button v-if="name" type="button" @click="copy(name)">复制名称</button>
      <button v-if="code" type="button" @click="copy(code)">复制编号</button>
    </ContextPopup>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue"
import ContextPopup from "@/components/context-popup/index.vue"
import { useEditorTools } from "../composables/use-editor-tools"

defineProps<{ comparable?: boolean; name?: string; code?: string }>()
const { count, compare, showChanges, openOverview } = useEditorTools()
const menu = ref<InstanceType<typeof ContextPopup>>()

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
  } catch (error) {
    window.alert(error instanceof Error ? "复制失败：" + error.message : "无法写入剪贴板。")
  }
}
</script>

<template>
  <ElDialog
    :model-value="modelValue"
    title="关于 RB Studio"
    width="440px"
    append-to-body
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="about-dialog">
      <div class="about-brand">
        <AppIcon class="brand-mark large" name="studio" />
        <div>
          <h2>RB Studio</h2>
          <p>Run &amp; Bun 综合 ROM 编辑器</p>
        </div>
      </div>
      <dl class="about-meta">
        <dt>版本</dt>
        <dd>{{ appVersion }}<span v-if="appVersion.startsWith('0.')"> · 内测版</span></dd>
        <dt>运行环境</dt>
        <dd>{{ runtimeLabel }}</dd>
      </dl>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
import { appVersion } from "@/services/updater"

defineOptions({
  name: "StudioAboutDialog",
})

withDefaults(defineProps<{ modelValue?: boolean; runtimeLabel: string }>(), { modelValue: false })

defineEmits<{ "update:modelValue": [visible: boolean] }>()
</script>

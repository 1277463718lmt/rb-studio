<template>
  <ElDialog
    :model-value="modelValue"
    title="更新日志"
    class="studio-changelog-window"
    width="min(760px, calc(100vw - 32px))"
    align-center
    append-to-body
    destroy-on-close
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="changelog-dialog" role="region" aria-label="版本记录" tabindex="0">
      <header class="changelog-build">
        <AppIcon class="brand-mark large" name="studio" />
        <h2>RB Studio <span>{{ appVersion }}</span></h2>
        <span class="changelog-edition">{{ edition }}</span>
        <time v-if="current.date && current.version === appVersion" :datetime="current.date">{{ current.date }}</time>
      </header>
      <section v-if="current.compatibility.length" class="changelog-compatibility">
        <h3><AppIcon name="info" />工程兼容性</h3>
        <p v-for="line in current.compatibility" :key="line">{{ line }}</p>
      </section>
      <StudioChangelogEntry
        v-for="(entry, index) in changelog.entries"
        :key="entry.version"
        :entry="entry"
        :current="index === 0"
      />
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
import { changelog, edition } from "@/constants/application"
import { appVersion } from "@/services/updater"
import StudioChangelogEntry from "./studio-changelog-entry.vue"

defineOptions({ name: "StudioChangelogDialog" })

defineProps<{ modelValue: boolean }>()
defineEmits<{ "update:modelValue": [visible: boolean] }>()

const current = changelog.entries[0]
</script>

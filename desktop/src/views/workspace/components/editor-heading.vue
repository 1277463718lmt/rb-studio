<template>
  <header class="editor-heading">
    <slot name="preview" />
    <div class="editor-identity">
      <h2>
        {{ title }}
        <small>{{ resourceCode(id) }}</small>
      </h2>
      <div class="editor-meta">
        <span v-if="name !== title">{{ name }}</span>
        <slot />
      </div>
    </div>
    <button type="button" class="editor-action editor-compare" :aria-pressed="compare" @click="compare = !compare">
      <AppIcon name="compare" />对比原值
    </button>
  </header>
</template>

<script setup lang="ts">
import { resourceCode } from "@/utils/resource-code"

defineProps<{ id: number; title: string; name: string }>()
const compare = defineModel<boolean>("compare", { required: true })
</script>

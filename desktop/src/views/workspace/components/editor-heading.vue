<template>
  <header class="editor-heading">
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
    <EditorTools comparable :name="title" :code="resourceCode(id)">
      <slot name="tools" />
    </EditorTools>
  </header>
</template>

<script setup lang="ts">
import { resourceCode } from "@/utils/resource-code"
import EditorTools from "./editor-tools.vue"

defineProps<{ id: number; title: string; name: string }>()
</script>

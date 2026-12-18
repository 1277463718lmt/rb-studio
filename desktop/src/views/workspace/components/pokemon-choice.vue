<template>
  <button v-if="!dialogOnly" class="pokemon-choice editor-control" :disabled="busy" :aria-label="title" @click="open">
    <slot />
    <TypeIcon v-if="selectedType !== undefined" :type-id="selectedType" />
    <span>{{ value === undefined ? title : options[value]?.label || `#${value}` }}</span>
    <AppIcon name="chevron-down" />
  </button>
  <ElDialog v-if="visible" v-model="visible" :title="title" width="440px" @opened="search?.focus()">
    <div class="world-picker">
      <input
        ref="search"
        v-model="query"
        type="search"
        placeholder="搜索编号、中文或英文名称"
        aria-label="搜索候选项"
        @keydown.enter="chooseFirst"
      />
      <div class="world-options">
        <button v-for="entry in matches.slice(0, limit)" :key="entry.id" type="button" :disabled="busy" @click="choose(entry.id)">
          <small>{{ String(entry.id).padStart(4, '0') }}</small>
          <TypeIcon v-if="entry.typeId !== undefined" :type-id="entry.typeId" />
          <span>{{ entry.label }}</span><small>{{ entry.name }}</small>
        </button>
        <button v-if="matches.length > limit" type="button" @click="limit += 80">显示更多（共 {{ matches.length }} 项）</button>
        <p v-if="!matches.length">没有匹配的结果</p>
      </div>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { normalizeSearch, type PokemonOption } from "../composables/use-pokemon-options"

const props = defineProps<{ title: string; value?: number; options: PokemonOption[]; busy: boolean; skipZero?: boolean; dialogOnly?: boolean }>()
const emit = defineEmits<{ choose: [id: number] }>()
const selectedType = computed(() => props.value === undefined ? undefined : props.options[props.value]?.typeId)
const visible = ref(false)
const query = ref("")
const limit = ref(80)
const search = ref<HTMLInputElement>()
const matches = computed(() => {
  const keyword = normalizeSearch(query.value.trim())
  return props.options.filter(entry => (!props.skipZero || entry.id !== 0) && entry.keywords.includes(keyword))
})
watch(query, () => { limit.value = 80 })

function open(): void {
  query.value = ""
  limit.value = 80
  visible.value = true
}

function choose(id: number): void {
  if (props.busy) return
  visible.value = false
  emit("choose", id)
}

function chooseFirst(event: KeyboardEvent): void {
  if (!event.isComposing && matches.value[0]) choose(matches.value[0].id)
}

defineExpose({ open })
</script>

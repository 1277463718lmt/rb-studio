<template>
  <section class="pokemon-lists wild-distribution">
    <h2 class="editor-group-heading">野生遭遇 <small>{{ rows.length }} 张类型表</small></h2>
    <p v-if="!rows.length">当前工程的野生遭遇表中没有这个物种。</p>
    <button v-for="row in rows" :key="`${row.id}:${row.field}`" type="button" @click="$emit('locate', { module: 'wild', id: row.id, field: row.field, slot: row.slots[0] })">
      <code>{{ mapCode(row.entry) }}</code><strong>{{ mapName(row.entry) }}</strong>
      <span>{{ wildTypes[row.field].label }}{{ row.id >> 16 ? ` · 状态 ${row.id >> 16}` : '' }}</span>
      <span>槽位 {{ row.slots.join('、') }}</span>
    </button>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue"
import type { ProjectSession } from "@/core/project/session"
import { wildTypes } from "@/core/wild/encounters"
import type { WildLocation } from "@/types/wild-location"
import { mapCode, mapName } from "@/utils/map-name"

const props = defineProps<{ session: ProjectSession; species: number }>()
defineEmits<{ locate: [target: WildLocation] }>()
const rows = computed(() => Array.from(props.session.maps.byId.values()).flatMap(entry =>
  props.session.wildTables(entry.id).flatMap(({ id, field, value }) => {
    const slots = value.flatMap((number, index) => index > 0 && index % 3 === 0 && number === props.species ? [index / 3] : [])
    return slots.length ? [{ entry, id, field, slots }] : []
  }),
))
</script>

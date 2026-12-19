<template>
  <div class="resource-filter">
    <slot v-if="selected !== null" :id="selected" />
    <select v-model="selected" :aria-label="`筛选${label}`">
      <option :value="null" :data-count="counts.get(null) ?? 0">全部{{ label }}</option>
      <option v-for="[id, name] in choices" :key="id" :value="id" :data-count="counts.get(id) ?? 0">
        <slot :id="id" />{{ name }}
      </option>
    </select>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  label: string
  choices: ReadonlyMap<number, string>
  counts: ReadonlyMap<number | null, number>
}>()
const selected = defineModel<number | null>({ required: true })
</script>

<style scoped lang="scss">
.resource-filter {
  position: relative;
  flex: 1;
  min-width: 0;

  > :deep(.app-icon) {
    position: absolute;
    left: var(--space-2);
    top: 50%;
    transform: translateY(-50%);
    pointer-events: none;
  }

  :deep(.app-icon.type-icon) { font-size: var(--icon-type-select); }
  :deep(.app-icon + select) { padding-left: calc(var(--icon-type-select) + 2 * var(--space-2)); }
  select { width: 100%; }
  select::picker(select) { min-width: max-content; }
  option { white-space: nowrap; }
  option::after {
    content: "(" attr(data-count) ")";
    font-size: var(--font-caption);
  }
}
</style>

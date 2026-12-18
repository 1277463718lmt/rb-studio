<template>
  <span class="app-icon" :style="iconStyle" :data-icon="name" :title="title" aria-hidden="true"></span>
</template>

<script setup lang="ts">
import { computed } from "vue"

defineOptions({
  name: "AppIcon",
})

const iconModules = import.meta.glob<string>("../../assets/icons/*.{svg,png,webp}", {
  eager: true,
  query: "?url",
  import: "default",
})

const icons = Object.fromEntries(
  Object.entries(iconModules).map(([file, url]) => {
    const name = file.split("/").pop()?.replace(/\.(svg|png|webp)$/i, "") ?? ""
    return [name, url]
  }),
)

const props = withDefaults(defineProps<{ name?: string; title?: string }>(), { name: "project", title: undefined })

const iconUrl = computed(() => icons[props.name] || icons.project || "")

const iconStyle = computed(() => ({
  "--app-icon-image": `url("${iconUrl.value}")`,
}))
</script>

<style scoped>
.app-icon {
  display: block;
  width: 1em;
  height: 1em;
  flex: none;
  background-color: currentColor;
  -webkit-mask-image: var(--app-icon-image);
  mask-image: var(--app-icon-image);
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  -webkit-mask-position: center;
  mask-position: center;
  -webkit-mask-size: contain;
  mask-size: contain;
}
</style>

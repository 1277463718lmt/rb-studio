<template>
  <div ref="popup" v-bind="{ popover: 'auto', class: 'context-popup' }" @click="dismiss" @contextmenu.prevent>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from "vue"
defineOptions({ name: "ContextPopup" })
const popup = ref<HTMLDivElement>()
async function open(event: MouseEvent) {
  const { clientX, clientY } = event
  await nextTick()
  const menu = popup.value
  if (!menu) return
  menu.showPopover()
  menu.style.left = Math.max(0, Math.min(clientX, window.innerWidth - menu.offsetWidth)) + "px"
  menu.style.top = Math.max(0, Math.min(clientY, window.innerHeight - menu.offsetHeight)) + "px"
  menu.querySelector<HTMLButtonElement>("button:enabled")?.focus()
}
function dismiss() {
  popup.value?.hidePopover()
}
defineExpose({ open })
</script>

<style lang="scss">
.context-popup {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: var(--space-1);
  background: var(--surface-raised);
  border: 1px solid var(--border-control);
  border-radius: var(--radius-panel);
  box-shadow: var(--menu-shadow);
  color: var(--text-primary);
  max-height: 80vh;
  overflow: auto;

  button {
    display: block;
    min-width: 148px;
    width: 100%;
    height: var(--control-height);
    text-align: left;
    padding-inline: var(--space-3);
    &:enabled:hover { background: var(--surface-selected); color: var(--text-active); }
    &:disabled { opacity: 0.55; }
  }
}
</style>

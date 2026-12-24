<template>
  <header class="titlebar" :class="{ 'no-window-controls': !hasWindowControls }">
    <div class="brand" role="img" aria-label="RB Studio">
      <AppIcon class="brand-mark" name="studio" />
    </div>

    <nav class="main-menu" :class="{ inactive: !windowFocused }" aria-label="主菜单">
      <div v-for="menu in menus" :key="menu.id" class="menu">
        <button
          class="menu-trigger"
          :class="{ active: openMenu === menu.id }"
          type="button"
          @click.stop="$emit('toggle-menu', menu.id)"
        >
          {{ menu.label }}
        </button>
        <div
          v-if="openMenu === menu.id"
          class="menu-popover"
          @pointerdown.stop
        >
          <template v-for="item in menu.items" :key="item.id">
            <div v-if="item.separator" class="menu-separator"></div>
            <button
              v-else
              class="menu-action"
              type="button"
              :disabled="Boolean(item.reason)"
              :title="item.reason || undefined"
              @click="$emit('menu-action', item)"
            >
              <span>{{ item.label }}</span>
              <span v-if="item.shortcut" class="menu-shortcut">{{ item.shortcut }}</span>
            </button>
          </template>
        </div>
      </div>
    </nav>

    <div v-if="projectName" class="titlebar-project" :class="{ dirty }" :title="projectName + (dirty ? ' · 未保存' : '')">
      <span>{{ projectName }}</span>
    </div>

    <div class="titlebar-actions">
      <button
        class="icon-button"
        :class="{ muted: !showExplorer }"
        type="button"
        title="切换资源管理器"
        aria-label="切换资源管理器"
        :aria-pressed="showExplorer"
        @click="$emit('toggle-explorer')"
      >
        <AppIcon name="panel-left" />
      </button>
      <button
        class="icon-button"
        :class="{ muted: !showInspector }"
        type="button"
        title="切换属性检查器"
        aria-label="切换属性检查器"
        :aria-pressed="showInspector"
        @click="$emit('toggle-inspector')"
      >
        <AppIcon name="panel-right" />
      </button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue"

import type { EditorMenu, MenuActionItem } from "@/types"

defineOptions({
  name: "StudioTitlebar",
})

withDefaults(defineProps<{
  menus: EditorMenu[]
  openMenu?: string
  showExplorer?: boolean
  showInspector?: boolean
  projectName?: string
  dirty?: boolean
  hasWindowControls?: boolean
}>(), {
  openMenu: "",
  showExplorer: true,
  showInspector: true,
  projectName: "",
  dirty: false,
  hasWindowControls: true,
})

defineEmits<{
  "toggle-menu": [menuId: string]
  "menu-action": [item: MenuActionItem]
  "toggle-explorer": []
  "toggle-inspector": []
}>()

const windowFocused = ref(document.hasFocus())

function syncWindowFocus(): void {
  windowFocused.value = document.hasFocus()
}

onMounted(() => {
  window.addEventListener("focus", syncWindowFocus)
  window.addEventListener("blur", syncWindowFocus)
})

onBeforeUnmount(() => {
  window.removeEventListener("focus", syncWindowFocus)
  window.removeEventListener("blur", syncWindowFocus)
})
</script>

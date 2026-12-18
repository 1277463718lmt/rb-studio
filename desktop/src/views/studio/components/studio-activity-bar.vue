<template>
  <aside class="activity-bar" aria-label="编辑模块">
    <div ref="main" class="activity-main">
      <button
        v-for="module in visibleModules"
        :key="module.id"
        class="activity-item"
        :class="{ active: activeModuleId === module.id }"
        :aria-current="activeModuleId === module.id"
        type="button"
        :title="module.label"
        :aria-label="module.label"
        @click="$emit('select', module.id)"
      >
        <AppIcon :name="module.icon" />
        <span>{{ module.short }}</span>
      </button>
      <div
        v-if="overflow.length"
        class="menu activity-more"
        @focusout="handleFocusOut"
        @keydown.esc.stop.prevent="closeMenu"
      >
        <button
          ref="trigger"
          class="activity-item"
          :class="{ active: activeOverflow || open }"
          type="button"
          :title="activeOverflow ? `更多模块 · ${activeOverflow.label}` : '更多模块'"
          aria-label="更多模块"
          aria-haspopup="menu"
          :aria-expanded="open"
          @click="open ? closeMenu() : showMenu()"
          @keydown.down.prevent="showMenu(0)"
          @keydown.up.prevent="showMenu(overflow.length - 1)"
        >
          <AppIcon name="more" />
        </button>
        <div
          v-if="open"
          ref="menu"
          class="menu-popover activity-menu"
          role="menu"
          aria-label="更多模块"
          @keydown.down.prevent="moveFocus(1)"
          @keydown.up.prevent="moveFocus(-1)"
          @keydown.home.prevent="focusItem(0)"
          @keydown.end.prevent="focusItem(overflow.length - 1)"
        >
          <button
            v-for="module in overflow"
            :key="module.id"
            class="menu-action"
            type="button"
            role="menuitemradio"
            :aria-checked="activeModuleId === module.id"
            tabindex="-1"
            @click="selectModule(module.id)"
          >
            <AppIcon :name="module.icon" />
            {{ module.label }}
          </button>
        </div>
      </div>
    </div>
    <div class="activity-footer">
      <button
        ref="about"
        class="activity-item"
        type="button"
        title="关于"
        aria-label="关于"
        @click="$emit('about')"
      >
        <AppIcon name="info" />
        <span>关于</span>
      </button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue"
import type { EditorModule } from "@/types"

defineOptions({
  name: "StudioActivityBar",
})

const props = defineProps<{ modules: EditorModule[]; activeModuleId: string; open: boolean }>()
const emit = defineEmits<{ select: [moduleId: string]; about: []; toggleMenu: []; closeMenu: [] }>()
const main = useTemplateRef<HTMLDivElement>("main")
const about = useTemplateRef<HTMLButtonElement>("about")
const trigger = useTemplateRef<HTMLButtonElement>("trigger")
const menu = useTemplateRef<HTMLDivElement>("menu")
const capacity = ref(props.modules.length)
const visibleCount = computed(() => capacity.value >= props.modules.length ? props.modules.length : Math.max(0, capacity.value - 1))
const visibleModules = computed(() => props.modules.slice(0, visibleCount.value))
const overflow = computed(() => props.modules.slice(visibleCount.value))
const activeOverflow = computed(() => overflow.value.find(module => module.id === props.activeModuleId))

function measure(): void {
  if (!main.value || !about.value?.offsetHeight) return
  const slots = Math.floor(main.value.clientHeight / about.value.offsetHeight)
  if (slots !== capacity.value && props.open) closeMenu()
  capacity.value = slots
}

const observer = new ResizeObserver(measure)
onMounted(() => {
  measure()
  if (main.value) observer.observe(main.value)
  if (about.value) observer.observe(about.value)
})
onBeforeUnmount(() => observer.disconnect())

async function showMenu(index = Math.max(0, overflow.value.findIndex(module => module.id === props.activeModuleId))): Promise<void> {
  if (!props.open) emit("toggleMenu")
  await nextTick()
  focusItem(index)
}

function focusItem(index: number): void {
  const button = menu.value?.children.item(index)
  if (button instanceof HTMLButtonElement) button.focus()
}

function moveFocus(step: number): void {
  if (!menu.value) return
  const index = Array.from(menu.value.children).findIndex(item => item === document.activeElement)
  focusItem((index + step + overflow.value.length) % overflow.value.length)
}

function handleFocusOut(event: FocusEvent): void {
  if (event.currentTarget instanceof HTMLElement && event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
  if (props.open) emit("closeMenu")
}

function closeMenu(): void {
  emit("closeMenu")
  trigger.value?.focus()
}

function selectModule(id: string): void {
  emit("select", id)
  trigger.value?.focus()
}
</script>

<template>
  <div
    class="tab-bar"
    :class="{
      'has-overflow': overflowLeft || overflowRight,
      'has-overflow-left': overflowLeft,
      'has-overflow-right': overflowRight,
    }"
  >
    <nav
      ref="strip" class="tab-strip" aria-label="打开的标签"
      @wheel="scrollTabs" @scroll="handleScroll" @contextmenu.self.prevent="showMenu($event)"
    >
      <div
        v-for="tab in tabs"
        :key="tab.id"
        class="editor-tab"
        :class="{ active: activeId === tab.id, preview: tab.preview, dirty: tab.dirty }"
        @contextmenu.prevent="showMenu($event, tab.id)"
        @mousedown.middle.prevent
        @auxclick.middle.prevent="$emit('close', tab.id)"
      >
        <button
          type="button"
          class="editor-tab-label"
          aria-haspopup="menu"
          :aria-expanded="context?.id === tab.id"
          :aria-current="activeId === tab.id"
          :title="tab.label + (tab.preview ? ' · 预览，双击保留' : '') + (tab.dirty ? ' · 未保存' : '')"
          @click="$emit('activate', tab.id)"
          @dblclick="$emit('keep', tab.id)"
        >
          <AppIcon :name="tab.icon" />
          <span>{{ tab.label }}</span>
        </button>
        <button
          class="editor-tab-close"
          type="button"
          :aria-label="`关闭 ${tab.label}`"
          :title="tab.dirty ? '关闭标签（有未保存修改）' : '关闭标签'"
          @click="$emit('close', tab.id)"
        >
          <AppIcon name="close" />
        </button>
      </div>
    </nav>
    <button
      v-if="overflowLeft || overflowRight"
      ref="listTrigger"
      class="tab-overflow-trigger"
      type="button"
      title="查看全部已打开标签"
      aria-label="查看全部已打开标签"
      aria-haspopup="menu"
      :aria-expanded="Boolean(listMenu)"
      @click="toggleListMenu"
    >
      <AppIcon name="chevron-down" />
    </button>
  </div>
  <div
    v-if="context" ref="menu" class="menu-popover tab-context-menu" role="menu" aria-label="标签操作"
    :style="{ left: `${context.left}px`, top: `${context.top}px` }"
    @contextmenu.prevent @keydown="handleMenuKey" @focusout="onFocusOut"
  >
    <template v-for="action in actions" :key="action.label">
      <div v-if="action.separator" class="menu-separator" role="separator"></div>
      <button
        class="menu-action" type="button" role="menuitem" tabindex="-1"
        :disabled="!action.ids.length" :title="action.ids.length ? undefined : action.reason"
        @click="runAction(action)"
      >
        {{ action.label }}
        <span v-if="action.shortcut" class="menu-shortcut">{{ action.shortcut }}</span>
      </button>
    </template>
  </div>
  <div
    v-if="listMenu" ref="listPopover" class="menu-popover tab-list-menu" role="menu" aria-label="已打开标签列表"
    :style="{ left: `${listMenu.left}px`, top: `${listMenu.top}px` }"
    @keydown="handleListKey" @focusout="onListFocusOut"
  >
    <button
      v-for="tab in tabs"
      :key="tab.id"
      class="menu-action"
      :class="{ active: tab.id === activeId, dirty: tab.dirty }"
      type="button"
      role="menuitem"
      tabindex="-1"
      :title="tab.label + (tab.dirty ? ' · 未保存' : '')"
      @click="selectFromList(tab.id)"
    >
      <AppIcon :name="tab.icon" />
      <span>{{ tab.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect, watchPostEffect } from "vue"
import type { EditorResource } from "@/types"

defineOptions({
  name: "WorkspaceTabs",
})

const props = defineProps<{ tabs: EditorResource[]; activeId: string }>()
const emit = defineEmits<{ activate: [id: string]; keep: [id: string]; close: [ids: string | string[]] }>()
const strip = ref<HTMLElement>()
const menu = ref<HTMLElement>()
const listTrigger = ref<HTMLButtonElement>()
const listPopover = ref<HTMLElement>()
const context = ref<{ id?: string; left: number; top: number }>()
const listMenu = ref<{ left: number; top: number }>()
const overflowLeft = ref(false)
const overflowRight = ref(false)

interface TabAction {
  label: string
  ids: string[]
  reason?: string
  shortcut?: string
  separator?: boolean
  keep?: boolean
}

const actions = computed(() => {
  const items: TabAction[] = []
  if (!context.value) return items
  const ids = props.tabs.map(tab => tab.id)
  const index = props.tabs.findIndex(tab => tab.id === context.value?.id)
  const target = props.tabs[index]
  if (target) {
    if (target.preview) items.push({ label: "保留标签", ids: [target.id], keep: true })
    items.push(
      { label: "关闭标签", ids: [target.id], shortcut: target.id === props.activeId ? "Ctrl+W" : undefined, separator: target.preview },
      { label: "关闭其他标签", ids: ids.filter(id => id !== target.id), reason: "没有其他标签" },
      { label: "关闭左侧标签", ids: ids.slice(0, index), reason: "左侧没有标签" },
      { label: "关闭右侧标签", ids: ids.slice(index + 1), reason: "右侧没有标签" },
    )
  }
  items.push(
    { label: "关闭已保存的标签", ids: props.tabs.filter(tab => !tab.dirty).map(tab => tab.id), separator: Boolean(target), reason: "所有标签均有未保存修改" },
    { label: "关闭所有标签", ids },
  )
  return items
})

function updateOverflow(): void {
  const element = strip.value
  if (!element) {
    overflowLeft.value = false
    overflowRight.value = false
    return
  }
  overflowLeft.value = element.scrollLeft > 1
  overflowRight.value = element.scrollLeft + element.clientWidth < element.scrollWidth - 1
}

function dismiss(): void {
  context.value = undefined
}

function dismissList(): void {
  listMenu.value = undefined
}

function handleScroll(): void {
  dismiss()
  updateOverflow()
}

function outside(event: PointerEvent): void {
  if (event.target instanceof Node && !menu.value?.contains(event.target)) dismiss()
}

function outsideList(event: PointerEvent): void {
  if (event.target instanceof Node && !listPopover.value?.contains(event.target) && !listTrigger.value?.contains(event.target)) {
    dismissList()
  }
}

function onFocusOut(event: FocusEvent): void {
  if (event.relatedTarget instanceof Node && !menu.value?.contains(event.relatedTarget)) dismiss()
}

function onListFocusOut(event: FocusEvent): void {
  if (event.relatedTarget instanceof Node && !listPopover.value?.contains(event.relatedTarget) && !listTrigger.value?.contains(event.relatedTarget)) {
    dismissList()
  }
}

watch(() => props.activeId, () => {
  dismiss()
  dismissList()
})

watchEffect(onCleanup => {
  if (!context.value) return
  const controller = new AbortController()
  const { signal } = controller
  window.addEventListener("pointerdown", outside, { capture: true, signal })
  window.addEventListener("blur", dismiss, { signal })
  window.addEventListener("resize", dismiss, { signal })
  onCleanup(() => controller.abort())
})

watchEffect(onCleanup => {
  if (!listMenu.value) return
  const controller = new AbortController()
  const { signal } = controller
  window.addEventListener("pointerdown", outsideList, { capture: true, signal })
  window.addEventListener("blur", dismissList, { signal })
  window.addEventListener("resize", dismissList, { signal })
  onCleanup(() => controller.abort())
})

const observer = new ResizeObserver(updateOverflow)
onMounted(() => {
  if (strip.value) observer.observe(strip.value)
  updateOverflow()
})
onBeforeUnmount(() => observer.disconnect())

async function showMenu(event: MouseEvent, id?: string): Promise<void> {
  dismissList()
  const bounds = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const keyboard = !event.clientX && !event.clientY
  context.value = { id, left: keyboard ? bounds.left : event.clientX, top: keyboard ? bounds.bottom : event.clientY }
  await nextTick()
  const element = menu.value
  if (!element || !context.value) return
  context.value.left = Math.max(0, Math.min(context.value.left, window.innerWidth - element.offsetWidth))
  context.value.top = Math.max(0, Math.min(context.value.top, window.innerHeight - element.offsetHeight))
  element.querySelector<HTMLButtonElement>("button:enabled")?.focus({ preventScroll: true })
}

async function toggleListMenu(): Promise<void> {
  if (listMenu.value) {
    dismissList()
    return
  }
  dismiss()
  const trigger = listTrigger.value
  if (!trigger) return
  const bounds = trigger.getBoundingClientRect()
  listMenu.value = { left: bounds.right - 248, top: bounds.bottom + 4 }
  await nextTick()
  const element = listPopover.value
  if (!element || !listMenu.value) return
  listMenu.value.left = Math.max(4, Math.min(listMenu.value.left, window.innerWidth - element.offsetWidth - 4))
  listMenu.value.top = Math.max(4, Math.min(listMenu.value.top, window.innerHeight - element.offsetHeight - 4))
  const target = element.querySelector<HTMLButtonElement>("button.active") ?? element.querySelector<HTMLButtonElement>("button")
  target?.focus({ preventScroll: true })
}

function selectFromList(id: string): void {
  dismissList()
  emit("activate", id)
}

function focusTab(id: string): void {
  const index = props.tabs.findIndex(tab => tab.id === id)
  strip.value?.children.item(index)?.querySelector<HTMLButtonElement>(".editor-tab-label")?.focus({ preventScroll: true })
}

function handleMenuKey(event: KeyboardEvent): void {
  if (event.key === "Escape" || event.key === "Tab") {
    const id = context.value?.id ?? props.activeId
    dismiss()
    focusTab(id)
    if (event.key === "Escape") event.preventDefault()
    return
  }
  if (!menu.value || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return
  event.preventDefault()
  const buttons = Array.from(menu.value.querySelectorAll<HTMLButtonElement>("button:enabled"))
  const index = buttons.findIndex(button => button === document.activeElement)
  const step = event.key === "ArrowDown" ? 1 : -1
  const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + step + buttons.length) % buttons.length
  buttons[next]?.focus()
}

function handleListKey(event: KeyboardEvent): void {
  if (event.key === "Escape" || event.key === "Tab") {
    dismissList()
    listTrigger.value?.focus({ preventScroll: true })
    if (event.key === "Escape") event.preventDefault()
    return
  }
  if (!listPopover.value || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return
  event.preventDefault()
  const buttons = Array.from(listPopover.value.querySelectorAll<HTMLButtonElement>("button:enabled"))
  const index = buttons.findIndex(button => button === document.activeElement)
  const step = event.key === "ArrowDown" ? 1 : -1
  const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + step + buttons.length) % buttons.length
  buttons[next]?.focus()
}

async function runAction(action: TabAction): Promise<void> {
  const target = context.value?.id
  dismiss()
  if (action.keep && target) emit("keep", target)
  else emit("close", action.ids)
  await nextTick()
  focusTab(props.activeId)
}

watchPostEffect(() => {
  const index = props.tabs.findIndex(tab => tab.id === props.activeId)
  if (index >= 0) strip.value?.children.item(index)?.scrollIntoView({ block: "nearest", inline: "nearest" })
  updateOverflow()
})

function scrollTabs(event: WheelEvent): void {
  if (!strip.value || event.deltaX || !event.deltaY) return
  event.preventDefault()
  strip.value.scrollLeft += event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 32 : 1)
  updateOverflow()
}
</script>

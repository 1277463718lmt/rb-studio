import { computed, nextTick, onBeforeUnmount, onMounted, ref, type Ref } from "vue"
import { cellSize } from "@/core/map/map-renderer"

export const mapZoomScales = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 3.5, 4]

export function useMapZoom(surfaceRef: Ref<HTMLElement | undefined>, dimensions: () => { width: number; height: number }) {
  const viewport = ref<HTMLDivElement>()
  const zoom = ref(0)
  const pan = ref<{ pointerId: number; left: number; top: number } | null>(null)
  let wheelDelta = 0
  let lastWheel = 0
  const available = ref({ width: 0, height: 0 })
  const size = computed(() => zoom.value ? zoom.value * cellSize : Math.max(1, Math.floor(Math.min(
    available.value.width / dimensions().width, available.value.height / dimensions().height, cellSize * 4,
  ))))

  async function stepZoom(increase: boolean, clientX: number, clientY: number): Promise<void> {
    const surface = surfaceRef.value
    const container = viewport.value
    if (!surface || !container || !surface.clientWidth || !surface.clientHeight) return
    const current = size.value / cellSize
    const next = increase ? mapZoomScales.find(scale => scale > current) : [...mapZoomScales].reverse().find(scale => scale < current)
    if (!next) return
    const before = surface.getBoundingClientRect()
    const anchorX = Math.max(0, Math.min(before.width, clientX - before.left)) / before.width
    const anchorY = Math.max(0, Math.min(before.height, clientY - before.top)) / before.height
    zoom.value = next
    await nextTick()
    if (surface.clientWidth !== dimensions().width * size.value) await new Promise(resolve => requestAnimationFrame(resolve))
    const after = surface.getBoundingClientRect()
    container.scrollLeft += after.left + after.width * anchorX - clientX
    container.scrollTop += after.top + after.height * anchorY - clientY
  }

  function onWheel(event: WheelEvent): void {
    if (!event.deltaY || !surfaceRef.value) return
    event.preventDefault()
    if (pan.value) return
    if (event.timeStamp - lastWheel > 180 || wheelDelta * event.deltaY < 0) wheelDelta = 0
    lastWheel = event.timeStamp
    wheelDelta += event.deltaY
    if (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(wheelDelta) < 32) return
    stepZoom(wheelDelta < 0, event.clientX, event.clientY)
    wheelDelta = 0
  }

  function onZoomKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.altKey || event.metaKey || !["+", "=", "-", "0"].includes(event.key)) return
    event.preventDefault()
    if (event.key === "0") {
      zoom.value = 0
      return
    }
    const bounds = viewport.value!.getBoundingClientRect()
    stepZoom(event.key !== "-", bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
  }

  function startPan(event: PointerEvent): void {
    const container = viewport.value!
    if (container.scrollWidth <= container.clientWidth && container.scrollHeight <= container.clientHeight) return
    container.setPointerCapture(event.pointerId)
    pan.value = { pointerId: event.pointerId, left: container.scrollLeft + event.clientX, top: container.scrollTop + event.clientY }
  }

  function movePan(event: PointerEvent): void {
    if (pan.value?.pointerId !== event.pointerId) return
    viewport.value?.scrollTo(pan.value.left - event.clientX, pan.value.top - event.clientY)
  }

  const observer = new ResizeObserver(([bounds]) => {
    if (bounds && bounds.target.isConnected) available.value = { width: bounds.contentRect.width, height: bounds.contentRect.height }
  })
  onMounted(() => observer.observe(viewport.value!))
  onBeforeUnmount(() => observer.disconnect())

  return { viewport, zoom, size, pan, onWheel, onZoomKey, startPan, movePan }
}

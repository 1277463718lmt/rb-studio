<template>
  <canvas ref="canvas" :width="size" :height="size" role="img"></canvas>
</template>

<script setup lang="ts">
import { useTemplateRef, watchPostEffect } from "vue"

defineOptions({ name: "PixelImage" })

const props = defineProps<{
  pixels: Uint8ClampedArray<ArrayBuffer> | null
  size: number
}>()
const canvas = useTemplateRef<HTMLCanvasElement>("canvas")

watchPostEffect(() => {
  const context = canvas.value?.getContext("2d")
  if (!context) return
  const { pixels, size } = props
  if (pixels) context.putImageData(new ImageData(pixels, size, size), 0, 0)
  else context.clearRect(0, 0, size, size)
})
</script>

<template>
  <section class="pokemon-artwork" aria-label="图片预览">
    <div class="pokemon-artwork-heading editor-group-heading">
      <h2>图片预览</h2>
      <div v-if="available" class="pokemon-palette" role="group" aria-label="预览色板">
        <button type="button" :aria-pressed="!shiny" @click="shiny = false">普通</button>
        <button type="button" :aria-pressed="shiny" @click="shiny = true">闪光</button>
      </div>
    </div>
    <p v-if="!available" role="alert">当前物种图片或调色板不完整，无法替换或导出。</p>
    <template v-else>
      <div class="pokemon-frames">
        <figure v-for="group in sprites" :key="group.field">
          <div class="pokemon-frame">
            <PixelImage
              :size="group.size"
              :pixels="group.frames[frame[group.field]] ?? null"
              :aria-label="`${group.label} 第 ${frame[group.field] + 1} 帧`"
            />
          </div>
          <figcaption>
            <span>{{ group.label }}</span>
            <button
              v-if="group.frames.length > 1"
              type="button"
              :title="`切换${group.label}帧`"
              :aria-label="`切换${group.label}帧，当前第 ${frame[group.field] + 1} 帧，共 ${group.frames.length} 帧`"
              @click="frame[group.field] = (frame[group.field] + 1) % group.frames.length"
            >
              {{ frame[group.field] + 1 }}/{{ group.frames.length }}
            </button>
            <small v-else>1/1</small>
          </figcaption>
        </figure>
      </div>
      <div class="pokemon-artwork-actions">
        <div v-if="icon" class="pokemon-party">
          {{ icon.label }}
          <PixelImage
            v-for="(pixels, index) in icon.frames" :key="index" :size="icon.size" :pixels="pixels"
            :aria-label="`${icon.label} 第 ${index + 1} 帧`"
          />
        </div>
        <div class="pokemon-tools">
          <button class="editor-action" type="button" :disabled="busy || !!pending" @click="run('replace')">{{ pending === 'replace' ? '正在替换…' : '替换图片' }}</button>
          <button class="editor-action" type="button" :disabled="busy || !!pending" @click="run('export')">{{ pending === 'export' ? '正在导出…' : '导出图片' }}</button>
          <button v-if="changed" class="editor-action" type="button" :disabled="busy || !!pending" @click="restore">还原图片</button>
        </div>
      </div>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="notice" role="status">{{ notice }}</p>
      <p v-if="changed" class="pokemon-artwork-changes">已修改 {{ changed }}</p>
      <details>
        <summary>ZIP 图片规格</summary>
        <p>根目录包含 front.png、back.png、icon.png、normal.pal、shiny.pal。使用索引色 PNG，索引 0 透明。</p>
        <p v-for="group in groups" :key="group.field">{{ group.label }} · {{ group.size }}×{{ group.size }} · {{ group.frames.length }} 帧</p>
        <p>多帧从上到下排列，单帧自动复制。队伍图标沿用当前物种的共享色板。</p>
      </details>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import { artworkFields, artworkFrames, artworkLabels, selectArtwork, type PokemonArtwork } from "@/core/pokemon/artwork"
import type { Species } from "@/core/pokemon/stats"
import { exportPokemonArtwork, importPokemonArtwork } from "@/services/desktop"
import { resourceCode } from "@/utils/resource-code"

const props = defineProps<{ species: Species; artwork: PokemonArtwork; busy: boolean }>()
const emit = defineEmits<{ update: [value: PokemonArtwork] }>()
const available = computed(() => props.species.iconPalette && artworkFields.every(field => props.artwork[field]))
const changed = computed(() => artworkFields.filter(field => props.artwork[field] !== props.species.details[field]).map(field => artworkLabels[field]).join("、"))
const shiny = ref(false)
const frame = ref({ frontSprite: 0, backSprite: 0, partyIcon: 0 })
const groups = computed(() => artworkFrames(props.artwork, props.species.iconPalette, shiny.value))
const sprites = computed(() => groups.value.filter(group => group.field !== "partyIcon"))
const icon = computed(() => groups.value.find(group => group.field === "partyIcon"))
const pending = ref<"replace" | "export" | null>(null)
const error = ref("")
const notice = ref("")
let active = true
onBeforeUnmount(() => { active = false })
watch(() => props.artwork, () => { notice.value = error.value = "" })

function restore(): void {
  if (window.confirm("还原当前物种的全部图片和色板？可按 Ctrl+Z 撤销。")) emit("update", selectArtwork(props.species.details))
}

async function run(action: "replace" | "export"): Promise<void> {
  if (pending.value || props.busy) return
  const { species, artwork } = props
  pending.value = action
  notice.value = error.value = ""
  try {
    if (action === "export") {
      const result = await exportPokemonArtwork(species.id, artwork)
      if (!active || result.code === "CANCELED") return
      if (result.code !== "OK") throw new Error(result.message)
      notice.value = `已导出 ${result.data.name}`
      return
    }
    const result = await importPokemonArtwork(species.id)
    if (!active || result.code === "CANCELED") return
    if (result.code !== "OK") throw new Error(result.message)
    if (props.busy || species !== props.species || artwork !== props.artwork) throw new Error("工程状态已变化，请重新替换。")
    const replacement = result.data.artwork
    const fields = artworkFields.filter(field => replacement[field] !== artwork[field])
    if (!fields.length) notice.value = "图片和色板与当前内容一致"
    else if (window.confirm(`替换 ${resourceCode(species.id)} 的${fields.map(field => artworkLabels[field]).join("、")}？可按 Ctrl+Z 一次撤销。`)) {
      emit("update", replacement)
    }
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "图片操作失败。"
  } finally {
    pending.value = null
  }
}
</script>

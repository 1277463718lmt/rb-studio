import { computed, ref, watch } from "vue"

const groups = ref<Record<string, number[]>>({})
const key = "rb-studio.map-history.v1"
try {
  const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "{}")
  if (saved && typeof saved === "object") {
    for (const [name, ids] of Object.entries(saved)) {
      if (Array.isArray(ids) && ids.every(Number.isInteger)) groups.value[name] = ids
    }
  }
} catch {
  console.warn("无法读取地图收藏，已使用空列表。")
}
watch(groups, () => {
  try {
    localStorage.setItem(key, JSON.stringify(groups.value))
  } catch {
    console.warn("地图收藏仅在本次运行中保留。")
  }
}, { deep: true })

export function useMapHistory(scope: () => string) {
  const favorites = computed(() => groups.value[scope() + ":favorites"] ?? [])
  const recent = computed(() => groups.value[scope() + ":recent"] ?? [])
  function toggleFavorite(id: number) {
    const list = favorites.value
    groups.value[scope() + ":favorites"] = list.includes(id) ? list.filter(item => item !== id) : [id, ...list]
  }
  function remember(id: number) {
    groups.value[scope() + ":recent"] = [id, ...recent.value.filter(item => item !== id)].slice(0, 16)
  }
  return { favorites, recent, toggleFavorite, remember }
}

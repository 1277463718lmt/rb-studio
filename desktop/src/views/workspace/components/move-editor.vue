<template>
  <section class="move-editor" aria-label="技能数据">
    <div :key="selectedId" class="move-detail editor-sheet">
      <EditorHeading :id="selectedId" :title="moveLabel(session, selectedId)" :name="name">
        <span class="type-label"><TypeIcon :type-id="value('moveType')" />{{ moveTypes.get(value('moveType')) }}</span>
        <span class="move-split-label"><MoveSplitIcon :split="value('split')" />{{ moveSplits.get(value('split')) }}</span>
        <template #tools>
          <RestoreButton v-if="count" :disabled="busy" title="还原当前技能的全部修改" @click="restore" />
        </template>
      </EditorHeading>
      <div class="move-fields editor-groups">
        <EditorGroup
          v-for="group in groups" :key="group.title" :title="group.title"
          :class="group.layout" :advanced="group.advanced"
        >
          <GameTextRow
            v-if="group.layout === 'move-basic'"
            :field="moveNameField"
            :original="move.name"
            :value="name"
            :compare="compare"
            :busy="busy"
            @update="emit('edit', { id: selectedId, field: 'moveName', value: $event })"
          />
          <template v-if="group.layout === 'move-animation'">
            <EditorField
              class="editor-wide" label="动画来源" :value="animation" :original="selectedId"
              :original-label="moveLabel(session, selectedId)" :compare="compare" :busy="busy"
              @restore="updateAnimation(selectedId)"
            >
              <PokemonChoice
                title="选择技能动画" :options="moves" :value="animation" :busy="busy"
                skip-zero show-code @choose="updateAnimation"
              />
            </EditorField>
            <p class="editor-wide move-animation-note">
              复用底版中已有技能的战斗动画，只改变演出，不改变当前技能的战斗效果脚本。
            </p>
          </template>
          <template v-else-if="group.layout === 'move-learners'">
            <div class="editor-wide move-learners-bar">
              <div class="move-learners-tabs" role="group" aria-label="学习来源筛选">
                <button
                  type="button" class="editor-action" :aria-pressed="learnerSource === 'all'"
                  @click="learnerSource = 'all'"
                >
                  全部 · {{ learners.length }}
                </button>
                <button
                  type="button" class="editor-action" :aria-pressed="learnerSource === 'level'"
                  @click="learnerSource = 'level'"
                >
                  升级 · {{ levelLearnerCount }}
                </button>
                <button
                  type="button" class="editor-action" :aria-pressed="learnerSource === 'teach'"
                  @click="learnerSource = 'teach'"
                >
                  教学 · {{ teachLearnerCount }}
                </button>
              </div>
              <input
                v-if="learners.length" v-model="learnerQuery" type="search" aria-label="筛选可学习宝可梦"
                placeholder="筛选宝可梦名称或编号"
              />
            </div>
            <div v-if="filteredLearners.length" class="editor-wide move-learners-grid">
              <button
                v-for="entry in visibleLearners"
                :key="entry.id"
                type="button"
                class="move-learner-item"
                :title="`打开 ${entry.label}（${entry.method}）`"
                @click="emit('locate', { module: 'pokemon', id: entry.id })"
              >
                <PixelImage :pixels="session.pokemonIcon(entry.id)" :size="pokemonIconSize" aria-hidden="true" />
                <span>{{ entry.label }}</span>
                <small>{{ entry.method }}</small>
              </button>
            </div>
            <p v-else class="editor-wide move-animation-note">
              {{ learners.length ? '当前筛选条件下没有匹配的宝可梦。' : '当前工程中没有宝可梦通过升级或教学学习此技能。' }}
            </p>
            <button
              v-if="filteredLearners.length > learnerLimit" type="button" class="editor-action move-learners-more"
              @click="learnerLimit += 48"
            >
              显示更多（还有 {{ filteredLearners.length - learnerLimit }} 只）
            </button>
          </template>
          <template v-else>
            <template v-for="field in group.fields" :key="field.key">
              <EditorField
                v-if="field.key === 'flags'"
                class="editor-wide" :label="field.label" :value="value('flags')" :original="move.original.flags"
                :original-label="formatMoveFlags(move.original.flags)" :compare="compare" :busy="busy"
                @restore="update('flags', move.original.flags)"
              >
                <MoveFlagsEditor :value="value('flags')" :busy="busy" @update="update('flags', $event)" />
              </EditorField>
              <EditorField
                v-else-if="field.key === 'effect'"
                class="editor-wide" :label="field.label" :value="value('effect')" :original="move.original.effect"
                :original-label="field.options?.get(move.original.effect) ?? String(move.original.effect)"
                :compare="compare" :busy="busy" @restore="update('effect', move.original.effect)"
              >
                <PokemonChoice
                  title="选择技能效果" :options="effectOptions" :value="value('effect')" :busy="busy"
                  show-code @choose="update('effect', $event)"
                />
              </EditorField>
              <EditorNumberField
                v-else :field="field" :value="value(field.key)"
                :original="move.original[field.key]" :options="field.options" :minimum="field.key === 'priority' ? -128 : 0"
                :compare="compare" :busy="busy"
                @update="update(field.key, $event)"
              >
                <template v-if="field.key === 'moveType' || field.key === 'split'" #original="{ label }">
                  <span v-if="field.key === 'moveType'" class="type-label"><TypeIcon :type-id="move.original.moveType" />{{ label }}</span>
                  <span v-else class="move-split-label"><MoveSplitIcon :split="move.original.split" />{{ label }}</span>
                </template>
                <template v-if="field.key === 'moveType' || field.key === 'split'" #default>
                  <TypeSelect
                    v-if="field.key === 'moveType'" :value="value('moveType')" :label="field.label"
                    :busy="busy" show-code @choose="update('moveType', $event)"
                  />
                  <div v-else class="move-split-select">
                    <MoveSplitIcon :split="value('split')" />
                    <select
                      :value="value('split')" :aria-label="field.label" :disabled="busy"
                      @change="update('split', Number(($event.target as HTMLSelectElement).value))"
                    >
                      <option v-for="[code, label] in field.options" :key="code" :value="code">
                        <MoveSplitIcon :split="code" />{{ label }}
                      </option>
                    </select>
                  </div>
                </template>
              </EditorNumberField>
            </template>
          </template>
        </EditorGroup>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import effectNames from "@/assets/translations/zh-CN/move-effects.json"
import MoveSplitIcon from "@/components/move-split-icon/index.vue"
import PixelImage from "@/components/pixel-image/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { normalizeSearch } from "@/composables/use-resource-filters"
import { formatMoveFlags } from "@/core/move/move-flags"
import { moveFields, moveNameField, moveSplits, moveTypes, type MoveField } from "@/core/move/moves"
import { pokemonIconSize } from "@/core/pokemon/artwork"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import type { WildLocation } from "@/types/wild-location"
import { moveLabel } from "@/utils/move-name"
import { pokemonLabel, translatedPokemonName } from "@/utils/pokemon-name"
import { resourceCode } from "@/utils/resource-code"
import EditorGroup from "./editor-group.vue"
import EditorField from "./editor-field.vue"
import EditorHeading from "./editor-heading.vue"
import { useEditorTools } from "../composables/use-editor-tools"
import EditorNumberField from "./editor-number-field.vue"
import GameTextRow from "./game-text-row.vue"
import MoveFlagsEditor from "./move-flags.vue"
import PokemonChoice from "./pokemon-choice.vue"
import TypeSelect from "./type-select.vue"
import { usePokemonOptions, type PokemonOption } from "../composables/use-pokemon-options"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: ProjectEdit]; locate: [target: WildLocation] }>()
const move = computed(() => props.session.getMove(props.selectedId))
const name = computed(() => props.session.moveName(props.selectedId))
const { moves } = usePokemonOptions(props)
const animation = computed(() => props.session.moveAnimation(props.selectedId))
const { compare, count } = useEditorTools()
const learnerSource = ref<"all" | "level" | "teach">("all")
const learnerQuery = ref("")
const learnerLimit = ref(36)
const effects = new Map(Object.entries(effectNames).map(([code, label]) => [Number(code), label]))
const effectOptions: PokemonOption[] = Array.from(effects, ([id, label]) => ({
  id,
  label,
  name: "",
  keywords: normalizeSearch(`${id} ${resourceCode(id)} ${label}`),
}))
const fields = moveFields.map(field => {
  const choices = field.key === "effect" ? effects : "choices" in field ? field.choices : undefined
  const options = choices && new Map([...choices].map(([code, label]) => [code, `${code} · ${label}`]))
  return { ...field, options }
})
const groups: { title: string; layout?: string; advanced?: string; fields: ReturnType<typeof rows> }[] = [
  { title: "基本信息", layout: "move-basic", fields: rows("target", "moveType", "split") },
  { title: "战斗参数", layout: "move-stats", fields: rows("power", "accuracy", "pp", "priority") },
  { title: "技能效果", fields: rows("effect", "secondaryEffectChance", "argument") },
  { title: "战斗动画", layout: "move-animation", fields: [] },
  { title: "高级参数", advanced: "标志位、Z 招式威力与效果", fields: rows("flags", "zMovePower", "zMoveEffect") },
  { title: "可学习宝可梦", layout: "move-learners", fields: [] },
]

interface MoveLearner {
  id: number
  label: string
  keywords: string
  byLevel: number[]
  byTeach: boolean
  method: string
}

const learners = computed<MoveLearner[]>(() => {
  const moveId = props.selectedId
  const list: MoveLearner[] = []
  for (const entry of props.session.species) {
    const levelMoves = props.session.speciesValue(entry.id, "levelMoves")
    const byLevel: number[] = []
    for (let index = 0; index < levelMoves.length; index += 2) {
      if (levelMoves[index] === moveId) byLevel.push(levelMoves[index + 1]!)
    }
    const byTeach = props.session.speciesValue(entry.id, "teachMoves").includes(moveId)
    if (!byLevel.length && !byTeach) continue
    const label = pokemonLabel(props.session, entry.id)
    const parts: string[] = []
    if (byLevel.length) parts.push(`Lv.${byLevel.join("/")}`)
    if (byTeach) parts.push("教学")
    const keywords = normalizeSearch(`${resourceCode(entry.id)} ${label} ${entry.name} ${translatedPokemonName(entry.name, entry.id)}`)
    list.push({ id: entry.id, label, keywords, byLevel, byTeach, method: parts.join(" · ") })
  }
  return list
})

const levelLearnerCount = computed(() => learners.value.filter(entry => entry.byLevel.length > 0).length)
const teachLearnerCount = computed(() => learners.value.filter(entry => entry.byTeach).length)
const filteredLearners = computed(() => {
  const text = normalizeSearch(learnerQuery.value.trim())
  return learners.value.filter(entry => {
    if (learnerSource.value === "level" && !entry.byLevel.length) return false
    if (learnerSource.value === "teach" && !entry.byTeach) return false
    return !text || entry.keywords.includes(text)
  })
})
const visibleLearners = computed(() => filteredLearners.value.slice(0, learnerLimit.value))

watch([() => props.selectedId, learnerSource, learnerQuery], () => {
  learnerLimit.value = 36
})

function rows(...keys: MoveField[]) {
  return keys.map(key => fields.find(field => field.key === key)!)
}

function value(field: MoveField): number {
  return props.session.moveValue(props.selectedId, field)
}

function restore(): void {
  if (window.confirm(`将「${moveLabel(props.session, props.selectedId)}」的 ${count.value} 处修改全部还原到底版？可按 Ctrl+Z 撤销。`)) {
    emit("edit", { id: props.selectedId, field: "restoreMove" })
  }
}

function update(field: MoveField, nextValue: number): void {
  emit("edit", { id: props.selectedId, field, value: nextValue })
}

function updateAnimation(sourceId: number): void {
  emit("edit", { id: props.selectedId, field: "animation", value: sourceId })
}
</script>

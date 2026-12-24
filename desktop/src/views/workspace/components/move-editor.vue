<template>
  <section class="move-editor" aria-label="技能数据">
    <div :key="selectedId" class="move-detail editor-sheet">
      <EditorHeading :id="selectedId" v-model:compare="compare" :title="moveLabel(session, selectedId)" :name="name">
        <span class="type-label"><TypeIcon :type-id="value('moveType')" />{{ moveTypes.get(value('moveType')) }}</span>
        <span class="move-split-label"><MoveSplitIcon :split="value('split')" />{{ moveSplits.get(value('split')) }}</span>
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
              <EditorNumberField
                v-else :field="field" :value="value(field.key)"
                :original="move.original[field.key]" :options="field.options" :minimum="field.key === 'priority' ? -128 : 0"
                :compare="compare" :busy="busy" :class="{ 'editor-wide': field.key === 'effect' }"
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
import { computed, ref } from "vue"
import effectNames from "@/assets/translations/zh-CN/move-effects.json"
import MoveSplitIcon from "@/components/move-split-icon/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { formatMoveFlags } from "@/core/move/move-flags"
import { moveFields, moveNameField, moveSplits, moveTypes, type MoveChange, type MoveField } from "@/core/move/moves"
import type { ProjectSession } from "@/core/project/session"
import { moveLabel } from "@/utils/move-name"
import EditorGroup from "./editor-group.vue"
import EditorField from "./editor-field.vue"
import EditorHeading from "./editor-heading.vue"
import EditorNumberField from "./editor-number-field.vue"
import GameTextRow from "./game-text-row.vue"
import MoveFlagsEditor from "./move-flags.vue"
import PokemonChoice from "./pokemon-choice.vue"
import TypeSelect from "./type-select.vue"
import { usePokemonOptions } from "../composables/use-pokemon-options"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: MoveChange] }>()
const move = computed(() => props.session.getMove(props.selectedId))
const name = computed(() => props.session.moveName(props.selectedId))
const { moves } = usePokemonOptions(props)
const animation = computed(() => props.session.moveAnimation(props.selectedId))
const compare = ref(false)
const effects = new Map(Object.entries(effectNames).map(([code, label]) => [Number(code), label]))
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
]

function rows(...keys: MoveField[]) {
  return keys.map(key => fields.find(field => field.key === key)!)
}

function value(field: MoveField): number {
  return props.session.moveValue(props.selectedId, field)
}

function update(field: MoveField, nextValue: number): void {
  emit("edit", { id: props.selectedId, field, value: nextValue })
}

function updateAnimation(sourceId: number): void {
  emit("edit", { id: props.selectedId, field: "animation", value: sourceId })
}
</script>

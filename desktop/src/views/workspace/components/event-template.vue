<template>
  <ElDialog v-model="visible" title="事件模板" width="min(560px, 95vw)">
    <form @submit.prevent="submit">
      <fieldset class="trainer-fields" :disabled="busy">
        <label>模板
          <select :value="draft.kind" @change="changeKind">
            <option v-for="(name, key) in templates" :key="key" :value="key">{{ name }}</option>
          </select>
        </label>
        <label>事件 Flag<input v-model.number="eventFlag" type="number" :min="options.pickup ? 1 : 0" max="4095" required /></label>
        <label v-if="options.flag">领取 Flag<input v-model.number="draft.flag" type="number" min="1" max="4095" required /></label>
        <label v-if="options.battle">训练家
          <PokemonChoice
            title="模板训练家" :options="trainers" :value="trainer" :busy="busy" show-code
            @choose="trainer = $event"
          />
        </label>
        <label v-if="options.pickup || draft.kind === 'prize' || options.gift">{{ options.gift ? '携带道具' : '道具' }}
          <PokemonChoice
            title="模板道具" :options="items" :value="draft.item" :busy="busy" :skip-zero="!options.gift"
            @choose="draft.item = $event"
          />
        </label>
        <label v-if="options.pickup || draft.kind === 'prize'">数量<input v-model.number="draft.quantity" type="number" min="1" max="999" required /></label>
        <label v-if="options.gift">等级<input v-model.number="draft.level" type="number" min="1" max="100" required /></label>
      </fieldset>
      <div v-if="options.gift || options.teach" class="studio-line template-pool">
        <strong>{{ options.teach ? '教学技能' : '赠送宝可梦' }}</strong>
        <PokemonChoice
          v-for="(id, index) in draft.choices" :key="index" :title="options.teach ? '选择技能' : '选择宝可梦'"
          :options="options.teach ? moves : species" :value="id" :busy="busy" skip-zero @choose="draft.choices[index] = $event"
        />
        <template v-if="options.multiple">
          <button type="button" class="editor-action" :disabled="draft.choices.length >= (options.teach ? 10 : 32)" @click="draft.choices.push(1)">添加选项</button>
          <button type="button" class="editor-action" :disabled="draft.choices.length <= 1" @click="draft.choices.pop()">移除末项</button>
        </template>
      </div>
      <strong v-if="!options.pickup" class="tree-heading">对话文本</strong>
      <fieldset v-if="!options.pickup" class="event-fields" :disabled="busy">
        <label v-if="draft.kind !== 'battle'">{{ options.battle ? '开战对话' : '介绍对话' }}<textarea v-model="draft.intro" required></textarea></label>
        <label v-if="options.battle">战败对话<textarea v-model="draft.defeat" required></textarea></label>
        <label v-if="draft.kind !== 'tutor'">{{ options.teach ? '教学提示' : draft.kind === 'battle' ? '战后对话' : '已领取对话' }}<textarea v-model="draft.after" required></textarea></label>
      </fieldset>
      <p v-if="usedFlags.length" class="template-warning">其他对象也使用了 Flag：{{ usedFlags.join('、') }}。请核对是否应共用。</p>
      <small>对话使用游戏英文编码。对象之外的剧情 Flag 仍需手动核对。</small>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="studio-line">
        <button class="editor-action" type="submit" :disabled="busy">{{ current ? '更新模板' : '创建对象' }}</button>
        <button class="editor-action" type="button" @click="visible = false">取消</button>
      </div>
    </form>
  </ElDialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import { newTemplate, templates, templateOptions, validateTemplate, type ScriptTemplate, type TemplateKind } from "@/core/script/templates"
import type { MapEvent } from "@/core/event/events"
import type { ProjectSession } from "@/core/project/session"
import { useMapOptions } from "../composables/use-map-options"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import PokemonChoice from "./pokemon-choice.vue"

const props = defineProps<{ session: ProjectSession; current?: MapEvent; busy: boolean }>()
const emit = defineEmits<{ apply: [patch: Partial<MapEvent>] }>()
const visible = defineModel<boolean>({ required: true })
const draft = ref<ScriptTemplate>(props.current?.template ? { ...props.current.template, choices: [...props.current.template.choices] } : newTemplate("pickup"))
const { trainers } = useMapOptions(props)
const trainer = ref(props.current?.trainer || 1)
const eventFlag = ref(props.current?.flag ?? 0)
const options = computed(() => templateOptions(draft.value.kind))
const error = ref("")
const { species, moves, items } = usePokemonOptions(props)

const usedFlags = computed(() => {
  const ids = new Set([eventFlag.value, options.value.flag ? draft.value.flag : 0].filter(Boolean))
  const found = new Set<number>()
  for (const map of props.session.maps.byId.values()) {
    for (const event of map.events.object) {
      if (event === props.current) continue
      if (ids.has(event.flag)) found.add(event.flag)
      if (event.template && templateOptions(event.template.kind).flag && ids.has(event.template.flag)) found.add(event.template.flag)
    }
  }
  return Array.from(found)
})
function changeKind(event: Event) {
  draft.value = newTemplate((event.target as HTMLSelectElement).value as TemplateKind)
  error.value = ""
}
function submit() {
  const template = draft.value
  const id = options.value.battle ? trainer.value : 0
  try {
    validateTemplate(template, id, eventFlag.value)
    const graphic = template.kind === "pickup" ? 59 : template.kind === "stone" ? 77 : 11
    emit("apply", {
      template, trainer: id, flag: eventFlag.value, script: 0,
      graphic: props.current?.graphic ?? graphic, movement: props.current?.movement ?? 1,
      trainerType: id ? 1 : 0, sight: id ? props.current?.sight || 3 : 0,
    })
    visible.value = false
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "模板无效。"
  }
}
</script>

<template>
  <section class="pokemon-editor" aria-label="宝可梦数据">
    <nav class="pokemon-tabs" aria-label="宝可梦资料">
      <button v-for="tab in tabs" :key="tab" type="button" :aria-current="active === tab" @click="selectTab(tab)">{{ tab }}</button>
      <EditorTools :name="pokemonLabel(session, selectedId)" :code="resourceCode(selectedId)" />
    </nav>
    <header v-if="active !== '基础资料'" class="pokemon-header">
      <PixelImage v-if="sprite" :size="spriteSize" :pixels="sprite" :aria-label="species.name" />
      <strong>{{ pokemonLabel(session, selectedId) }}</strong>
      <small>{{ resourceCode(selectedId) }} · {{ species.name }}</small>
      <span class="pokemon-summary">
        <span v-for="typeId in types" :key="typeId" class="type-label"><TypeIcon :type-id="typeId" />{{ typeOptions[typeId]?.label }}</span>
        · 全国图鉴 {{ resourceCode(nationalId) }}<template v-if="mega"> · Mega 形态</template>
      </span>
    </header>
    <div ref="body" :key="selectedId" class="pokemon-body">
      <div v-if="active === '基础资料'" class="pokemon-profile">
        <section class="pokemon-details">
          <h2 class="editor-group-heading">基本信息</h2>
          <div class="editor-field"><span>物种编号</span><code>{{ resourceCode(selectedId) }}</code></div>
          <div class="editor-field"><span>中文名称</span><strong>{{ translatedPokemonName(species.name, selectedId) }}</strong></div>
          <EditorField label="原文名称" :original="species.name" :value="name" :busy="busy" @restore="update('speciesName', species.name)">
            <GameTextInput :field="nameField" :value="name" :busy="busy" @update="update('speciesName', $event)" />
          </EditorField>
          <EditorField
            label="属性" :value="typePair.join(',')" :original="originalTypes.join(',')"
            :original-label="originalTypeLabel" :busy="busy" @restore="updateTypes(originalTypes)"
          >
            <PokemonTypePicker :key="selectedId" :value="types" :busy="busy" @choose="updateTypes" />
          </EditorField>
          <EditorField
            :label="speciesLabels.mega" :value="mega" :original="species.details.mega" :busy="busy"
            :original-label="species.details.mega ? '开启' : '关闭'" @restore="update('mega', species.details.mega)"
          >
            <label class="pokemon-mega">
              <input
                type="checkbox" role="switch" :checked="!!mega" :disabled="busy" :aria-label="speciesLabels.mega"
                @change="update('mega', Number(($event.target as HTMLInputElement).checked))"
              />
              {{ mega ? '开启' : '关闭' }}
            </label>
          </EditorField>
          <details>
            <summary>属性与形态填写说明</summary>
            <p>点击属性可选择一到两种，只选一种即为单属性。先选的为第一属性。Mega 形态只标记当前物种，触发条件在原物种的「进化」中设置。</p>
          </details>
        </section>
        <PokemonArtworkPanel
          :species="species" :artwork="artwork" :busy="busy"
          @update="emit('edit', { id: selectedId, field: 'pokemonArtwork', value: $event })"
        />
        <PokemonStats :session="session" :selected-id="selectedId" :busy="busy" @edit="emit('edit', $event)" />
        <div class="pokemon-traits">
          <section v-for="group in traits" :key="group.title">
            <h2 class="editor-group-heading">{{ group.title }}</h2>
            <EditorField
              v-for="row in group.rows" :key="row.key" :label="row.label" :value="row.value" :original="row.original"
              :original-label="group.options[row.original]?.label" :busy="busy" @restore="update(row.key, row.original)"
            >
              <PokemonChoice :title="row.label" :options="group.options" :value="row.value" :busy="busy" @choose="update(row.key, $event)">
                <PixelImage v-if="group.withIcon && row.value" :size="itemIconSize" :pixels="session.itemIcon(row.value)" aria-hidden="true" />
              </PokemonChoice>
            </EditorField>
          </section>
        </div>
        <section v-for="group in growthGroups" :key="group.title" class="pokemon-growth">
          <h2 class="editor-group-heading">{{ group.title }}</h2>
          <EditorField
            v-for="row in group.rows" :key="row.key" :label="row.label" :value="row.value" :original="row.original"
            :original-label="row.choices?.get(row.original)" :busy="busy" @restore="update(row.key, row.original)"
          >
            <select
              v-if="row.choices" :aria-label="row.label" :value="row.value" :disabled="busy"
              :title="row.key === 'growthRate' ? '成长类型 · 满级所需累计经验值' : undefined"
              @change="update(row.key, Number(($event.target as HTMLSelectElement).value))"
            >
              <option v-for="[id, label] in row.choices" :key="id" :value="id">{{ label }}</option>
            </select>
            <input
              v-else type="number" min="0" :max="row.maximum" required
              :aria-label="row.label" :value="row.value" :disabled="busy"
              @change="commitNumber(row.key, $event)" @keydown.enter="($event.target as HTMLInputElement).blur()"
            />
          </EditorField>
        </section>
      </div>
      <div v-else-if="active === '图鉴资料'" class="pokemon-profile pokemon-dex">
        <section>
          <h2 class="editor-group-heading">图鉴编号<small>仅修改当前物种的关联</small></h2>
          <div class="pokemon-dex-fields">
            <EditorField
              :label="speciesLabels.nationalId" :original="species.dex" :value="nationalId" :busy="busy"
              :original-label="`${resourceCode(species.dex)} ${nationalDex[species.dex]?.label ?? ''}`" @restore="update('nationalId', species.dex)"
            >
              <PokemonChoice
                :title="speciesLabels.nationalId" :options="nationalDex" :value="nationalId" :busy="busy"
                show-code skip-zero @choose="update('nationalId', $event)"
              />
            </EditorField>
            <EditorField
              :label="speciesLabels.hoennId" :original="species.details.hoennId" :value="hoennId" :busy="busy"
              @restore="update('hoennId', species.details.hoennId)"
            >
              <input
                type="number" min="0" :max="profile.hoennCount" required
                :aria-label="speciesLabels.hoennId" :value="hoennId" :disabled="busy"
                @change="commitNumber('hoennId', $event)" @keydown.enter="($event.target as HTMLInputElement).blur()"
              />
              <small v-if="!hoennId">未收录</small>
            </EditorField>
          </div>
        </section>
        <section :key="nationalId">
          <h2 class="editor-group-heading">图鉴条目 <small>全国图鉴 {{ resourceCode(nationalId) }}</small></h2>
          <details v-if="linkedSpecies.length > 1" class="pokemon-dex-links">
            <summary>共用此条目的 {{ linkedSpecies.length }} 个物种将同步修改分类、身高、体重和描述</summary>
            <ul>
              <li v-for="entry in linkedSpecies" :key="entry.id" :aria-current="entry.id === selectedId">
                <PixelImage :pixels="session.pokemonIcon(entry.id)" :size="pokemonIconSize" aria-hidden="true" />
                <code>{{ resourceCode(entry.id) }}</code> {{ pokemonLabel(session, entry.id) }}
              </li>
            </ul>
          </details>
          <p v-else class="pokemon-dex-single">仅当前物种使用此条目</p>
          <div class="pokemon-dex-fields">
            <EditorField
              :label="categoryField.label" :original="dexOriginal.category" :value="category" :busy="busy"
              @restore="update('category', dexOriginal.category)"
            >
              <GameTextInput :field="categoryField" :value="category" :busy="busy" @update="update('category', $event)" />
            </EditorField>
            <div class="pokemon-metrics">
              <EditorField
                v-for="row in metrics" :key="row.key" :label="row.label" :value="row.value / 10" :original="row.original / 10"
                :busy="busy" @restore="update(row.key, row.original)"
              >
                <input
                  type="number" min="0" max="6553.5" step="0.1" required
                  :value="row.value / 10" :aria-label="`${row.label} (${row.unit})`"
                  :disabled="busy" @change="commitNumber(row.key, $event)" @keydown.enter="($event.target as HTMLInputElement).blur()"
                />
                <small>{{ row.unit }}</small>
              </EditorField>
            </div>
          </div>
          <EditorField
            class="pokemon-dex-description" :label="speciesLabels.dexDescription" :original="dexOriginal.dexDescription"
            :value="description" :busy="busy" @restore="update('dexDescription', dexOriginal.dexDescription)"
          >
            <GameTextInput :field="speciesTextFields.dexDescription" :value="description" :busy="busy" @update="update('dexDescription', $event)" />
          </EditorField>
        </section>
      </div>
      <PokemonEvolutions
        v-else-if="active === '进化'"
        :session="session"
        :selected-id="selectedId"
        :busy="busy"
        @update="update('evolutions', $event)"
      />
      <WildDistribution v-else-if="active === '分布地点'" :session="session" :species="selectedId" @locate="emit('locate', $event)" />
      <PokemonLearnsets
        v-else
        :session="session"
        :selected-id="selectedId"
        :busy="busy"
        :field="active === '升级技能' ? 'levelMoves' : 'teachMoves'"
        @edit="emit('edit', $event)"
        @fill-moves="emit('fillMoves')"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { itemIconSize } from "@/core/item/icon"
import { pokemonIconSize, renderFrame, spriteSize } from "@/core/pokemon/artwork"
import { growthFields, speciesLabels, speciesTextFields, type GrowthField, type SpeciesChange, type SpeciesField } from "@/core/pokemon/details"
import { profile } from "@/core/profiles/run-bun"
import type { ProjectEdit, ProjectSession } from "@/core/project/session"
import { pokemonLabel, translatedPokemonName } from "@/utils/pokemon-name"
import { resourceCode } from "@/utils/resource-code"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import GameTextInput from "./game-text-input.vue"
import PokemonArtworkPanel from "./pokemon-artwork-panel.vue"
import PokemonChoice from "./pokemon-choice.vue"
import PokemonEvolutions from "./pokemon-evolutions.vue"
import WildDistribution from "./wild-distribution.vue"
import type { WildLocation } from "@/types/wild-location"
import EditorField from "./editor-field.vue"
import EditorTools from "./editor-tools.vue"
import PokemonLearnsets from "./pokemon-learnsets.vue"
import PokemonStats from "./pokemon-stats.vue"
import PokemonTypePicker from "./pokemon-type-picker.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: ProjectEdit]; fillMoves: []; locate: [target: WildLocation] }>()
const tabs = ["基础资料", "图鉴资料", "升级技能", "可学习技能", "进化", "分布地点"] as const
const active = ref<typeof tabs[number]>("基础资料")
const body = ref<HTMLElement>()
const species = computed(() => props.session.getSpecies(props.selectedId))
const artwork = computed(() => props.session.pokemonArtwork(props.selectedId))
const sprite = computed(() => renderFrame(artwork.value.frontSprite, artwork.value.normalPalette))
const { types: typeOptions, ability, items, nationalDex } = usePokemonOptions(props)
const { speciesName: nameField, category: categoryField } = speciesTextFields
const name = computed(() => props.session.speciesValue(props.selectedId, "speciesName"))
const category = computed(() => props.session.speciesValue(props.selectedId, "category"))
const nationalId = computed(() => props.session.nationalId(props.selectedId))
const linkedSpecies = computed(() => props.session.species.filter(entry => props.session.nationalId(entry.id) === nationalId.value))
const description = computed(() => props.session.speciesValue(props.selectedId, "dexDescription"))
const dexOriginal = computed(() => props.session.getSpecies(nationalId.value).details)
const hoennId = computed(() => props.session.speciesValue(props.selectedId, "hoennId"))
const mega = computed(() => props.session.speciesValue(props.selectedId, "mega"))
const typePair = computed(() => [props.session.speciesValue(props.selectedId, "type1"), props.session.speciesValue(props.selectedId, "type2")])
const originalTypes = computed(() => [species.value.details.type1, species.value.details.type2])
const originalTypeLabel = computed(() => [...new Set(originalTypes.value)].map(id => typeOptions[id]?.label).join(" / "))
const traits = computed(() => [
  { title: "特性", rows: rows(["ability1", "ability2", "abilityHidden"]), options: ability, withIcon: false },
  { title: "携带道具", rows: rows(["itemCommon", "itemRare"]), options: items.value, withIcon: true },
])
const growthGroups = computed(() => [
  { title: "成长资料", rows: growthRows(["catchRate", "expYield", "friendship", "growthRate"]) },
  { title: "繁育资料", rows: growthRows(["genderRatio", "eggGroup1", "eggGroup2", "eggCycles"]) },
])
const metrics = computed(() => (["height", "weight"] as const).map(key => ({
  key, original: dexOriginal.value[key], value: props.session.speciesValue(props.selectedId, key),
  label: speciesLabels[key], unit: key === "height" ? "m" : "kg",
})))
const types = computed(() => [...new Set(typePair.value)])

function selectTab(tab: typeof tabs[number]): void {
  active.value = tab
  body.value?.scrollTo(0, 0)
}

function rows<Key extends "type1" | "type2" | "ability1" | "ability2" | "abilityHidden" | "itemCommon" | "itemRare" | GrowthField>(keys: Key[]) {
  return keys.map(key => ({
    key, label: speciesLabels[key], original: species.value.details[key], value: props.session.speciesValue(props.selectedId, key),
  }))
}

function growthRows(keys: GrowthField[]) {
  return rows(keys).map(row => {
    const definition = growthFields[row.key]
    return {
      ...row,
      choices: "choices" in definition ? definition.choices : undefined,
      maximum: "maximum" in definition ? definition.maximum : undefined,
    }
  })
}

function update(field: SpeciesField, value: SpeciesChange["value"]): void {
  emit("edit", { id: props.session.speciesKey(props.selectedId, field), field, value })
}

function updateTypes(value: readonly number[]): void {
  emit("edit", { id: props.selectedId, field: "pokemonTypes", value })
}

function commitNumber(field: "hoennId" | "height" | "weight" | GrowthField, event: Event): void {
  const input = event.target as HTMLInputElement
  const scale = field === "height" || field === "weight" ? 10 : 1
  update(field, input.valueAsNumber * scale)
  input.value = String(props.session.speciesValue(props.selectedId, field) / scale)
}
</script>

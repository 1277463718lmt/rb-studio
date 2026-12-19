<template>
  <section class="pokemon-editor" aria-label="宝可梦数据">
    <nav class="pokemon-tabs" aria-label="宝可梦资料">
      <button v-for="tab in tabs" :key="tab" type="button" :aria-current="active === tab" @click="active = tab">{{ tab }}</button>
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
    <div :key="selectedId" class="pokemon-body">
      <div v-if="active === '基础资料'" class="pokemon-profile">
        <section class="pokemon-details">
          <h2>基本信息</h2>
          <div class="pokemon-field"><span>物种编号</span><code>{{ resourceCode(selectedId) }}</code></div>
          <div class="pokemon-field"><span>中文名称</span><strong>{{ translatedPokemonName(species.name, selectedId) }}</strong></div>
          <PokemonField label="原文名称" :original="species.name" :value="name" :busy="busy" @restore="update('speciesName', species.name)">
            <GameTextInput :field="nameField" :value="name" :busy="busy" @update="update('speciesName', $event)" />
          </PokemonField>
          <div class="pokemon-field">
            <span>属性</span>
            <div class="pokemon-types" role="group" aria-label="属性">
              <PokemonField
                v-for="row in attributes" :key="row.key" :label="row.label" :value="row.value" :original="row.original"
                :original-label="typeOptions[row.original]?.label" :busy="busy" @restore="update(row.key, row.original)"
              >
                <TypeSelect :value="row.value" :busy="busy" :label="row.label" @choose="update(row.key, $event)" />
              </PokemonField>
            </div>
          </div>
          <PokemonField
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
          </PokemonField>
        </section>
        <PokemonArtworkPanel
          :species="species" :artwork="artwork" :busy="busy"
          @update="emit('edit', { id: selectedId, field: 'pokemonArtwork', value: $event })"
        />
        <PokemonStats :session="session" :selected-id="selectedId" :busy="busy" @edit="emit('edit', $event)" />
        <div class="pokemon-traits">
          <section v-for="group in traits" :key="group.title">
            <h2>{{ group.title }}</h2>
            <PokemonField
              v-for="row in group.rows" :key="row.key" :label="row.label" :value="row.value" :original="row.original"
              :original-label="group.options[row.original]?.label" :busy="busy" @restore="update(row.key, row.original)"
            >
              <PokemonChoice :title="row.label" :options="group.options" :value="row.value" :busy="busy" @choose="update(row.key, $event)">
                <PixelImage v-if="group.withIcon && row.value" :size="itemIconSize" :pixels="session.itemIcon(row.value)" aria-hidden="true" />
              </PokemonChoice>
            </PokemonField>
          </section>
        </div>
        <section class="pokemon-dex">
          <h2>图鉴资料<small>同一全国图鉴编号共享分类、身高和体重</small></h2>
          <div class="pokemon-dex-fields">
            <PokemonField
              :label="speciesLabels.nationalId" :original="species.dex" :value="nationalId" :busy="busy"
              :original-label="`${resourceCode(species.dex)} ${nationalDex[species.dex]?.label ?? ''}`" @restore="update('nationalId', species.dex)"
            >
              <PokemonChoice
                :title="speciesLabels.nationalId" :options="nationalDex" :value="nationalId" :busy="busy"
                show-code skip-zero @choose="update('nationalId', $event)"
              />
            </PokemonField>
            <PokemonField
              :label="speciesLabels.hoennId" :original="species.details.hoennId" :value="hoennId" :busy="busy"
              @restore="update('hoennId', species.details.hoennId)"
            >
              <input
                type="number" min="0" :max="profile.hoennCount" required
                :aria-label="speciesLabels.hoennId" :value="hoennId" :disabled="busy"
                @change="commitNumber('hoennId', $event)" @keydown.enter="($event.target as HTMLInputElement).blur()"
              />
              <small v-if="!hoennId">未收录</small>
            </PokemonField>
            <PokemonField
              :key="nationalId" :label="categoryField.label" :original="dexOriginal.category" :value="category" :busy="busy"
              @restore="update('category', dexOriginal.category)"
            >
              <GameTextInput :field="categoryField" :value="category" :busy="busy" @update="update('category', $event)" />
            </PokemonField>
            <div class="pokemon-metrics">
              <PokemonField
                v-for="row in metrics" :key="row.key" :label="row.label" :value="row.value / 10" :original="row.original / 10"
                :busy="busy" @restore="update(row.key, row.original)"
              >
                <input
                  type="number" min="0" max="6553.5" step="0.1" required
                  :value="row.value / 10" :aria-label="`${row.label} (${row.unit})`"
                  :disabled="busy" @change="commitNumber(row.key, $event)" @keydown.enter="($event.target as HTMLInputElement).blur()"
                />
                <small>{{ row.unit }}</small>
              </PokemonField>
            </div>
          </div>
          <details>
            <summary>属性与图鉴填写说明</summary>
            <p>单属性请将两个属性设为相同。丰缘编号为 0 表示未收录。Mega 形态只标记当前物种，触发条件在原物种的「进化」中设置。</p>
            <p>切换全国图鉴编号会显示对应图鉴资料，已编辑的资料保留在原编号下。</p>
          </details>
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
import { renderFrame, spriteSize } from "@/core/pokemon/artwork"
import { speciesLabels, speciesTextFields, type SpeciesChange, type SpeciesField } from "@/core/pokemon/details"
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
import PokemonField from "./pokemon-field.vue"
import PokemonLearnsets from "./pokemon-learnsets.vue"
import PokemonStats from "./pokemon-stats.vue"
import TypeSelect from "./type-select.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: ProjectEdit]; fillMoves: []; locate: [target: WildLocation] }>()
const tabs = ["基础资料", "升级技能", "可学习技能", "进化", "分布地点"] as const
const active = ref<typeof tabs[number]>("基础资料")
const species = computed(() => props.session.getSpecies(props.selectedId))
const artwork = computed(() => props.session.pokemonArtwork(props.selectedId))
const sprite = computed(() => renderFrame(artwork.value.frontSprite, artwork.value.normalPalette))
const { types: typeOptions, ability, items, nationalDex } = usePokemonOptions(props)
const nameField = speciesTextFields[0]!
const categoryField = speciesTextFields[1]!
const name = computed(() => props.session.speciesValue(props.selectedId, "speciesName"))
const category = computed(() => props.session.speciesValue(props.selectedId, "category"))
const nationalId = computed(() => props.session.nationalId(props.selectedId))
const dexOriginal = computed(() => props.session.getSpecies(nationalId.value).details)
const hoennId = computed(() => props.session.speciesValue(props.selectedId, "hoennId"))
const mega = computed(() => props.session.speciesValue(props.selectedId, "mega"))
const attributes = computed(() => rows(["type1", "type2"]))
const traits = computed(() => [
  { title: "特性", rows: rows(["ability1", "ability2", "abilityHidden"]), options: ability, withIcon: false },
  { title: "携带道具", rows: rows(["itemCommon", "itemRare"]), options: items.value, withIcon: true },
])
const metrics = computed(() => (["height", "weight"] as const).map(key => ({
  key, original: dexOriginal.value[key], value: props.session.speciesValue(props.selectedId, key),
  label: speciesLabels[key], unit: key === "height" ? "m" : "kg",
})))
const types = computed(() => [...new Set(attributes.value.map(row => row.value))])

function rows(keys: ("type1" | "type2" | "ability1" | "ability2" | "abilityHidden" | "itemCommon" | "itemRare")[]) {
  return keys.map(key => ({
    key, label: speciesLabels[key], original: species.value.details[key], value: props.session.speciesValue(props.selectedId, key),
  }))
}

function update(field: SpeciesField, value: SpeciesChange["value"]): void {
  emit("edit", { id: props.session.speciesKey(props.selectedId, field), field, value })
}

function commitNumber(field: "hoennId" | "height" | "weight", event: Event): void {
  const input = event.target as HTMLInputElement
  const scale = field === "hoennId" ? 1 : 10
  update(field, input.valueAsNumber * scale)
  input.value = String(props.session.speciesValue(props.selectedId, field) / scale)
}
</script>

<template>
  <section class="trainer-editor" aria-label="训练家资料">
    <header class="trainer-header">
      <div class="trainer-portrait">
        <PixelImage v-if="portrait" :pixels="portrait" :size="trainerPortraitSize" :aria-label="`${trainer.name} 的训练家立绘`" />
        <small v-else>暂无立绘</small>
      </div>
      <div class="trainer-title">
        <strong>{{ trainer.name }}</strong><code>{{ resourceCode(selectedId) }}</code>
        <span :title="areaLabel"><AppIcon name="map" />{{ areaLabel }}</span>
        <button v-if="modified" class="editor-action" :disabled="busy" @click="restore">还原训练家</button>
      </div>
      <fieldset class="trainer-fields" :disabled="busy">
        <label>名称<input :value="trainer.name" maxlength="11" @change="rename" /></label>
        <label>分类
          <select :value="trainer.category" @change="update({ category: numeric($event) })">
            <option v-for="(label, index) in categories" :key="index" :value="index">#{{ index }} · {{ label }}</option>
          </select>
        </label>
        <label>AI<input type="number" min="0" max="255" :value="trainer.ai" @change="update({ ai: numeric($event, trainer.ai) })" /></label>
        <label>立绘
          <select aria-label="立绘" :value="trainer.portrait" @change="update({ portrait: numeric($event) })">
            <option v-for="(label, index) in portraits" :key="index" :value="index">#{{ index }} · {{ label }}</option>
          </select>
        </label>
        <label>对战
          <select :value="Number(trainer.double)" @change="update({ double: Boolean(numeric($event)) })">
            <option value="0">单打</option><option value="1">双打</option>
          </select>
        </label>
      </fieldset>
    </header>
    <div class="trainer-toolbar">
      <h2 class="editor-group-heading">队伍 <small>{{ party.length }} / {{ partyLimit }}</small></h2>
      <button class="trainer-add" :disabled="busy || party.length >= partyLimit" :title="party.length >= partyLimit ? '队伍已满' : '添加队员'" @click="add">
        <AppIcon name="add" />添加队员
      </button>
      <button class="icon-button" :disabled="busy || slot === 0" title="前移队员" aria-label="前移队员" @click="move(-1)"><AppIcon name="arrow-left" /></button>
      <button class="icon-button" :disabled="busy || slot >= party.length - 1" title="后移队员" aria-label="后移队员" @click="move(1)"><AppIcon name="arrow-right" /></button>
      <button class="icon-button" :disabled="busy || party.length <= 1" :title="party.length <= 1 ? '至少保留一名队员' : '删除队员'" aria-label="删除队员" @click="remove"><AppIcon name="trash" /></button>
    </div>
    <div class="trainer-party" role="group" aria-label="队伍成员">
      <button
        v-for="(mon, index) in party" :key="index" class="trainer-member" :aria-pressed="slot === index"
        :title="species[mon.species]?.label" @click="slot = index"
      >
        <PixelImage :pixels="sprites[index] ?? null" :size="spriteSize" aria-hidden="true" />
        <span>{{ species[mon.species]?.label }}</span><small>Lv.{{ mon.level }}</small>
      </button>
      <button
        v-if="party.length < partyLimit" class="trainer-vacancy" :disabled="busy" title="添加队员" aria-label="添加队员"
        @click="add"
      >
        <AppIcon name="add" />
      </button>
      <div v-for="index in Math.max(0, partyLimit - party.length - 1)" :key="`empty-${index}`" class="trainer-vacancy" aria-hidden="true"></div>
    </div>
    <div v-if="member" class="trainer-detail">
      <section>
        <h2 class="editor-group-heading">
          队员资料
          <TypeIcon v-for="typeId in species[member.species]?.types" :key="typeId" :type-id="typeId" />
        </h2>
        <fieldset class="trainer-fields" :disabled="busy">
          <label>宝可梦
            <PokemonChoice
              title="队员宝可梦" :options="species" :value="member.species" :busy="busy" skip-zero
              @choose="editMember({ species: $event })"
            />
          </label>
          <label>等级<input type="number" min="1" max="100" :value="member.level" @change="editMember({ level: numeric($event, member.level) })" /></label>
          <label>携带道具
            <PokemonChoice title="队员携带道具" :options="items" :value="member.item" :busy="busy" @choose="editMember({ item: $event })">
              <PixelImage v-if="member.item" :pixels="session.itemIcon(member.item)" :size="itemIconSize" aria-hidden="true" />
            </PokemonChoice>
          </label>
          <label>性格
            <select :value="member.nature" @change="editMember({ nature: numeric($event) })">
              <option v-for="(name, index) in natures" :key="index" :value="index">{{ name }}</option>
            </select>
          </label>
          <label>特性
            <select :value="member.ability" @change="editMember({ ability: numeric($event) })">
              <option value="3">默认</option>
              <option v-for="(key, index) in abilityFields" :key="key" :value="index">{{ index === 2 ? '隐藏' : index + 1 }} · {{ ability[session.speciesValue(member.species, key)]?.label || '无' }}</option>
            </select>
          </label>
        </fieldset>
        <div class="trainer-power">觉醒力量 <TypeIcon :type-id="types.findIndex(type => type.label === power)" />{{ power }}</div>
      </section>
      <section>
        <h2 class="editor-group-heading">能力值</h2>
        <table class="trainer-stats">
          <thead><tr><th>能力</th><th>种族值</th><th>个体值</th><th>最终值</th></tr></thead>
          <tbody>
            <tr v-for="stat in memberStats" :key="stat.key">
              <th scope="row">{{ stat.label }}</th>
              <td><div class="trainer-base-stat">{{ stat.base }}<StatMeter :value="stat.base" /></div></td>
              <td>
                <input
                  type="number" min="0" max="31" :value="member.ivs[stat.offset]"
                  :aria-label="`${stat.label}个体值`" :disabled="busy" @change="setSlot('ivs', stat.offset, numeric($event, member.ivs[stat.offset]))"
                />
              </td>
              <td>{{ finalStat(member, stat.offset, stat.base) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <section class="trainer-moves">
        <h2 class="editor-group-heading">携带技能</h2>
        <fieldset class="trainer-fields" :disabled="busy">
          <label v-for="(id, index) in member.moves" :key="index">技能 {{ index + 1 }}
            <PokemonChoice
              :title="`技能 ${index + 1}`" :options="moveOptions" :value="id" :busy="busy"
              :subset="learnableSubset" @choose="setSlot('moves', index, $event)"
            />
          </label>
        </fieldset>
      </section>
    </div>
    <div class="studio-line trainer-links">
      <strong>关联地图 · {{ links.length }}</strong>
      <span v-if="!links.length">未发现直接战斗事件，可能由剧情脚本触发。</span>
      <button
        v-for="link in links" :key="`${link.entry.id}-${link.slot}`" class="editor-action"
        @click="$emit('locate', { module: 'map', id: link.entry.id, event: 'object', slot: link.slot })"
      >
        <AppIcon name="map" />{{ mapCode(link.entry) }} {{ mapName(link.entry) }} · 对象 #{{ link.entry.events.object[link.slot]?.local }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue"
import PixelImage from "@/components/pixel-image/index.vue"
import TypeIcon from "@/components/type-icon/index.vue"
import { itemIconSize } from "@/core/item/icon"
import { renderFrame, spriteSize } from "@/core/pokemon/artwork"
import { stats } from "@/core/pokemon/stats"
import { categories, natures, portraits } from "@/core/profiles/trainer-groups"
import type { ProjectSession } from "@/core/project/session"
import { finalStat, hiddenPower, newMember, trainerPortraitSize, type Member, type Trainer, type TrainerChange } from "@/core/world/trainers"
import type { WildLocation } from "@/types/wild-location"
import { mapCode, mapName, regionName } from "@/utils/map-name"
import { resourceCode } from "@/utils/resource-code"
import { usePokemonOptions } from "../composables/use-pokemon-options"
import PokemonChoice from "./pokemon-choice.vue"
import StatMeter from "./stat-meter.vue"

const props = defineProps<{ session: ProjectSession; selectedId: number; busy: boolean }>()
const emit = defineEmits<{ edit: [change: TrainerChange]; locate: [target: WildLocation] }>()
const { species, items, moves, ability, types } = usePokemonOptions(props)
const partyLimit = 6
const moveOptions = computed(() => [{ ...moves.value[0]!, label: "无" }, ...moves.value.slice(1)])
const abilityFields = ["ability1", "ability2", "abilityHidden"] as const
const trainer = computed(() => props.session.trainer(props.selectedId))
const portrait = computed(() => props.session.trainerPortraits[trainer.value.portrait])
const modified = computed(() => props.session.changes.has(`trainer:${props.selectedId}:trainer`))
const links = computed(() => props.session.trainerLinks.get(props.selectedId) ?? [])
const areaLabel = computed(() => props.session.trainerAreas(props.selectedId, links.value).map(({ region, hint }) => {
  const name = regionName(region)
  if (!hint) return name
  return `${name === hint ? name : `${name} · ${hint}`}（参考地点）`
}).join("、") || "未关联区域")
const slot = ref(0)
const party = computed(() => trainer.value.party)
const member = computed(() => party.value[slot.value])
const sprites = computed(() => party.value.map(({ species }) => renderFrame(
  props.session.speciesValue(species, "frontSprite"), props.session.speciesValue(species, "normalPalette"),
)))
const power = computed(() => member.value ? hiddenPower(member.value) : "")
const memberStats = computed(() => {
  const current = member.value
  return current ? stats.map(stat => ({ ...stat, base: props.session.value(current.species, stat.key) })) : []
})
const learnableSubset = computed(() => {
  const speciesId = member.value?.species
  if (!speciesId) return undefined
  const ids = new Set<number>()
  const levelMoves = props.session.speciesValue(speciesId, "levelMoves")
  for (let index = 0; index < levelMoves.length; index += 2) {
    const moveId = levelMoves[index]
    if (moveId) ids.add(moveId)
  }
  for (const moveId of props.session.speciesValue(speciesId, "teachMoves")) {
    if (moveId) ids.add(moveId)
  }
  return ids.size ? { label: "仅当前物种可学", ids } : undefined
})
watch(party, rows => { slot.value = Math.max(0, Math.min(rows.length - 1, slot.value)) })

function update(values: Partial<Trainer>) {
  emit("edit", { field: "trainer", id: props.selectedId, value: { ...trainer.value, ...values } })
}

function restore() {
  if (window.confirm("还原此训练家的资料和整支队伍？")) update(props.session.trainers[props.selectedId - 1]!)
}

function numeric(event: Event, previous?: number) {
  const input = event.target as HTMLInputElement | HTMLSelectElement
  if (input instanceof HTMLSelectElement) return Number(input.value)
  const number = input.valueAsNumber
  input.value = String(previous)
  return number
}

function rename(event: Event) {
  const input = event.target as HTMLInputElement
  update({ name: input.value })
  input.value = trainer.value.name
}

function editMember(values: Partial<Member>) {
  const rows = [...party.value]
  rows[slot.value] = { ...member.value!, ...values }
  update({ party: rows })
}

function setSlot(field: "moves" | "ivs", index: number, value: number) {
  const values = [...member.value![field]]
  values[index] = value
  editMember({ [field]: values })
}

function move(direction: number) {
  const rows = [...party.value]
  const [current] = rows.splice(slot.value, 1)
  slot.value += direction
  rows.splice(slot.value, 0, current!)
  update({ party: rows })
}

function add() {
  const index = party.value.length
  update({ party: [...party.value, newMember()] })
  slot.value = index
}

function remove() {
  if (window.confirm(`删除队员 #${slot.value + 1}？`)) update({ party: party.value.filter((_, index) => index !== slot.value) })
}
</script>

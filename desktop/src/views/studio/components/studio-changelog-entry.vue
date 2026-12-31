<template>
  <details class="changelog-entry" :open="current" @toggle="revealEntry">
    <summary>
      <AppIcon name="chevron-right" />
      <strong>{{ current ? '版本亮点' : entry.version }}</strong>
      <span v-if="!current">{{ entry.edition }}</span>
      <time v-if="!current && entry.date" :datetime="entry.date">{{ entry.date }}</time>
    </summary>
    <div class="changelog-content">
      <ul>
        <li v-for="line in entry.highlights" :key="line">{{ line }}</li>
      </ul>
      <template v-if="!current && entry.compatibility.length">
        <h3>工程兼容性</h3>
        <p v-for="line in entry.compatibility" :key="line">{{ line }}</p>
      </template>
      <details v-for="group in entry.changes" :key="group.title" class="changelog-more" @toggle="revealEntry">
        <summary><AppIcon name="chevron-right" />{{ group.title }}</summary>
        <ul>
          <li v-for="line in group.items" :key="line">{{ line }}</li>
        </ul>
      </details>
      <nav v-if="entry.date" aria-label="版本链接">
        <a :href="applicationInfo.repositoryUrl + '/releases/tag/v' + entry.version" target="_blank" rel="noopener noreferrer">
          发布说明<AppIcon name="open-link" />
        </a>
        <a :href="applicationInfo.repositoryUrl + '/blob/v' + entry.version + '/' + changelogPath(entry.version)" target="_blank" rel="noopener noreferrer">
          完整更新记录<AppIcon name="open-link" />
        </a>
      </nav>
    </div>
  </details>
</template>

<script setup lang="ts">
import { changelogPath, type ReleaseSummary } from "@shared/changelog"
import { applicationInfo } from "@/constants/application"

defineProps<{ entry: ReleaseSummary; current: boolean }>()

function revealEntry(event: Event): void {
  const entry = event.currentTarget
  if (entry instanceof HTMLDetailsElement && entry.open && entry.matches(":focus-within")) {
    entry.scrollIntoView({ block: "nearest" })
  }
}
</script>

<template>
  <el-drawer
    v-model="releaseNotesOpen"
    size="520px"
    append-to-body
    class="release-notes-drawer"
    :aria-label="t('releaseNotes.title')"
  >
    <template #header>
      <div class="release-notes__head">
        <div class="release-notes__title-row">
          <Megaphone :size="16" class="release-notes__icon" aria-hidden="true" />
          <span class="release-notes__title">{{ t('releaseNotes.title') }}</span>
          <span class="release-notes__current-ver">v{{ latestVersion }}</span>
        </div>
        <p class="release-notes__subtitle">{{ t('releaseNotes.subtitle') }}</p>
      </div>
    </template>

    <div class="release-notes__list">
      <article
        v-for="(entry, index) in releaseNotes"
        :key="entry.version"
        class="release-notes__entry"
      >
        <header class="release-notes__entry-head">
          <div class="release-notes__entry-ver-group">
            <span class="release-notes__entry-ver">v{{ entry.version }}</span>
            <el-tag v-if="index === 0" size="small" type="primary" effect="light">
              {{ t('releaseNotes.latestBadge') }}
            </el-tag>
          </div>
          <time class="release-notes__entry-date" :datetime="entry.date">{{ entry.date }}</time>
        </header>

        <h3 class="release-notes__entry-title">{{ pickLocaleText(entry.title) }}</h3>
        <p class="release-notes__entry-summary">{{ pickLocaleText(entry.summary) }}</p>

        <ul class="release-notes__items">
          <li v-for="(item, idx) in entry.items" :key="idx" class="release-notes__item">
            <el-tag
              size="small"
              effect="light"
              :type="kindTagType(item.kind)"
              class="release-notes__kind-tag"
            >
              {{ t(`releaseNotes.kinds.${item.kind}`) }}
            </el-tag>
            <span class="release-notes__item-text">{{ pickLocaleText(item.text) }}</span>
          </li>
        </ul>
      </article>
    </div>

    <template #footer>
      <div class="release-notes__footer">
        <el-button type="primary" @click="closeReleaseNotes">
          {{ t('releaseNotes.confirmButton') }}
        </el-button>
      </div>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { Megaphone } from '@lucide/vue'
  import type { LocalizedText, ReleaseChangeKind } from '@/constants/releaseNotes'
  import { useReleaseNotes } from '@/composables/useReleaseNotes'

  const { t, locale } = useI18n({ useScope: 'global' })
  const { releaseNotes, latestVersion, releaseNotesOpen, closeReleaseNotes } = useReleaseNotes()

  function pickLocaleText(text: LocalizedText): string {
    return locale.value === 'en-US' ? text['en-US'] : text['zh-CN']
  }

  function kindTagType(kind: ReleaseChangeKind): 'primary' | 'success' | 'warning' {
    if (kind === 'feature') return 'primary'
    if (kind === 'improvement') return 'success'
    return 'warning'
  }
</script>

<style scoped>
  .release-notes__head {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .release-notes__title-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .release-notes__icon {
    color: var(--color-primary);
    flex-shrink: 0;
  }

  .release-notes__title {
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.3;
  }

  .release-notes__current-ver {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
  }

  .release-notes__subtitle {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.45;
  }

  .release-notes__list {
    display: flex;
    flex-direction: column;
    gap: var(--space-lg);
  }

  .release-notes__entry {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-bottom: var(--space-lg);
    border-bottom: 1px solid var(--color-border-light);
  }

  .release-notes__entry:last-child {
    padding-bottom: 0;
    border-bottom: none;
  }

  .release-notes__entry-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .release-notes__entry-ver-group {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .release-notes__entry-ver {
    font-family: var(--font-mono);
    font-size: var(--font-size-md);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-primary);
  }

  .release-notes__entry-date {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary);
  }

  .release-notes__entry-title {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.4;
  }

  .release-notes__entry-summary {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    line-height: 1.55;
  }

  .release-notes__items {
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .release-notes__item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    line-height: 1.55;
  }

  .release-notes__kind-tag {
    flex-shrink: 0;
    margin-top: 2px;
  }

  .release-notes__item-text {
    font-size: var(--font-size-sm);
    color: var(--color-text-primary);
    min-width: 0;
  }

  .release-notes__footer {
    display: flex;
    justify-content: flex-end;
  }
</style>

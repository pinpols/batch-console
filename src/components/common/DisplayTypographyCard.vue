<template>
  <section class="typo-card" aria-labelledby="me-typo-title">
    <header class="typo-card__header">
      <span class="typo-card__badge" aria-hidden="true">
        <Type :size="16" />
      </span>
      <div class="typo-card__heading">
        <h2 id="me-typo-title">{{ t('myAccount.typography.title') }}</h2>
        <p>{{ t('myAccount.typography.description') }}</p>
      </div>
    </header>

    <div class="typo-rows">
      <!-- 1. 界面字体 -->
      <div class="typo-row">
        <div class="typo-row__copy">
          <strong>{{ t('myAccount.typography.fontFamilyTitle') }}</strong>
          <p>{{ t('myAccount.typography.fontFamilyDesc') }}</p>
        </div>
        <div
          class="typo-seg"
          role="radiogroup"
          :aria-label="t('myAccount.typography.fontFamilyTitle')"
        >
          <button
            v-for="opt in fontFamilyOptions"
            :key="opt.value"
            type="button"
            role="radio"
            class="typo-seg__btn"
            :class="{ 'is-active': fontFamily === opt.value }"
            :aria-checked="fontFamily === opt.value"
            @click="setFontFamilyPreference(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- 2. 界面字号 -->
      <div class="typo-row">
        <div class="typo-row__copy">
          <strong>{{ t('myAccount.typography.fontScaleTitle') }}</strong>
          <p>{{ t('myAccount.typography.fontScaleDesc') }}</p>
        </div>
        <div
          class="typo-seg"
          role="radiogroup"
          :aria-label="t('myAccount.typography.fontScaleTitle')"
        >
          <button
            v-for="opt in fontScaleOptions"
            :key="opt.value"
            type="button"
            role="radio"
            class="typo-seg__btn"
            :class="{ 'is-active': fontScale === opt.value }"
            :aria-checked="fontScale === opt.value"
            @click="setFontScalePreference(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- 3. 左侧导航栏默认状态 -->
      <div class="typo-row">
        <div class="typo-row__copy">
          <strong>{{ t('myAccount.typography.sidebarDefaultTitle') }}</strong>
          <p>{{ t('myAccount.typography.sidebarDefaultDesc') }}</p>
        </div>
        <div
          class="typo-seg"
          role="radiogroup"
          :aria-label="t('myAccount.typography.sidebarDefaultTitle')"
        >
          <button
            v-for="opt in sidebarOptions"
            :key="opt.value"
            type="button"
            role="radio"
            class="typo-seg__btn"
            :class="{ 'is-active': sidebarDefault === opt.value }"
            :aria-checked="sidebarDefault === opt.value"
            @click="onSelectSidebarDefault(opt.value)"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Type } from '@lucide/vue'
  import { useAppStore } from '@/stores/app'
  import {
    useTypographyPreference,
    type FontFamilyPreference,
    type FontScalePreference,
    type SidebarDefaultPreference,
  } from '@/composables/useTypographyPreference'

  const { t } = useI18n({ useScope: 'global' })
  const app = useAppStore()
  const {
    fontFamily,
    fontScale,
    sidebarDefault,
    setFontFamilyPreference,
    setFontScalePreference,
    setSidebarDefaultPreference,
  } = useTypographyPreference()

  const fontFamilyOptions = computed<Array<{ value: FontFamilyPreference; label: string }>>(() => [
    { value: 'system', label: t('myAccount.typography.fontSystem') },
    { value: 'cjk', label: t('myAccount.typography.fontCjk') },
    { value: 'mono', label: t('myAccount.typography.fontMono') },
  ])

  const fontScaleOptions = computed<Array<{ value: FontScalePreference; label: string }>>(() => [
    { value: 'compact', label: t('myAccount.typography.scaleCompact') },
    { value: 'default', label: t('myAccount.typography.scaleDefault') },
    { value: 'comfortable', label: t('myAccount.typography.scaleComfortable') },
  ])

  const sidebarOptions = computed<Array<{ value: SidebarDefaultPreference; label: string }>>(() => [
    { value: 'expanded', label: t('myAccount.typography.sidebarExpanded') },
    { value: 'collapsed', label: t('myAccount.typography.sidebarCollapsed') },
  ])

  function onSelectSidebarDefault(value: SidebarDefaultPreference) {
    setSidebarDefaultPreference(value)
    app.setSidebarCollapsed(value === 'collapsed')
  }
</script>

<style scoped>
  .typo-card {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 20px 22px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .typo-card__header {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding-bottom: 14px;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .typo-card__badge {
    flex: none;
    width: 34px;
    height: 34px;
    border-radius: 10px;
    display: inline-grid;
    place-items: center;
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 11%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border-light));
  }

  .typo-card__heading {
    min-width: 0;
  }

  .typo-card__heading h2 {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    line-height: 1.35;
    color: var(--color-text-primary);
  }

  .typo-card__heading p {
    margin: 3px 0 0;
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-tertiary);
  }

  .typo-rows {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .typo-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    padding: 12px 14px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 52%, var(--color-bg-card));
  }

  .typo-row__copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 200px;
  }

  .typo-row__copy strong {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .typo-row__copy p {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  .typo-seg {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 3px;
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
    border: 1px solid var(--color-border-light);
    flex-shrink: 0;
  }

  .typo-seg__btn {
    min-height: 28px;
    padding: 4px 11px;
    border: 0;
    border-radius: calc(var(--radius-control) - 2px);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color 0.14s ease,
      color 0.14s ease,
      box-shadow 0.14s ease;
  }

  .typo-seg__btn:hover {
    color: var(--color-text-primary);
  }

  .typo-seg__btn:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }

  .typo-seg__btn.is-active {
    background: var(--color-bg-card);
    color: var(--color-primary-text);
    font-weight: 600;
    box-shadow: 0 1px 2px rgb(15 23 42 / 8%);
  }
</style>

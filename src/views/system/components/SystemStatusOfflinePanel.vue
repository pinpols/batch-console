<template>
  <div class="offline-status">
    <header class="offline-status__brandbar">
      <div class="offline-status__brand">
        <BatchMark :size="30" />
        <div class="offline-status__brand-copy">
          <strong>{{ t('nav.appTitle') }}</strong>
          <span>{{ t('login.appDesc') }}</span>
        </div>
      </div>
      <span class="offline-status__pill">
        <span class="offline-status__dot" aria-hidden="true" />
        <span>{{ t('systemStatus.overall.OFFLINE') }}</span>
      </span>
    </header>

    <section class="offline-status__hero" role="status" aria-live="polite">
      <div class="offline-status__hero-main">
        <span class="offline-status__icon" aria-hidden="true">
          <ServerOff :size="20" />
        </span>
        <div class="offline-status__hero-copy">
          <h1 class="offline-status__title">{{ t('systemStatus.overall.OFFLINE') }}</h1>
          <p class="offline-status__subtitle">{{ t('systemStatus.offlineScopeNotice') }}</p>
        </div>
      </div>

      <div class="offline-status__actions">
        <el-button type="primary" :icon="RefreshCw" :loading="loading" @click="emit('retry')">
          {{ t('systemStatus.retryNow') }}
        </el-button>
        <a
          v-if="grafanaUrl"
          class="offline-status__ext-link"
          :href="grafanaUrl"
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink :size="14" aria-hidden="true" />
          <span>{{ t('systemStatus.openExternalMonitoring') }}</span>
        </a>
      </div>
    </section>

    <div class="offline-status__grid">
      <div class="offline-status__groups">
        <section v-for="group in OFFLINE_GROUPS" :key="group.key" class="offline-group">
          <header class="offline-group__head">
            <h2>{{ t(`systemStatus.groups.${group.key}`) }}</h2>
          </header>
          <div class="offline-group__list">
            <div v-for="code in group.codes" :key="code" class="offline-row">
              <span
                class="offline-row__icon"
                :class="code === 'console-api' ? 'is-danger' : 'is-muted'"
                aria-hidden="true"
              >
                <component :is="COMPONENT_ICONS[code]" :size="15" />
              </span>
              <div class="offline-row__info">
                <span class="offline-row__name">{{
                  t(`systemStatus.components.${code}.name`)
                }}</span>
                <span class="offline-row__desc">{{
                  t(`systemStatus.components.${code}.desc`)
                }}</span>
              </div>
              <span
                class="offline-badge"
                :class="code === 'console-api' ? 'is-danger' : 'is-muted'"
              >
                <span class="offline-badge__dot" aria-hidden="true" />
                <span>
                  {{
                    t(
                      code === 'console-api'
                        ? 'systemStatus.componentState.OUTAGE'
                        : 'systemStatus.componentState.UNKNOWN',
                    )
                  }}
                </span>
              </span>
            </div>
          </div>
        </section>
      </div>

      <aside class="offline-status__rail">
        <section class="offline-card">
          <h2 class="offline-card__title">{{ t('systemStatus.offlinePanelTitle') }}</h2>
          <p class="offline-card__desc">{{ t('systemStatus.offlinePanelDesc') }}</p>
          <p class="offline-card__desc">{{ t('systemStatus.offlineSessionHint') }}</p>
          <p v-if="hasRecoveryRedirect" class="offline-card__target">
            {{ t('systemStatus.offlineReturnTarget', { path: recoveryTarget }) }}
          </p>
          <p class="offline-card__hint">
            <Clock :size="13" aria-hidden="true" />
            <span>{{ t('systemStatus.offlineAutoRetry', { seconds: pollSeconds }) }}</span>
          </p>
        </section>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, type Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    Clock,
    Cpu,
    Database,
    ExternalLink,
    HardDrive,
    Radio,
    RefreshCw,
    Server,
    ServerOff,
    Workflow,
    Zap,
  } from '@lucide/vue'
  import BatchMark from '@/components/common/BatchMark.vue'

  defineProps<{
    loading: boolean
    pollSeconds: number
    hasRecoveryRedirect: boolean
    recoveryTarget: string
  }>()

  const emit = defineEmits<{ retry: [] }>()

  const { t } = useI18n({ useScope: 'global' })

  const grafanaUrl = computed(() => {
    const raw = (import.meta.env.VITE_GRAFANA_URL || '').trim()
    return /^https?:\/\//i.test(raw) ? raw : ''
  })

  const OFFLINE_GROUPS = [
    { key: 'CONTROL_PLANE', codes: ['console-api', 'orchestrator', 'trigger'] },
    { key: 'WORKERS', codes: ['workers'] },
    { key: 'INFRASTRUCTURE', codes: ['database', 'redis', 'kafka', 'object-store'] },
  ] as const

  const COMPONENT_ICONS: Record<string, Component> = {
    'console-api': Server,
    orchestrator: Workflow,
    trigger: Clock,
    workers: Cpu,
    database: Database,
    redis: Zap,
    kafka: Radio,
    'object-store': HardDrive,
  }
</script>

<style scoped>
  .offline-status {
    width: 100%;
    max-width: 1120px;
    margin: 0 auto;
    padding: clamp(20px, 3.5dvh, 36px) clamp(16px, 3vw, 32px) clamp(28px, 4dvh, 48px);
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
  }

  .offline-status__brandbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    flex-wrap: wrap;
    padding-bottom: var(--space-sm);
    border-bottom: 1px solid var(--color-border-light);
  }

  .offline-status__brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }

  .offline-status__brand-copy {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .offline-status__brand-copy strong {
    font-size: var(--font-size-md);
    font-weight: 700;
    color: var(--color-text-primary);
  }

  .offline-status__brand-copy span {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .offline-status__pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 4px 10px;
    border-radius: 999px;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--color-danger) 28%, transparent);
  }

  .offline-status__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--color-danger);
  }

  .offline-status__hero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    flex-wrap: wrap;
    padding: 18px 20px;
    border-radius: var(--radius-content);
    border: 1px solid color-mix(in srgb, var(--color-danger) 28%, var(--color-border-light));
    background: linear-gradient(
      135deg,
      color-mix(in srgb, var(--color-danger) 8%, var(--color-bg-card)) 0%,
      var(--color-bg-card) 58%
    );
  }

  .offline-status__hero-main {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    min-width: 0;
    flex: 1 1 360px;
  }

  .offline-status__icon {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: var(--radius-content);
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
  }

  .offline-status__hero-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .offline-status__title {
    margin: 0;
    font-size: clamp(18px, 1.8vw, 22px);
    font-weight: 700;
    color: var(--color-text-primary);
  }

  .offline-status__subtitle {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  .offline-status__actions {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .offline-status__ext-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    border-radius: var(--radius-button);
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    color: var(--color-text-primary);
    font-size: var(--font-size-sm);
    font-weight: 500;
    text-decoration: none;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .offline-status__ext-link:hover {
    background: var(--color-bg-subtle);
    border-color: var(--color-border-strong);
  }

  .offline-status__ext-link:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .offline-status__grid {
    display: grid;
    grid-template-columns: minmax(0, 1.55fr) minmax(260px, 0.85fr);
    gap: var(--space-md);
    align-items: start;
  }

  .offline-status__groups {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
  }

  .offline-group {
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .offline-group__head {
    padding: 10px 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
  }

  .offline-group__head h2 {
    margin: 0;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
    letter-spacing: 0.02em;
  }

  .offline-group__list {
    display: flex;
    flex-direction: column;
  }

  .offline-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 11px 14px;
    border-top: 1px solid color-mix(in srgb, var(--color-border-light) 70%, transparent);
  }

  .offline-row:first-child {
    border-top: 0;
  }

  .offline-row__icon {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: var(--radius-control);
  }

  .offline-row__icon.is-danger {
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
  }

  .offline-row__icon.is-muted {
    color: var(--color-text-tertiary);
    background: var(--surface-recessed);
  }

  .offline-row__info {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .offline-row__name {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .offline-row__desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.45;
  }

  .offline-badge {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border-radius: 999px;
    font-size: var(--font-size-xs);
    font-weight: 600;
  }

  .offline-badge.is-danger {
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
  }

  .offline-badge.is-muted {
    color: var(--color-text-tertiary);
    background: var(--surface-recessed);
  }

  .offline-badge__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .offline-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px 18px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .offline-card__title {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .offline-card__desc {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  .offline-card__target {
    margin: 0;
    padding: 8px 10px;
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-primary);
    word-break: break-all;
  }

  .offline-card__hint {
    margin: 2px 0 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  @media (max-width: 900px) {
    .offline-status__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

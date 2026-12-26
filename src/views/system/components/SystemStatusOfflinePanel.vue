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
        <span>{{ t('systemStatus.offlineAutoRetryShort', { seconds: pollSeconds }) }}</span>
      </span>
    </header>

    <section class="offline-status__hero" role="status" aria-live="polite">
      <div class="offline-status__hero-top">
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
          <el-button
            size="small"
            type="primary"
            :icon="RefreshCw"
            :loading="loading"
            @click="emit('retry')"
          >
            {{ t('systemStatus.retryNow') }}
          </el-button>
          <a
            v-if="grafanaUrl"
            class="offline-status__ext-link"
            :href="grafanaUrl"
            target="_blank"
            rel="noopener noreferrer"
          >
            <ArrowUpRight :size="14" aria-hidden="true" />
            <span>{{ t('systemStatus.openExternalMonitoring') }}</span>
          </a>
        </div>
      </div>

      <!-- 分段状态条：直观展示 1 项中断 + 7 项未知，与在线态服务状态页保持一致语言 -->
      <div class="offline-status__bars" role="list" :aria-label="t('systemStatus.healthBarLabel')">
        <div
          v-for="code in ALL_COMPONENT_CODES"
          :key="code"
          role="listitem"
          class="offline-status__tick"
          :class="code === 'console-api' ? 'is-danger' : 'is-muted'"
          :title="`${t(`systemStatus.components.${code}.name`)} · ${t(code === 'console-api' ? 'systemStatus.componentState.OUTAGE' : 'systemStatus.componentState.UNKNOWN')}`"
        />
      </div>
    </section>

    <div class="offline-status__grid">
      <div class="offline-status__groups">
        <section v-for="group in OFFLINE_GROUPS" :key="group.key" class="offline-group">
          <header class="offline-group__head">
            <h2>{{ t(`systemStatus.groups.${group.key}`) }}</h2>
            <span class="offline-group__pill" :class="group.hasOutage ? 'is-danger' : 'is-muted'">
              {{
                group.hasOutage
                  ? t('systemStatus.offlineGroupOutageCount', { n: 1 })
                  : t('systemStatus.componentState.UNKNOWN')
              }}
            </span>
          </header>
          <div class="offline-group__list">
            <div
              v-for="code in group.codes"
              :key="code"
              class="offline-row"
              :class="{ 'is-outage': code === 'console-api' }"
            >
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
        <!-- 右侧顶部 3 栏核心指标，与在线态右侧栏视觉结构一致 -->
        <section class="offline-kpis" :aria-label="t('systemStatus.kpiOverviewAria')">
          <div class="offline-kpi">
            <span class="offline-kpi__label">{{ t('systemStatus.kpiImpacted') }}</span>
            <strong class="offline-kpi__val is-danger">1</strong>
          </div>
          <div class="offline-kpi">
            <span class="offline-kpi__label">{{ t('systemStatus.offlineKpiUnknown') }}</span>
            <strong class="offline-kpi__val is-muted">
              {{ ALL_COMPONENT_CODES.length - 1 }}
            </strong>
          </div>
          <div class="offline-kpi">
            <span class="offline-kpi__label">{{ t('systemStatus.offlineKpiInterval') }}</span>
            <strong class="offline-kpi__val">
              {{ t('systemStatus.kpiSeconds', { seconds: pollSeconds }) }}
            </strong>
          </div>
        </section>

        <!-- 恢复机制与目标卡片 -->
        <section class="offline-card">
          <div class="offline-card__head">
            <h2 class="offline-card__title">{{ t('systemStatus.offlinePanelTitle') }}</h2>
          </div>
          <p class="offline-card__desc">{{ t('systemStatus.offlinePanelDesc') }}</p>

          <div v-if="hasRecoveryRedirect" class="offline-target">
            <span class="offline-target__label">{{
              t('systemStatus.offlineReturnTargetLabel')
            }}</span>
            <code class="offline-target__path">{{ recoveryTarget }}</code>
          </div>

          <ol class="offline-steps">
            <li class="offline-step is-active">
              <span class="offline-step__dot" aria-hidden="true" />
              <div class="offline-step__body">
                <strong>{{ t('systemStatus.offlineStepProbeTitle') }}</strong>
                <span>{{ t('systemStatus.offlineAutoRetry', { seconds: pollSeconds }) }}</span>
              </div>
            </li>
            <li class="offline-step">
              <span class="offline-step__dot" aria-hidden="true" />
              <div class="offline-step__body">
                <strong>{{ t('systemStatus.offlineStepRestoreTitle') }}</strong>
                <span>{{ t('systemStatus.offlineSessionHint') }}</span>
              </div>
            </li>
          </ol>
        </section>

        <!-- 影响范围与排查建议卡片，补齐右栏信息密度并消除底部留白 -->
        <section class="offline-card">
          <div class="offline-card__head">
            <h2 class="offline-card__title">{{ t('systemStatus.offlineGuideTitle') }}</h2>
          </div>
          <div class="offline-guide-list">
            <div class="offline-guide-item">
              <span class="offline-guide-item__icon" aria-hidden="true">
                <Radio :size="14" />
              </span>
              <div class="offline-guide-item__copy">
                <strong>{{ t('systemStatus.offlineGuideProbeTitle') }}</strong>
                <p>{{ t('systemStatus.offlineGuideProbeDesc') }}</p>
              </div>
            </div>
            <div class="offline-guide-item">
              <span class="offline-guide-item__icon is-success" aria-hidden="true">
                <ShieldCheck :size="14" />
              </span>
              <div class="offline-guide-item__copy">
                <strong>{{ t('systemStatus.offlineGuideRuntimeTitle') }}</strong>
                <p>{{ t('systemStatus.offlineGuideRuntimeDesc') }}</p>
              </div>
            </div>
            <div class="offline-guide-item">
              <span class="offline-guide-item__icon is-info" aria-hidden="true">
                <Wrench :size="14" />
              </span>
              <div class="offline-guide-item__copy">
                <strong>{{ t('systemStatus.offlineGuideCheckTitle') }}</strong>
                <p>{{ t('systemStatus.offlineGuideCheckDesc') }}</p>
              </div>
            </div>
          </div>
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
    ArrowUpRight,
    HardDrive,
    Radio,
    RefreshCw,
    Server,
    ServerOff,
    ShieldCheck,
    Workflow,
    Wrench,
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
    { key: 'CONTROL_PLANE', codes: ['console-api', 'orchestrator', 'trigger'], hasOutage: true },
    { key: 'WORKERS', codes: ['workers'], hasOutage: false },
    {
      key: 'INFRASTRUCTURE',
      codes: ['database', 'redis', 'kafka', 'object-store'],
      hasOutage: false,
    },
  ] as const

  const ALL_COMPONENT_CODES = OFFLINE_GROUPS.flatMap((group) => group.codes)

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
    max-width: 100%;
    padding: 12px clamp(14px, 2vw, 24px) 14px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    box-sizing: border-box;
  }

  .offline-status__brandbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    flex-wrap: wrap;
    padding-bottom: 8px;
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
    gap: 1px;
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
    padding: 4px 11px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 10%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-danger) 24%, transparent);
    font-variant-numeric: tabular-nums;
  }

  .offline-status__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--color-danger);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-danger) 22%, transparent);
    animation: offline-pulse 1.8s ease-in-out infinite;
  }

  @keyframes offline-pulse {
    0%,
    100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.45;
      transform: scale(0.85);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .offline-status__dot {
      animation: none;
    }
  }

  .offline-status__hero {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 16px;
    border-radius: var(--radius-content);
    border: 1px solid color-mix(in srgb, var(--color-danger) 26%, var(--color-border-light));
    background: linear-gradient(
      135deg,
      color-mix(in srgb, var(--color-danger) 7%, var(--color-bg-card)) 0%,
      var(--color-bg-card) 55%
    );
  }

  .offline-status__hero-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    flex-wrap: wrap;
  }

  .offline-status__hero-main {
    display: flex;
    align-items: center;
    gap: 13px;
    min-width: 0;
    flex: 1 1 360px;
  }

  .offline-status__icon {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: var(--radius-control);
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 13%, transparent);
  }

  .offline-status__hero-copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .offline-status__title {
    margin: 0;
    font-size: clamp(17px, 1.6vw, 20px);
    font-weight: 700;
    line-height: 1.3;
    color: var(--color-text-primary);
  }

  .offline-status__subtitle {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.55;
    color: var(--color-text-secondary);
  }

  .offline-status__actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .offline-status__ext-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 28px;
    padding: 0 11px;
    border-radius: var(--radius-button);
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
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

  .offline-status__bars {
    display: flex;
    gap: 5px;
  }

  .offline-status__tick {
    flex: 1;
    height: 6px;
    border-radius: 999px;
    background: var(--color-border);
  }

  .offline-status__tick.is-danger {
    background: var(--color-danger);
  }

  .offline-status__tick.is-muted {
    background: color-mix(in srgb, var(--color-text-tertiary) 26%, var(--color-border-light));
  }

  .offline-status__grid {
    display: grid;
    grid-template-columns: minmax(0, 1.45fr) minmax(300px, 1fr);
    gap: 12px;
    align-items: stretch;
  }

  .offline-status__groups {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .offline-group {
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .offline-group__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 12px;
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

  .offline-group__pill {
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .offline-group__pill.is-danger {
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 12%, transparent);
  }

  .offline-group__pill.is-muted {
    color: var(--color-text-tertiary);
    background: color-mix(in srgb, var(--color-text-tertiary) 10%, transparent);
  }

  .offline-group__list {
    display: flex;
    flex-direction: column;
  }

  .offline-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 12px;
    border-top: 1px solid color-mix(in srgb, var(--color-border-light) 70%, transparent);
  }

  .offline-row:first-child {
    border-top: 0;
  }

  .offline-row.is-outage {
    background: color-mix(in srgb, var(--color-danger) 4%, transparent);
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
    border-radius: var(--radius-pill);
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

  .offline-status__rail {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
  }

  .offline-status__rail > .offline-card:last-child {
    flex: 1 1 auto;
  }

  .offline-kpis {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }

  .offline-kpi {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 9px 12px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .offline-kpi__label {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .offline-kpi__val {
    font-size: 18px;
    font-weight: 700;
    line-height: 1.2;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .offline-kpi__val.is-danger {
    color: var(--color-danger-text);
  }

  .offline-kpi__val.is-muted {
    color: var(--color-text-secondary);
  }

  .offline-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 14px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .offline-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .offline-card__title {
    margin: 0;
    font-size: var(--font-size-sm);
    font-weight: 700;
    color: var(--color-text-primary);
  }

  .offline-card__desc {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  .offline-target {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 9px 11px;
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
    border: 1px solid color-mix(in srgb, var(--color-border-light) 80%, transparent);
  }

  .offline-target__label {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-tertiary);
  }

  .offline-target__path {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-primary);
    word-break: break-all;
  }

  .offline-steps {
    list-style: none;
    margin: 2px 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .offline-step {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .offline-step:not(:last-child)::after {
    content: '';
    position: absolute;
    left: 4px;
    top: 14px;
    bottom: -10px;
    width: 1px;
    background: var(--color-border-light);
  }

  .offline-step__dot {
    width: 9px;
    height: 9px;
    margin-top: 4px;
    border-radius: 50%;
    flex: none;
    background: var(--color-border-strong);
  }

  .offline-step.is-active .offline-step__dot {
    background: var(--color-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
  }

  .offline-step__body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .offline-step__body strong {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .offline-step__body span {
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text-tertiary);
  }

  .offline-guide-list {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    flex: 1 1 auto;
    gap: 8px;
  }

  .offline-guide-item {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .offline-guide-item__icon {
    flex: none;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    display: inline-grid;
    place-items: center;
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
  }

  .offline-guide-item__icon.is-success {
    background: color-mix(in srgb, var(--color-success) 12%, transparent);
    color: var(--color-success-text);
  }

  .offline-guide-item__icon.is-info {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }

  .offline-guide-item__copy {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .offline-guide-item__copy strong {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .offline-guide-item__copy p {
    margin: 0;
    font-size: 12px;
    line-height: 1.45;
    color: var(--color-text-tertiary);
  }

  /* 宽屏 / 超宽屏（≥1600px）：全宽三屏自适应，基础设施四项转双列，进一步消除纵向滚动 */
  @media (min-width: 1600px) {
    .offline-status__grid {
      grid-template-columns: minmax(0, 1.35fr) minmax(380px, 1fr);
      gap: 16px;
    }

    .offline-group:last-child .offline-group__list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .offline-group:last-child .offline-row {
      border-top: 1px solid color-mix(in srgb, var(--color-border-light) 70%, transparent);
    }

    .offline-group:last-child .offline-row:nth-child(1),
    .offline-group:last-child .offline-row:nth-child(2) {
      border-top: 0;
    }

    .offline-group:last-child .offline-row:nth-child(even) {
      border-left: 1px solid color-mix(in srgb, var(--color-border-light) 70%, transparent);
    }
  }

  /* 窄屏 / 平板（≤960px）：单列堆叠自然滚动 */
  @media (max-width: 960px) {
    .offline-status__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

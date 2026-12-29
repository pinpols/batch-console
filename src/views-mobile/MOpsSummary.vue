<template>
  <MPullRefresh :on-refresh="refreshAll">
    <div class="m-page">
      <section
        class="m-hero"
        :class="attentionCount > 0 ? 'm-hero--attention' : 'm-hero--steady'"
        :aria-label="t('mobile.summary.title')"
      >
        <div class="m-hero__top">
          <span class="m-hero__tenant">{{
            t('mobile.summary.tenantPrefix', { id: tenant.tenantId })
          }}</span>
          <span class="m-hero__status">
            <span class="m-hero__dot" aria-hidden="true" />
            {{
              attentionCount > 0
                ? t('mobile.summary.heroAttention', { n: attentionCount })
                : t('mobile.summary.heroHealthy')
            }}
          </span>
        </div>
        <h1 class="m-hero__title">{{ t('mobile.summary.title') }}</h1>
        <p class="m-hero__desc">
          {{
            attentionCount > 0
              ? t('mobile.summary.heroSubtitleAttention')
              : t('mobile.summary.heroSubtitleHealthy')
          }}
        </p>
        <div v-if="summary" class="m-hero__kpi-strip">
          <component
            :is="canOpenMobile('m-jobs') ? 'router-link' : 'div'"
            :to="canOpenMobile('m-jobs') ? '/m/jobs?statuses=FAILED,PARTIAL_FAILED' : undefined"
            class="m-hero__pill m-hero__kpi"
          >
            <strong
              class="m-hero__kpi-val"
              :class="summary.failedJobs > 0 ? 'm-hero__kpi-val--danger' : 'm-hero__kpi-val--zero'"
            >
              {{ summary.failedJobs ?? 0 }}
            </strong>
            <span class="m-hero__kpi-label">{{ t('mobile.summary.failedJobs') }}</span>
          </component>
          <component
            :is="canOpenMobile('m-alerts') ? 'router-link' : 'div'"
            :to="canOpenMobile('m-alerts') ? '/m/alerts' : undefined"
            class="m-hero__pill m-hero__kpi"
          >
            <strong
              class="m-hero__kpi-val"
              :class="
                summary.criticalAlerts > 0
                  ? 'm-hero__kpi-val--danger'
                  : summary.openAlerts > 0
                    ? 'm-hero__kpi-val--warning'
                    : 'm-hero__kpi-val--zero'
              "
            >
              {{ summary.openAlerts ?? 0 }}
            </strong>
            <span class="m-hero__kpi-label">{{ t('mobile.summary.openAlerts') }}</span>
          </component>
          <component
            :is="canOpenMobile('m-approvals') ? 'router-link' : 'div'"
            :to="canOpenMobile('m-approvals') ? '/m/approvals' : undefined"
            class="m-hero__pill m-hero__kpi"
          >
            <strong
              class="m-hero__kpi-val"
              :class="
                summary.pendingApprovals > 0 ? 'm-hero__kpi-val--warning' : 'm-hero__kpi-val--zero'
              "
            >
              {{ summary.pendingApprovals ?? 0 }}
            </strong>
            <span class="m-hero__kpi-label">{{ t('mobile.summary.pendingApprovals') }}</span>
          </component>
          <component
            :is="canOpenMobile('m-jobs') ? 'router-link' : 'div'"
            :to="canOpenMobile('m-jobs') ? '/m/jobs?slaBreached=1' : undefined"
            class="m-hero__pill m-hero__kpi"
          >
            <strong
              class="m-hero__kpi-val"
              :class="
                (summary.slaBreaches ?? 0) > 0
                  ? 'm-hero__kpi-val--warning'
                  : 'm-hero__kpi-val--zero'
              "
            >
              {{ summary.slaBreaches ?? 0 }}
            </strong>
            <span class="m-hero__kpi-label">{{ t('mobile.summary.slaBreaches') }}</span>
          </component>
        </div>
      </section>

      <!-- 快捷入口紧贴 Hero 下方，首屏一指直达高频二级应急视图 -->
      <div class="m-quick-grid">
        <router-link v-if="canOpenMobile('m-workflow-runs')" to="/m/workflow-runs" class="m-quick">
          <span class="m-quick__icon-badge m-quick__icon-badge--indigo" aria-hidden="true">
            <el-icon><GitBranch /></el-icon>
          </span>
          <span>{{ t('mobile.summary.workflowRunsQuick') }}</span>
        </router-link>
        <router-link v-if="canOpenMobile('m-files')" to="/m/files" class="m-quick">
          <span class="m-quick__icon-badge m-quick__icon-badge--blue" aria-hidden="true">
            <el-icon><Files /></el-icon>
          </span>
          <span>{{ t('mobile.summary.filesQuick') }}</span>
        </router-link>
        <router-link v-if="canOpenMobile('m-logs')" to="/m/logs" class="m-quick">
          <span class="m-quick__icon-badge m-quick__icon-badge--amber" aria-hidden="true">
            <el-icon><ScrollText /></el-icon>
          </span>
          <span>{{ t('mobile.summary.logsQuick') }}</span>
        </router-link>
      </div>

      <MTenantDailyProgress ref="dailyProgress" />

      <template v-if="summary">
        <!-- Worker 节点健康条：合并在线/排空/离线 3 项计数，替代 3 张独立卡与底部 Worker Tab -->
        <component
          :is="canOpenMobile('m-workers') ? 'router-link' : 'div'"
          :to="canOpenMobile('m-workers') ? '/m/workers' : undefined"
          class="m-health-strip"
        >
          <div class="m-health-strip__left">
            <span class="m-health-strip__title">
              <Cpu :size="15" aria-hidden="true" />
              {{ t('mobile.summary.workerHealth') }}
            </span>
            <div class="m-health-strip__stats">
              <span
                class="m-health-stat"
                :class="summary.offlineWorkers > 0 ? 'm-health-stat--danger' : ''"
              >
                <i class="m-health-stat__dot" aria-hidden="true" />
                {{ t('mobile.summary.offlineShort', { n: summary.offlineWorkers }) }}
              </span>
              <span
                class="m-health-stat"
                :class="summary.drainingWorkers > 0 ? 'm-health-stat--warn' : ''"
              >
                <i class="m-health-stat__dot" aria-hidden="true" />
                {{ t('mobile.summary.drainingShort', { n: summary.drainingWorkers }) }}
              </span>
              <span
                class="m-health-stat"
                :class="summary.onlineWorkers > 0 ? 'm-health-stat--ok' : ''"
              >
                <i class="m-health-stat__dot" aria-hidden="true" />
                {{ t('mobile.summary.onlineShort', { n: summary.onlineWorkers }) }}
              </span>
            </div>
          </div>
          <ChevronRight
            v-if="canOpenMobile('m-workers')"
            :size="16"
            class="m-health-strip__chevron"
            aria-hidden="true"
          />
        </component>

        <router-link
          v-if="canOpenMobile('m-outbox')"
          to="/m/outbox"
          class="m-health-strip m-outbox-link"
        >
          <div class="m-health-strip__left">
            <span class="m-health-strip__title">
              <Promotion :size="15" aria-hidden="true" />{{ t('mobile.summary.outboxQuick') }}
            </span>
            <div class="m-health-strip__stats">
              <span
                v-for="item in retryStates"
                :key="item.status"
                class="m-health-stat"
                :class="outboxCounts[item.status] ? `m-health-stat--${item.tone}` : ''"
              >
                <i class="m-health-stat__dot" aria-hidden="true" />{{ t(item.label) }}
                {{ outboxCounts[item.status] ?? '—' }}
              </span>
            </div>
          </div>
          <ChevronRight :size="15" class="m-health-strip__chevron" aria-hidden="true" />
        </router-link>
      </template>

      <MSkeleton v-else-if="loading" :count="4" />
      <MEmptyState
        v-else-if="loadError"
        class="m-summary-error"
        tone="error"
        :title="t('mobile.common.loadFail')"
        :primary-action-label="t('common.retry')"
        @primary="load"
      />
      <MEmptyState v-else :title="t('mobile.common.empty')" />
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { getActivePinia } from 'pinia'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useI18n } from 'vue-i18n'
  import { ChevronRight, Cpu, Files, GitBranch, ScrollText, Send as Promotion } from '@lucide/vue'
  import { ElMessage } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { useTenantStore } from '@/stores/tenant'
  import { usePermissionStore } from '@/stores/permission'
  import { useMobileBadgesStore } from '@/stores/mobileBadges'
  import { mobileMenuAccess } from '@/router/mobileMenuAccess'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { REFRESH_INTERVAL_COLD_MS } from '@/layout-mobile/composables/refreshIntervals'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MEmptyState from '@/layout-mobile/MEmptyState.vue'
  import MTenantDailyProgress from './MTenantDailyProgress.vue'
  import { getOpsSummary } from '@/api/ops'
  import { queryOutboxRetriesPage } from '@/api/observabilityQueries'
  import type { ConsoleOpsSummaryResponse } from '@/types/console-api'

  const tenant = useTenantStore()
  const permission = usePermissionStore()
  const badgesStore = getActivePinia() ? useMobileBadgesStore() : null
  const visiblePaths = computed(
    () =>
      new Set(
        permission.visibleGroups.flatMap((group) =>
          group.children.map((item) => item.path.split('?')[0]),
        ),
      ),
  )
  function canOpenMobile(routeName: string) {
    return visiblePaths.value.has(mobileMenuAccess[routeName])
  }
  const scope = useTenantRequestScope()
  const retryStates = [
    { status: 'FAILED', label: 'mobile.outbox.filterFailed', tone: 'danger' },
    { status: 'EXHAUSTED', label: 'mobile.outbox.filterGiveUp', tone: 'danger' },
    { status: 'WAITING', label: 'mobile.outbox.filterPending', tone: 'warn' },
    { status: 'SUCCESS', label: 'mobile.outbox.filterPublished', tone: 'ok' },
  ] as const
  const outboxCounts = ref<Partial<Record<string, number>>>({})

  async function loadOutboxCounts(request: ReturnType<typeof scope.begin>) {
    if (!request.tenantId || !canOpenMobile('m-outbox')) return
    const tenantId = request.tenantId
    await Promise.all(
      retryStates.map(async ({ status }) => {
        const count = await queryOutboxRetriesPage(tenantId, 1, 1, { retryStatus: status }).then(
          (page) => page.total,
          () => undefined,
        )
        if (scope.isCurrent(request)) outboxCounts.value[status] = count
      }),
    )
  }
  const loading = ref(false)
  const loadError = ref(false)
  const summary = ref<ConsoleOpsSummaryResponse | null>(null)
  const dailyProgress = ref<InstanceType<typeof MTenantDailyProgress> | null>(null)
  const attentionCount = computed(() => {
    const s = summary.value
    if (!s) return 0
    return (
      (s.failedJobs ?? 0) + (s.openAlerts ?? 0) + (s.pendingApprovals ?? 0) + (s.slaBreaches ?? 0)
    )
  })

  async function refreshAll() {
    await Promise.all([load(), dailyProgress.value?.refresh()])
  }

  async function load() {
    const request = scope.begin()
    if (!request.tenantId) return
    const countsRequest = loadOutboxCounts(request)
    loading.value = true
    loadError.value = false
    try {
      const result = await getOpsSummary(request.tenantId)
      if (scope.isCurrent(request)) {
        summary.value = result
        badgesStore?.applySummary(result)
      }
    } catch {
      if (scope.isCurrent(request)) {
        summary.value = null
        loadError.value = true
        ElMessage.error(t('mobile.common.loadFail'))
      }
    } finally {
      if (scope.isCurrent(request)) loading.value = false
    }
    await countsRequest
  }
  watch(
    () => badgesStore?.summary,
    (sharedSummary) => {
      // 当底栏轮询更新了共享概览快照时同步刷新本地视图，保持概览数字与底栏角标同源一致
      if (sharedSummary && tenant.tenantId) {
        summary.value = sharedSummary
        loadError.value = false
      }
    },
  )
  watch(
    () => tenant.tenantId,
    () => {
      summary.value = null
      outboxCounts.value = {}
      loading.value = false
      loadError.value = false
    },
    { flush: 'sync' },
  )
  useTenantReload(load)
  // 存在全局 badgesStore 时复用其 30s 轮询（仅刷新 Outbox 计数），避免概览与底栏重复请求 getOpsSummary
  useAutoRefresh(async () => {
    if (badgesStore) {
      const request = scope.begin()
      if (request.tenantId) await loadOutboxCounts(request)
      return
    }
    await load()
  }, REFRESH_INTERVAL_COLD_MS)
</script>

<style scoped>
  /* 统一系统冷蓝色系 Hero 简报卡：卡片底色保持清爽蓝灰玻璃质感，告警仅通过状态胶囊与数字点缀 */
  .m-hero {
    position: relative;
    overflow: hidden;
    padding: 13px 15px;
    border-radius: 16px;
    border: 1px solid color-mix(in srgb, var(--ios-blue) 20%, var(--m-border));
    color: var(--ios-label-primary);
    background:
      radial-gradient(
        circle at 100% 0%,
        color-mix(in srgb, var(--ios-blue) 14%, transparent) 0%,
        transparent 60%
      ),
      linear-gradient(155deg, var(--m-hero-gradient-start) 0%, var(--ios-bg-elevated) 100%);
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 80%),
      var(--m-card-shadow);
  }

  :global(html.dark .m-hero) {
    border-color: color-mix(in srgb, var(--color-primary) 28%, var(--color-border));
    background: var(--color-bg-hero);
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 10%),
      var(--m-card-shadow);
  }

  .m-hero__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }

  .m-hero__tenant {
    padding: 3px 10px;
    border-radius: var(--m-radius-pill, 999px);
    background: var(--ios-fill-quaternary);
    border: 1px solid var(--m-border-subtle);
    color: var(--ios-label-secondary);
    font-size: 11.5px;
    font-weight: 600;
    max-width: 52%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-hero__status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border-radius: var(--m-radius-pill, 999px);
    background: color-mix(in srgb, var(--ios-green) 11%, transparent);
    color: var(--ios-green);
    font-size: 11.5px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .m-hero--attention .m-hero__status {
    background: color-mix(in srgb, var(--ios-orange) 13%, transparent);
    color: var(--ios-orange);
  }

  .m-hero__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--ios-green);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-green) 22%, transparent);
  }

  .m-hero--attention .m-hero__dot {
    background: var(--ios-orange);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-orange) 22%, transparent);
  }

  .m-hero__title {
    margin: 0;
    font-size: 20px;
    font-weight: 700;
    letter-spacing: -0.01em;
    line-height: 1.25;
    color: var(--ios-label-primary);
  }

  .m-hero__desc {
    margin: 4px 0 0;
    font-size: 12.5px;
    color: var(--ios-label-secondary);
    line-height: 1.45;
  }

  .m-hero__pills {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }

  .m-hero__pill {
    display: inline-flex;
    align-items: center;
    min-height: 30px;
    padding: 0 11px;
    border-radius: var(--m-radius-pill, 999px);
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
    font-variant-numeric: tabular-nums;
    transition: opacity 0.12s ease;
  }

  .m-hero__pill:active {
    opacity: 0.72;
  }

  .m-hero__pill--danger {
    background: color-mix(in srgb, var(--ios-red) 11%, transparent);
    border: 1px solid color-mix(in srgb, var(--ios-red) 26%, transparent);
    color: var(--ios-red);
  }

  .m-hero__pill--warning {
    background: color-mix(in srgb, var(--ios-orange) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--ios-orange) 28%, transparent);
    color: var(--ios-orange);
  }

  .m-hero__pill--info {
    background: color-mix(in srgb, var(--ios-blue) 11%, transparent);
    border: 1px solid color-mix(in srgb, var(--ios-blue) 26%, transparent);
    color: var(--ios-blue);
  }

  .m-summary-error {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding-block: 32px;
  }

  .m-hero__kpi-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-top: 14px;
    padding-top: 12px;
    border-top: 0.5px solid color-mix(in srgb, var(--ios-separator) 80%, transparent);
    gap: 4px;
  }

  .m-hero__kpi {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 6px 2px;
    border-radius: 10px;
    text-decoration: none;
    color: var(--ios-label);
    transition:
      background 0.14s ease,
      transform 0.1s ease;
    -webkit-tap-highlight-color: transparent;
  }

  .m-hero__kpi:active {
    background: color-mix(in srgb, var(--ios-fill) 60%, transparent);
    transform: scale(0.96);
  }

  .m-hero__kpi-val {
    font-size: 19px;
    font-weight: 700;
    line-height: 1.15;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    color: var(--ios-label);
  }

  .m-hero__kpi-val--info {
    color: var(--ios-blue);
  }

  .m-hero__kpi-val--warning {
    color: var(--ios-orange);
  }

  .m-hero__kpi-val--danger {
    color: var(--ios-red);
  }

  .m-hero__kpi-val--zero {
    color: var(--ios-label-tertiary);
    font-weight: 600;
  }

  .m-hero__kpi-label {
    font-size: 11px;
    color: var(--ios-label-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  .m-quick-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
  }

  .m-quick {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 40px;
    padding: 6px 8px;
    border: 1px solid color-mix(in srgb, var(--m-border) 78%, transparent);
    border-radius: 14px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 92%, transparent);
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 88%),
      var(--m-card-shadow);
    color: var(--ios-label-primary, var(--color-text-primary));
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;
    transition: transform 0.14s var(--m-ease-spring);
  }

  .m-quick__icon-badge {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 8px;
    font-size: 14px;
    flex-shrink: 0;
  }

  .m-quick__icon-badge--blue {
    background: color-mix(in srgb, var(--ios-blue) 12%, transparent);
    color: var(--ios-blue);
  }

  .m-quick__icon-badge--amber {
    background: color-mix(in srgb, var(--ios-orange) 14%, transparent);
    color: var(--ios-orange);
  }

  .m-quick__icon-badge--indigo {
    background: color-mix(in srgb, var(--m-ai-accent-soft) 14%, transparent);
    color: var(--m-ai-accent);
  }

  :global(html.dark .m-quick__icon-badge--indigo) {
    color: var(--m-ai-accent);
  }

  .m-quick:active {
    transform: scale(0.97);
    background: var(--ios-fill-quaternary);
  }

  .m-health-strip {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 16px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 92%, transparent);
    border: 1px solid color-mix(in srgb, var(--m-border) 78%, transparent);
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 88%),
      var(--m-card-shadow);
    color: var(--ios-label);
    text-decoration: none;
    transition: transform 0.14s var(--m-ease-spring);
  }

  .m-health-strip:active {
    transform: scale(0.985);
  }

  .m-health-strip__left {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 7px;
    min-width: 0;
  }

  .m-health-strip__title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--ios-label);
  }

  .m-health-strip__stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(max-content, 1fr));
    align-items: center;
    gap: 6px 8px;
    font-size: 12px;
    color: var(--ios-label-secondary);
  }

  @media (max-width: 359px) {
    .m-health-strip__stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .m-health-stat {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .m-health-stat__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ios-label-tertiary) 45%, transparent);
  }

  .m-health-stat--ok {
    color: var(--ios-green);
  }

  .m-health-stat--ok .m-health-stat__dot {
    background: var(--ios-green);
  }

  .m-health-stat--warn {
    color: var(--ios-orange);
  }

  .m-health-stat--warn .m-health-stat__dot {
    background: var(--ios-orange);
  }

  .m-health-stat--danger {
    color: var(--ios-red);
  }

  .m-health-stat--danger .m-health-stat__dot {
    background: var(--ios-red);
  }

  .m-health-strip__chevron {
    color: var(--ios-label-tertiary);
    flex-shrink: 0;
  }
</style>

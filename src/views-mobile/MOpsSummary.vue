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
        <div v-if="summary && attentionCount > 0" class="m-hero__pills">
          <router-link
            v-if="summary.failedJobs > 0 && canOpenMobile('m-jobs')"
            to="/m/jobs?status=FAILED"
            class="m-hero__pill m-hero__pill--danger"
          >
            {{ t('mobile.summary.failedJobs') }} · {{ summary.failedJobs }}
          </router-link>
          <router-link
            v-if="summary.openAlerts > 0 && canOpenMobile('m-alerts')"
            to="/m/alerts"
            class="m-hero__pill m-hero__pill--warning"
          >
            {{ t('mobile.summary.openAlerts') }} · {{ summary.openAlerts }}
          </router-link>
          <router-link
            v-if="summary.pendingApprovals > 0 && canOpenMobile('m-approvals')"
            to="/m/approvals"
            class="m-hero__pill m-hero__pill--info"
          >
            {{ t('mobile.summary.pendingApprovals') }} · {{ summary.pendingApprovals }}
          </router-link>
          <router-link
            v-if="summary.slaBreaches > 0 && canOpenMobile('m-jobs')"
            to="/m/jobs?slaBreached=1"
            class="m-hero__pill m-hero__pill--warning"
          >
            {{ t('mobile.summary.slaBreaches') }} · {{ summary.slaBreaches }}
          </router-link>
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
        <div class="m-metric-grid">
          <component
            :is="canOpenMobile('m-jobs') ? 'router-link' : 'div'"
            :to="canOpenMobile('m-jobs') ? '/m/jobs?status=RUNNING' : undefined"
            class="m-metric"
            :class="{ 'm-metric--zero': !(summary.runningJobs > 0) }"
          >
            <span class="m-metric__label">{{ t('mobile.summary.runningJobs') }}</span>
            <span class="m-metric__value">{{ summary.runningJobs }}</span>
          </component>
          <component
            :is="canOpenMobile('m-jobs') ? 'router-link' : 'div'"
            :to="canOpenMobile('m-jobs') ? '/m/jobs?status=FAILED' : undefined"
            class="m-metric"
            :class="{ 'm-metric--zero': !(summary.failedJobs > 0) }"
          >
            <span class="m-metric__label">{{ t('mobile.summary.failedJobs') }}</span>
            <span
              class="m-metric__value"
              :class="summary.failedJobs > 0 ? 'm-metric__value--danger' : ''"
            >
              {{ summary.failedJobs }}
            </span>
          </component>
          <component
            :is="canOpenMobile('m-approvals') ? 'router-link' : 'div'"
            :to="canOpenMobile('m-approvals') ? '/m/approvals' : undefined"
            class="m-metric"
            :class="{ 'm-metric--zero': !(summary.pendingApprovals > 0) }"
          >
            <span class="m-metric__label">{{ t('mobile.summary.pendingApprovals') }}</span>
            <span
              class="m-metric__value"
              :class="summary.pendingApprovals > 0 ? 'm-metric__value--warning' : ''"
            >
              {{ summary.pendingApprovals }}
            </span>
          </component>
          <component
            :is="canOpenMobile('m-alerts') ? 'router-link' : 'div'"
            :to="canOpenMobile('m-alerts') ? '/m/alerts' : undefined"
            class="m-metric"
            :class="{ 'm-metric--zero': !(summary.openAlerts > 0) }"
          >
            <span class="m-metric__label">{{ t('mobile.summary.openAlerts') }}</span>
            <span
              class="m-metric__value"
              :class="
                summary.criticalAlerts > 0
                  ? 'm-metric__value--danger'
                  : summary.openAlerts > 0
                    ? 'm-metric__value--warning'
                    : ''
              "
            >
              {{ summary.openAlerts }}
            </span>
          </component>
        </div>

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
              <span class="m-health-stat m-health-stat--ok">
                <i class="m-health-stat__dot" aria-hidden="true" />
                {{ t('mobile.summary.onlineShort', { n: summary.onlineWorkers }) }}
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
                :class="summary.offlineWorkers > 0 ? 'm-health-stat--danger' : ''"
              >
                <i class="m-health-stat__dot" aria-hidden="true" />
                {{ t('mobile.summary.offlineShort', { n: summary.offlineWorkers }) }}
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

        <router-link v-if="canOpenMobile('m-outbox')" to="/m/outbox" class="m-outbox-link">
          <span class="m-outbox-link__left">
            <Promotion :size="14" aria-hidden="true" />
            <span>{{ t('mobile.summary.outboxQuick') }}</span>
          </span>
          <ChevronRight :size="15" class="m-health-strip__chevron" aria-hidden="true" />
        </router-link>
      </template>

      <MSkeleton v-else-if="loading" :count="4" />
      <div v-else-if="loadError" class="m-empty m-summary-error" role="alert">
        <span>{{ t('mobile.common.loadFail') }}</span>
        <button class="m-btn" type="button" @click="load">{{ t('common.retry') }}</button>
      </div>
      <div v-else class="m-empty">{{ t('mobile.common.empty') }}</div>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useI18n } from 'vue-i18n'
  import { ChevronRight, Cpu, Files, GitBranch, ScrollText, Send as Promotion } from '@lucide/vue'
  import { ElMessage } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { useTenantStore } from '@/stores/tenant'
  import { usePermissionStore } from '@/stores/permission'
  import { mobileMenuAccess } from '@/router/mobileMenuAccess'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { REFRESH_INTERVAL_COLD_MS } from '@/layout-mobile/composables/refreshIntervals'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import MSkeleton from '@/layout-mobile/MSkeleton.vue'
  import MTenantDailyProgress from './MTenantDailyProgress.vue'
  import { getOpsSummary } from '@/api/ops'
  import type { ConsoleOpsSummaryResponse } from '@/types/console-api'

  const tenant = useTenantStore()
  const permission = usePermissionStore()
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
    loading.value = true
    loadError.value = false
    try {
      const result = await getOpsSummary(request.tenantId)
      if (scope.isCurrent(request)) summary.value = result
    } catch {
      if (scope.isCurrent(request)) {
        summary.value = null
        loadError.value = true
        ElMessage.error(t('mobile.common.loadFail'))
      }
    } finally {
      if (scope.isCurrent(request)) loading.value = false
    }
  }
  watch(
    () => tenant.tenantId,
    () => {
      summary.value = null
      loading.value = false
      loadError.value = false
    },
    { flush: 'sync' },
  )
  useTenantReload(load)
  // 30s 轮询：页面在前台时自动刷新，切后台时暂停（oncall 场景）
  useAutoRefresh(load, REFRESH_INTERVAL_COLD_MS)
</script>

<style scoped>
  /* 柔和值班简报 Hero 卡：浅色用柔蓝/暖杏渐变，深色用微亮板岩渐变，与下方卡片自然过渡 */
  .m-hero {
    position: relative;
    overflow: hidden;
    padding: 16px 18px;
    border-radius: 18px;
    border: 1px solid color-mix(in srgb, var(--ios-blue) 18%, var(--m-border));
    color: var(--ios-label-primary);
    background:
      radial-gradient(
        circle at 100% 0%,
        color-mix(in srgb, var(--ios-blue) 12%, transparent) 0%,
        transparent 58%
      ),
      linear-gradient(155deg, #f3f7ff 0%, #ffffff 100%);
    box-shadow: var(--m-card-shadow);
  }

  .m-hero--attention {
    border-color: color-mix(in srgb, var(--ios-orange) 24%, var(--m-border));
    background:
      radial-gradient(
        circle at 100% 0%,
        color-mix(in srgb, var(--ios-orange) 13%, transparent) 0%,
        transparent 58%
      ),
      linear-gradient(155deg, #fffaf0 0%, #ffffff 100%);
  }

  :global(html.dark .m-hero) {
    border-color: rgb(148 163 184 / 16%);
    background:
      radial-gradient(circle at 100% 0%, rgb(90 167 255 / 16%) 0%, transparent 58%),
      linear-gradient(155deg, #171f2e 0%, #141923 100%);
  }

  :global(html.dark .m-hero.m-hero--attention) {
    border-color: rgb(251 191 36 / 22%);
    background:
      radial-gradient(circle at 100% 0%, rgb(251 191 36 / 14%) 0%, transparent 58%),
      linear-gradient(155deg, #1f1b17 0%, #141923 100%);
  }

  .m-hero__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }

  .m-hero__tenant {
    padding: 3px 10px;
    border-radius: 999px;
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
    border-radius: 999px;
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
    border-radius: 999px;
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
    gap: 7px;
    min-height: 44px;
    padding: 8px 10px;
    border: 1px solid var(--m-border, var(--color-border-light));
    border-radius: 14px;
    background: var(--ios-bg-elevated, var(--color-bg-card));
    box-shadow: var(--m-card-shadow);
    color: var(--ios-label-primary, var(--color-text-primary));
    text-decoration: none;
    font-size: 13px;
    font-weight: 600;
    transition: transform 0.12s ease-out;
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
    background: color-mix(in srgb, #6366f1 14%, transparent);
    color: #4f46e5;
  }

  :global(html.dark .m-quick__icon-badge--indigo) {
    color: #818cf8;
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
    padding: 12px 14px;
    border-radius: 16px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 82%, transparent);
    backdrop-filter: saturate(140%) blur(12px);
    -webkit-backdrop-filter: saturate(140%) blur(12px);
    border: 1px solid var(--m-border);
    box-shadow: var(--m-card-shadow);
    color: var(--ios-label);
    text-decoration: none;
    transition: transform 0.12s ease;
  }

  .m-health-strip:active {
    transform: scale(0.985);
  }

  .m-health-strip__left {
    display: flex;
    flex-direction: column;
    gap: 6px;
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
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    font-size: 12.5px;
    color: var(--ios-label-secondary);
  }

  .m-health-stat {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-variant-numeric: tabular-nums;
  }

  .m-health-stat__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--ios-label-quaternary);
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

  .m-outbox-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 82%, transparent);
    border: 1px solid var(--m-border);
    color: var(--ios-label-secondary);
    font-size: 13px;
    text-decoration: none;
  }

  .m-outbox-link__left {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
</style>

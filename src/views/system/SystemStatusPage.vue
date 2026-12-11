<template>
  <PageContainer>
    <div class="workspace-card workspace-card--flat-body status-page">
      <div class="workspace-card__body status-page__body">
        <!-- 顶部总体状态横幅：左侧柔和信标 + 语义标题 + 健康分布条；右侧检测时间与快捷操作 -->
        <section class="status-hero" :class="`is-${heroTone}`" aria-live="polite">
          <div class="status-hero__top">
            <div class="status-hero__main">
              <span class="status-hero__beacon" aria-hidden="true">
                <span class="status-hero__lamp" />
              </span>
              <div class="status-hero__copy">
                <div class="status-hero__title-row">
                  <h1 class="status-hero__title">{{ heroTitle }}</h1>
                  <span v-if="checkedAtLabel" class="status-hero__time">
                    <Clock :size="12" aria-hidden="true" />
                    <span>{{ t('systemStatus.lastChecked', { time: checkedAtLabel }) }}</span>
                  </span>
                </div>
                <p class="status-hero__subtitle">{{ heroSubtitle }}</p>
              </div>
            </div>

            <div class="status-hero__actions">
              <el-button
                v-if="canOpenDiagnostic"
                size="small"
                :icon="Activity"
                @click="router.push('/ops/diagnostic')"
              >
                {{ t('systemStatus.openDiagnostic') }}
              </el-button>
              <el-button
                v-if="canOpenMaintenance"
                size="small"
                :icon="Wrench"
                @click="router.push({ path: '/system/settings', query: { tab: 'maintenance' } })"
              >
                {{ t('systemStatus.openMaintenance') }}
              </el-button>
              <el-button
                size="small"
                type="primary"
                :icon="RefreshCw"
                :loading="loading"
                @click="loadStatus(true)"
              >
                {{ t('systemStatus.refresh') }}
              </el-button>
            </div>
          </div>

          <!-- 分段健康条（对标 status.claude.com 直观分段状态条） -->
          <div
            v-if="components.length"
            class="status-hero__bars"
            role="list"
            :aria-label="t('systemStatus.healthBarLabel')"
          >
            <div
              v-for="item in components"
              :key="item.code"
              role="listitem"
              class="status-hero__tick"
              :class="`is-${componentTone(item.status)}`"
              :title="`${componentName(item.code)} · ${t(`systemStatus.componentState.${item.status}`)}`"
            />
          </div>
        </section>

        <!-- 加载失败提示（已有缓存组件时显示行内提示，离线空态走下方专用卡片） -->
        <el-alert
          v-if="loadError && components.length"
          type="error"
          show-icon
          :closable="false"
          :title="t('systemStatus.loadFailed')"
        >
          <template #default>
            <el-button size="small" type="primary" plain @click="loadStatus(true)">
              {{ t('systemStatus.retry') }}
            </el-button>
          </template>
        </el-alert>

        <!-- 主内容区：左栏服务状态矩阵 + 右栏概览/维护/变更时间线，消除大屏横向留白 -->
        <div class="status-grid">
          <div class="status-grid__primary">
            <div v-if="loading && !components.length && !loadError" class="status-skeleton">
              <el-skeleton :rows="6" animated />
            </div>

            <section v-else-if="isOfflineEmpty" class="status-offline" role="status">
              <div class="status-offline__icon" aria-hidden="true">
                <ServerOff :size="24" />
              </div>
              <h2 class="status-offline__title">{{ t('systemStatus.offlinePanelTitle') }}</h2>
              <p class="status-offline__desc">{{ t('systemStatus.offlinePanelDesc') }}</p>
              <p v-if="hasRecoveryRedirect" class="status-offline__target">
                {{ t('systemStatus.offlineReturnTarget', { path: recoveryTarget }) }}
              </p>
              <p class="status-offline__hint">
                {{ t('systemStatus.offlineAutoRetry', { seconds: OFFLINE_POLL_SECONDS }) }}
              </p>
              <div class="status-offline__actions">
                <el-button
                  type="primary"
                  :icon="RefreshCw"
                  :loading="loading"
                  @click="loadStatus(true)"
                >
                  {{ t('systemStatus.retryNow') }}
                </el-button>
                <el-button @click="goToLogin">
                  {{ t('systemStatus.backToLogin') }}
                </el-button>
              </div>
            </section>

            <div v-else class="status-groups">
              <section v-for="group in groupedComponents" :key="group.key" class="status-group">
                <header class="status-group__head">
                  <div class="status-group__title-wrap">
                    <h2>{{ group.label }}</h2>
                  </div>
                  <span
                    class="status-group__pill"
                    :class="
                      group.healthyCount === group.items.length ? 'is-healthy' : 'is-attention'
                    "
                  >
                    {{ group.healthyCount }} / {{ group.items.length }}
                  </span>
                </header>

                <div class="status-group__list">
                  <div v-for="item in group.items" :key="item.code" class="status-row">
                    <span
                      class="status-row__icon"
                      :class="`is-${componentTone(item.status)}`"
                      aria-hidden="true"
                    >
                      <component :is="componentIcon(item.code)" :size="15" />
                    </span>

                    <div class="status-row__info">
                      <div class="status-row__name-line">
                        <span class="status-row__name">{{ componentName(item.code) }}</span>
                        <span
                          v-if="item.totalCount != null && item.activeCount != null"
                          class="status-row__meta-pill"
                        >
                          {{
                            t('systemStatus.workerCount', {
                              active: item.activeCount,
                              total: item.totalCount,
                            })
                          }}
                        </span>
                        <span
                          v-if="item.circuitBreakerState && item.circuitBreakerState !== 'CLOSED'"
                          class="status-row__meta-pill is-warning"
                        >
                          {{ t('systemStatus.cbBadge', { state: item.circuitBreakerState }) }}
                        </span>
                        <span
                          v-if="passiveDegradedSet.has(item.code)"
                          class="status-row__meta-pill is-warning"
                        >
                          {{ t('systemStatus.passiveDegradedBadge') }}
                        </span>
                      </div>
                      <div class="status-row__desc">{{ componentDesc(item.code) }}</div>
                    </div>

                    <span class="status-badge" :class="`is-${componentTone(item.status)}`">
                      <span class="status-badge__dot" aria-hidden="true" />
                      <span>{{ t(`systemStatus.componentState.${item.status}`) }}</span>
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <aside class="status-grid__rail">
            <!-- 紧凑摘要 KPI 条 -->
            <section class="status-kpis">
              <div class="status-kpi">
                <span class="status-kpi__label">{{ t('systemStatus.kpiHealthy') }}</span>
                <strong class="status-kpi__value is-success">
                  {{ healthyCount }}<small>/{{ components.length }}</small>
                </strong>
              </div>
              <div class="status-kpi">
                <span class="status-kpi__label">{{ t('systemStatus.kpiImpacted') }}</span>
                <strong class="status-kpi__value" :class="impactedCount > 0 ? 'is-danger' : ''">
                  {{ impactedCount }}
                </strong>
              </div>
              <div class="status-kpi">
                <span class="status-kpi__label">{{ t('systemStatus.kpiCacheTtl') }}</span>
                <strong class="status-kpi__value">
                  {{ t('systemStatus.kpiSeconds', { seconds: cacheTtlSeconds }) }}
                </strong>
              </div>
            </section>

            <!-- 当前/计划维护公告卡片，无维护时展示简洁的维护与降级概览 -->
            <section
              v-if="maintenance && maintenance.enabled"
              class="status-maintenance"
              :class="{
                'is-active': maintenance.active,
                'is-danger': maintenance.active && !maintenance.readOnly,
              }"
            >
              <div class="status-maintenance__head">
                <Wrench :size="14" aria-hidden="true" />
                <strong>{{ maintenanceModeLabel }}</strong>
              </div>
              <div
                v-if="(maintenance.startsAt && !maintenance.active) || maintenance.etaAt"
                class="status-maintenance__times"
              >
                <span v-if="maintenance.startsAt && !maintenance.active">
                  {{
                    t('systemStatus.maintenanceStartsAt', {
                      time: fmtDatetime(maintenance.startsAt),
                    })
                  }}
                </span>
                <span v-if="maintenance.etaAt">
                  {{ t('systemStatus.maintenanceEta', { time: fmtDatetime(maintenance.etaAt) }) }}
                </span>
              </div>
              <p v-if="maintenance.message" class="status-maintenance__msg">
                {{ maintenance.message }}
              </p>
              <div v-if="maintenance.affectedServices.length" class="status-maintenance__chips">
                <el-tag
                  v-for="svc in maintenance.affectedServices"
                  :key="svc"
                  size="small"
                  effect="plain"
                  type="warning"
                >
                  {{ componentName(svc) }}
                </el-tag>
              </div>
            </section>

            <section v-else class="status-guard">
              <header class="status-guard__head">
                <h2>{{ t('systemStatus.guardTitle') }}</h2>
              </header>
              <dl class="status-guard__list">
                <div class="status-guard__row">
                  <dt>{{ t('systemStatus.guardMaintenanceLabel') }}</dt>
                  <dd>
                    <span class="status-guard__ok">
                      <span class="status-guard__dot" aria-hidden="true" />
                      {{ t('systemStatus.guardMaintenanceIdle') }}
                    </span>
                  </dd>
                </div>
                <div class="status-guard__row">
                  <dt>{{ t('systemStatus.guardDegradationLabel') }}</dt>
                  <dd>
                    <span v-if="passiveDegradedSet.size === 0" class="status-guard__muted">
                      {{ t('systemStatus.guardDegradationNone') }}
                    </span>
                    <div v-else class="status-maintenance__chips">
                      <el-tag
                        v-for="src in [...passiveDegradedSet]"
                        :key="src"
                        size="small"
                        effect="plain"
                        type="warning"
                      >
                        {{ componentName(src) }}
                      </el-tag>
                    </div>
                  </dd>
                </div>
                <div class="status-guard__row">
                  <dt>{{ t('systemStatus.guardScopeLabel') }}</dt>
                  <dd class="status-guard__mono">
                    {{ tenant.tenantId || t('systemStatus.guardScopeGlobal') }}
                  </dd>
                </div>
              </dl>
            </section>

            <!-- 近期状态变更时间线（弹性撑满右栏剩余高度，与左栏底边平齐） -->
            <section class="status-events">
              <header class="status-events__head">
                <div class="status-events__title-row">
                  <h2>{{ t('systemStatus.eventsTitle') }}</h2>
                  <span class="status-group__pill">{{
                    t('systemStatus.eventsCount', { n: recentEvents.length })
                  }}</span>
                </div>
                <p>{{ t('systemStatus.eventsSubtitle') }}</p>
              </header>

              <div v-if="recentEvents.length" class="status-events__list">
                <article v-for="evt in recentEvents" :key="evt.id" class="status-event">
                  <span
                    class="status-event__dot"
                    :class="`is-${evt.severity}`"
                    aria-hidden="true"
                  />
                  <div class="status-event__body">
                    <div class="status-event__top">
                      <span class="status-event__component">{{
                        componentName(evt.componentCode)
                      }}</span>
                      <span class="status-event__time">{{ fmtDatetime(evt.occurredAt) }}</span>
                    </div>
                    <div class="status-event__transition">
                      {{ localizeEventState(evt.fromStatus) }} →
                      {{ localizeEventState(evt.toStatus) }}
                    </div>
                    <p v-if="evt.summary" class="status-event__summary">{{ evt.summary }}</p>
                  </div>
                </article>
              </div>

              <div v-else class="status-events__empty">
                <span class="status-events__empty-badge" aria-hidden="true">
                  <CheckCircle2 :size="16" />
                </span>
                <div class="status-events__empty-copy">
                  <p>{{ t('systemStatus.eventsEmpty') }}</p>
                  <span>{{ t('systemStatus.cacheHint', { seconds: cacheTtlSeconds }) }}</span>
                </div>
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, onMounted, onUnmounted, ref, type Component } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    Activity,
    CheckCircle2,
    Clock,
    Cpu,
    Database,
    HardDrive,
    Radio,
    RefreshCw,
    Server,
    ServerOff,
    Workflow,
    Wrench,
    Zap,
  } from '@lucide/vue'
  import {
    getSystemStatus,
    type SystemComponentGroup,
    type SystemComponentHealth,
    type SystemComponentStatus,
  } from '@/api/system.status'
  import { sanitizeRecoveryRedirect } from '@/router/permissionFallback'
  import { useAppStore } from '@/stores/app'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { fmtDatetime } from '@/utils/datetime'
  import PageContainer from '@/components/common/PageContainer.vue'

  const OFFLINE_POLL_SECONDS = 5

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const app = useAppStore()
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const { canOpenPath } = useRouteAccess()

  const loading = ref(false)
  const loadError = ref(false)
  let offlinePollTimer: ReturnType<typeof setInterval> | null = null

  const isOfflineLanding = computed(() => route.query.offline === '1')
  const hasRecoveryRedirect = computed(
    () => isOfflineLanding.value || typeof route.query.redirect === 'string',
  )
  const recoveryTarget = computed(() => sanitizeRecoveryRedirect(route.query.redirect))
  const isOfflineEmpty = computed(
    () => (loadError.value || isOfflineLanding.value) && !components.value.length,
  )

  const canOpenDiagnostic = computed(() => canOpenPath('/ops/diagnostic'))
  const canOpenMaintenance = computed(() => canOpenPath('/system/settings'))

  const overallStatus = computed(() => app.systemStatus.overallStatus ?? 'OPERATIONAL')
  const components = computed(() => app.systemStatus.components)
  const recentEvents = computed(() => app.systemStatus.recentEvents)
  const maintenance = computed(() => app.maintenance)
  const cacheTtlSeconds = computed(() => app.systemStatus.cacheTtlSeconds || 10)
  const passiveDegradedSet = computed(() => new Set(app.activeDegradationSources))

  const checkedAtLabel = computed(() =>
    app.systemStatus.checkedAt ? fmtDatetime(app.systemStatus.checkedAt) : '',
  )

  const healthyCount = computed(
    () => components.value.filter((c) => c.status === 'OPERATIONAL').length,
  )

  const impactedCount = computed(
    () =>
      components.value.filter(
        (c) => c.status === 'OUTAGE' || c.status === 'DEGRADED' || c.status === 'MAINTENANCE',
      ).length,
  )

  const heroTone = computed(() => {
    if (isOfflineEmpty.value) return 'danger'
    const s = overallStatus.value
    if (s === 'MAJOR_OUTAGE' || s === 'PARTIAL_OUTAGE') return 'danger'
    if (s === 'DEGRADED' || app.isDegraded) return 'warning'
    if (s === 'MAINTENANCE') return 'info'
    return 'success'
  })

  const heroTitle = computed(() => {
    if (isOfflineEmpty.value) return t('systemStatus.overall.OFFLINE')
    if (overallStatus.value === 'OPERATIONAL' && app.isDegraded) {
      return t('systemStatus.overall.DEGRADED')
    }
    return t(`systemStatus.overall.${overallStatus.value}`)
  })

  const heroSubtitle = computed(() => {
    if (isOfflineEmpty.value) return t('systemStatus.overallSub.offline')
    if (loading.value && !components.value.length) {
      return t('systemStatus.overallSub.loading')
    }
    if (overallStatus.value === 'MAINTENANCE') {
      return t('systemStatus.overallSub.maintenanceActive')
    }
    const total = components.value.length
    if (impactedCount.value > 0) {
      return t('systemStatus.overallSub.issuesFound', { issues: impactedCount.value, total })
    }
    return t('systemStatus.overallSub.allHealthy', { healthy: healthyCount.value, total })
  })

  const maintenanceModeLabel = computed(() => {
    if (!maintenance.value.active) return t('systemStatus.maintenanceScheduled')
    return maintenance.value.readOnly
      ? t('systemStatus.maintenanceReadOnly')
      : t('systemStatus.maintenanceFullFreeze')
  })

  const GROUP_ORDER: readonly SystemComponentGroup[] = [
    'CONTROL_PLANE',
    'WORKERS',
    'INFRASTRUCTURE',
  ]

  const groupedComponents = computed(() => {
    const byGroup = new Map<SystemComponentGroup, SystemComponentStatus[]>()
    for (const c of components.value) {
      const list = byGroup.get(c.group) ?? []
      list.push(c)
      byGroup.set(c.group, list)
    }
    return GROUP_ORDER.filter((g) => (byGroup.get(g)?.length ?? 0) > 0).map((g) => {
      const items = byGroup.get(g) ?? []
      const count = items.filter((item) => item.status === 'OPERATIONAL').length
      return {
        key: g,
        label: t(`systemStatus.groups.${g}`),
        items,
        healthyCount: count,
      }
    })
  })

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

  function componentIcon(code: string): Component {
    return COMPONENT_ICONS[code] ?? Server
  }

  function componentName(code: string): string {
    const key = `systemStatus.components.${code}.name`
    if (te(key)) return t(key)
    const suffix = code
      .split(/[-_.]/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('')
    const fallbackKey = `degradation.source${suffix}`
    return te(fallbackKey) ? t(fallbackKey) : code
  }

  function componentDesc(code: string): string {
    const key = `systemStatus.components.${code}.desc`
    return te(key) ? t(key) : ''
  }

  function componentTone(
    status: SystemComponentHealth,
  ): 'success' | 'warning' | 'danger' | 'info' | 'muted' {
    if (status === 'OPERATIONAL') return 'success'
    if (status === 'DEGRADED') return 'warning'
    if (status === 'OUTAGE') return 'danger'
    if (status === 'MAINTENANCE') return 'info'
    return 'muted'
  }

  function localizeEventState(state: string): string {
    if (state === 'SCHEDULED') return t('systemStatus.maintenanceScheduled')
    const key = `systemStatus.componentState.${state}`
    return te(key) ? t(key) : state
  }

  function stopOfflinePolling() {
    if (offlinePollTimer) {
      clearInterval(offlinePollTimer)
      offlinePollTimer = null
    }
  }

  function ensureOfflinePolling() {
    if (offlinePollTimer) return
    offlinePollTimer = setInterval(() => {
      if (!loading.value) void loadStatus(false)
    }, OFFLINE_POLL_SECONDS * 1000)
  }

  async function goToLogin() {
    stopOfflinePolling()
    await auth.logout?.().catch(() => undefined)
    await router.replace({
      name: 'login',
      ...(hasRecoveryRedirect.value ? { query: { redirect: recoveryTarget.value } } : {}),
    })
  }

  async function tryRecoverSessionAndReturn() {
    if (!hasRecoveryRedirect.value) return
    if (!auth.profileLoaded && typeof auth.fetchMe === 'function') {
      try {
        await auth.fetchMe()
      } catch (err) {
        const status = (err as { response?: { status?: number } } | null)?.response?.status
        if (status === 401) {
          await goToLogin()
        }
        return
      }
    }
    if (auth.profileLoaded) {
      stopOfflinePolling()
      await router.replace(recoveryTarget.value)
    }
  }

  async function loadStatus(forceRefresh = false) {
    loading.value = true
    loadError.value = false
    try {
      const data = await getSystemStatus({
        tenantId: tenant.tenantId || undefined,
        refresh: forceRefresh,
        silent: true,
      })
      app.setSystemStatus(data)
      app.setMaintenance({
        ...data.maintenance,
        adminBypass: data.maintenance.active && auth.hasPermission(AUTHORITY_ROLES.ADMIN),
        lastSyncedAt: new Date().toISOString(),
        syncError: null,
        isStale: false,
      })
      stopOfflinePolling()
      await tryRecoverSessionAndReturn()
    } catch {
      loadError.value = true
      if (hasRecoveryRedirect.value || !components.value.length) {
        ensureOfflinePolling()
      }
    } finally {
      loading.value = false
    }
  }

  onMounted(() => {
    void loadStatus(false)
  })
  onUnmounted(() => {
    stopOfflinePolling()
  })
  useTenantReload(() => void loadStatus(false))
</script>

<style scoped>
  .status-page__body {
    gap: var(--space-md);
  }

  /* ── 顶部总体状态横幅 ── */
  .status-hero {
    --hero-accent: var(--color-success);
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 15px 18px;
    border-radius: var(--radius-content);
    border: 1px solid color-mix(in srgb, var(--hero-accent) 22%, var(--color-border-light));
    background: linear-gradient(
      135deg,
      color-mix(in srgb, var(--hero-accent) 7%, var(--color-bg-card)) 0%,
      var(--color-bg-card) 56%
    );
  }

  .status-hero.is-warning {
    --hero-accent: var(--color-warning);
  }

  .status-hero.is-danger {
    --hero-accent: var(--color-danger);
  }

  .status-hero.is-info {
    --hero-accent: var(--color-info);
  }

  .status-hero__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    flex-wrap: wrap;
  }

  .status-hero__main {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }

  .status-hero__beacon {
    flex-shrink: 0;
    display: inline-grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: 11px;
    border: 1px solid color-mix(in srgb, var(--hero-accent) 24%, transparent);
    background: color-mix(in srgb, var(--hero-accent) 12%, transparent);
  }

  .status-hero__lamp {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--hero-accent);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--hero-accent) 22%, transparent);
  }

  .status-hero__copy {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .status-hero__title-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .status-hero__title {
    margin: 0;
    font-size: 17px;
    font-weight: 650;
    letter-spacing: -0.015em;
    color: var(--color-text-primary);
    line-height: 1.25;
  }

  .status-hero__time {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
    padding: 2px var(--space-sm);
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-bg-subtle) 85%, transparent);
    border: 1px solid var(--color-border-light);
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .status-hero__subtitle {
    margin: 0;
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
    line-height: 1.4;
  }

  .status-hero__actions {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .status-hero__bars {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12px, 1fr));
    gap: 6px;
    padding-top: 2px;
  }

  .status-hero__tick {
    height: 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-text-tertiary) 35%, transparent);
    transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .status-hero__tick:hover {
    transform: scaleY(1.45);
  }

  .status-hero__tick.is-success {
    background: color-mix(in srgb, var(--color-success) 82%, transparent);
  }

  .status-hero__tick.is-warning {
    background: color-mix(in srgb, var(--color-warning) 86%, transparent);
  }

  .status-hero__tick.is-danger {
    background: color-mix(in srgb, var(--color-danger) 86%, transparent);
  }

  .status-hero__tick.is-info {
    background: color-mix(in srgb, var(--color-info) 86%, transparent);
  }

  /* ── 双栏内容区：左右等高拉齐，消除右下方大块空白 ── */
  .status-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.65fr) minmax(320px, 1fr);
    gap: var(--space-md);
    align-items: stretch;
  }

  .status-grid__primary,
  .status-grid__rail {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  /* ── 分组服务矩阵 ── */
  .status-groups {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .status-group {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .status-group__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 58%, var(--color-bg-card));
  }

  .status-group__head h2 {
    margin: 0;
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--color-text-secondary);
  }

  .status-group__pill {
    padding: 1px var(--space-sm);
    border-radius: 999px;
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
  }

  .status-group__pill.is-healthy {
    color: var(--color-success);
    border-color: color-mix(in srgb, var(--color-success) 26%, transparent);
    background: color-mix(in srgb, var(--color-success) 9%, transparent);
  }

  .status-group__pill.is-attention {
    color: var(--color-warning);
    border-color: color-mix(in srgb, var(--color-warning) 30%, transparent);
    background: color-mix(in srgb, var(--color-warning) 10%, transparent);
  }

  .status-group__list {
    display: flex;
    flex-direction: column;
  }

  .status-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--color-border-light);
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .status-row:last-child {
    border-bottom: none;
  }

  .status-row:hover {
    background: color-mix(in srgb, var(--color-bg-subtle) 55%, transparent);
  }

  .status-row__icon {
    flex-shrink: 0;
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 9px;
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 80%, transparent);
    color: var(--color-text-secondary);
  }

  .status-row__icon.is-success {
    color: var(--color-success);
    border-color: color-mix(in srgb, var(--color-success) 20%, transparent);
    background: color-mix(in srgb, var(--color-success) 8%, transparent);
  }

  .status-row__icon.is-warning {
    color: var(--color-warning);
    border-color: color-mix(in srgb, var(--color-warning) 24%, transparent);
    background: color-mix(in srgb, var(--color-warning) 10%, transparent);
  }

  .status-row__icon.is-danger {
    color: var(--color-danger);
    border-color: color-mix(in srgb, var(--color-danger) 24%, transparent);
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
  }

  .status-row__icon.is-info {
    color: var(--color-info);
    border-color: color-mix(in srgb, var(--color-info) 24%, transparent);
    background: color-mix(in srgb, var(--color-info) 10%, transparent);
  }

  .status-row__info {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .status-row__name-line {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .status-row__name {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .status-row__desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .status-row__meta-pill {
    padding: 1px 7px;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    font-size: 11px;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .status-row__meta-pill.is-warning {
    border-color: color-mix(in srgb, var(--color-warning) 35%, transparent);
    background: color-mix(in srgb, var(--color-warning) 12%, transparent);
    color: var(--color-warning);
  }

  .status-badge {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: var(--space-xs) 10px;
    border-radius: 999px;
    font-size: var(--font-size-xs);
    font-weight: 550;
    --badge-color: var(--color-text-tertiary);
    color: var(--badge-color);
    background: color-mix(in srgb, var(--badge-color) 11%, transparent);
    border: 1px solid color-mix(in srgb, var(--badge-color) 24%, transparent);
  }

  .status-badge.is-success {
    --badge-color: var(--color-success);
  }

  .status-badge.is-warning {
    --badge-color: var(--color-warning);
  }

  .status-badge.is-danger {
    --badge-color: var(--color-danger);
  }

  .status-badge.is-info {
    --badge-color: var(--color-info);
  }

  .status-badge__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--badge-color);
  }

  /* ── 右侧概览与时间线 ── */
  .status-kpis {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-sm);
  }

  .status-kpi {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
    padding: 12px 13px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .status-kpi__label {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
  }

  .status-kpi__value {
    font-size: 18px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    color: var(--color-text-primary);
    line-height: 1.2;
  }

  .status-kpi__value small {
    margin-left: 1px;
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-text-tertiary);
  }

  .status-kpi__value.is-success {
    color: var(--color-success);
  }

  .status-kpi__value.is-danger {
    color: var(--color-danger);
  }

  .status-maintenance {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    padding: 14px var(--space-md);
    border-radius: var(--radius-content);
    border: 1px solid color-mix(in srgb, var(--color-info) 30%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-info) 7%, var(--color-bg-card));
  }

  .status-maintenance.is-active {
    border-color: color-mix(in srgb, var(--color-warning) 35%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 8%, var(--color-bg-card));
  }

  .status-maintenance.is-danger {
    border-color: color-mix(in srgb, var(--color-danger) 35%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 8%, var(--color-bg-card));
  }

  .status-maintenance__head {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: var(--font-size-sm);
    color: var(--color-text-primary);
  }

  .status-maintenance__times {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 11.5px;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .status-maintenance__msg {
    margin: 0;
    font-size: 12.5px;
    color: var(--color-text-secondary);
    line-height: 1.5;
  }

  .status-maintenance__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .status-guard {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .status-guard__head {
    padding: 8px 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 58%, var(--color-bg-card));
  }

  .status-guard__head h2 {
    margin: 0;
    font-size: 12.5px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--color-text-secondary);
  }

  .status-guard__list {
    margin: 0;
    padding: 4px 14px;
    display: flex;
    flex-direction: column;
  }

  .status-guard__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    padding: 9px 0;
    border-bottom: 1px solid var(--color-border-light);
  }

  .status-guard__row:last-child {
    border-bottom: none;
  }

  .status-guard__row dt {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .status-guard__row dd {
    margin: 0;
    font-size: var(--font-size-xs);
    font-weight: 550;
    color: var(--color-text-primary);
  }

  .status-guard__ok {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--color-success-text);
  }

  .status-guard__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-success);
  }

  .status-guard__muted {
    color: var(--color-text-secondary);
  }

  .status-guard__mono {
    font-family: var(--font-family-mono);
    color: var(--color-text-primary);
  }

  .status-events {
    flex: 1 1 auto;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    padding: 14px var(--space-md);
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-height: 220px;
  }

  .status-events__head {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .status-events__title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
  }

  .status-events__head h2 {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .status-events__head p {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.45;
  }

  .status-events__list {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding-left: var(--space-md);
  }

  .status-events__list::before {
    content: '';
    position: absolute;
    left: 4px;
    top: 6px;
    bottom: 6px;
    width: 1px;
    background: var(--color-border-light);
  }

  .status-event {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .status-event__dot {
    position: absolute;
    left: -16px;
    top: 5px;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--color-info);
    box-shadow: 0 0 0 3px var(--color-bg-card);
  }

  .status-event__dot.is-success {
    background: var(--color-success);
  }

  .status-event__dot.is-warning {
    background: var(--color-warning);
  }

  .status-event__dot.is-danger {
    background: var(--color-danger);
  }

  .status-event__body {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .status-event__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
  }

  .status-event__component {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .status-event__time {
    font-size: 11px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .status-event__transition {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .status-event__summary {
    margin: 2px 0 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.45;
  }

  .status-events__empty {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 10px;
    padding: 24px 18px;
    border-radius: var(--radius-md);
    border: 1px dashed color-mix(in srgb, var(--color-success) 26%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success) 4%, var(--color-bg-subtle));
  }

  .status-events__empty-badge {
    flex-shrink: 0;
    display: inline-grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--color-success) 12%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-success) 22%, var(--color-border-light));
    color: var(--color-success);
  }

  .status-events__empty-copy {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .status-events__empty-copy p {
    margin: 0;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-text-primary);
    line-height: 1.4;
  }

  .status-events__empty-copy span {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    line-height: 1.4;
  }

  .status-skeleton {
    flex: 1 1 auto;
  }

  .status-offline {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    min-height: 280px;
    padding: 36px 24px;
    border-radius: var(--radius-content);
    border: 1px solid color-mix(in srgb, var(--color-danger) 24%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 4%, var(--color-bg-card));
  }

  .status-offline__icon {
    display: inline-grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: 14px;
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 12%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-danger) 24%, var(--color-border-light));
    margin-bottom: 14px;
  }

  .status-offline__title {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .status-offline__desc {
    margin: 8px 0 0;
    max-width: 460px;
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
    line-height: 1.6;
  }

  .status-offline__target {
    margin: 10px 0 0;
    padding: 4px 10px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-family: var(--font-family-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .status-offline__hint {
    margin: 10px 0 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .status-offline__actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-sm);
    margin-top: 18px;
    flex-wrap: wrap;
  }

  @media (max-width: 1080px) {
    .status-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

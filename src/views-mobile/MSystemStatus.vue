<template>
  <SystemStatusOfflinePanel
    v-if="isConsoleOffline"
    :loading="loading"
    :poll-seconds="OFFLINE_POLL_SECONDS"
    :has-recovery-redirect="hasRecoveryRedirect"
    :recovery-target="recoveryTarget"
    @retry="loadStatus(true)"
  />
  <MPullRefresh v-else :on-refresh="() => loadStatus(true)">
    <div class="m-page m-status">
      <!-- 顶部总体状态卡：与桌面端一致的信标 + 语义标题 + 健康分布条 + 3 项指标 -->
      <section class="m-card m-status-hero" :class="`is-${heroTone}`" aria-live="polite">
        <div class="m-status-hero__head">
          <span class="m-status-hero__beacon" :class="`is-${heroTone}`" aria-hidden="true">
            <span class="m-status-hero__lamp" />
          </span>
          <div class="m-status-hero__copy">
            <div class="m-status-hero__title-row">
              <h1 class="m-status-hero__title">{{ heroTitle }}</h1>
              <span v-if="checkedAtLabel" class="m-status-hero__time">
                <Clock :size="11" aria-hidden="true" />
                <span>{{ checkedAtLabel }}</span>
              </span>
            </div>
            <p class="m-status-hero__desc">{{ heroSubtitle }}</p>
          </div>
        </div>

        <!-- 分段健康条（对标桌面端 status-hero__bars） -->
        <div
          v-if="components.length"
          class="m-status-hero__bars"
          role="list"
          :aria-label="t('systemStatus.healthBarLabel')"
        >
          <div
            v-for="item in components"
            :key="item.code"
            role="listitem"
            class="m-status-hero__tick"
            :class="`is-${componentTone(item.status)}`"
          />
        </div>

        <!-- 离线态精简说明与自动探测提示（合并在单张 Hero 卡内，不再堆叠两张重复红卡） -->
        <div v-if="isOfflineEmpty" class="m-status-offline-box" role="status">
          <div class="m-status-offline-box__title">
            <ServerOff :size="15" aria-hidden="true" />
            <span>{{ t('systemStatus.offlinePanelTitle') }}</span>
          </div>
          <p class="m-status-offline-box__line">{{ t('systemStatus.offlineScopeNotice') }}</p>
          <p class="m-status-offline-box__line">{{ t('systemStatus.offlineSessionHint') }}</p>
          <p
            v-if="hasRecoveryRedirect && recoveryTarget !== '/m/ops/summary'"
            class="m-status-offline-box__line"
          >
            {{ t('systemStatus.offlineReturnTarget', { path: recoveryTarget }) }}
          </p>
          <p class="m-status-offline-box__hint">
            {{ t('systemStatus.offlineAutoRetry', { seconds: OFFLINE_POLL_SECONDS }) }}
          </p>
        </div>

        <!-- 在线态 3 栏核心指标：正常组件 / 异常组件 / 探测缓存 -->
        <div v-else-if="components.length" class="m-status-kpis">
          <div class="m-status-kpi">
            <span class="m-status-kpi__label">{{ t('systemStatus.kpiHealthy') }}</span>
            <strong class="m-status-kpi__val is-success">
              {{ healthyCount }}<small>/{{ components.length }}</small>
            </strong>
          </div>
          <div class="m-status-kpi">
            <span class="m-status-kpi__label">{{ t('systemStatus.kpiImpacted') }}</span>
            <strong class="m-status-kpi__val" :class="impactedCount > 0 ? 'is-danger' : ''">
              {{ impactedCount }}
            </strong>
          </div>
          <div class="m-status-kpi">
            <span class="m-status-kpi__label">{{ t('systemStatus.kpiCacheTtl') }}</span>
            <strong class="m-status-kpi__val">
              {{ t('systemStatus.kpiSeconds', { seconds: cacheTtlSeconds }) }}
            </strong>
          </div>
        </div>

        <div class="m-status-hero__actions">
          <button
            type="button"
            class="m-status-btn is-primary"
            :disabled="loading"
            @click="loadStatus(true)"
          >
            <RefreshCw :size="14" :class="{ 'is-spin': loading }" aria-hidden="true" />
            <span>{{
              isOfflineEmpty ? t('systemStatus.retryNow') : t('systemStatus.refresh')
            }}</span>
          </button>
        </div>
      </section>

      <!-- 首次加载骨架 -->
      <section v-if="loading && !components.length && !loadError" class="m-card m-status-skeleton">
        <div class="m-status-skeleton__line" />
        <div class="m-status-skeleton__line is-short" />
        <div class="m-status-skeleton__line" />
      </section>

      <!-- 分组组件健康清单（在线态） -->
      <template v-else-if="!isOfflineEmpty">
        <section v-for="group in groupedComponents" :key="group.key" class="m-card m-status-group">
          <header class="m-status-group__head">
            <h2 class="m-status-group__title">{{ group.label }}</h2>
            <span
              class="m-status-group__pill"
              :class="group.healthyCount === group.items.length ? 'is-success' : 'is-attention'"
            >
              {{ group.healthyCount }} / {{ group.items.length }}
            </span>
          </header>

          <div class="m-status-list">
            <div v-for="item in group.items" :key="item.code" class="m-status-row">
              <span
                class="m-status-row__icon"
                :class="`is-${componentTone(item.status)}`"
                aria-hidden="true"
              >
                <component :is="componentIcon(item.code)" :size="15" />
              </span>

              <div class="m-status-row__main">
                <div class="m-status-row__name-line">
                  <span class="m-status-row__name">{{ componentName(item.code) }}</span>
                  <span
                    v-if="item.totalCount != null && item.activeCount != null"
                    class="m-status-row__meta-pill"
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
                    class="m-status-row__meta-pill is-warning"
                  >
                    {{ t('systemStatus.cbBadge', { state: item.circuitBreakerState }) }}
                  </span>
                  <span
                    v-if="passiveDegradedSet.has(item.code)"
                    class="m-status-row__meta-pill is-warning"
                  >
                    {{ t('systemStatus.passiveDegradedBadge') }}
                  </span>
                </div>
                <span v-if="componentDesc(item.code)" class="m-status-row__desc">
                  {{ componentDesc(item.code) }}
                </span>
              </div>

              <span class="m-status-pill" :class="`is-${componentTone(item.status)}`">
                <span class="m-status-pill__dot" aria-hidden="true" />
                <span>{{ t(`systemStatus.componentState.${item.status}`) }}</span>
              </span>
            </div>
          </div>
        </section>
      </template>

      <!-- 维护与降级状态卡（对齐桌面端右侧 guard 卡片，在线与离线态均可直观核对被动降级源） -->
      <section class="m-card m-status-guard">
        <header class="m-status-group__head">
          <h2 class="m-status-group__title">{{ t('systemStatus.guardTitle') }}</h2>
        </header>
        <div class="m-status-guard__rows">
          <div class="m-status-guard__row">
            <span class="m-status-guard__label">{{ t('systemStatus.guardMaintenanceLabel') }}</span>
            <span
              class="m-status-guard__val"
              :class="maintenance.active || maintenance.enabled ? 'is-warning' : 'is-success'"
            >
              <span class="m-status-pill__dot" aria-hidden="true" />
              <span>
                {{
                  maintenance.active || maintenance.enabled
                    ? maintenanceModeLabel
                    : t('systemStatus.guardMaintenanceIdle')
                }}
              </span>
            </span>
          </div>
          <div class="m-status-guard__row">
            <span class="m-status-guard__label">{{ t('systemStatus.guardDegradationLabel') }}</span>
            <span
              class="m-status-guard__val"
              :class="passiveDegradedNames.length ? 'is-warning' : ''"
            >
              {{
                passiveDegradedNames.length
                  ? passiveDegradedNames.join(' · ')
                  : t('systemStatus.guardDegradationNone')
              }}
            </span>
          </div>
          <div class="m-status-guard__row">
            <span class="m-status-guard__label">{{ t('systemStatus.guardScopeLabel') }}</span>
            <span class="m-status-guard__val is-mono">
              {{ tenant.tenantId || t('systemStatus.guardScopeGlobal') }}
            </span>
          </div>
        </div>
      </section>

      <!-- 近期状态变更 -->
      <section class="m-card m-status-events">
        <header class="m-status-group__head">
          <h2 class="m-status-group__title">{{ t('systemStatus.eventsTitle') }}</h2>
          <span class="m-status-group__pill">
            {{ t('systemStatus.eventsCount', { n: recentEvents.length }) }}
          </span>
        </header>

        <div v-if="recentEvents.length" class="m-status-events__list">
          <article
            v-for="(evt, idx) in recentEvents"
            :key="`${evt.componentCode}-${evt.occurredAt}-${idx}`"
            class="m-status-event"
          >
            <div class="m-status-event__top">
              <span class="m-status-event__name">{{ componentName(evt.componentCode) }}</span>
              <span class="m-status-event__time">{{ fmtDatetime(evt.occurredAt) }}</span>
            </div>
            <div class="m-status-event__transition">
              {{ localizeEventState(evt.fromStatus) }} → {{ localizeEventState(evt.toStatus) }}
            </div>
            <p v-if="evt.summary" class="m-status-event__summary">{{ evt.summary }}</p>
          </article>
        </div>
        <div v-else class="m-status-events__empty">
          <CircleCheck :size="15" aria-hidden="true" />
          <span>{{ t('systemStatus.eventsEmpty') }}</span>
        </div>
      </section>
    </div>
  </MPullRefresh>
</template>

<script setup lang="ts">
  import {
    computed,
    onActivated,
    onDeactivated,
    onMounted,
    onUnmounted,
    ref,
    type Component,
  } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    CircleCheck,
    Clock,
    Cpu,
    Database,
    HardDrive,
    Radio,
    RefreshCw,
    Server,
    ServerOff,
    Workflow,
    Zap,
  } from '@lucide/vue'
  import MPullRefresh from '@/layout-mobile/MPullRefresh.vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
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
  import { useTenantReload } from '@/composables/useTenantReload'
  import { fmtDatetime } from '@/utils/datetime'
  import { isConsoleServiceUnavailable } from '@/utils/serviceAvailability'
  import SystemStatusOfflinePanel from '@/views/system/components/SystemStatusOfflinePanel.vue'

  const OFFLINE_POLL_SECONDS = 5

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const app = useAppStore()
  const auth = useAuthStore()
  const tenant = useTenantStore()

  const loading = ref(false)
  const loadError = ref(false)
  const isOfflineError = ref(false)
  let offlinePollTimer: ReturnType<typeof setInterval> | null = null
  let loadSequence = 0
  let pageActive = true
  let destroyed = false

  const isOfflineLanding = computed(() => route.query.offline === '1')
  const hasRecoveryRedirect = computed(
    () => isOfflineLanding.value || typeof route.query.redirect === 'string',
  )
  const recoveryTarget = computed(() => {
    const raw = sanitizeRecoveryRedirect(route.query.redirect)
    return raw.startsWith('/m/') ? raw : '/m/ops/summary'
  })
  const isConsoleOffline = computed(
    () =>
      isOfflineLanding.value ||
      app.systemStatus.syncError === 'offline' ||
      (loadError.value && isOfflineError.value),
  )

  const overallStatus = computed(() => app.systemStatus.overallStatus ?? 'OPERATIONAL')
  const components = computed(() => app.systemStatus.components)
  const recentEvents = computed(() => app.systemStatus.recentEvents)
  const maintenance = computed(() => app.maintenance)
  const cacheTtlSeconds = computed(() => app.systemStatus.cacheTtlSeconds || 10)
  const passiveDegradedSet = computed(() => new Set(app.activeDegradationSources))
  const passiveDegradedNames = computed(() =>
    app.activeDegradationSources.map((src) => componentName(src)),
  )
  const isOfflineEmpty = computed(
    () => (loadError.value || isOfflineLanding.value) && !components.value.length,
  )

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

  const heroTone = computed<'success' | 'warning' | 'danger' | 'info'>(() => {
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
    if (loading.value && !components.value.length) return t('systemStatus.overallSub.loading')
    if (overallStatus.value === 'MAINTENANCE') return t('systemStatus.overallSub.maintenanceActive')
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
      return {
        key: g,
        label: t(`systemStatus.groups.${g}`),
        items,
        healthyCount: items.filter((item) => item.status === 'OPERATIONAL').length,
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

  function offlinePollingNeeded() {
    return (
      loadError.value &&
      (isOfflineError.value || hasRecoveryRedirect.value || !components.value.length)
    )
  }

  function ensureOfflinePolling() {
    if (offlinePollTimer || destroyed || !pageActive) return
    if (typeof document !== 'undefined' && document.hidden) return
    offlinePollTimer = setInterval(() => {
      if (destroyed || !pageActive || loading.value) return
      if (typeof document !== 'undefined' && document.hidden) return
      void loadStatus(false)
    }, OFFLINE_POLL_SECONDS * 1000)
  }

  function onVisibilityChange() {
    if (typeof document === 'undefined') return
    if (document.hidden) {
      stopOfflinePolling()
    } else if (offlinePollingNeeded()) {
      ensureOfflinePolling()
    }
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
        if (status === 401 && pageActive && !destroyed) {
          await goToLogin()
        }
        return
      }
      if (!pageActive || destroyed) return
    }
    if (!pageActive || destroyed) return
    if (auth.profileLoaded) {
      stopOfflinePolling()
      await router.replace(recoveryTarget.value)
    }
  }

  async function loadStatus(forceRefresh = false) {
    const requestSequence = ++loadSequence
    const requestTenantId = tenant.tenantId
    const isCurrent = () =>
      requestSequence === loadSequence && !destroyed && tenant.tenantId === requestTenantId
    loading.value = true
    loadError.value = false
    try {
      const data = await getSystemStatus({
        tenantId: requestTenantId || undefined,
        refresh: forceRefresh,
        silent: true,
      })
      if (!isCurrent()) return
      isOfflineError.value = false
      app.setSystemStatus(data)
      app.setMaintenance({
        ...data.maintenance,
        adminBypass: data.maintenance.active && auth.hasPermission(AUTHORITY_ROLES.ADMIN),
        lastSyncedAt: new Date().toISOString(),
        syncError: null,
        isStale: false,
      })
      stopOfflinePolling()
      if (!pageActive) return
      await tryRecoverSessionAndReturn()
      if (!pageActive || !isCurrent()) return
      if (route.query.offline === '1' && route.name === 'm-system-status') {
        await router.replace({ name: 'm-system-status' })
      }
    } catch (error) {
      if (!isCurrent()) return
      const status = (error as { response?: { status?: number } } | null)?.response?.status
      if (status === 401) {
        isOfflineError.value = false
        app.setSystemStatusError(null)
        if (pageActive) await goToLogin()
        return
      }
      loadError.value = true
      const offline = isConsoleServiceUnavailable(error)
      isOfflineError.value = offline
      if (offline) {
        app.setSystemStatusError('offline')
      }
      if (offline || hasRecoveryRedirect.value || !components.value.length) {
        ensureOfflinePolling()
      }
    } finally {
      if (isCurrent()) loading.value = false
    }
  }

  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange)
    }
    if (!tenant.tenantId) {
      void loadStatus(false)
    }
  })
  onActivated(() => {
    pageActive = true
    if (offlinePollingNeeded()) ensureOfflinePolling()
  })
  onDeactivated(() => {
    pageActive = false
    stopOfflinePolling()
  })
  onUnmounted(() => {
    destroyed = true
    loadSequence += 1
    stopOfflinePolling()
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  })
  useTenantReload(() => void loadStatus(false))
</script>

<style scoped>
  .m-status {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .m-status-hero {
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-success) 6%, var(--ios-bg-elevated, var(--color-bg-card))),
      var(--ios-bg-elevated, var(--color-bg-card)) 58%
    );
  }

  .m-status-hero.is-warning {
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-warning) 8%, var(--ios-bg-elevated, var(--color-bg-card))),
      var(--ios-bg-elevated, var(--color-bg-card)) 58%
    );
  }

  .m-status-hero.is-danger {
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-danger) 7%, var(--ios-bg-elevated, var(--color-bg-card))),
      var(--ios-bg-elevated, var(--color-bg-card)) 58%
    );
  }

  .m-status-hero.is-info {
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-primary) 7%, var(--ios-bg-elevated, var(--color-bg-card))),
      var(--ios-bg-elevated, var(--color-bg-card)) 58%
    );
  }

  .m-status-hero__head {
    display: flex;
    align-items: flex-start;
    gap: 11px;
    margin-bottom: 12px;
  }

  .m-status-hero__beacon {
    width: 34px;
    height: 34px;
    border-radius: 11px;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--color-success-light);
    color: var(--color-success);
  }

  .m-status-hero__beacon.is-warning {
    background: var(--color-warning-light);
    color: var(--color-warning);
  }

  .m-status-hero__beacon.is-danger {
    background: var(--color-danger-light);
    color: var(--color-danger);
  }

  .m-status-hero__beacon.is-info {
    background: var(--color-primary-light);
    color: var(--color-primary);
  }

  .m-status-hero__lamp {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 0 4px color-mix(in srgb, currentColor 20%, transparent);
  }

  .m-status-hero__copy {
    min-width: 0;
    flex: 1;
  }

  .m-status-hero__title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 4px;
  }

  .m-status-hero__title {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.3;
    color: var(--color-text-primary);
  }

  .m-status-hero__time {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 11px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .m-status-hero__desc {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  .m-status-hero__bars {
    display: flex;
    gap: 4px;
    margin-bottom: 12px;
  }

  .m-status-hero__tick {
    flex: 1;
    height: 6px;
    border-radius: 999px;
    background: var(--color-success);
  }

  .m-status-hero__tick.is-warning {
    background: var(--color-warning);
  }

  .m-status-hero__tick.is-danger {
    background: var(--color-danger);
  }

  .m-status-hero__tick.is-info {
    background: var(--color-primary);
  }

  .m-status-hero__tick.is-muted {
    background: var(--color-border);
  }

  .m-status-offline-box {
    padding: 10px 12px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--color-danger) 5%, var(--color-bg-subtle));
    border: 1px solid color-mix(in srgb, var(--color-danger) 14%, var(--color-border-light));
    margin-bottom: 12px;
  }

  .m-status-offline-box__title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-danger-text);
  }

  .m-status-offline-box__line,
  .m-status-offline-box__hint {
    margin: 4px 0 0;
    font-size: 12px;
    line-height: 1.45;
    color: var(--color-text-secondary);
  }

  .m-status-offline-box__hint {
    color: var(--color-text-tertiary);
  }

  .m-status-kpis {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin-bottom: 12px;
  }

  .m-status-kpi {
    padding: 9px 10px;
    border-radius: 12px;
    background: var(--color-bg-subtle);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .m-status-kpi__label {
    font-size: 11px;
    color: var(--color-text-tertiary);
  }

  .m-status-kpi__val {
    font-size: 18px;
    font-weight: 700;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
  }

  .m-status-kpi__val small {
    font-size: 11.5px;
    font-weight: 500;
    color: var(--color-text-tertiary);
  }

  .m-status-kpi__val.is-success {
    color: var(--color-success-text);
  }

  .m-status-kpi__val.is-danger {
    color: var(--color-danger-text);
  }

  .m-status-hero__actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 10px;
    border-top: 1px solid var(--m-border-subtle, var(--color-border-light));
  }

  .m-status-btn {
    flex: 0 0 auto;
    min-height: 30px;
    padding: 0 12px;
    border-radius: 999px;
    border: none;
    background: color-mix(
      in srgb,
      var(--ios-fill-quaternary, var(--color-bg-subtle)) 92%,
      var(--ios-bg-elevated, var(--color-bg-card))
    );
    box-shadow: inset 0 0 0 1px
      color-mix(in srgb, var(--m-border, var(--color-border-light)) 85%, transparent);
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 600;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    cursor: pointer;
    transition:
      transform 0.14s ease,
      opacity 0.12s ease;
  }

  .m-status-btn:active {
    transform: scale(0.96);
    opacity: 0.84;
  }

  .m-status-btn.is-primary {
    background: linear-gradient(
      180deg,
      color-mix(in srgb, white 14%, var(--ios-blue, var(--color-primary))) 0%,
      var(--ios-blue, var(--color-primary)) 100%
    );
    box-shadow: none;
    color: white;
  }

  .m-status-btn:disabled {
    opacity: 0.65;
  }

  .is-spin {
    animation: m-status-spin 0.9s linear infinite;
  }

  @keyframes m-status-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .m-status-skeleton {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .m-status-skeleton__line {
    height: 14px;
    border-radius: 7px;
    background: var(--color-bg-subtle);
  }

  .m-status-skeleton__line.is-short {
    width: 64%;
  }

  .m-status-group__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }

  .m-status-group__title {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: var(--color-text-primary);
  }

  .m-status-group__pill {
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .m-status-group__pill.is-success {
    background: var(--color-success-light);
    color: var(--color-success-text);
  }

  .m-status-group__pill.is-attention {
    background: var(--color-warning-light);
    color: var(--color-warning-text);
  }

  .m-status-list {
    display: flex;
    flex-direction: column;
  }

  .m-status-row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 0;
    border-top: 1px solid var(--color-border-light);
  }

  .m-status-row:first-child {
    border-top: none;
    padding-top: 2px;
  }

  .m-status-row:last-child {
    padding-bottom: 2px;
  }

  .m-status-row__icon {
    width: 30px;
    height: 30px;
    border-radius: 9px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: var(--color-success-light);
    color: var(--color-success-text);
  }

  .m-status-row__icon.is-warning {
    background: var(--color-warning-light);
    color: var(--color-warning-text);
  }

  .m-status-row__icon.is-danger {
    background: var(--color-danger-light);
    color: var(--color-danger-text);
  }

  .m-status-row__icon.is-info {
    background: var(--color-primary-light);
    color: var(--color-primary);
  }

  .m-status-row__icon.is-muted {
    background: var(--color-bg-subtle);
    color: var(--color-text-tertiary);
  }

  .m-status-row__main {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .m-status-row__name-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .m-status-row__name {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .m-status-row__meta-pill {
    padding: 1px 6px;
    border-radius: 999px;
    font-size: 10.5px;
    font-weight: 600;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
  }

  .m-status-row__meta-pill.is-warning {
    background: var(--color-warning-light);
    color: var(--color-warning-text);
  }

  .m-status-row__desc {
    font-size: 11.5px;
    line-height: 1.4;
    color: var(--color-text-tertiary);
  }

  .m-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 600;
    flex-shrink: 0;
    background: var(--color-success-light);
    color: var(--color-success-text);
  }

  .m-status-pill.is-warning {
    background: var(--color-warning-light);
    color: var(--color-warning-text);
  }

  .m-status-pill.is-danger {
    background: var(--color-danger-light);
    color: var(--color-danger-text);
  }

  .m-status-pill.is-info {
    background: var(--color-primary-light);
    color: var(--color-primary);
  }

  .m-status-pill.is-muted {
    background: var(--color-bg-subtle);
    color: var(--color-text-tertiary);
  }

  .m-status-pill__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }

  .m-status-guard__rows {
    display: flex;
    flex-direction: column;
  }

  .m-status-guard__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 0;
    border-top: 1px solid var(--color-border-light);
    font-size: 13px;
  }

  .m-status-guard__row:first-child {
    border-top: none;
    padding-top: 0;
  }

  .m-status-guard__row:last-child {
    padding-bottom: 0;
  }

  .m-status-guard__label {
    color: var(--color-text-secondary);
    flex-shrink: 0;
  }

  .m-status-guard__val {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-weight: 600;
    color: var(--color-text-primary);
    text-align: right;
  }

  .m-status-guard__val.is-success {
    color: var(--color-success-text);
  }

  .m-status-guard__val.is-warning {
    color: var(--color-warning-text);
  }

  .m-status-guard__val.is-mono {
    font-family: var(--font-mono);
    font-size: 12px;
  }

  .m-status-events__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .m-status-event {
    padding-top: 10px;
    border-top: 1px solid var(--color-border-light);
  }

  .m-status-event:first-child {
    padding-top: 0;
    border-top: none;
  }

  .m-status-event__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 2px;
  }

  .m-status-event__name {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .m-status-event__time {
    font-size: 11px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .m-status-event__transition {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .m-status-event__summary {
    margin: 3px 0 0;
    font-size: 12px;
    color: var(--color-text-tertiary);
    line-height: 1.45;
  }

  .m-status-events__empty {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12.5px;
    color: var(--color-text-secondary);
  }

  .m-status-events__empty svg {
    color: var(--color-success-text);
    flex-shrink: 0;
  }
</style>

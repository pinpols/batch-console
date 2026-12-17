<template>
  <SystemStatusOfflinePanel
    v-if="isConsoleOffline"
    :loading="loading"
    :poll-seconds="OFFLINE_POLL_SECONDS"
    :has-recovery-redirect="hasRecoveryRedirect"
    :recovery-target="recoveryTarget"
    @retry="loadStatus(true)"
  />
  <PageContainer v-else>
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
  defineOptions({ name: 'SystemStatusPage' })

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
  import { isConsoleServiceUnavailable } from '@/utils/serviceAvailability'
  import PageContainer from '@/components/common/PageContainer.vue'
  import SystemStatusOfflinePanel from '@/views/system/components/SystemStatusOfflinePanel.vue'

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
  const isOfflineError = ref(false)
  let offlinePollTimer: ReturnType<typeof setInterval> | null = null

  const isOfflineLanding = computed(() => route.query.offline === '1')
  const hasRecoveryRedirect = computed(
    () => isOfflineLanding.value || typeof route.query.redirect === 'string',
  )
  const recoveryTarget = computed(() => sanitizeRecoveryRedirect(route.query.redirect))
  const isConsoleOffline = computed(
    () =>
      isOfflineLanding.value ||
      app.systemStatus.syncError === 'offline' ||
      (loadError.value && isOfflineError.value),
  )
  const isOfflineEmpty = computed(() => isConsoleOffline.value && !components.value.length)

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
      await tryRecoverSessionAndReturn()
      if (route.query.offline === '1' && route.name === 'system-status') {
        await router.replace({ name: 'system-status' })
      }
    } catch (error) {
      const status = (error as { response?: { status?: number } } | null)?.response?.status
      if (status === 401) {
        isOfflineError.value = false
        app.setSystemStatusError(null)
        await goToLogin()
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

<style scoped src="@/views/system/SystemStatusPage.css"></style>

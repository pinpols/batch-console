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

          <!-- 分段健康条（加载态保留 8 格骨架占位，避免加载完成时高度跳动） -->
          <div
            v-if="components.length || isInitialLoading"
            class="status-hero__bars"
            role="list"
            :aria-label="t('systemStatus.healthBarLabel')"
          >
            <template v-if="components.length">
              <div
                v-for="item in components"
                :key="item.code"
                role="listitem"
                class="status-hero__tick"
                :class="`is-${componentTone(item.status)}`"
                :title="`${componentName(item.code)} · ${t(`systemStatus.componentState.${item.status}`)}`"
              />
            </template>
            <template v-else>
              <div
                v-for="n in 8"
                :key="n"
                role="listitem"
                class="status-hero__tick is-skeleton"
                aria-hidden="true"
              />
            </template>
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
            <div
              v-if="isInitialLoading"
              class="status-groups status-groups--skeleton"
              aria-busy="true"
            >
              <section
                v-for="(rowCount, gIdx) in SKELETON_GROUP_ROWS"
                :key="gIdx"
                class="status-group"
              >
                <header class="status-group__head">
                  <span class="sk-bar sk-bar--group-title" />
                  <span class="sk-bar sk-bar--pill" />
                </header>
                <div class="status-group__list">
                  <div v-for="rIdx in rowCount" :key="rIdx" class="status-row status-row--skeleton">
                    <span class="sk-box sk-box--icon" />
                    <div class="status-row__info">
                      <span class="sk-bar sk-bar--name" />
                      <span class="sk-bar sk-bar--desc" />
                    </div>
                    <span class="sk-bar sk-bar--badge" />
                  </div>
                </div>
              </section>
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
                  <div
                    v-for="item in group.items"
                    :key="item.code"
                    class="status-row"
                    :class="{ 'is-link': Boolean(resolveComponentRoute(item.code)) }"
                    :role="resolveComponentRoute(item.code) ? 'link' : undefined"
                    :tabindex="resolveComponentRoute(item.code) ? 0 : undefined"
                    @click="openComponentTarget(item.code)"
                    @keydown.enter="openComponentTarget(item.code)"
                    @keydown.space.prevent="openComponentTarget(item.code)"
                  >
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

                    <span class="status-row__tail">
                      <span class="status-badge" :class="`is-${componentTone(item.status)}`">
                        <span class="status-badge__dot" aria-hidden="true" />
                        <span>{{ t(`systemStatus.componentState.${item.status}`) }}</span>
                      </span>
                      <el-tooltip
                        v-if="resolveComponentRoute(item.code)"
                        :content="componentTargetLabel(item.code)"
                        placement="top"
                        :trigger-keys="[]"
                      >
                        <span class="status-row__arrow" aria-hidden="true">
                          <ArrowUpRight :size="14" />
                        </span>
                      </el-tooltip>
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <aside class="status-grid__rail">
            <div class="status-grid__rail-inner">
              <!-- 紧凑摘要 KPI 条 -->
              <section class="status-kpis">
                <div class="status-kpi">
                  <span class="status-kpi__label">{{ t('systemStatus.kpiHealthy') }}</span>
                  <strong v-if="!isInitialLoading" class="status-kpi__value is-success">
                    {{ healthyCount }}<small>/{{ components.length }}</small>
                  </strong>
                  <span v-else class="sk-bar sk-bar--kpi" aria-hidden="true" />
                </div>
                <div class="status-kpi">
                  <span class="status-kpi__label">{{ t('systemStatus.kpiImpacted') }}</span>
                  <strong
                    v-if="!isInitialLoading"
                    class="status-kpi__value"
                    :class="impactedCount > 0 ? 'is-danger' : ''"
                  >
                    {{ impactedCount }}
                  </strong>
                  <span v-else class="sk-bar sk-bar--kpi" aria-hidden="true" />
                </div>
                <div class="status-kpi">
                  <span class="status-kpi__label">{{ t('systemStatus.kpiCacheTtl') }}</span>
                  <strong v-if="!isInitialLoading" class="status-kpi__value">
                    {{ t('systemStatus.kpiSeconds', { seconds: cacheTtlSeconds }) }}
                  </strong>
                  <span v-else class="sk-bar sk-bar--kpi" aria-hidden="true" />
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

                <div v-if="isInitialLoading" class="status-events__skeleton" aria-hidden="true">
                  <div v-for="n in 6" :key="n" class="status-event-sk">
                    <span class="sk-dot" />
                    <span class="sk-bar sk-bar--evt-name" />
                    <span class="sk-bar sk-bar--evt-state" />
                    <span class="sk-bar sk-bar--evt-time" />
                  </div>
                </div>

                <div v-else-if="recentEvents.length" class="status-events__scroll">
                  <div class="status-events__list">
                    <article v-for="evt in recentEvents" :key="evt.id" class="status-event">
                      <span
                        class="status-event__dot"
                        :class="`is-${componentTone(evt.toStatus)}`"
                        aria-hidden="true"
                      />
                      <div class="status-event__body">
                        <div class="status-event__row">
                          <span class="status-event__component">{{
                            componentName(evt.componentCode)
                          }}</span>
                          <span class="status-event__transition">
                            <span>{{ localizeEventState(evt.fromStatus) }}</span>
                            <span class="status-event__arrow" aria-hidden="true">→</span>
                            <span
                              class="status-event__to"
                              :class="`is-${componentTone(evt.toStatus)}`"
                              >{{ localizeEventState(evt.toStatus) }}</span
                            >
                          </span>
                          <span class="status-event__time" :title="fmtDatetime(evt.occurredAt)">{{
                            formatCompactEventTime(evt.occurredAt)
                          }}</span>
                        </div>
                        <p v-if="formatEventSummary(evt)" class="status-event__summary">
                          {{ formatEventSummary(evt) }}
                        </p>
                      </div>
                    </article>
                  </div>
                </div>

                <div v-else class="status-events__empty">
                  <span class="status-events__empty-badge" aria-hidden="true">
                    <CircleCheck :size="16" />
                  </span>
                  <div class="status-events__empty-copy">
                    <p>{{ t('systemStatus.eventsEmpty') }}</p>
                    <span>{{ t('systemStatus.cacheHint', { seconds: cacheTtlSeconds }) }}</span>
                  </div>
                </div>
              </section>
            </div>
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
    ArrowUpRight,
    CircleCheck,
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
  const isInitialLoading = computed(
    () => loading.value && !components.value.length && !loadError.value,
  )
  const SKELETON_GROUP_ROWS = [3, 1, 4] as const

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
    if (isInitialLoading.value) return 'muted'
    const s = overallStatus.value
    if (s === 'MAJOR_OUTAGE' || s === 'PARTIAL_OUTAGE') return 'danger'
    if (s === 'DEGRADED' || app.isDegraded) return 'warning'
    if (s === 'MAINTENANCE') return 'info'
    return 'success'
  })

  const heroTitle = computed(() => {
    if (isOfflineEmpty.value) return t('systemStatus.overall.OFFLINE')
    if (isInitialLoading.value) return t('systemStatus.overallSub.loading')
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
    status: SystemComponentHealth | string,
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

  /** 过滤仅重复 `component: FROM -> TO` 的自动英文摘要，只在存在补充说明时展示。 */
  function formatEventSummary(evt: {
    componentCode: string
    fromStatus: string
    toStatus: string
    summary?: string | null
  }): string {
    const raw = evt.summary?.trim()
    if (!raw) return ''
    const redundant = `${evt.componentCode}: ${evt.fromStatus} -> ${evt.toStatus}`
    return raw.toLowerCase() === redundant.toLowerCase() ? '' : raw
  }

  function formatCompactEventTime(iso: string): string {
    const full = fmtDatetime(iso)
    // 2026-12-20 22:04:34 -> 12-20 22:04:34，省略年份提升单行信息密度，悬停保留完整时间
    return /^\d{4}-\d{2}-\d{2}\s/.test(full) ? full.slice(5) : full
  }

  function resolveComponentRoute(code: string): string | null {
    if (code === 'workers') {
      if (canOpenPath('/workers/management')) return '/workers/management'
      if (canOpenPath('/workers/my-workers')) return '/workers/my-workers'
      return null
    }
    if (code === 'trigger') {
      return canOpenPath('/system/triggers') ? '/system/triggers' : null
    }
    return canOpenPath('/ops/diagnostic') ? '/ops/diagnostic' : null
  }

  function componentTargetLabel(code: string): string {
    const target = resolveComponentRoute(code)
    if (target === '/workers/management') return t('systemStatus.openWorkerManagement')
    if (target === '/workers/my-workers') return t('systemStatus.openMyWorkers')
    if (target === '/system/triggers') return t('systemStatus.openTriggers')
    return t('systemStatus.openDiagnostic')
  }

  function openComponentTarget(code: string) {
    const target = resolveComponentRoute(code)
    if (target) void router.push(target)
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

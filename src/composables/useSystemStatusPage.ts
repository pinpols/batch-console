import { computed, type Component, type Ref } from 'vue'
import type { Router } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Clock, Cpu, Database, HardDrive, Radio, Server, Workflow, Zap } from '@lucide/vue'
import {
  type SystemComponentGroup,
  type SystemComponentHealth,
  type SystemComponentStatus,
} from '@/api/system.status'
import { sanitizeRecoveryRedirect } from '@/router/permissionFallback'
import { useAppStore } from '@/stores/app'
import { fmtDatetime } from '@/utils/datetime'

export const SYSTEM_STATUS_OFFLINE_POLL_SECONDS = 5

const GROUP_ORDER: readonly SystemComponentGroup[] = ['CONTROL_PLANE', 'WORKERS', 'INFRASTRUCTURE']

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

export function resolveSystemStatusRecoveryTarget(rawRedirect: unknown, mobile: boolean): string {
  const raw = sanitizeRecoveryRedirect(rawRedirect)
  if (!mobile) return raw
  return raw.startsWith('/m/') ? raw : '/m/ops/summary'
}

/** 桌面状态页与移动状态页共用的状态展示映射与统计。 */
export function useSystemStatusPresentation() {
  const { t, te } = useI18n({ useScope: 'global' })
  const app = useAppStore()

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

  const maintenanceModeLabel = computed(() => {
    if (!maintenance.value.active) return t('systemStatus.maintenanceScheduled')
    return maintenance.value.readOnly
      ? t('systemStatus.maintenanceReadOnly')
      : t('systemStatus.maintenanceFullFreeze')
  })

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

  const passiveDegradedNames = computed(() =>
    app.activeDegradationSources.map((src) => componentName(src)),
  )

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

  return {
    overallStatus,
    components,
    recentEvents,
    maintenance,
    cacheTtlSeconds,
    passiveDegradedSet,
    passiveDegradedNames,
    checkedAtLabel,
    healthyCount,
    impactedCount,
    maintenanceModeLabel,
    groupedComponents,
    componentIcon,
    componentName,
    componentDesc,
    componentTone,
    localizeEventState,
  }
}

/** 离线轮询启停：保持原 5 秒周期、加载中跳过与重复 ensure 不叠加计时器。 */
export function useSystemStatusOfflinePolling(options: {
  loading: Ref<boolean>
  canPoll?: () => boolean
  loadStatus: (forceRefresh?: boolean) => Promise<void>
}) {
  let offlinePollTimer: ReturnType<typeof setInterval> | null = null

  function stopOfflinePolling() {
    if (offlinePollTimer) {
      clearInterval(offlinePollTimer)
      offlinePollTimer = null
    }
  }

  function ensureOfflinePolling() {
    if (offlinePollTimer || options.canPoll?.() === false) return
    offlinePollTimer = setInterval(() => {
      if (!options.loading.value && options.canPoll?.() !== false) void options.loadStatus(false)
    }, SYSTEM_STATUS_OFFLINE_POLL_SECONDS * 1000)
  }

  return { stopOfflinePolling, ensureOfflinePolling }
}

interface SystemStatusRecoveryAuth {
  readonly profileLoaded: boolean
  logout?: () => Promise<unknown>
  fetchMe?: () => Promise<unknown>
}

/** 离线恢复与登录跳转：保持登出先于跳转、401 回登录、恢复后按端目标返回。 */
export function useSystemStatusSessionRecovery(options: {
  auth: SystemStatusRecoveryAuth
  router: Pick<Router, 'replace'>
  hasRecoveryRedirect: Ref<boolean>
  recoveryTarget: Ref<string>
  stopOfflinePolling: () => void
}) {
  async function goToLogin(isCurrent: () => boolean = () => true) {
    options.stopOfflinePolling()
    await options.auth.logout?.().catch(() => undefined)
    if (!isCurrent()) return
    await options.router.replace({
      name: 'login',
      ...(options.hasRecoveryRedirect.value
        ? { query: { redirect: options.recoveryTarget.value } }
        : {}),
    })
  }

  async function tryRecoverSessionAndReturn(isCurrent: () => boolean = () => true) {
    if (!options.hasRecoveryRedirect.value) return
    if (!options.auth.profileLoaded && typeof options.auth.fetchMe === 'function') {
      try {
        await options.auth.fetchMe()
      } catch (err) {
        const status = (err as { response?: { status?: number } } | null)?.response?.status
        if (status === 401 && isCurrent()) {
          await goToLogin(isCurrent)
        }
        return
      }
    }
    if (isCurrent() && options.auth.profileLoaded) {
      options.stopOfflinePolling()
      await options.router.replace(options.recoveryTarget.value)
    }
  }

  return { goToLogin, tryRecoverSessionAndReturn }
}

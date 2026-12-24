import { computed, onScopeDispose, ref, watch } from 'vue'
import { registerAppRuntimeBridge } from '@/api/appRuntimeBridge'
import { defineStore } from 'pinia'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { readSidebarDefault } from '@/composables/useTypographyPreference'
import { readLocalStorageRaw, writeLocalStorageRaw } from '@/utils/safeStorage'
import {
  applyThemeAccentToDocument,
  applyThemeToDocument,
  getSystemIsDark,
  readThemeAccent,
  readThemePreference,
  resolveEffectiveTheme,
  THEME_ACCENT_STORAGE_KEY,
  THEME_STORAGE_KEY,
  type ThemeAccent,
  type ThemeMode,
  type ThemePreference,
} from '@/constants/theme'
import {
  applyContentDensityToDocument,
  CONTENT_DENSITY_STORAGE_KEY,
  type ContentDensityMode,
} from '@/constants/contentDensity'
import type {
  ConsoleSystemStatusResponse,
  SystemComponentStatus,
  SystemOverallStatus,
  SystemStatusEvent,
} from '@/types/systemStatus'

const sidebarCollapsedKey = STORAGE_KEYS.sidebarCollapsed
const focusModeKey = STORAGE_KEYS.focusMode

export type ContentDensity = ContentDensityMode

export const useAppStore = defineStore('app', () => {
  const storedSidebarCollapsed = readLocalStorageRaw(sidebarCollapsedKey)
  const sidebarCollapsed = ref(
    storedSidebarCollapsed == null
      ? readSidebarDefault() === 'collapsed'
      : storedSidebarCollapsed === '1',
  )
  const contentDensity = ref<ContentDensity>(
    (readLocalStorageRaw(CONTENT_DENSITY_STORAGE_KEY) as ContentDensity | null) ?? 'comfortable',
  )
  const themePreference = ref<ThemePreference>(readThemePreference())
  const themeAccent = ref<ThemeAccent>(readThemeAccent())
  const systemIsDark = ref(getSystemIsDark())
  /** 实际明暗（随 themePreference + 系统偏好变化） */
  const theme = computed(() => resolveEffectiveTheme(themePreference.value, systemIsDark.value))

  let systemMqCleanup: (() => void) | null = null

  function bindSystemColorSchemeListener() {
    systemMqCleanup?.()
    systemMqCleanup = null
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onSchemeChange = () => {
      systemIsDark.value = mq.matches
    }
    mq.addEventListener('change', onSchemeChange)
    systemMqCleanup = () => mq.removeEventListener('change', onSchemeChange)
  }

  onScopeDispose(() => systemMqCleanup?.())

  const focusMode = ref(readLocalStorageRaw(focusModeKey) === '1')

  const contentPadding = computed(() => (contentDensity.value === 'compact' ? 16 : 24))

  function toggleSidebar() {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }

  function setSidebarCollapsed(value: boolean) {
    sidebarCollapsed.value = value
  }

  function setContentDensity(value: ContentDensity) {
    contentDensity.value = value
  }

  /** 固定为浅色或深色（退出「跟随系统」） */
  function setTheme(value: ThemeMode) {
    themePreference.value = value
  }

  function setThemePreference(value: ThemePreference) {
    themePreference.value = value
  }

  function setThemeAccent(value: ThemeAccent) {
    themeAccent.value = value
  }

  // 从系统模式优先切到相反明暗，再经过另一固定模式，最后回到系统模式。
  const nextThemePreference = computed<ThemePreference>(() => {
    const cycle: ThemePreference[] = systemIsDark.value
      ? ['system', 'light', 'dark']
      : ['system', 'dark', 'light']
    return cycle[(cycle.indexOf(themePreference.value) + 1) % cycle.length]
  })
  function toggleTheme() {
    themePreference.value = nextThemePreference.value
  }

  function setFocusMode(value: boolean) {
    focusMode.value = value
  }

  function toggleFocusMode() {
    focusMode.value = !focusMode.value
  }

  watch(sidebarCollapsed, (value) => {
    writeLocalStorageRaw(sidebarCollapsedKey, value ? '1' : '0')
  })

  watch(
    contentDensity,
    (value) => {
      writeLocalStorageRaw(CONTENT_DENSITY_STORAGE_KEY, value)
      applyContentDensityToDocument(value)
    },
    { immediate: true },
  )

  watch(
    themePreference,
    (p) => {
      writeLocalStorageRaw(THEME_STORAGE_KEY, p)
      if (p === 'system') {
        systemIsDark.value = getSystemIsDark()
      }
      bindSystemColorSchemeListener()
    },
    { immediate: true },
  )

  watch(
    theme,
    (mode, previous) => {
      applyThemeToDocument(mode, {
        viewTransition: previous !== undefined,
      })
    },
    { immediate: true },
  )

  watch(
    themeAccent,
    (accent) => {
      writeLocalStorageRaw(THEME_ACCENT_STORAGE_KEY, accent)
      applyThemeAccentToDocument(accent)
    },
    { immediate: true },
  )

  watch(focusMode, (value) => {
    writeLocalStorageRaw(focusModeKey, value ? '1' : '0')
  })

  // 维护 / 降级模式状态 — BE GET /api/console/system/maintenance + 503 拦截共同维护
  // enabled=true 时显示公告;active=true 后才冻结写操作,全冻结模式进入降级页
  const maintenance = ref<{
    enabled: boolean
    active: boolean
    readOnly: boolean
    message: string | null
    etaAt: string | null
    startsAt: string | null
    /** 受影响子系统 code 列表;空 = 整站维护(banner 走 message 兜底) */
    affectedServices: string[]
    /** 当前用户是 admin 旁路(由响应头 X-Maintenance: admin-bypass 触发) */
    adminBypass: boolean
    /** 后端维护配置版本；旧后端未提供时为空。 */
    version: number | null
    /** 后端共享维护状态更新时间；旧后端未提供时为空。 */
    updatedAt: string | null
    /** 前端最近一次成功同步时间。 */
    lastSyncedAt: string | null
    /** 最近一次同步失败摘要。 */
    syncError: string | null
    /** 连续无法同步且状态可能过期。 */
    isStale: boolean
  }>({
    enabled: false,
    active: false,
    readOnly: false,
    message: null,
    etaAt: null,
    startsAt: null,
    affectedServices: [],
    adminBypass: false,
    version: null,
    updatedAt: null,
    lastSyncedAt: null,
    syncError: null,
    isStale: false,
  })

  function setMaintenance(state: Partial<typeof maintenance.value>) {
    const currentVersion = maintenance.value.version
    const incomingVersion = state.version
    // 轮询、管理操作和响应头共享状态，迟到的旧版本不能撤销新的维护或恢复决定。
    if (currentVersion != null && incomingVersion != null && incomingVersion < currentVersion)
      return
    // 同一配置版本的定时维护只会从待开始转为生效；恢复或改期会产生新版本。
    const revertsScheduledActivation =
      incomingVersion != null &&
      incomingVersion === currentVersion &&
      maintenance.value.active &&
      state.enabled === true &&
      state.active === false
    if (revertsScheduledActivation) return
    maintenance.value = {
      ...maintenance.value,
      ...state,
      active: state.active ?? state.enabled ?? maintenance.value.active,
    }
  }

  /** 维护期间所有业务写操作均冻结；管理员旁路只允许后端放行诊断读取。 */
  const writesFrozen = computed(() => maintenance.value.active)

  // 降级模式状态 — BE Resilience4j circuit breaker 触发降级时,响应头加
  //   X-Degraded-Source: <serviceCode>(如 trigger / orchestrator / push)
  // FE interceptor 读到后调 addDegradationSource(),Banner 显示"X 服务暂不可用,数据可能不完整"。
  // 单源最近 60s 没再收到 → 自动从 activeSources 清掉(circuit closed 后流量恢复)。
  const DEGRADATION_TTL_MS = 60_000
  const degradation = ref<{
    /** 当前活跃降级源 → 最后一次见到的时间戳(ms) */
    sources: Record<string, number>
  }>({ sources: {} })

  function addDegradationSource(source: string) {
    if (!source) return
    degradation.value = {
      sources: { ...degradation.value.sources, [source]: Date.now() },
    }
  }

  /** 清理过期降级源(被 Banner 周期调用,无副作用) */
  function pruneDegradationSources(now: number = Date.now()) {
    const next: Record<string, number> = {}
    for (const [k, ts] of Object.entries(degradation.value.sources)) {
      if (now - ts <= DEGRADATION_TTL_MS) next[k] = ts
    }
    const nextSourceCount = Object.keys(next).length
    const currentSourceCount = Object.keys(degradation.value.sources).length
    const hasSourcesToPrune = nextSourceCount !== currentSourceCount
    if (hasSourcesToPrune) {
      degradation.value = { sources: next }
    }
  }

  const activeDegradationSources = computed(() => Object.keys(degradation.value.sources))
  const isDegraded = computed(() => activeDegradationSources.value.length > 0)

  // 平台服务状态总览 — 由 GET /api/console/system/status 驱动，主动反映控制面/执行器/基础设施健康度
  const systemStatus = ref<{
    overallStatus: SystemOverallStatus | null
    checkedAt: string | null
    cacheTtlSeconds: number
    components: SystemComponentStatus[]
    recentEvents: SystemStatusEvent[]
    lastSyncedAt: string | null
    syncError: string | null
  }>({
    overallStatus: null,
    checkedAt: null,
    cacheTtlSeconds: 10,
    components: [],
    recentEvents: [],
    lastSyncedAt: null,
    syncError: null,
  })

  function setSystemStatus(data: ConsoleSystemStatusResponse) {
    systemStatus.value = {
      overallStatus: data.overallStatus,
      checkedAt: data.checkedAt,
      cacheTtlSeconds: data.cacheTtlSeconds,
      components: data.components,
      recentEvents: data.recentEvents,
      lastSyncedAt: new Date().toISOString(),
      syncError: null,
    }
  }

  function setSystemStatusError(error: string | null) {
    systemStatus.value = {
      ...systemStatus.value,
      syncError: error,
    }
  }

  const unhealthyComponents = computed(() =>
    systemStatus.value.components.filter(
      (c) => c.status === 'OUTAGE' || c.status === 'DEGRADED' || c.status === 'MAINTENANCE',
    ),
  )

  return {
    sidebarCollapsed,
    contentDensity,
    theme,
    themePreference,
    themeAccent,
    nextThemePreference,
    focusMode,
    contentPadding,
    toggleSidebar,
    setSidebarCollapsed,
    setContentDensity,
    setTheme,
    setThemePreference,
    setThemeAccent,
    toggleTheme,
    setFocusMode,
    toggleFocusMode,
    maintenance,
    setMaintenance,
    writesFrozen,
    degradation,
    addDegradationSource,
    pruneDegradationSources,
    activeDegradationSources,
    isDegraded,
    systemStatus,
    setSystemStatus,
    setSystemStatusError,
    unhealthyComponents,
  }
})

registerAppRuntimeBridge({
  isWritesFrozen: (pinia) => useAppStore(pinia).writesFrozen,
  setMaintenance: (notice) => useAppStore().setMaintenance(notice),
  addDegradationSource: (source) => useAppStore().addDegradationSource(source),
})

import { computed, ref } from 'vue'
import { STORAGE_KEYS } from '@/constants/storageKeys'
import { readDisplayTimezone } from '@/constants/timezone'
import { getFestiveConfig, updateFestiveConfig, type FestiveConfig } from '@/api/system.festive'
import {
  isFestivalId,
  resolveActiveFestival,
  type ActiveFestival,
  type FestivalId,
} from '@/utils/chineseFestivals'
import { readLocalStorageRaw, writeLocalStorageRaw } from '@/utils/safeStorage'

export interface FestiveBurstEvent {
  seq: number
  x: number
  y: number
  festivalId: FestivalId
}

function readLocalEnabled(): boolean {
  const raw = readLocalStorageRaw(STORAGE_KEYS.festiveAtmosphere)
  if (raw === '0' || raw === 'false') return false
  return true
}

function readLocalTintEnabled(): boolean {
  const raw = readLocalStorageRaw(STORAGE_KEYS.festiveTint)
  return raw === '1' || raw === 'true'
}

function isAutomatedBrowser(): boolean {
  if (import.meta.env.VITE_DISABLE_FESTIVE === '1') return true
  return typeof navigator !== 'undefined' && navigator.webdriver === true
}

function readPreviewFromUrl(): FestivalId | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = new URLSearchParams(window.location.search).get('festival')
    return isFestivalId(raw) ? raw : null
  } catch {
    return null
  }
}

// 模块级共享状态：跨组件（App / 顶栏 / 登录页 / 账户页 / 平台设置）共享同一真相源
const serverConfig = ref<FestiveConfig>({ enabled: true, updatedBy: null, updatedAt: null })
const serverLoaded = ref(false)
const serverLoading = ref(false)
const localEnabled = ref<boolean>(readLocalEnabled())
const tintEnabled = ref<boolean>(readLocalTintEnabled())
const previewFestivalId = ref<FestivalId | null>(readPreviewFromUrl())
const nowTick = ref<number>(Date.now())
const burstEvent = ref<FestiveBurstEvent | null>(null)
let burstSeq = 0
let lastBurstAt = 0
let midnightTimer: ReturnType<typeof setInterval> | null = null
let fetchPromise: Promise<void> | null = null

/** 供 usePersonalizationSync 跨标签页同步调用。 */
export function syncFestivePreferenceFromStorage(): void {
  localEnabled.value = readLocalEnabled()
  tintEnabled.value = readLocalTintEnabled()
}

export function setLocalFestiveEnabled(enabled: boolean): void {
  localEnabled.value = enabled
  writeLocalStorageRaw(STORAGE_KEYS.festiveAtmosphere, enabled ? '1' : '0')
}

export function setFestiveTintEnabled(enabled: boolean): void {
  tintEnabled.value = enabled
  writeLocalStorageRaw(STORAGE_KEYS.festiveTint, enabled ? '1' : '0')
}

export function setFestivePreview(id: FestivalId | null): void {
  previewFestivalId.value = id
}

/** 触发徽标点击彩蛋爆发（800ms 节流防连点）。 */
export function triggerFestiveBurst(x: number, y: number, festivalId: FestivalId): void {
  const now = Date.now()
  if (now - lastBurstAt < 800) return
  lastBurstAt = now
  burstEvent.value = { seq: ++burstSeq, x, y, festivalId }
}

/** 刷新当前时刻（跨午夜或切回前台时调用）。 */
export function refreshFestivalClock(): void {
  nowTick.value = Date.now()
}

/** 拉取后端全站节日总开关；并发复用同一请求，失败静默不阻塞。 */
export async function loadPlatformFestiveConfig(force = false): Promise<FestiveConfig> {
  if (serverLoaded.value && !force) return serverConfig.value
  if (fetchPromise && !force) {
    await fetchPromise
    return serverConfig.value
  }
  serverLoading.value = true
  const task = getFestiveConfig()
    .then((cfg) => {
      serverConfig.value = cfg
      serverLoaded.value = true
    })
    .catch(() => {
      // 网络/接口异常时不抛错，保持默认或上次已加载值
      serverLoaded.value = true
    })
    .finally(() => {
      serverLoading.value = false
      if (fetchPromise === task) fetchPromise = null
    })
  fetchPromise = task
  await task
  return serverConfig.value
}

/** 管理员更新全站节日总开关并同步本地共享态。 */
export async function savePlatformFestiveConfig(enabled: boolean): Promise<FestiveConfig> {
  const updated = await updateFestiveConfig({ enabled })
  serverConfig.value = updated
  serverLoaded.value = true
  return updated
}

/** 检查并记录当年首次节日轻问候是否已展示过。 */
export function hasFestivalGreetedThisYear(festivalId: FestivalId, year: number): boolean {
  const raw = readLocalStorageRaw(STORAGE_KEYS.festiveGreeted)
  return raw === `${year}:${festivalId}`
}

export function markFestivalGreetedThisYear(festivalId: FestivalId, year: number): void {
  writeLocalStorageRaw(STORAGE_KEYS.festiveGreeted, `${year}:${festivalId}`)
}

/** 启动跨午夜低频时钟（单实例，避免重复定时器）。 */
export function ensureFestivalClockWatcher(): void {
  if (typeof window === 'undefined' || midnightTimer) return
  midnightTimer = setInterval(refreshFestivalClock, 60 * 60 * 1000)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshFestivalClock()
  })
}

export function useFestivalAtmosphere(options?: {
  isAdmin?: () => boolean
  isSuppressed?: () => boolean
}) {
  const effectivePreview = computed<FestivalId | null>(() => {
    const id = previewFestivalId.value
    if (!id) return null
    // 节日预览仅对平台管理员开放（本地开发环境保留 URL 调试入口）
    if (!(options?.isAdmin?.() || import.meta.env.DEV)) {
      return null
    }
    return id
  })

  const detectedFestival = computed<ActiveFestival | null>(() => {
    const date = new Date(nowTick.value)
    return resolveActiveFestival(date, {
      timeZone: readDisplayTimezone(),
      overrideId: effectivePreview.value,
    })
  })

  /** 最终是否展示节日氛围：受全站总开关、个人开关、维护/离线态与自动化测试隔离共同约束。 */
  const isActive = computed<boolean>(() => {
    if (options?.isSuppressed?.()) return false
    if (effectivePreview.value) return true
    if (isAutomatedBrowser()) return false
    if (!serverLoaded.value) return false
    if (!serverConfig.value.enabled) return false
    if (!localEnabled.value) return false
    return detectedFestival.value !== null
  })

  const activeFestival = computed<ActiveFestival | null>(() =>
    isActive.value ? detectedFestival.value : null,
  )

  return {
    serverConfig,
    serverLoaded,
    serverLoading,
    localEnabled,
    tintEnabled,
    previewFestivalId,
    activeFestival,
    isActive,
    burstEvent,
    loadPlatformFestiveConfig,
    savePlatformFestiveConfig,
    setLocalFestiveEnabled,
    setFestiveTintEnabled,
    setFestivePreview,
    triggerFestiveBurst,
  }
}

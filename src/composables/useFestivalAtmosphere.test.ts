// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STORAGE_KEYS } from '@/constants/storageKeys'

const getFestiveConfigMock = vi.fn()
const updateFestiveConfigMock = vi.fn()

vi.mock('@/api/system.festive', () => ({
  getFestiveConfig: (...args: unknown[]) => getFestiveConfigMock(...args),
  updateFestiveConfig: (...args: unknown[]) => updateFestiveConfigMock(...args),
}))

import {
  hasFestivalGreetedThisYear,
  loadPlatformFestiveConfig,
  markFestivalGreetedThisYear,
  refreshFestivalClock,
  savePlatformFestiveConfig,
  setFestivePreview,
  setFestiveTintEnabled,
  setLocalFestiveEnabled,
  syncFestivePreferenceFromStorage,
  triggerFestiveBurst,
  useFestivalAtmosphere,
} from './useFestivalAtmosphere'

function setWebdriver(value: boolean) {
  Object.defineProperty(navigator, 'webdriver', {
    configurable: true,
    value,
  })
}

describe('useFestivalAtmosphere 节日氛围状态与联动边界', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // 固定在 2026-12-24 12:00 +08:00（圣诞节）
    vi.setSystemTime(new Date('2026-12-24T12:00:00+08:00'))
    localStorage.clear()
    setWebdriver(false)
    getFestiveConfigMock.mockReset()
    updateFestiveConfigMock.mockReset()
    setFestivePreview(null)
    setLocalFestiveEnabled(true)
    setFestiveTintEnabled(false)
    refreshFestivalClock()
  })

  afterEach(() => {
    setFestivePreview(null)
    setLocalFestiveEnabled(true)
    setFestiveTintEnabled(false)
    localStorage.clear()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('全站总开关关闭时，即使本地开关开启也不激活节日氛围', async () => {
    getFestiveConfigMock.mockResolvedValueOnce({
      enabled: false,
      updatedBy: 'admin',
      updatedAt: '2026-12-24T00:00:00Z',
    })
    await loadPlatformFestiveConfig(true)

    const { isActive, activeFestival } = useFestivalAtmosphere()
    expect(isActive.value).toBe(false)
    expect(activeFestival.value).toBeNull()
  })

  it('全站与本地开关同时开启且命中节日日期时正常激活，关闭本地开关后立即退出', async () => {
    getFestiveConfigMock.mockResolvedValueOnce({
      enabled: true,
      updatedBy: 'admin',
      updatedAt: '2026-12-24T00:00:00Z',
    })
    await loadPlatformFestiveConfig(true)

    const { isActive, activeFestival } = useFestivalAtmosphere()
    expect(isActive.value).toBe(true)
    expect(activeFestival.value?.id).toBe('christmas')

    setLocalFestiveEnabled(false)
    expect(localStorage.getItem(STORAGE_KEYS.festiveAtmosphere)).toBe('0')
    expect(isActive.value).toBe(false)
    expect(activeFestival.value).toBeNull()
  })

  it('维护或离线抑制态优先关闭氛围，即使管理员开启了节日预览', async () => {
    getFestiveConfigMock.mockResolvedValueOnce({
      enabled: true,
      updatedBy: null,
      updatedAt: null,
    })
    await loadPlatformFestiveConfig(true)
    setFestivePreview('spring')

    const suppressed = useFestivalAtmosphere({
      isAdmin: () => true,
      isSuppressed: () => true,
    })
    expect(suppressed.isActive.value).toBe(false)
    expect(suppressed.activeFestival.value).toBeNull()
  })

  it('自动化浏览器（webdriver=true）默认隔离粒子，管理员显式预览时允许生效', async () => {
    getFestiveConfigMock.mockResolvedValueOnce({
      enabled: true,
      updatedBy: null,
      updatedAt: null,
    })
    await loadPlatformFestiveConfig(true)
    setWebdriver(true)

    const normal = useFestivalAtmosphere({ isAdmin: () => false })
    expect(normal.isActive.value).toBe(false)

    setFestivePreview('midAutumn')
    const admin = useFestivalAtmosphere({ isAdmin: () => true })
    expect(admin.isActive.value).toBe(true)
    expect(admin.activeFestival.value?.id).toBe('midAutumn')
  })

  it('loadPlatformFestiveConfig 并发复用请求并在接口失败时静默降级不抛错', async () => {
    let resolveFn!: (v: { enabled: boolean; updatedBy: null; updatedAt: null }) => void
    const pending = new Promise<{ enabled: boolean; updatedBy: null; updatedAt: null }>((r) => {
      resolveFn = r
    })
    getFestiveConfigMock.mockReturnValueOnce(pending)

    const p1 = loadPlatformFestiveConfig(true)
    const p2 = loadPlatformFestiveConfig(false)
    resolveFn({ enabled: true, updatedBy: null, updatedAt: null })
    const [r1, r2] = await Promise.all([p1, p2])
    expect(getFestiveConfigMock).toHaveBeenCalledTimes(1)
    expect(r1.enabled).toBe(true)
    expect(r2.enabled).toBe(true)

    getFestiveConfigMock.mockRejectedValueOnce(new Error('network down'))
    const fallback = await loadPlatformFestiveConfig(true)
    expect(fallback.enabled).toBe(true)
  })

  it('savePlatformFestiveConfig 写入后端并立即同步共享状态', async () => {
    updateFestiveConfigMock.mockResolvedValueOnce({
      enabled: false,
      updatedBy: 'ops-admin',
      updatedAt: '2026-12-24T01:00:00Z',
    })
    const updated = await savePlatformFestiveConfig(false)
    expect(updateFestiveConfigMock).toHaveBeenCalledWith({ enabled: false })
    expect(updated.enabled).toBe(false)

    const { serverConfig, isActive } = useFestivalAtmosphere()
    expect(serverConfig.value.enabled).toBe(false)
    expect(isActive.value).toBe(false)
  })

  it('triggerFestiveBurst 具备 800ms 节流，跨标签页同步与按年问候去重正常', () => {
    const { burstEvent, localEnabled, tintEnabled } = useFestivalAtmosphere()

    vi.advanceTimersByTime(1000)
    triggerFestiveBurst(100, 200, 'christmas')
    const firstSeq = burstEvent.value?.seq ?? 0
    expect(firstSeq).toBeGreaterThan(0)

    // 800ms 内连点被节流忽略
    vi.advanceTimersByTime(300)
    triggerFestiveBurst(120, 220, 'christmas')
    expect(burstEvent.value?.seq).toBe(firstSeq)

    // 超过 800ms 后允许再次爆发
    vi.advanceTimersByTime(600)
    triggerFestiveBurst(140, 240, 'spring')
    expect(burstEvent.value?.seq).toBe(firstSeq + 1)
    expect(burstEvent.value?.festivalId).toBe('spring')

    localStorage.setItem(STORAGE_KEYS.festiveAtmosphere, '0')
    localStorage.setItem(STORAGE_KEYS.festiveTint, '1')
    syncFestivePreferenceFromStorage()
    expect(localEnabled.value).toBe(false)
    expect(tintEnabled.value).toBe(true)

    expect(hasFestivalGreetedThisYear('christmas', 2026)).toBe(false)
    markFestivalGreetedThisYear('christmas', 2026)
    expect(hasFestivalGreetedThisYear('christmas', 2026)).toBe(true)
    expect(hasFestivalGreetedThisYear('christmas', 2027)).toBe(false)
  })
})

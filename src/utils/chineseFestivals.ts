/**
 * 全年 13 个节日（7 传统 + 3 法定 + 3 国际通用）自动识别与视觉参数注册表。
 *
 * - 零第三方农历依赖：基于浏览器原生 `Intl.DateTimeFormat('zh-CN-u-ca-chinese')`；
 * - 兼容不同引擎（Chrome / Safari / Firefox）对农历月份中文名、数字和闰月标记的差异；
 * - 除夕按「次日农历为正月初一」自动判定，天然适配大小月；
 * - 感恩节按「11 月第 4 个星期四」纯公历计算。
 */

export const FESTIVAL_IDS = [
  'newYear',
  'spring',
  'lantern',
  'qingming',
  'laborDay',
  'dragonBoat',
  'qixi',
  'midAutumn',
  'nationalDay',
  'doubleNinth',
  'halloween',
  'thanksgiving',
  'christmas',
] as const

export type FestivalId = (typeof FESTIVAL_IDS)[number]

export type FestivalMotionKind = 'fall' | 'rise' | 'rain' | 'twinkle'
export type FestivalParticleShape =
  'star' | 'petal' | 'lantern' | 'orb' | 'rain' | 'leaf' | 'osmanthus' | 'maple' | 'snowflake'

export interface FestivalSpec {
  id: FestivalId
  motion: FestivalMotionKind
  shape: FestivalParticleShape
  /** 桌面 / 移动粒子数量上限 */
  desktopCount: number
  mobileCount: number
  /** 明暗双主题的 Canvas 粒子色板（Canvas 渲染专用，非 CSS 规则） */
  lightColors: readonly string[]
  darkColors: readonly string[]
  /** 浅色 / 深色下的基础不透明度区间 [min, max] */
  lightAlpha: readonly [number, number]
  darkAlpha: readonly [number, number]
  /** 清明等肃穆节日禁用徽标点击彩蛋爆发，仅展静态祝福 */
  allowBurst: boolean
}

export interface ActiveFestival {
  id: FestivalId
  spec: FestivalSpec
  /** 中秋与国庆重叠日期标记，用于展示「双节同庆」问候 */
  isDoubleHoliday: boolean
}

export interface LunarDateParts {
  month: number
  day: number
  isLeap: boolean
}

const CHINESE_MONTH_MAP: Record<string, number> = {
  正月: 1,
  一月: 1,
  二月: 2,
  三月: 3,
  四月: 4,
  五月: 5,
  六月: 6,
  七月: 7,
  八月: 8,
  九月: 9,
  十月: 10,
  十一月: 11,
  冬月: 11,
  十二月: 12,
  腊月: 12,
}

export const FESTIVAL_REGISTRY: Record<FestivalId, FestivalSpec> = {
  newYear: {
    id: 'newYear',
    motion: 'fall',
    shape: 'star',
    desktopCount: 38,
    mobileCount: 18,
    lightColors: ['rgba(217, 158, 38, 1)', 'rgba(148, 163, 184, 1)'],
    darkColors: ['rgba(250, 204, 21, 1)', 'rgba(226, 232, 240, 1)'],
    lightAlpha: [0.38, 0.68],
    darkAlpha: [0.45, 0.8],
    allowBurst: true,
  },
  spring: {
    id: 'spring',
    motion: 'fall',
    shape: 'petal',
    desktopCount: 42,
    mobileCount: 20,
    lightColors: ['rgba(217, 119, 6, 1)', 'rgba(220, 38, 38, 1)', 'rgba(234, 179, 8, 1)'],
    darkColors: ['rgba(251, 191, 36, 1)', 'rgba(248, 113, 113, 1)', 'rgba(253, 224, 71, 1)'],
    lightAlpha: [0.36, 0.66],
    darkAlpha: [0.44, 0.78],
    allowBurst: true,
  },
  lantern: {
    id: 'lantern',
    motion: 'rise',
    shape: 'lantern',
    desktopCount: 34,
    mobileCount: 16,
    lightColors: ['rgba(217, 119, 6, 1)', 'rgba(245, 158, 11, 1)'],
    darkColors: ['rgba(251, 191, 36, 1)', 'rgba(253, 186, 116, 1)'],
    lightAlpha: [0.36, 0.66],
    darkAlpha: [0.44, 0.78],
    allowBurst: true,
  },
  qingming: {
    id: 'qingming',
    motion: 'rain',
    shape: 'rain',
    desktopCount: 24,
    mobileCount: 12,
    lightColors: ['rgba(100, 116, 139, 1)', 'rgba(71, 133, 117, 1)'],
    darkColors: ['rgba(148, 163, 184, 1)', 'rgba(110, 185, 166, 1)'],
    lightAlpha: [0.24, 0.42],
    darkAlpha: [0.28, 0.46],
    allowBurst: false,
  },
  laborDay: {
    id: 'laborDay',
    motion: 'fall',
    shape: 'leaf',
    desktopCount: 34,
    mobileCount: 16,
    lightColors: ['rgba(22, 163, 74, 1)', 'rgba(217, 158, 38, 1)'],
    darkColors: ['rgba(74, 222, 128, 1)', 'rgba(250, 204, 21, 1)'],
    lightAlpha: [0.36, 0.66],
    darkAlpha: [0.42, 0.76],
    allowBurst: true,
  },
  dragonBoat: {
    id: 'dragonBoat',
    motion: 'fall',
    shape: 'leaf',
    desktopCount: 34,
    mobileCount: 16,
    lightColors: ['rgba(5, 150, 105, 1)', 'rgba(16, 185, 129, 1)'],
    darkColors: ['rgba(52, 211, 153, 1)', 'rgba(110, 231, 183, 1)'],
    lightAlpha: [0.36, 0.66],
    darkAlpha: [0.42, 0.76],
    allowBurst: true,
  },
  qixi: {
    id: 'qixi',
    motion: 'twinkle',
    shape: 'star',
    desktopCount: 38,
    mobileCount: 18,
    lightColors: ['rgba(99, 102, 241, 1)', 'rgba(217, 158, 38, 1)'],
    darkColors: ['rgba(165, 180, 252, 1)', 'rgba(253, 224, 71, 1)'],
    lightAlpha: [0.38, 0.68],
    darkAlpha: [0.46, 0.82],
    allowBurst: true,
  },
  midAutumn: {
    id: 'midAutumn',
    motion: 'fall',
    shape: 'osmanthus',
    desktopCount: 38,
    mobileCount: 18,
    lightColors: ['rgba(217, 119, 6, 1)', 'rgba(234, 179, 8, 1)'],
    darkColors: ['rgba(251, 191, 36, 1)', 'rgba(254, 240, 138, 1)'],
    lightAlpha: [0.38, 0.68],
    darkAlpha: [0.45, 0.8],
    allowBurst: true,
  },
  nationalDay: {
    id: 'nationalDay',
    motion: 'fall',
    shape: 'star',
    desktopCount: 38,
    mobileCount: 18,
    lightColors: ['rgba(220, 38, 38, 1)', 'rgba(217, 158, 38, 1)'],
    darkColors: ['rgba(248, 113, 113, 1)', 'rgba(250, 204, 21, 1)'],
    lightAlpha: [0.34, 0.62],
    darkAlpha: [0.42, 0.74],
    allowBurst: true,
  },
  doubleNinth: {
    id: 'doubleNinth',
    motion: 'fall',
    shape: 'maple',
    desktopCount: 34,
    mobileCount: 16,
    lightColors: ['rgba(194, 65, 12, 1)', 'rgba(217, 119, 6, 1)'],
    darkColors: ['rgba(251, 146, 60, 1)', 'rgba(251, 191, 36, 1)'],
    lightAlpha: [0.36, 0.66],
    darkAlpha: [0.42, 0.76],
    allowBurst: true,
  },
  halloween: {
    id: 'halloween',
    motion: 'twinkle',
    shape: 'star',
    desktopCount: 34,
    mobileCount: 16,
    lightColors: ['rgba(124, 58, 237, 1)', 'rgba(234, 88, 12, 1)'],
    darkColors: ['rgba(196, 181, 253, 1)', 'rgba(251, 146, 60, 1)'],
    lightAlpha: [0.36, 0.66],
    darkAlpha: [0.44, 0.8],
    allowBurst: true,
  },
  thanksgiving: {
    id: 'thanksgiving',
    motion: 'fall',
    shape: 'maple',
    desktopCount: 34,
    mobileCount: 16,
    lightColors: ['rgba(180, 83, 9, 1)', 'rgba(217, 158, 38, 1)'],
    darkColors: ['rgba(245, 158, 11, 1)', 'rgba(253, 224, 71, 1)'],
    lightAlpha: [0.36, 0.66],
    darkAlpha: [0.42, 0.76],
    allowBurst: true,
  },
  christmas: {
    id: 'christmas',
    motion: 'fall',
    shape: 'snowflake',
    desktopCount: 48,
    mobileCount: 22,
    lightColors: ['rgba(59, 130, 246, 1)', 'rgba(148, 163, 184, 1)'],
    darkColors: ['rgba(226, 232, 240, 1)', 'rgba(186, 230, 253, 1)'],
    lightAlpha: [0.42, 0.76],
    darkAlpha: [0.5, 0.88],
    allowBurst: true,
  },
}

export function isFestivalId(value: unknown): value is FestivalId {
  return typeof value === 'string' && value in FESTIVAL_REGISTRY
}

/** 解析不同浏览器/引擎对农历月份与闰月标记的输出差异。 */
export function parseLunarMonthToken(raw: string): { month: number; isLeap: boolean } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const isLeap = trimmed.includes('闰') || /bis/i.test(trimmed)
  const cleaned = trimmed.replace(/闰/g, '').replace(/bis/gi, '').trim()
  if (cleaned in CHINESE_MONTH_MAP) {
    return { month: CHINESE_MONTH_MAP[cleaned], isLeap }
  }
  const numeric = Number.parseInt(cleaned.replace(/[^\d]/g, ''), 10)
  if (Number.isFinite(numeric) && numeric >= 1 && numeric <= 12) {
    return { month: numeric, isLeap }
  }
  return null
}

/** 提取指定时区下的公历年、月、日与星期（0=周日 .. 6=周六）。 */
export function getZonedSolarParts(
  date: Date,
  timeZone = 'Asia/Shanghai',
): { year: number; month: number; day: number; weekday: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
    }).formatToParts(date)
    const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getFullYear())
    const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getMonth() + 1)
    const day = Number(parts.find((p) => p.type === 'day')?.value ?? date.getDate())
    const wdText = parts.find((p) => p.type === 'weekday')?.value ?? ''
    const wdMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    }
    const weekday = wdText in wdMap ? wdMap[wdText] : date.getDay()
    return { year, month, day, weekday }
  } catch {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      weekday: date.getDay(),
    }
  }
}

/** 通过浏览器原生 Intl 农历格式化解析月、日与是否闰月；不支持时返回 null。 */
export function getZonedLunarParts(date: Date, timeZone = 'Asia/Shanghai'): LunarDateParts | null {
  try {
    const formatter = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      timeZone,
      month: 'numeric',
      day: 'numeric',
    })
    const parts = formatter.formatToParts(date)
    const monthRaw = parts.find((p) => p.type === 'month')?.value ?? ''
    const dayRaw = parts.find((p) => p.type === 'day')?.value ?? ''
    const parsedMonth = parseLunarMonthToken(monthRaw)
    const day = Number.parseInt(dayRaw.replace(/[^\d]/g, ''), 10)
    if (!parsedMonth || !Number.isFinite(day) || day < 1 || day > 30) {
      return null
    }
    return { month: parsedMonth.month, day, isLeap: parsedMonth.isLeap }
  } catch {
    return null
  }
}

function buildActive(id: FestivalId, isDoubleHoliday = false): ActiveFestival {
  return { id, spec: FESTIVAL_REGISTRY[id], isDoubleHoliday }
}

/**
 * 判定指定时刻命中的节日；无匹配返回 null。
 *
 * - 支持传入 `overrideId` 作为预览态；
 * - 中秋（八月十四～十六）与国庆（10.1～10.3）重叠时：八月十五优先中秋、其余日优先国庆，并标记 `isDoubleHoliday`。
 */
export function resolveActiveFestival(
  date: Date = new Date(),
  options?: { timeZone?: string; overrideId?: FestivalId | null },
): ActiveFestival | null {
  if (options?.overrideId && isFestivalId(options.overrideId)) {
    return buildActive(options.overrideId, false)
  }

  const timeZone = options?.timeZone || 'Asia/Shanghai'
  const solar = getZonedSolarParts(date, timeZone)
  const lunar = getZonedLunarParts(date, timeZone)

  // 1. 农历优先类（先检查除夕与春节、元宵、端午、七夕、中秋、重阳）
  const isMidAutumnWindow =
    lunar !== null && !lunar.isLeap && lunar.month === 8 && lunar.day >= 14 && lunar.day <= 16
  const isNationalDayWindow = solar.month === 10 && solar.day >= 1 && solar.day <= 3

  // 中秋与国庆双节重叠处理
  if (isMidAutumnWindow && isNationalDayWindow) {
    return buildActive(lunar.day === 15 ? 'midAutumn' : 'nationalDay', true)
  }

  if (lunar && !lunar.isLeap) {
    if (lunar.month === 1 && lunar.day >= 1 && lunar.day <= 7) {
      return buildActive('spring')
    }
    if (lunar.month === 1 && lunar.day === 15) {
      return buildActive('lantern')
    }
    if (lunar.month === 5 && lunar.day >= 4 && lunar.day <= 6) {
      return buildActive('dragonBoat')
    }
    if (lunar.month === 7 && lunar.day === 7) {
      return buildActive('qixi')
    }
    if (isMidAutumnWindow) {
      return buildActive('midAutumn')
    }
    if (lunar.month === 9 && lunar.day === 9) {
      return buildActive('doubleNinth')
    }
  }

  // 除夕：明天农历为正月初一（天然适配腊月廿九/三十）
  const tomorrow = new Date(date.getTime() + 86_400_000)
  const tomorrowLunar = getZonedLunarParts(tomorrow, timeZone)
  if (
    tomorrowLunar &&
    !tomorrowLunar.isLeap &&
    tomorrowLunar.month === 1 &&
    tomorrowLunar.day === 1
  ) {
    return buildActive('spring')
  }

  // 2. 公历法定与国际通用节日
  if (solar.month === 1 && solar.day >= 1 && solar.day <= 3) {
    return buildActive('newYear')
  }
  if (solar.month === 4 && solar.day >= 4 && solar.day <= 6) {
    return buildActive('qingming')
  }
  if (solar.month === 5 && solar.day >= 1 && solar.day <= 3) {
    return buildActive('laborDay')
  }
  if (isNationalDayWindow) {
    return buildActive('nationalDay')
  }
  if (solar.month === 10 && solar.day === 31) {
    return buildActive('halloween')
  }
  if (solar.month === 11 && solar.weekday === 4 && solar.day >= 22 && solar.day <= 28) {
    return buildActive('thanksgiving')
  }
  if (solar.month === 12 && solar.day >= 24 && solar.day <= 26) {
    return buildActive('christmas')
  }

  return null
}

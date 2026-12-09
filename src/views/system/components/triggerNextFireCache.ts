import { previewCron, type CronPreviewResult } from '@/api/system.cron'
import { fmtDatetime } from '@/utils/datetime'

const CACHE_TTL_MS = 30_000
const PREVIEW_COUNT = 3

interface CacheEntry {
  expiresAt: number
  result: CronPreviewResult
}

const previewCache = new Map<string, CacheEntry>()

/** 供单测重置缓存，避免用例间共享上一次 Cron 预览结果 */
export function clearTriggerPreviewCache(): void {
  previewCache.clear()
}

/** 查询下三次触发时刻并做短 TTL 缓存，悬停多行或重复悬停时零多余请求 */
export async function fetchNextThreeFires(expr: string): Promise<CronPreviewResult> {
  const key = expr.trim()
  const now = Date.now()
  const cached = previewCache.get(key)
  if (cached && cached.expiresAt > now) {
    return cached.result
  }
  const result = await previewCron(key, PREVIEW_COUNT)
  if (result.valid) {
    previewCache.set(key, { expiresAt: now + CACHE_TTL_MS, result })
  }
  return result
}

export interface FormattedFireItem {
  iso: string
  step: string
  date: string
  clock: string
  weekday: string
  countdown: string
}

/** 拆出日期与时分秒，便于在悬浮卡片中用不同字重突出具体触发时刻 */
export function splitFormattedDatetime(
  iso: string,
  timezone?: string,
): { date: string; clock: string } {
  const formatted = fmtDatetime(iso, timezone)
  const spaceIndex = formatted.indexOf(' ')
  if (spaceIndex === -1) return { date: formatted, clock: '' }
  return {
    date: formatted.slice(0, spaceIndex),
    clock: formatted.slice(spaceIndex + 1),
  }
}

export function formatWeekdayShort(iso: string, locale: string, timezone?: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      timeZone: timezone,
    }).format(date)
  } catch {
    return ''
  }
}

export type CountdownTranslator = (key: string, params?: Record<string, number>) => string

/** 计算距未来的友好倒计时文案（如“19 小时后”“2 天 4 小时后”） */
export function formatFutureCountdown(
  iso: string,
  t: CountdownTranslator,
  nowMs: number = Date.now(),
): string {
  const targetMs = new Date(iso).getTime()
  if (Number.isNaN(targetMs)) return ''
  const diffMs = targetMs - nowMs
  if (diffMs <= 60_000) return t('triggerList.nextFireSoon')
  const totalMinutes = Math.round(diffMs / 60_000)
  if (totalMinutes < 60) {
    return t('triggerList.nextFireInMinutes', { m: totalMinutes })
  }
  const totalHours = Math.floor(totalMinutes / 60)
  const remMinutes = totalMinutes % 60
  if (totalHours < 24) {
    return remMinutes > 0
      ? t('triggerList.nextFireInHoursMinutes', { h: totalHours, m: remMinutes })
      : t('triggerList.nextFireInHours', { h: totalHours })
  }
  const days = Math.floor(totalHours / 24)
  const remHours = totalHours % 24
  return remHours > 0
    ? t('triggerList.nextFireInDaysHours', { d: days, h: remHours })
    : t('triggerList.nextFireInDays', { d: days })
}

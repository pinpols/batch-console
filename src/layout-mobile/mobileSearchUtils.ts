/**
 * 移动端智能搜索识别与快捷时间范围工具。
 *
 * 保持纯函数无副作用，供作业实例 / 告警 / 工作流运行 / 文件到达共用。
 */
import { businessDateOffset, recentBusinessDateRange, todayBusinessDate } from '@/utils/datetime'
import { isValidResourceCode } from '@/utils/resourceCode'

export type MobileTimePreset = '' | 'today' | 'yesterday' | '7d'
export type MobileFileSearchField = 'auto' | 'fileName' | 'jobCode' | 'traceId'

const HEX_TRACE_RE = /^[0-9a-f]{24,64}$/i
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const INSTANCE_NO_RE = /^inst-[a-z0-9_-]+$/i
const NUMERIC_ID_RE = /^#?(\d+)$/

/** 判断输入是否为链路 ID（24~64 位十六进制、UUID 或 trace- 前缀） */
export function isTraceIdInput(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  return HEX_TRACE_RE.test(trimmed) || UUID_RE.test(trimmed) || /^trace-/i.test(trimmed)
}

/** 判断输入是否为作业实例号（如 inst-20261203T140009Z-4800de13be2c4b90） */
export function isInstanceNoInput(raw: string): boolean {
  return INSTANCE_NO_RE.test(raw.trim())
}

/**
 * 解析纯数字或 `#123` 格式的运行号 / 实例 ID。
 * 保留十进制字符串以兼容 > 2^53 的雪花大整数 ID，拒绝全零输入。
 */
export function parseNumericIdInput(raw: string): string | null {
  const match = NUMERIC_ID_RE.exec(raw.trim())
  if (!match) return null
  const digits = match[1]
  if (!digits || /^0+$/.test(digits)) return null
  return digits
}

/**
 * 判断输入是否符合后端 ValidResourceCode 契约（字母开头、长度 ≤ 128、不含扩展名点号）。
 * 用于移动端文件搜索自动识别作业编码。
 */
export function isJobCodeLikeInput(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.includes('.')) return false
  return isValidResourceCode(trimmed)
}

/** 按指定搜索模式解析移动端文件列表查询参数；支持显式覆盖自动猜测。 */
export function resolveFileSearchParams(
  raw: string,
  field: MobileFileSearchField = 'auto',
): { traceId?: string; jobCode?: string; fileName?: string } {
  const trimmed = raw.trim()
  if (!trimmed) return {}
  if (field === 'traceId') return { traceId: trimmed }
  if (field === 'jobCode') return { jobCode: trimmed }
  if (field === 'fileName') return { fileName: trimmed }
  if (isTraceIdInput(trimmed)) return { traceId: trimmed }
  if (isJobCodeLikeInput(trimmed)) return { jobCode: trimmed }
  return { fileName: trimmed }
}

/**
 * 将快捷时间胶囊映射为后端 StartDateFilter / EndDateFilter（YYYY-MM-DD，含起止当日）。
 * 统一以平台业务时区计算，避免跨时区设备与桌面端查询同一“今天”得到不同业务日。
 */
export function resolveTimePresetRange(
  preset: MobileTimePreset,
  now: Date = new Date(),
): { startDate?: string; endDate?: string } {
  if (!preset) return {}
  if (preset === 'today') {
    const day = todayBusinessDate(now)
    return { startDate: day, endDate: day }
  }
  if (preset === 'yesterday') {
    const day = businessDateOffset(-1, now)
    return { startDate: day, endDate: day }
  }
  const [startDate, endDate] = recentBusinessDateRange(7, now)
  return { startDate, endDate }
}

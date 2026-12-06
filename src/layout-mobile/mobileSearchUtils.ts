/**
 * 移动端智能搜索识别与快捷时间范围工具。
 *
 * 保持纯函数无副作用，供作业实例 / 告警 / 工作流运行 / 文件到达共用。
 */

export type MobileTimePreset = '' | 'today' | 'yesterday' | '7d'

const HEX_TRACE_RE = /^[0-9a-f]{24,64}$/i
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const INSTANCE_NO_RE = /^inst-[a-z0-9_-]+$/i
const NUMERIC_ID_RE = /^#?(\d+)$/
const JOB_CODE_RE = /^[A-Z][A-Z0-9_-]{2,}$/

/** 判断输入是否为链路 ID（32/64 位十六进制、UUID 或 trace- 前缀） */
export function isTraceIdInput(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  return HEX_TRACE_RE.test(trimmed) || UUID_RE.test(trimmed) || /^trace-/i.test(trimmed)
}

/** 判断输入是否为作业实例号（如 inst-20261203T140009Z-4800de13be2c4b90） */
export function isInstanceNoInput(raw: string): boolean {
  return INSTANCE_NO_RE.test(raw.trim())
}

/** 解析纯数字或 `#123` 格式的运行号 / 实例 ID */
export function parseNumericIdInput(raw: string): number | null {
  const match = NUMERIC_ID_RE.exec(raw.trim())
  if (!match) return null
  const num = Number(match[1])
  return Number.isSafeInteger(num) && num > 0 ? num : null
}

/** 判断输入是否更像大写作业编码（不含文件扩展名点号） */
export function isJobCodeLikeInput(raw: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.includes('.')) return false
  return JOB_CODE_RE.test(trimmed)
}

function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 将快捷时间胶囊映射为后端 StartDateFilter / EndDateFilter（YYYY-MM-DD，含起止当日） */
export function resolveTimePresetRange(
  preset: MobileTimePreset,
  now: Date = new Date(),
): { startDate?: string; endDate?: string } {
  if (!preset) return {}
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (preset === 'today') {
    const day = formatLocalIsoDate(end)
    return { startDate: day, endDate: day }
  }
  if (preset === 'yesterday') {
    const yest = new Date(end)
    yest.setDate(yest.getDate() - 1)
    const day = formatLocalIsoDate(yest)
    return { startDate: day, endDate: day }
  }
  const start = new Date(end)
  start.setDate(start.getDate() - 6)
  return { startDate: formatLocalIsoDate(start), endDate: formatLocalIsoDate(end) }
}

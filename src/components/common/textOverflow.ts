import { safeParseJson } from '@/utils/safeJson'

export interface MiddleTruncateParts {
  head: string
  tail: string
}

export interface StructuredKvEntry {
  key: string
  value: string
  mono: boolean
}

export interface ParsedErrorContent {
  code: string
  summary: string
  detail: string
}

export type AnalyzedTextKind = 'kv-json' | 'kv-pairs' | 'json-array' | 'error' | 'path' | 'prose'

export interface AnalyzedTextContent {
  kind: AnalyzedTextKind
  /** 原始去首尾空白文本 */
  raw: string
  /** 单元格内精简可读摘要（如 JSON 键值摘要、错误首行等） */
  cellSummary: string
  /** 单元格内补充计数角标（如 +3） */
  extraCount: number
  /** 结构化键值列表（kv-json / kv-pairs） */
  entries: StructuredKvEntry[]
  /** 简单数组项（json-array 且为标量数组） */
  items: string[]
  /** 错误码与摘要拆分（error） */
  errorInfo: ParsedErrorContent | null
  /** 合法 JSON 格式化文本（用于原文/JSON 视图切换） */
  formattedJson: string | null
  /** 建议浮层宽度（px，严格有界，绝不铺满全屏） */
  popoverWidth: number
}

const PRIORITY_KV_KEYS = [
  'jobCode',
  'workflowCode',
  'instanceNo',
  'fileId',
  'fileName',
  'channelCode',
  'resourceType',
  'resourceId',
  'action',
  'operation',
  'status',
  'result',
  'errorCode',
  'message',
  'reason',
]

/**
 * 将长文本拆分为「前缀弹性省略段 + 尾部保底可见段」，供纯 CSS Flex 中间省略渲染。
 * - 路径 / URL（含 `/`）优先保留末尾路径段（6–24 字符），便于区分同名目录前缀下的具体文件；
 * - 其他长标识保留尾部 `tailChars` 个字符（默认 12）；
 * - 过短文本返回 null，直接走常规单行展示。
 */
export function splitMiddleTruncate(rawText: string, tailChars = 12): MiddleTruncateParts | null {
  const text = rawText.trim()
  const safeTail = Math.max(4, Math.min(32, Math.floor(tailChars)))
  if (text.length < safeTail + 6) return null

  const lastSlash = text.lastIndexOf('/')
  if (lastSlash > 3 && lastSlash < text.length - 1) {
    const segment = text.slice(lastSlash)
    if (segment.length >= 6 && segment.length <= 24) {
      return {
        head: text.slice(0, lastSlash),
        tail: segment,
      }
    }
  }

  const splitIndex = text.length - safeTail
  if (splitIndex <= 3) return null
  return {
    head: text.slice(0, splitIndex),
    tail: text.slice(splitIndex),
  }
}

/**
 * 若文本本身是合法 JSON 对象或数组，返回缩进 2 空格的格式化文本；否则返回 null。
 * 统一使用 safeParseJson，保留 > 2^53 雪花 ID 精度。
 */
export function tryFormatJsonText(rawText: string): string | null {
  const trimmed = rawText.trim()
  if (trimmed.length < 2) return null
  const first = trimmed[0]
  const last = trimmed[trimmed.length - 1]
  const isObject = first === '{' && last === '}'
  const isArray = first === '[' && last === ']'
  if (!isObject && !isArray) return null

  const parsed = safeParseJson(trimmed)
  if (typeof parsed !== 'object' || parsed === null) return null
  try {
    return JSON.stringify(parsed, null, 2)
  } catch {
    return null
  }
}

/** 判断字符串是否为路径、URL 或无空格的超长技术标识（适合中间省略） */
export function isPathOrIdentifier(rawText: string): boolean {
  const text = rawText.trim()
  if (text.length < 20 || /\s/.test(text)) return false
  if (/^(https?:\/\/|s3:\/\/|oss:\/\/|sftp:\/\/|ftp:\/\/|hdfs:\/\/|file:\/\/)/i.test(text)) {
    return true
  }
  if (/^\/[^\s/]+\/[^\s]+/.test(text)) return true
  // 多段斜杠路径（如 tenant-a/2026-12-31/settle.csv）
  if ((text.match(/\//g)?.length ?? 0) >= 2 && !text.includes('://')) return true
  // 超长连字符/下划线标识（如 inst-20261231T140500Z-1a764fbc...）
  return text.length >= 28 && /^[a-zA-Z0-9._:/-]+$/.test(text)
}

function isMonoScalar(text: string): boolean {
  return text.length >= 2 && /^[a-zA-Z0-9_.:/+-]+$/.test(text)
}

function formatEntryValue(val: unknown): { value: string; mono: boolean } {
  if (val === null || val === undefined) return { value: '—', mono: false }
  if (typeof val === 'boolean' || typeof val === 'number') {
    return { value: String(val), mono: true }
  }
  if (typeof val === 'string') {
    const trimmed = val.trim()
    return { value: trimmed || '—', mono: isMonoScalar(trimmed) }
  }
  if (Array.isArray(val)) {
    const allScalar = val.every(
      (item) =>
        item === null ||
        typeof item === 'string' ||
        typeof item === 'number' ||
        typeof item === 'boolean',
    )
    if (allScalar && val.length <= 5) {
      return { value: val.map((item) => String(item ?? '—')).join(', '), mono: false }
    }
    try {
      return { value: JSON.stringify(val), mono: true }
    } catch {
      return { value: `[${val.length}]`, mono: true }
    }
  }
  try {
    return { value: JSON.stringify(val), mono: true }
  } catch {
    return { value: String(val), mono: true }
  }
}

function parseDelimitedKvPairs(text: string): StructuredKvEntry[] | null {
  if (text.includes('\n') || text.length < 8) return null
  // 支持 `a=1 · b=2`、`a=1; b=2`、`a=1, b=2` 这类审计/状态摘要格式
  const parts = text
    .split(/\s*(?:·|;|\|)\s*/)
    .map((part) => part.trim())
    .filter(Boolean)
  if (parts.length < 2 || parts.length > 24) return null

  const entries: StructuredKvEntry[] = []
  for (const part of parts) {
    const match = /^([a-zA-Z0-9_.\-\u4e00-\u9fa5]{1,36})\s*=\s*(.+)$/.exec(part)
    if (!match) return null
    const key = match[1].trim()
    const val = match[2].trim()
    entries.push({ key, value: val, mono: isMonoScalar(val) })
  }
  return entries
}

function parseErrorText(text: string): ParsedErrorContent | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const firstLine = lines[0] ?? ''
  const codeMatch = /^\[([A-Z0-9_.:-]{2,48})\]\s*(.*)$/.exec(firstLine)
  if (codeMatch) {
    const code = codeMatch[1]
    const summary = codeMatch[2].trim()
    const detail = lines.slice(1).join('\n')
    return { code, summary, detail }
  }
  // Java / HTTP 异常首行 + 堆栈
  if (lines.length >= 2 && /Exception|Error|Caused by:|at\s+[a-zA-Z0-9_.$]+\(/.test(text)) {
    return { code: '', summary: firstLine, detail: lines.slice(1).join('\n') }
  }
  return null
}

/**
 * 基于内容类型与文本长度计算合理的浮层像素宽（严格限定在 280px–520px，避免点开铺满整屏）。
 */
export function computeInspectPopoverWidth(
  kind: AnalyzedTextKind,
  rawLength: number,
  entryCount = 0,
): number {
  if (kind === 'kv-json' || kind === 'kv-pairs') {
    if (entryCount <= 4 && rawLength <= 140) return 380
    return rawLength > 320 ? 480 : 420
  }
  if (kind === 'json-array') {
    return rawLength > 240 ? 460 : 380
  }
  if (kind === 'error') {
    return rawLength > 240 ? 500 : 420
  }
  if (kind === 'path') {
    return rawLength > 96 ? 440 : 360
  }
  // 普通描述/说明：按字数分级，绝不无限制拉宽
  if (rawLength <= 48) return 300
  if (rawLength <= 120) return 360
  if (rawLength <= 260) return 420
  return 480
}

/**
 * 统一解析表格单元格文本语义，输出：
 * - 单元格内的精简结构化摘要（`cellSummary` + `extraCount`）
 * - 浮层内的结构化数据模型（`entries` / `items` / `errorInfo` / `formattedJson`）
 * - 严格有界的浮层宽度（`popoverWidth`）
 */
export function analyzeTextContent(rawInput: string): AnalyzedTextContent {
  const raw = rawInput.trim()
  if (!raw) {
    return {
      kind: 'prose',
      raw: '',
      cellSummary: '',
      extraCount: 0,
      entries: [],
      items: [],
      errorInfo: null,
      formattedJson: null,
      popoverWidth: 300,
    }
  }

  // 1. JSON 对象或数组
  const formattedJson = tryFormatJsonText(raw)
  if (formattedJson !== null) {
    const parsed = safeParseJson(raw)
    if (Array.isArray(parsed)) {
      const scalarItems = parsed
        .filter(
          (item) =>
            typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean',
        )
        .map(String)
      const isPureScalarArray = scalarItems.length === parsed.length && parsed.length > 0
      const preview = isPureScalarArray ? scalarItems.slice(0, 2).join(', ') : `[${parsed.length}]`
      const extraCount = isPureScalarArray ? Math.max(0, scalarItems.length - 2) : 0
      return {
        kind: 'json-array',
        raw,
        cellSummary: preview,
        extraCount,
        entries: [],
        items: isPureScalarArray ? scalarItems : [],
        errorInfo: null,
        formattedJson,
        popoverWidth: computeInspectPopoverWidth('json-array', raw.length, parsed.length),
      }
    }

    if (parsed !== null && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>
      const allKeys = Object.keys(record)
      const sortedKeys = [
        ...PRIORITY_KV_KEYS.filter((k) => k in record),
        ...allKeys.filter((k) => !PRIORITY_KV_KEYS.includes(k)),
      ]
      const entries: StructuredKvEntry[] = sortedKeys.map((key) => {
        const formatted = formatEntryValue(record[key])
        return { key, value: formatted.value, mono: formatted.mono }
      })
      const previewPairs = entries.slice(0, 2).map((e) => `${e.key}: ${e.value}`)
      const extraCount = Math.max(0, entries.length - 2)
      return {
        kind: 'kv-json',
        raw,
        cellSummary: previewPairs.join(' · ') || '{}',
        extraCount,
        entries,
        items: [],
        errorInfo: null,
        formattedJson,
        popoverWidth: computeInspectPopoverWidth('kv-json', raw.length, entries.length),
      }
    }
  }

  // 2. 分隔符键值串（如 `jobCode=TB_IMPORT · status=FAILED · count=12`）
  const kvPairs = parseDelimitedKvPairs(raw)
  if (kvPairs) {
    const previewPairs = kvPairs.slice(0, 2).map((e) => `${e.key}: ${e.value}`)
    return {
      kind: 'kv-pairs',
      raw,
      cellSummary: previewPairs.join(' · '),
      extraCount: Math.max(0, kvPairs.length - 2),
      entries: kvPairs,
      items: [],
      errorInfo: null,
      formattedJson: null,
      popoverWidth: computeInspectPopoverWidth('kv-pairs', raw.length, kvPairs.length),
    }
  }

  // 3. 错误码 / 异常堆栈
  const errorInfo = parseErrorText(raw)
  if (errorInfo) {
    const summaryText = errorInfo.summary || errorInfo.code
    return {
      kind: 'error',
      raw,
      cellSummary: summaryText,
      extraCount: 0,
      entries: [],
      items: [],
      errorInfo,
      formattedJson: null,
      popoverWidth: computeInspectPopoverWidth('error', raw.length),
    }
  }

  // 4. 路径 / URL / 超长技术标识
  if (isPathOrIdentifier(raw)) {
    return {
      kind: 'path',
      raw,
      cellSummary: raw,
      extraCount: 0,
      entries: [],
      items: [],
      errorInfo: null,
      formattedJson: null,
      popoverWidth: computeInspectPopoverWidth('path', raw.length),
    }
  }

  // 5. 普通自然语言文本
  return {
    kind: 'prose',
    raw,
    cellSummary: raw.replace(/\s+/g, ' '),
    extraCount: 0,
    entries: [],
    items: [],
    errorInfo: null,
    formattedJson: null,
    popoverWidth: computeInspectPopoverWidth('prose', raw.length),
  }
}

/** 判断文本是否包含换行、堆栈或 JSON 结构，适合在详情浮层中使用等宽代码视图。 */
export function isLikelyStructuredText(rawText: string): boolean {
  const analyzed = analyzeTextContent(rawText)
  return (
    analyzed.kind === 'kv-json' ||
    analyzed.kind === 'json-array' ||
    analyzed.kind === 'error' ||
    analyzed.raw.includes('\n')
  )
}

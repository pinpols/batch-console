import type { ConsoleOidcIdentityRequest } from '@/api/oidc'

export interface OidcBatchCsvItem extends ConsoleOidcIdentityRequest {
  lineNumber: number
}

export type OidcBatchCsvErrorReason =
  'unclosedQuote' | 'invalidQuote' | 'invalidColumnCount' | 'invalidField'

export interface OidcBatchCsvError {
  lineNumber: number
  reason: OidcBatchCsvErrorReason
}

export interface OidcBatchCsvParseResult {
  items: OidcBatchCsvItem[]
  errors: OidcBatchCsvError[]
}

const ASCII_RE = /^[\x00-\x7F]+$/

function detectDelimiter(line: string): ',' | '\t' {
  let inQuotes = false
  let hasComma = false
  let hasTab = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i += 1
      } else {
        inQuotes = !inQuotes
      }
      continue
    }
    if (!inQuotes) {
      if (ch === ',') hasComma = true
      else if (ch === '\t') hasTab = true
    }
  }
  return !hasComma && hasTab ? '\t' : ','
}

interface ParsedLine {
  fields?: Array<{ value: string; quoted: boolean }>
  error?: 'unclosedQuote' | 'invalidQuote'
}

type QuotedFieldResult =
  | { value: string; nextIndex: number; error?: undefined }
  | { error: 'unclosedQuote' | 'invalidQuote' }

function readQuotedField(
  line: string,
  startIndex: number,
  delimiter: ',' | '\t',
): QuotedFieldResult {
  const len = line.length
  let i = startIndex + 1
  let value = ''
  let closed = false

  while (i < len) {
    const ch = line[i]
    if (ch !== '"') {
      value += ch
      i += 1
      continue
    }
    if (line[i + 1] === '"') {
      value += '"'
      i += 2
      continue
    }
    closed = true
    i += 1
    break
  }

  if (!closed) {
    return { error: 'unclosedQuote' }
  }
  while (i < len && line[i] === ' ') i += 1
  if (i < len && line[i] !== delimiter) {
    return { error: 'invalidQuote' }
  }
  return { value, nextIndex: i }
}

function parseCsvLine(line: string, delimiter: ',' | '\t'): ParsedLine {
  const fields: Array<{ value: string; quoted: boolean }> = []
  let i = 0
  const len = line.length

  while (i <= len) {
    // 跳过字段前导空格（仅空格，不吞掉制表符分隔符）
    while (i < len && line[i] === ' ') i += 1

    if (i < len && line[i] === '"') {
      const quoted = readQuotedField(line, i, delimiter)
      if (quoted.error) {
        return { error: quoted.error }
      }
      fields.push({ value: quoted.value, quoted: true })
      i = quoted.nextIndex
    } else {
      let value = ''
      while (i < len && line[i] !== delimiter) {
        if (line[i] === '"') {
          return { error: 'invalidQuote' }
        }
        value += line[i]
        i += 1
      }
      fields.push({ value: value.trim(), quoted: false })
    }

    if (i >= len || line[i] !== delimiter) {
      break
    }
    i += 1
    if (i === len) {
      fields.push({ value: '', quoted: false })
      break
    }
  }

  return { fields }
}

/**
 * 解析 OIDC 批量绑定 CSV/TSV 文本（支持 RFC 4180 双引号包裹与 "" 转义）。
 * 严格要求每行恰好 2 列（username, subject），禁止按空格/分号拆断字段。
 */
export function parseOidcBatchCsv(rawText: string): OidcBatchCsvParseResult {
  const items: OidcBatchCsvItem[] = []
  const errors: OidcBatchCsvError[] = []
  const normalized = rawText.replace(/^\uFEFF/, '')
  const lines = normalized.split(/\r?\n/)

  for (let idx = 0; idx < lines.length; idx += 1) {
    const lineNumber = idx + 1
    const rawLine = lines[idx] ?? ''
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const delimiter = detectDelimiter(rawLine)
    const parsed = parseCsvLine(rawLine, delimiter)
    if (parsed.error || !parsed.fields) {
      errors.push({ lineNumber, reason: parsed.error ?? 'invalidField' })
      continue
    }
    if (parsed.fields.length !== 2) {
      errors.push({ lineNumber, reason: 'invalidColumnCount' })
      continue
    }

    const usernameField = parsed.fields[0]
    const subjectField = parsed.fields[1]
    const username = usernameField.quoted ? usernameField.value.trim() : usernameField.value
    const subject = subjectField.quoted ? subjectField.value : subjectField.value.trim()

    if (
      items.length === 0 &&
      errors.length === 0 &&
      username.toLowerCase() === 'username' &&
      subject.toLowerCase() === 'subject'
    ) {
      continue
    }

    if (
      !username ||
      username.length > 128 ||
      !subject ||
      subject.trim().length === 0 ||
      subject.length > 255 ||
      !ASCII_RE.test(subject)
    ) {
      errors.push({ lineNumber, reason: 'invalidField' })
      continue
    }

    items.push({ lineNumber, username, subject })
  }

  return { items, errors }
}

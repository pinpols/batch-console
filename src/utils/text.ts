/**
 * 把文本里常见的 HTML 命名/数字实体解码成对应字符,用于「展示」纯文本
 * (如种子/后端数据里存了 `导入&rarr;核对` 这类字面量实体)。
 *
 * 输出仅作为文本节点渲染(绝不喂 v-html),因此不引入 XSS 面;`&amp;` 最后处理,
 * 避免 `&amp;rarr;` 被二次解码。
 */
const NAMED: Record<string, string> = {
  '&rarr;': '→',
  '&larr;': '←',
  '&harr;': '↔',
  '&rArr;': '⇒',
  '&hellip;': '…',
  '&mdash;': '—',
  '&ndash;': '–',
  '&middot;': '·',
  '&bull;': '•',
  '&times;': '×',
  '&divide;': '÷',
  '&nbsp;': ' ',
  '&quot;': '"',
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
}

/** 去除首尾空白；空串返回 undefined，保留可选字段的提交语义。 */
export function optionalText(value: string): string | undefined {
  const text = value.trim()
  return text ? text : undefined
}

export function decodeBasicEntities(input: unknown): string {
  if (input == null) return ''
  let s = String(input)
  if (!s.includes('&')) return s
  for (const [entity, char] of Object.entries(NAMED)) {
    if (s.includes(entity)) s = s.split(entity).join(char)
  }
  // 数字实体 &#8594; / &#x2192;
  s = s.replace(/&#(\d+);/g, (_, dec) => {
    const codePoint = Number(dec)
    return safeFromCodePoint(codePoint)
  })
  s = s.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
    const codePoint = parseInt(hex, 16)
    return safeFromCodePoint(codePoint)
  })
  // &amp; 最后
  return s.split('&amp;').join('&')
}

/**
 * 仅用于紧凑 UI 的显示文本收敛；原始值仍保留在 title、表单和 API 数据中。
 * 使用 Array.from 处理中文和 emoji，避免按 UTF-16 截断出半个字符。
 */
export function truncateDisplayText(input: unknown, maxCharacters: number): string {
  const value = input == null ? '' : String(input)
  if (!Number.isFinite(maxCharacters) || maxCharacters < 2) return value
  const characters = Array.from(value)
  if (characters.length <= maxCharacters) return value
  const visibleCharacters = characters.slice(0, maxCharacters - 1)
  const truncatedText = visibleCharacters.join('')
  return `${truncatedText}…`
}

/**
 * 生成头像双字母/双字缩写：
 * - 含分隔符（- / _ / . / @ / 空格）取前两段首字符，如 `config-admin` → `CA`、`tadmin-ta` → `TT`
 * - 单词取前两个字符并大写，如 `admin` → `AD`、`auditor` → `AU`
 * - 空值回退为 `?`
 */
export function formatUserInitials(name?: string | null): string {
  const trimmed = (name ?? '').trim()
  if (!trimmed) return '?'
  const parts = trimmed.split(/[\s._@-]+/).filter(Boolean)
  if (parts.length >= 2) {
    const first = Array.from(parts[0])[0] ?? ''
    const second = Array.from(parts[1])[0] ?? ''
    return `${first}${second}`.toUpperCase()
  }
  return Array.from(trimmed).slice(0, 2).join('').toUpperCase()
}

/** 从松散对象中安全提取字段为字符串，null/undefined 返回空串。 */
export function pickString(row: Record<string, unknown>, key: string): string {
  const value = row[key]
  if (value == null) return ''
  return typeof value === 'string' ? value : String(value)
}

function safeFromCodePoint(cp: number): string {
  if (!Number.isFinite(cp) || cp < 0 || cp > 0x10ffff) return ''
  try {
    return String.fromCodePoint(cp)
  } catch {
    return ''
  }
}

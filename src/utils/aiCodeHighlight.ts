/**
 * 零依赖轻量代码语法高亮器（用于 AI 回答代码块渲染，兼容桌面端与移动端）：
 * - 先对源码执行严格 HTML 转义，再按语言做单遍词法扫描包裹 <span class="ai-tok ...">；
 * - 覆盖批量调度高频语言：SQL / JSON / YAML / Shell(Bash/curl) / Java / TS / JS / Python / Log；
 * - 所有输出仅含纯文本与 <span class="ai-tok ai-tok--*">，100% 兼容 DOMPurify (v-safe-html)。
 */

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

type TokenKind = 'cmt' | 'str' | 'num' | 'kw' | 'key' | 'flag' | 'type' | 'err'

function wrap(kind: TokenKind, text: string): string {
  return `<span class="ai-tok ai-tok--${kind}">${escapeHtml(text)}</span>`
}

interface Rule {
  kind: TokenKind
  re: RegExp
}

function tokenizeByRules(code: string, rules: Rule[]): string {
  const combined = new RegExp(rules.map((r, i) => `(?<g${i}>${r.re.source})`).join('|'), 'gm')
  let out = ''
  let last = 0
  let match: RegExpExecArray | null
  while ((match = combined.exec(code)) !== null) {
    if (match.index > last) {
      out += escapeHtml(code.slice(last, match.index))
    }
    const groups = match.groups ?? {}
    let matchedKind: TokenKind | null = null
    for (let i = 0; i < rules.length; i += 1) {
      if (groups[`g${i}`] !== undefined) {
        matchedKind = rules[i].kind
        break
      }
    }
    out += matchedKind ? wrap(matchedKind, match[0]) : escapeHtml(match[0])
    last = match.index + match[0].length
    if (match[0].length === 0) combined.lastIndex += 1
  }
  if (last < code.length) {
    out += escapeHtml(code.slice(last))
  }
  return out
}

const SQL_RULES: Rule[] = [
  { kind: 'cmt', re: /--[^\n]*|\/\*[\s\S]*?\*\// },
  { kind: 'str', re: /'(?:''|[^'])*'/ },
  {
    kind: 'kw',
    re: /\b(?:SELECT|FROM|WHERE|AND|OR|NOT|IN|IS|NULL|AS|ON|JOIN|LEFT|RIGHT|INNER|OUTER|GROUP\s+BY|ORDER\s+BY|HAVING|LIMIT|OFFSET|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|ALTER|DROP|TABLE|INDEX|DISTINCT|COUNT|SUM|AVG|MAX|MIN|CASE|WHEN|THEN|ELSE|END|DESC|ASC|EXPLAIN|ANALYZE|TRUE|FALSE)\b/i,
  },
  { kind: 'num', re: /\b\d+(?:\.\d+)?\b/ },
]

const JSON_RULES: Rule[] = [
  { kind: 'key', re: /"(?:\\.|[^"\\])*"(?=\s*:)/ },
  { kind: 'str', re: /"(?:\\.|[^"\\])*"/ },
  { kind: 'kw', re: /\b(?:true|false|null)\b/ },
  { kind: 'num', re: /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/ },
]

const YAML_RULES: Rule[] = [
  { kind: 'cmt', re: /#[^\n]*/ },
  { kind: 'key', re: /^[ \t-]*[A-Za-z0-9_.-]+(?=\s*:)/ },
  { kind: 'str', re: /"(?:\\.|[^"\\])*"|'(?:''|[^'])*'/ },
  { kind: 'kw', re: /\b(?:true|false|null|yes|no)\b/i },
  { kind: 'num', re: /\b\d+(?:\.\d+)?(?:ms|s|m|h|d|KiB|MiB|GiB)?\b/ },
]

const SHELL_RULES: Rule[] = [
  { kind: 'cmt', re: /#[^\n]*/ },
  { kind: 'str', re: /"(?:\\.|[^"\\])*"|'[^']*'/ },
  { kind: 'flag', re: /(?:^|\s)--?[A-Za-z0-9][A-Za-z0-9_-]*/ },
  { kind: 'key', re: /\$[A-Za-z_][A-Za-z0-9_]*|\$\{[^}]+\}/ },
  {
    kind: 'kw',
    re: /\b(?:curl|bash|sh|zsh|docker|kubectl|psql|java|mvn|npm|npx|git|grep|rg|awk|sed|jq|cat|tail|head|echo|export|cd|ls|ps|lsof|kill|if|then|else|fi|for|do|done)\b/,
  },
  { kind: 'num', re: /\b\d+(?:\.\d+)?\b/ },
]

const CODE_RULES: Rule[] = [
  { kind: 'cmt', re: /\/\/[^\n]*|\/\*[\s\S]*?\*\// },
  { kind: 'str', re: /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/ },
  { kind: 'flag', re: /@[A-Za-z_][A-Za-z0-9_]*/ },
  {
    kind: 'kw',
    re: /\b(?:public|private|protected|class|interface|record|enum|extends|implements|static|final|void|return|if|else|for|while|switch|case|break|continue|try|catch|finally|throw|throws|new|import|export|from|default|const|let|var|function|async|await|type|true|false|null|undefined|this|super|def|elif|pass|with|lambda)\b/,
  },
  { kind: 'type', re: /\b[A-Z][A-Za-z0-9_]{2,}\b/ },
  { kind: 'num', re: /\b\d+(?:\.\d+)?\b/ },
]

const LOG_RULES: Rule[] = [
  { kind: 'err', re: /\b(?:ERROR|FATAL|CRITICAL|FAILED|EXCEPTION|TIMEOUT|OFFLINE)\b/ },
  { kind: 'flag', re: /\b(?:WARN|WARNING|RETRY|PENDING|DEGRADED)\b/ },
  { kind: 'kw', re: /\b(?:INFO|SUCCESS|COMPLETE|RUNNING|APPROVED|OK)\b/ },
  { kind: 'cmt', re: /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?\b/ },
  { kind: 'key', re: /\b[a-zA-Z_][a-zA-Z0-9_.-]*(?==)/ },
]

function rulesForLanguage(lang: string): Rule[] | null {
  const normalized = lang.trim().toLowerCase()
  if (!normalized) return null
  if (normalized === 'sql' || normalized === 'postgres' || normalized === 'postgresql') {
    return SQL_RULES
  }
  if (normalized === 'json' || normalized === 'jsonc') {
    return JSON_RULES
  }
  if (
    normalized === 'yaml' ||
    normalized === 'yml' ||
    normalized === 'properties' ||
    normalized === 'ini'
  ) {
    return YAML_RULES
  }
  if (
    normalized === 'sh' ||
    normalized === 'bash' ||
    normalized === 'shell' ||
    normalized === 'zsh' ||
    normalized === 'curl'
  ) {
    return SHELL_RULES
  }
  if (
    normalized === 'java' ||
    normalized === 'ts' ||
    normalized === 'typescript' ||
    normalized === 'js' ||
    normalized === 'javascript' ||
    normalized === 'python' ||
    normalized === 'py' ||
    normalized === 'go' ||
    normalized === 'kotlin'
  ) {
    return CODE_RULES
  }
  if (normalized === 'log' || normalized === 'logs' || normalized === 'stacktrace') {
    return LOG_RULES
  }
  return null
}

/** 对代码块执行安全语法高亮，未识别语言时返回标准 HTML 转义文本。 */
export function highlightAiCode(code: string, language: string): string {
  const rules = rulesForLanguage(language)
  if (!rules) return escapeHtml(code)
  return tokenizeByRules(code, rules)
}

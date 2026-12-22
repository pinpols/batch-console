/**
 * 镜像后端 WorkflowMermaidRenderer.sanitizeId：只留 ASCII 字母数字下划线，
 * 首字符非字母时前缀 'n'。必须与后端逐字符行为一致，否则 Mermaid class 行匹配不上节点 id。
 */
export function sanitizeMermaidId(raw: string): string {
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i)
    const isAsciiAlphaNum = (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57)
    out += isAsciiAlphaNum || c === 95 ? raw[i] : '_'
  }
  const first = out.length === 0 ? 95 : out.charCodeAt(0)
  const firstIsAsciiLetter = (first >= 65 && first <= 90) || (first >= 97 && first <= 122)
  return firstIsAsciiLetter ? out : 'n' + out
}

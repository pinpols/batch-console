/**
 * 解码后端错误文本中可能残留的常见 HTML 实体（仅用于 Vue 文本插值 `{{ }}`，绝不注入 HTML）。
 */
export function decodeErrorEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

export interface StructuredErrorText {
  /** 一眼可读的主体结论（如「导出生成失败」），无明确前缀时为空字符串。 */
  summary: string
  /** 技术细节（SQL、异常类名、堆栈摘要等）。 */
  detail: string
}

/**
 * 将类似「导出生成失败:PreparedStatementCallback; bad SQL grammar [...]」的复合错误拆分为
 * 主体业务结论 + 技术细节，方便手机端主次分层展示。
 */
export function splitReadableErrorText(raw?: string | null): StructuredErrorText {
  const cleaned = decodeErrorEntities((raw ?? '').trim())
  if (!cleaned) return { summary: '', detail: '' }
  const sepMatch = /^([^\n:：]{2,40})[:：]\s*(.+)$/s.exec(cleaned)
  if (sepMatch) {
    const head = sepMatch[1].trim()
    const rest = sepMatch[2].trim()
    // 仅当冒号前像是简短结论（不含 SQL/方括号/路径）且冒号后有实质技术详情时拆分
    if (rest && !/[[\](){}/\\]/.test(head)) {
      return { summary: head, detail: rest }
    }
  }
  return { summary: '', detail: cleaned }
}

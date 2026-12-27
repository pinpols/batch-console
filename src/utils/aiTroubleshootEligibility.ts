const HEALTHY_EXECUTION_STATUSES = new Set([
  'SUCCESS',
  'COMPLETED',
  'SUCCEEDED',
  'RECEIVED',
  'SKIPPED',
  'OK',
  'PASS',
  'PASSED',
])

/**
 * 仅在存在异常、失败、取消/终止、等待/运行受阻或 SLA 违约时展示「AI 排查」或运行故障诊断面板；
 * 健康成功态对象不渲染排查入口，避免无异常页面出现多余按钮与噪声提示。
 */
export function shouldShowAiTroubleshootForStatus(
  status: string | null | undefined,
  options?: { slaBreached?: boolean | null },
): boolean {
  if (options?.slaBreached) return true
  const normalized = (status ?? '').trim().toUpperCase()
  if (!normalized) return false
  return !HEALTHY_EXECUTION_STATUSES.has(normalized)
}

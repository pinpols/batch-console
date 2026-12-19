/**
 * 8 类典型批量异常的确定性恢复决策表（与后端 Console AI 诊断 Harness 共享同一套编码与规则）。
 */
export type RecoveryRuleCode =
  | 'EXTERNAL_RESULT_UNKNOWN'
  | 'DISPATCH_SENT_RECEIPT_PENDING'
  | 'LATE_OR_CONFLICT_RECEIPT'
  | 'UPSTREAM_FILE_MISSING'
  | 'PARTITION_PARTIAL_FAILURE'
  | 'WORKER_CAPACITY_OR_LOCK_CONFLICT'
  | 'CONFIG_OR_SCHEMA_MISMATCH'
  | 'BATCH_DAY_CLOSED_OR_CUTOFF'

export type RecoveryRiskLevel = 'high' | 'medium' | 'low'

export interface RecoveryDecisionRule {
  code: RecoveryRuleCode
  risk: RecoveryRiskLevel
  forbidBlindRetry: boolean
  titleKey: string
  actionKey: string
  impactKey: string
  verifyFirstKey: string
  matchTokens: readonly string[]
}

export const RECOVERY_DECISION_RULES: readonly RecoveryDecisionRule[] = [
  {
    code: 'EXTERNAL_RESULT_UNKNOWN',
    risk: 'high',
    forbidBlindRetry: true,
    titleKey: 'recoveryPlaybook.externalUnknownTitle',
    actionKey: 'recoveryPlaybook.externalUnknownAction',
    impactKey: 'recoveryPlaybook.externalUnknownImpact',
    verifyFirstKey: 'recoveryPlaybook.externalUnknownVerify',
    matchTokens: ['UNKNOWN', 'TIMEOUT', 'OUTCOME_UNKNOWN', 'READ_TIMEOUT', 'AMBIGUOUS'],
  },
  {
    code: 'DISPATCH_SENT_RECEIPT_PENDING',
    risk: 'high',
    forbidBlindRetry: true,
    titleKey: 'recoveryPlaybook.receiptPendingTitle',
    actionKey: 'recoveryPlaybook.receiptPendingAction',
    impactKey: 'recoveryPlaybook.receiptPendingImpact',
    verifyFirstKey: 'recoveryPlaybook.receiptPendingVerify',
    matchTokens: ['RECEIPT_PENDING', 'DISPATCH_SENT', 'PENDING_RECEIPT', 'AWAITING_RECEIPT'],
  },
  {
    code: 'LATE_OR_CONFLICT_RECEIPT',
    risk: 'medium',
    forbidBlindRetry: true,
    titleKey: 'recoveryPlaybook.lateReceiptTitle',
    actionKey: 'recoveryPlaybook.lateReceiptAction',
    impactKey: 'recoveryPlaybook.lateReceiptImpact',
    verifyFirstKey: 'recoveryPlaybook.lateReceiptVerify',
    matchTokens: ['LATE_RECEIPT', 'RECEIPT_CONFLICT', 'STALE_ATTEMPT', 'RESEND_ISOLATION'],
  },
  {
    code: 'UPSTREAM_FILE_MISSING',
    risk: 'medium',
    forbidBlindRetry: false,
    titleKey: 'recoveryPlaybook.fileMissingTitle',
    actionKey: 'recoveryPlaybook.fileMissingAction',
    impactKey: 'recoveryPlaybook.fileMissingImpact',
    verifyFirstKey: 'recoveryPlaybook.fileMissingVerify',
    matchTokens: ['FILE_NOT_FOUND', 'MISSING_FILE', 'ARRIVAL_INCOMPLETE', 'WAITING_FILE'],
  },
  {
    code: 'PARTITION_PARTIAL_FAILURE',
    risk: 'low',
    forbidBlindRetry: false,
    titleKey: 'recoveryPlaybook.partialFailTitle',
    actionKey: 'recoveryPlaybook.partialFailAction',
    impactKey: 'recoveryPlaybook.partialFailImpact',
    verifyFirstKey: 'recoveryPlaybook.partialFailVerify',
    matchTokens: ['PARTIAL_FAILED', 'PARTITION_FAILED', 'SHARD_FAILED', 'CHUNK_ERROR'],
  },
  {
    code: 'WORKER_CAPACITY_OR_LOCK_CONFLICT',
    risk: 'medium',
    forbidBlindRetry: false,
    titleKey: 'recoveryPlaybook.capacityLockTitle',
    actionKey: 'recoveryPlaybook.capacityLockAction',
    impactKey: 'recoveryPlaybook.capacityLockImpact',
    verifyFirstKey: 'recoveryPlaybook.capacityLockVerify',
    matchTokens: [
      'LEASE',
      'LOCK_CONFLICT',
      'QUEUE_FULL',
      'CAPACITY',
      'CONCURRENT_LIMIT',
      'BACKPRESSURE',
    ],
  },
  {
    code: 'CONFIG_OR_SCHEMA_MISMATCH',
    risk: 'low',
    forbidBlindRetry: true,
    titleKey: 'recoveryPlaybook.configMismatchTitle',
    actionKey: 'recoveryPlaybook.configMismatchAction',
    impactKey: 'recoveryPlaybook.configMismatchImpact',
    verifyFirstKey: 'recoveryPlaybook.configMismatchVerify',
    matchTokens: ['SCHEMA', 'VALIDATION', 'TEMPLATE', 'MAPPING', 'PARSE_ERROR', 'INVALID_ARGUMENT'],
  },
  {
    code: 'BATCH_DAY_CLOSED_OR_CUTOFF',
    risk: 'high',
    forbidBlindRetry: true,
    titleKey: 'recoveryPlaybook.batchDayClosedTitle',
    actionKey: 'recoveryPlaybook.batchDayClosedAction',
    impactKey: 'recoveryPlaybook.batchDayClosedImpact',
    verifyFirstKey: 'recoveryPlaybook.batchDayClosedVerify',
    matchTokens: ['BATCH_DAY_CLOSED', 'CUTOFF', 'SETTLED', 'DAY_CLOSED'],
  },
] as const

/** 根据诊断 finding 编码、失败分类或错误码匹配确定性恢复指引规则（去重并按风险降序）。 */
export function matchRecoveryDecisionRules(
  signals: readonly (string | null | undefined)[],
): RecoveryDecisionRule[] {
  const haystack = signals
    .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    .join(' ')
    .toUpperCase()
  if (!haystack) return []

  const matched = RECOVERY_DECISION_RULES.filter(
    (rule) =>
      haystack.includes(rule.code) || rule.matchTokens.some((token) => haystack.includes(token)),
  )
  const riskOrder: Record<RecoveryRiskLevel, number> = { high: 0, medium: 1, low: 2 }
  return [...matched].sort((a, b) => riskOrder[a.risk] - riskOrder[b.risk])
}

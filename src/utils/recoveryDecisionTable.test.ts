import { describe, expect, it } from 'vitest'
import { RECOVERY_DECISION_RULES, matchRecoveryDecisionRules } from './recoveryDecisionTable'

describe('recoveryDecisionTable', () => {
  it('固化完整的 8 类典型异常恢复决策规则', () => {
    expect(RECOVERY_DECISION_RULES).toHaveLength(8)
  })

  it('外部结果未知与已发待回执均标记禁止盲目重试', () => {
    const matched = matchRecoveryDecisionRules(['DISPATCH_SENT', 'RECEIPT_PENDING', 'READ_TIMEOUT'])
    expect(matched.map((r) => r.code)).toContain('EXTERNAL_RESULT_UNKNOWN')
    expect(matched.map((r) => r.code)).toContain('DISPATCH_SENT_RECEIPT_PENDING')
    expect(matched.every((r) => r.forbidBlindRetry)).toBe(true)
  })

  it('按风险等级降序返回匹配规则（高危置顶）', () => {
    const matched = matchRecoveryDecisionRules(['PARTITION_FAILED', 'BATCH_DAY_CLOSED'])
    expect(matched[0]?.code).toBe('BATCH_DAY_CLOSED_OR_CUTOFF')
    expect(matched[1]?.code).toBe('PARTITION_PARTIAL_FAILURE')
  })

  it('空信号返回空列表', () => {
    expect(matchRecoveryDecisionRules([null, undefined, ''])).toEqual([])
  })
})

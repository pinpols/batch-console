import { describe, expect, it } from 'vitest'
import { shouldShowAiTroubleshootForStatus } from './aiTroubleshootEligibility'

describe('shouldShowAiTroubleshootForStatus', () => {
  it('健康成功态与空状态不展示 AI 排查', () => {
    for (const status of ['SUCCESS', 'COMPLETED', 'SUCCEEDED', 'RECEIVED', 'SKIPPED', '', null]) {
      expect(shouldShowAiTroubleshootForStatus(status)).toBe(false)
    }
  })

  it('失败、超时、取消、等待等非健康状态展示 AI 排查', () => {
    for (const status of [
      'FAILED',
      'PARTIAL_FAILED',
      'ERROR',
      'TIMEOUT',
      'CANCELLED',
      'TERMINATED',
      'WAITING',
      'PAUSED',
      'RUNNING',
    ]) {
      expect(shouldShowAiTroubleshootForStatus(status)).toBe(true)
    }
  })

  it('即使状态为 SUCCESS，存在 SLA 违约时仍允许展示 AI 排查', () => {
    expect(shouldShowAiTroubleshootForStatus('SUCCESS', { slaBreached: true })).toBe(true)
  })
})

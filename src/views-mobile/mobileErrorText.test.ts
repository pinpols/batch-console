import { describe, expect, it } from 'vitest'
import { decodeErrorEntities, splitReadableErrorText } from './mobileErrorText'

describe('mobileErrorText', () => {
  it('安全解码常见 HTML 实体，避免错误详情中裸露 &quot;', () => {
    expect(decodeErrorEntities('WHERE base.&quot;id&quot; &lt; 10 &amp; a=&#39;x&#39;')).toBe(
      'WHERE base."id" < 10 & a=\'x\'',
    )
  })

  it('将「业务结论:技术详情」拆分为主体与次要细节', () => {
    const res = splitReadableErrorText(
      '导出生成失败:PreparedStatementCallback; bad SQL grammar [SELECT 1 FROM base WHERE base.&quot;id&quot; IS NULL]',
    )
    expect(res.summary).toBe('导出生成失败')
    expect(res.detail).toBe(
      'PreparedStatementCallback; bad SQL grammar [SELECT 1 FROM base WHERE base."id" IS NULL]',
    )
  })

  it('无明确业务前缀时仅保留技术细节，不强行拆断 SQL', () => {
    const res = splitReadableErrorText('PreparedStatementCallback; bad SQL grammar [SELECT 1]')
    expect(res.summary).toBe('')
    expect(res.detail).toBe('PreparedStatementCallback; bad SQL grammar [SELECT 1]')
  })
})

import { describe, expect, it } from 'vitest'
import {
  buildResourceCodePattern,
  DEPENDS_ON_JOB_CODE_MAX_LENGTH,
  isValidResourceCode,
  RESOURCE_CODE_MAX_LENGTH,
} from './resourceCode'

describe('resourceCode', () => {
  it('accepts valid letter-leading resource codes up to 128 chars', () => {
    expect(isValidResourceCode('A')).toBe(true)
    expect(isValidResourceCode('AB')).toBe(true)
    expect(isValidResourceCode('abc_1')).toBe(true)
    expect(isValidResourceCode('JOB_001-daily')).toBe(true)
    expect(isValidResourceCode('A'.repeat(RESOURCE_CODE_MAX_LENGTH))).toBe(true)
  })

  it('rejects codes exceeding max length or starting with non-letters', () => {
    expect(isValidResourceCode('')).toBe(false)
    expect(isValidResourceCode('123_job')).toBe(false)
    expect(isValidResourceCode('_job')).toBe(false)
    expect(isValidResourceCode('job name')).toBe(false)
    expect(isValidResourceCode('job.csv')).toBe(false)
    expect(isValidResourceCode('A'.repeat(RESOURCE_CODE_MAX_LENGTH + 1))).toBe(false)
  })

  it('supports 64-char limit for dependsOnJobCode', () => {
    const pattern = buildResourceCodePattern(DEPENDS_ON_JOB_CODE_MAX_LENGTH)
    expect(pattern.test('A'.repeat(64))).toBe(true)
    expect(pattern.test('A'.repeat(65))).toBe(false)
    expect(isValidResourceCode('A'.repeat(64), DEPENDS_ON_JOB_CODE_MAX_LENGTH)).toBe(true)
    expect(isValidResourceCode('A'.repeat(65), DEPENDS_ON_JOB_CODE_MAX_LENGTH)).toBe(false)
  })
})

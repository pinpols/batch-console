import { describe, expect, it } from 'vitest'
import {
  extractHumanReadableFields,
  isJacksonNoiseObject,
  parseStructuredObject,
} from './humanReadablePayload'

const JACKSON_NOISE = {
  array: false,
  bigDecimal: false,
  boolean: false,
  containerNode: true,
  empty: false,
  nodeType: 'OBJECT',
  object: true,
}

describe('humanReadablePayload', () => {
  it('identifies Jackson JsonNode noise objects accurately', () => {
    expect(isJacksonNoiseObject(null)).toBe(false)
    expect(isJacksonNoiseObject([])).toBe(false)
    expect(isJacksonNoiseObject({ a: 1, b: 2 })).toBe(false)
    expect(isJacksonNoiseObject({ array: true, object: false, a: 1, b: 2, c: 3 })).toBe(false)
    expect(isJacksonNoiseObject(JACKSON_NOISE)).toBe(true)
  })

  it('parses structured JSON strings and rejects primitives, arrays, and Jackson noise', () => {
    expect(parseStructuredObject(null)).toBeNull()
    expect(parseStructuredObject('')).toBeNull()
    expect(parseStructuredObject('not-json')).toBeNull()
    expect(parseStructuredObject('[1,2]')).toBeNull()
    expect(parseStructuredObject(JACKSON_NOISE)).toBeNull()
    expect(parseStructuredObject('{"jobCode":"J1","count":3}')).toEqual({
      jobCode: 'J1',
      count: 3,
    })
  })

  it('formats numbers, booleans, dates, enums, SQL, arrays, nested objects, and compact copy-only fields', () => {
    const fields = extractHumanReadableFields(
      {
        priorityOrder: 1,
        dryRun: true,
        enabledFlag: false,
        durationMs: 1500,
        timeoutSeconds: 60,
        jobDefinitionId: 42,
        jobDefinitionVersion: 3,
        percent: 0.756,
        progress: 88.44,
        failedRows: 2,
        successRows: 10,
        processedRows: 12,
        nanValue: Number.NaN,
        sql: '  SELECT 1 FROM dual  ',
        blankStr: '   ',
        startedAt: '2026-12-27T10:00:00Z',
        triggerType: 'SCHEDULED',
        status: 'SUCCESS',
        errorCode: 'ERR_500',
        tags: ['alpha', 'beta'],
        emptyArr: [],
        complexArr: [{ id: 1 }, { id: 2 }],
        metaObj: { env: 'prod', empty: '' },
        emptyObj: { a: null },
        jacksonField: JACKSON_NOISE,
        effectiveParams: { foo: 'bar', baz: 1 },
        dependencyResultSnapshot: [],
        replayExecutionGuard: JACKSON_NOISE,
        executionPolicy: {
          retryMaxCount: 3,
          dryRun: false,
        },
        runtimeParams: JACKSON_NOISE,
      },
      {
        yesLabel: '是',
        noLabel: '否',
        countLabel: (n) => `共 ${n} 项`,
        resolveEnum: (group, raw) => `${group}:${raw}`,
      },
    )

    const byKey = Object.fromEntries(fields.map((f) => [f.key, f]))

    expect(byKey.priorityOrder).toBeUndefined()
    expect(byKey.nanValue).toBeUndefined()
    expect(byKey.blankStr).toBeUndefined()
    expect(byKey.emptyArr).toBeUndefined()
    expect(byKey.emptyObj).toBeUndefined()
    expect(byKey.jacksonField).toBeUndefined()
    expect(byKey.dependencyResultSnapshot).toBeUndefined()
    expect(byKey.replayExecutionGuard).toBeUndefined()

    expect(byKey.dryRun.value).toBe('是')
    expect(byKey.enabledFlag.value).toBe('否')
    expect(byKey.durationMs.mono).toBe(true)
    expect(byKey.timeoutSeconds.mono).toBe(true)
    expect(byKey.jobDefinitionId.value).toBe('#42')
    expect(byKey.jobDefinitionVersion.value).toBe('v3')
    expect(byKey.percent.value).toBe('75.6%')
    expect(byKey.progress.value).toBe('88.4%')
    expect(byKey.failedRows.tone).toBe('danger')
    expect(byKey.successRows.tone).toBe('success')
    expect(byKey.processedRows.tone).toBeUndefined()
    expect(byKey.sql).toMatchObject({ value: 'SELECT 1 FROM dual', mono: true, multiline: true })
    expect(byKey.startedAt.mono).toBe(true)
    expect(byKey.triggerType.value).toBe('triggerType:SCHEDULED')
    expect(byKey.status.value).toBe('instanceStatus:SUCCESS')
    expect(byKey.errorCode).toMatchObject({ value: 'ERR_500', mono: true, tone: 'danger' })
    expect(byKey.tags.value).toBe('alpha、beta')
    expect(byKey.complexArr.value).toBe('2')
    expect(byKey.metaObj.value).toBe('env: prod')
    expect(byKey.effectiveParams).toMatchObject({
      value: '共 2 项',
      copyValue: JSON.stringify({ foo: 'bar', baz: 1 }, null, 2),
    })
    // executionPolicy 展开新增 retryMaxCount，重复键 dryRun 保持首次值
    expect(byKey.retryMaxCount.value).toBe('3')
  })

  it('returns empty list for invalid payloads', () => {
    expect(extractHumanReadableFields(null, { yesLabel: 'Y', noLabel: 'N' })).toEqual([])
  })
})

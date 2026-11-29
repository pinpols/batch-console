import { describe, expect, it } from 'vitest'
import { usageMetricLabel, usageMetricMatches } from './usageMetricCatalog'

describe('usageMetricLabel', () => {
  it('separates stable metric codes from localized labels', () => {
    const label = usageMetricLabel('operation.jobdefinition.create', (key) => `<${key}>`)

    expect(label).toBe(
      '<usageSummary.metricDomains.jobDefinition> / <usageSummary.metricActions.create>',
    )
    expect(usageMetricLabel('operation.workflowrun.skipnode', (key) => key)).toContain(
      'usageSummary.metricActions.skipNode',
    )
  })

  it('keeps unknown backend codes visible', () => {
    expect(usageMetricLabel('operation.future.action', (key) => key)).toBe(
      'operation.future.action',
    )
  })

  it('matches the localized name or the stable code without mixing them into the label', () => {
    const t = (key: string) =>
      key === 'usageSummary.metricDomains.auth'
        ? '认证'
        : key === 'usageSummary.metricActions.login'
          ? '登录'
          : key
    expect(usageMetricLabel('operation.auth.login', t)).toBe('认证 / 登录')
    expect(usageMetricMatches('operation.auth.login', '登录', t)).toBe(true)
    expect(usageMetricMatches('operation.auth.login', 'auth.login', t)).toBe(true)
    expect(usageMetricMatches('operation.auth.login', '审批', t)).toBe(false)
  })
})

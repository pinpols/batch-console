import { describe, expect, it } from 'vitest'
import {
  buildApplyBreakdownRows,
  collectFailingSheets,
  computeAffectedSheets,
  computeDownstreamAtRisk,
  normalizeSheetName,
} from './tenantPackageSheetImpact'

describe('tenantPackageSheetImpact', () => {
  it('normalizes PascalCase, snake_case, and spaced sheet names to kebab-case', () => {
    expect(normalizeSheetName('BusinessCalendar')).toBe('business-calendar')
    expect(normalizeSheetName('job_definition')).toBe('job-definition')
    expect(normalizeSheetName('Workflow Node')).toBe('workflow-node')
  })

  it('propagates upstream sheet failures to downstream sheets without duplicating failing sheets', () => {
    const failing = collectFailingSheets(
      [{ sheetName: 'ResourceQueue', total: 2, valid: 1, invalid: 1 }],
      [],
    )
    const affected = computeAffectedSheets(failing)
    const downstream = computeDownstreamAtRisk(failing, affected)

    expect(failing.has('resource-queue')).toBe(true)
    expect(affected.has('job-definition')).toBe(true)
    expect(affected.has('pipeline-definition')).toBe(true)
    expect(affected.has('workflow-edge')).toBe(true)
    expect(downstream).not.toContain('resource-queue')
    expect(downstream).toContain('job-definition')
  })

  it('builds non-zero apply breakdown rows', () => {
    expect(buildApplyBreakdownRows(null)).toEqual([])
    expect(
      buildApplyBreakdownRows({
        resourceQueueInserted: 2,
        resourceQueueUpdated: 0,
        jobInserted: 0,
        jobUpdated: 3,
      } as never),
    ).toEqual([
      { entity: 'resource-queue', inserted: 2, updated: 0 },
      { entity: 'job-definition', inserted: 0, updated: 3 },
    ])
  })
})

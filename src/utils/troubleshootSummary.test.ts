import { describe, expect, it } from 'vitest'
import {
  formatJobInstanceTroubleshootSummary,
  formatWorkflowRunTroubleshootSummary,
} from './troubleshootSummary'

describe('troubleshootSummary', () => {
  it('formats workflow run summary with failed nodes and omits empty fields', () => {
    const out = formatWorkflowRunTroubleshootSummary({
      tenantId: 'ta',
      runId: 26632,
      workflowCode: 'WF_SETTLE',
      status: 'FAILED',
      bizDate: '2026-12-24',
      traceId: 'trace-abc',
      failedNodes: [{ nodeCode: 'EXPORT_JOB', status: 'FAILED', errorCode: 'EXPORT_FAILED' }],
      url: 'http://localhost:5173/monitor/workflow-runs/26632',
    })
    expect(out).toContain('[Workflow Run Troubleshoot Summary]')
    expect(out).toContain('- Tenant: ta')
    expect(out).toContain('- Run ID: 26632')
    expect(out).toContain('- Failed Nodes: EXPORT_JOB / FAILED / EXPORT_FAILED')
    expect(out).not.toContain('Run No:')
  })

  it('formats job instance summary and truncates overly long error messages', () => {
    const longMsg = `line1\n${'x'.repeat(240)}`
    const out = formatJobInstanceTroubleshootSummary({
      tenantId: 'tb',
      instanceId: 1001,
      instanceNo: 'inst-1001',
      jobCode: 'IMPORT_TXN',
      status: 'FAILED',
      errorCode: 'IMPORT_LOAD_FAILED',
      errorMessage: longMsg,
    })
    expect(out).toContain('- Instance No: inst-1001')
    expect(out).toContain('- Error Code: IMPORT_LOAD_FAILED')
    const errLine = out.split('\n').find((line) => line.startsWith('- Error:')) ?? ''
    expect(errLine.length).toBeLessThanOrEqual(175)
  })
})

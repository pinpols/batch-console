import { describe, expect, it } from 'vitest'
import { resolveAiDiagnosisTargetRoute } from './aiDiagnosisRoute'

describe('resolveAiDiagnosisTargetRoute', () => {
  it('maps desktop and mobile routes for all supported diagnosis target kinds', () => {
    expect(resolveAiDiagnosisTargetRoute('WORKFLOW_RUN', '12', false)).toBe('/monitor/workflow-runs/12')
    expect(resolveAiDiagnosisTargetRoute('WORKFLOW_RUN', '12', true)).toBe('/m/workflow/run/12')
    expect(resolveAiDiagnosisTargetRoute('WORKFLOW_RUN', 'bad', true)).toBe('/m/workflow-runs')
    expect(resolveAiDiagnosisTargetRoute('JOB_INSTANCE', '9', false)).toBe('/monitor/job-instances/9')
    expect(resolveAiDiagnosisTargetRoute('JOB_INSTANCE', '9', true)).toBe('/m/jobs/9')
    expect(resolveAiDiagnosisTargetRoute('JOB_INSTANCE', '', true)).toBe('/m/jobs')
    expect(resolveAiDiagnosisTargetRoute('DEAD_LETTER', '5', false)).toBe(
      '/observability/queries?tab=deadLetters&deadLetterId=5',
    )
    expect(resolveAiDiagnosisTargetRoute('DEAD_LETTER', '', false)).toBe(
      '/observability/queries?tab=deadLetters',
    )
    expect(resolveAiDiagnosisTargetRoute('DEAD_LETTER', '5', true)).toBe('/m/outbox')
    expect(resolveAiDiagnosisTargetRoute('TRACE', 'tr-1', false)).toBe(
      '/observability/trace?traceId=tr-1',
    )
    expect(resolveAiDiagnosisTargetRoute('TRACE', '', true)).toBe('/m/logs')
    expect(resolveAiDiagnosisTargetRoute('WORKFLOW_DAG', '7', false)).toBe('/workflow/viewer/7')
    expect(resolveAiDiagnosisTargetRoute('WORKFLOW_DAG', '', true)).toBe('/m/workflow-runs')
    expect(resolveAiDiagnosisTargetRoute('DEPENDENCY_WAIT', null, true)).toBe('/m/workflow-runs')
    expect(resolveAiDiagnosisTargetRoute('OUTBOX', null, false)).toBe('/observability/outbox')
    expect(resolveAiDiagnosisTargetRoute('FILES', null, true)).toBe('/m/files')
    expect(resolveAiDiagnosisTargetRoute('UNKNOWN', '1', false)).toBeUndefined()
  })
})

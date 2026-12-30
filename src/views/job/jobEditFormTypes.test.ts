import { describe, expect, it } from 'vitest'
import { createEmptyJobDefinitionCreateForm, createEmptyJobEditForm } from './jobEditFormTypes'
import { buildJobEditUpdateRequest, isVersionConflictError } from './jobEditFormRules'

describe('jobEditFormTypes', () => {
  it('keeps monitoring policy out of the regular job creation form', () => {
    const form = createEmptyJobDefinitionCreateForm()

    expect(form).toMatchObject({ jobType: 'GENERAL', scheduleType: 'MANUAL' })
    expect(form).not.toHaveProperty('softRuntimeSeconds')
    expect(form).not.toHaveProperty('startGraceSeconds')
    expect(form).not.toHaveProperty('completionDeadlineSeconds')

    const editForm = createEmptyJobEditForm()
    expect(editForm).not.toHaveProperty('softRuntimeSeconds')
    expect(editForm).not.toHaveProperty('startGraceSeconds')
    expect(editForm).not.toHaveProperty('completionDeadlineSeconds')
  })

  it('passes expectedVersion when a positive integer version is captured on open', () => {
    const editForm = createEmptyJobEditForm()
    editForm.jobName = '测试作业'
    editForm.workerGroup = 'WORKER'
    editForm.queueCode = 'default'
    editForm.calendarCode = 'default_calendar'

    const withVersion = buildJobEditUpdateRequest(editForm, 'ta', true, 3)
    expect(withVersion.expectedVersion).toBe(3)
    expect(withVersion).not.toHaveProperty('enabled')

    const withoutVersion = buildJobEditUpdateRequest(editForm, 'ta', true)
    expect(withoutVersion).not.toHaveProperty('expectedVersion')
    expect(withoutVersion).not.toHaveProperty('enabled')
  })

  it('recognizes HTTP 409 and CONFLICT/STATE_CONFLICT/VERSION_CONFLICT codes', () => {
    expect(isVersionConflictError({ response: { status: 409 } })).toBe(true)
    expect(isVersionConflictError({ status: 409 })).toBe(true)
    expect(isVersionConflictError({ code: 'CONFLICT' })).toBe(true)
    expect(
      isVersionConflictError({ response: { status: 200, data: { code: 'STATE_CONFLICT' } } }),
    ).toBe(true)
    expect(isVersionConflictError({ code: 'VERSION_CONFLICT' })).toBe(true)
    expect(
      isVersionConflictError({ response: { status: 400, data: { code: 'BAD_REQUEST' } } }),
    ).toBe(false)
    expect(isVersionConflictError(null)).toBe(false)
  })
})

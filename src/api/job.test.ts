import { describe, it, expect, vi, beforeEach } from 'vitest'
import { jobApi } from './job'

vi.mock('./client', () => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
}))
vi.mock('./adapters', () => ({
  fetchAllPageItems: vi.fn(),
}))
vi.mock('./batchDays', () => ({
  launchBatchDayCatchUp: vi.fn(),
}))
vi.mock('./instance', () => ({
  instanceApi: {
    detail: vi.fn(),
    retry: vi.fn(),
    cancel: vi.fn(),
    partitions: vi.fn(),
  },
}))
vi.mock('./queries/instances', () => ({
  queryJobInstances: vi.fn(),
}))

import { get, post, put, patch } from './client'
import { fetchAllPageItems } from './adapters'
import { launchBatchDayCatchUp } from './batchDays'

const mg = vi.mocked(get)
const mp = vi.mocked(post)
const mput = vi.mocked(put)
const mpatch = vi.mocked(patch)
const mall = vi.mocked(fetchAllPageItems)
const mbd = vi.mocked(launchBatchDayCatchUp)

describe('jobApi', () => {
  beforeEach(() => {
    mg.mockReset()
    mp.mockReset()
    mput.mockReset()
    mpatch.mockReset()
    mall.mockReset()
    mbd.mockReset()
  })

  it('createDefinition POST returns id', async () => {
    mp.mockResolvedValue(42)
    const id = await jobApi.createDefinition({
      tenantId: 'ta',
      jobCode: 'JOB_A',
      jobType: 'GENERAL',
      scheduleType: 'MANUAL',
    })
    expect(id).toBe(42)
    expect(mp).toHaveBeenCalledWith('/api/console/job-definitions', {
      tenantId: 'ta',
      jobCode: 'JOB_A',
      jobType: 'GENERAL',
      scheduleType: 'MANUAL',
    })
  })

  it('updateDefinition PUT with id in path', async () => {
    mput.mockResolvedValue(undefined)
    await jobApi.updateDefinition(7, { tenantId: 'ta', jobName: 'new' })
    expect(mput).toHaveBeenCalledWith('/api/console/job-definitions/7', {
      tenantId: 'ta',
      jobName: 'new',
    })
  })

  it('persists relative runtime and scheduled local deadline policy through the update contract', async () => {
    mput.mockResolvedValue(undefined)
    const policy = {
      tenantId: 'ta',
      softRuntimeSeconds: 1800,
      softRuntimeSeverity: 'ERROR' as const,
      startGraceSeconds: 600,
      startGraceSeverity: 'WARN' as const,
      completionDeadlineEnabled: true,
      completionDeadlineLocalTime: '04:00',
      completionDeadlineDayOffset: 1,
      completionDeadlineSeverity: 'CRITICAL' as const,
    }

    await jobApi.updateDefinition(7, policy)

    expect(mput).toHaveBeenCalledWith('/api/console/job-definitions/7', policy)
  })

  it('filters paged job definitions by schedule type', async () => {
    mg.mockResolvedValue({ total: 0, pageNo: 1, pageSize: 15, items: [] })

    await jobApi.listDefinitionsPaged({
      tenantId: 'ta',
      pageNo: 1,
      pageSize: 15,
      scheduleType: 'CRON',
      monitoringCategory: 'SCHEDULED',
      enabled: true,
    })

    expect(mg).toHaveBeenCalledWith('/api/console/queries/job-definitions', {
      tenantId: 'ta',
      pageNo: 1,
      pageSize: 15,
      scheduleType: 'CRON',
      monitoringCategory: 'SCHEDULED',
      enabled: true,
    })
  })

  it('getDefinition GET with tenantId', async () => {
    mg.mockResolvedValue({})
    await jobApi.getDefinition(7, 'ta')
    expect(mg).toHaveBeenCalledWith('/api/console/job-definitions/7', { tenantId: 'ta' })
  })

  it('launches the managed Workflow with default bizDate (today YYYY-MM-DD) + MANUAL', async () => {
    mp.mockResolvedValue('ok')
    await jobApi.trigger(42, 'ta')
    expect(mp).toHaveBeenCalledWith('/api/console/workflow-definitions/42/trigger', {
      tenantId: 'ta',
      bizDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      triggerType: 'MANUAL',
      payload: '{}',
    })
  })

  it('uses the business date after Shanghai midnight, not the UTC date', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-26T16:30:00Z'))
    try {
      mp.mockResolvedValue('ok')
      await jobApi.trigger(42, 'ta')
      expect(mp).toHaveBeenCalledWith(
        '/api/console/workflow-definitions/42/trigger',
        expect.objectContaining({ bizDate: '2026-09-27' }),
      )
    } finally {
      vi.useRealTimers()
    }
  })

  it('trigger with payload object → JSON stringified', async () => {
    mp.mockResolvedValue('ok')
    await jobApi.trigger(42, 'ta', { foo: 'bar' })
    const call = mp.mock.calls[0][1] as { payload: string }
    expect(call.payload).toBe('{"foo":"bar"}')
  })

  it('rejects a Job without a managed Workflow instead of using a Job root target', async () => {
    await expect(jobApi.trigger(0, 'ta')).rejects.toThrow('Job has no managed Workflow')
    expect(mp).not.toHaveBeenCalled()
  })

  it('rerun POST with body passthrough', async () => {
    mp.mockResolvedValue('ok')
    const body = {
      tenantId: 'ta',
      jobCode: 'JOB_A',
      bizDate: '2026-05-21',
      instanceNo: 'inst-1',
      reason: 'retry',
    }
    await jobApi.rerun(body)
    expect(mp).toHaveBeenCalledWith('/api/console/jobs/rerun', body)
  })

  it('replays a failed Workflow JOB node with exact source identities', async () => {
    mp.mockResolvedValue('accepted')
    const body = {
      tenantId: 'ta',
      jobCode: 'JOB_A',
      bizDate: '2026-05-21',
      compensationType: 'WORKFLOW_NODE' as const,
      targetId: 82,
      sourceWorkflowRunId: 71,
      sourceWorkflowNodeRunId: 82,
      reason: 'replay failed node',
      operationKey: 'a7c9b5fd-7b64-4c03-9e85-df045fcedd83',
      previewToken: 'one-use-preview-token',
      resultPolicy: 'CREATE_NEW_VERSION',
      configVersionPolicy: 'USE_ORIGINAL_CONFIG',
    }

    await jobApi.replayFailedWorkflowJobNode(body)

    expect(mp).toHaveBeenCalledWith('/api/console/jobs/compensations', body)
  })

  it('previews a failed Workflow JOB node before approval submission', async () => {
    const body = {
      tenantId: 'ta',
      workflowRunId: 71,
      workflowNodeRunId: 82,
      reason: 'replay failed node',
    }
    mp.mockResolvedValue({ operationKey: 'operation-key' })

    await jobApi.previewFailedWorkflowJobNode(body)

    expect(mp).toHaveBeenCalledWith('/api/console/jobs/workflow-node/replay-preview', body)
  })

  it('toggleEnabled resolves jobCode → id then PATCH', async () => {
    mall.mockResolvedValue([{ id: 99, jobCode: 'JOB_A' } as never])
    mpatch.mockResolvedValue(undefined)
    await jobApi.toggleEnabled('JOB_A', 'ta', true)
    expect(mall).toHaveBeenCalledWith('/api/console/queries/job-definitions', {
      tenantId: 'ta',
      jobCode: 'JOB_A',
    })
    expect(mpatch).toHaveBeenCalledWith('/api/console/job-definitions/99', {
      tenantId: 'ta',
      enabled: true,
    })
  })

  it('toggleEnabled throws when jobCode not found', async () => {
    mall.mockResolvedValue([{ id: 1, jobCode: 'OTHER' } as never])
    await expect(jobApi.toggleEnabled('JOB_X', 'ta', false)).rejects.toThrow(/JOB_X/)
  })

  it('batchToggle PATCH /batch', async () => {
    mpatch.mockResolvedValue({})
    await jobApi.batchToggle({ tenantId: 'ta', ids: [1, 2, 3], enabled: false })
    expect(mpatch).toHaveBeenCalledWith('/api/console/job-definitions/batch', {
      tenantId: 'ta',
      ids: [1, 2, 3],
      enabled: false,
    })
  })

  it('clone POST with newJobCode in body (BE @NotBlank)', async () => {
    mp.mockResolvedValue(101)
    await jobApi.clone(5, 'ta', 'JOB_CLONE')
    expect(mp).toHaveBeenCalledWith('/api/console/job-definitions/5/clone', {
      tenantId: 'ta',
      newJobCode: 'JOB_CLONE',
    })
  })

  it('copy POST with params (NOT body), per BE contract', async () => {
    mp.mockResolvedValue(101)
    await jobApi.copy(5, 'ta', 'JOB_COPY')
    expect(mp).toHaveBeenCalledWith('/api/console/job-definitions/5/copy', undefined, {
      params: { tenantId: 'ta', newJobCode: 'JOB_COPY' },
    })
  })

  it('exportBundle GET with tenantId + jobCode', async () => {
    mg.mockResolvedValue({})
    await jobApi.exportBundle('ta', 'JOB_A')
    expect(mg).toHaveBeenCalledWith('/api/console/jobs/bundle/export', {
      tenantId: 'ta',
      jobCode: 'JOB_A',
    })
  })

  it('importBundle POST', async () => {
    mp.mockResolvedValue({})
    const body = {
      tenantId: 'ta',
      targetTenantIds: ['ta'],
      mode: 'UPSERT' as const,
      dryRun: false,
      bundle: { jobDefinitions: [] },
    }
    await jobApi.importBundle(body)
    expect(mp).toHaveBeenCalledWith('/api/console/jobs/bundle/import', body)
  })

  describe('listDefinitionsPaged', () => {
    it('passes pageNo + pageSize + optional jobCode/jobName/workerGroup/queueCode/enabled', async () => {
      mg.mockResolvedValue({ items: [{ id: 1 } as never], total: 5001, pageNo: 200, pageSize: 15 })
      const out = await jobApi.listDefinitionsPaged({
        tenantId: 'ta',
        pageNo: 200,
        pageSize: 15,
        jobCode: 'JOB_A',
        jobName: '日终结算',
        workerGroup: 'wg-core',
        queueCode: 'q-high',
        enabled: true,
      })
      expect(mg).toHaveBeenCalledWith('/api/console/queries/job-definitions', {
        tenantId: 'ta',
        pageNo: 200,
        pageSize: 15,
        jobCode: 'JOB_A',
        jobName: '日终结算',
        workerGroup: 'wg-core',
        queueCode: 'q-high',
        enabled: true,
      })
      expect(out).toEqual({
        records: [{ id: 1 }],
        total: 5001,
        page: 200,
        pageSize: 15,
      })
    })

    it('omits null enabled / undefined jobCode', async () => {
      mg.mockResolvedValue({ items: [], total: 0, pageNo: 2, pageSize: 30 })
      await jobApi.listDefinitionsPaged({ tenantId: 'ta', pageNo: 2, pageSize: 30 })
      expect(mg).toHaveBeenCalledWith('/api/console/queries/job-definitions', {
        tenantId: 'ta',
        pageNo: 2,
        pageSize: 30,
      })
    })

    it('null items → empty records, null total → 0', async () => {
      mg.mockResolvedValue({} as never)
      const out = await jobApi.listDefinitionsPaged({ tenantId: 'ta', pageNo: 1, pageSize: 10 })
      expect(out.records).toEqual([])
      expect(out.total).toBe(0)
      expect(out.page).toBe(1)
      expect(out.pageSize).toBe(10)
    })
  })

  it('batchDayCatchUp delegates to launchBatchDayCatchUp', async () => {
    mbd.mockResolvedValue({} as never)
    await jobApi.batchDayCatchUp('2026-05-21', { tenantId: 'ta' } as never)
    expect(mbd).toHaveBeenCalledWith('2026-05-21', { tenantId: 'ta' })
  })

  describe('job definition version endpoints', () => {
    it('listVersions GET /api/console/job-definitions/{id}/versions', async () => {
      mg.mockResolvedValue([{ version: 2, current: true }])
      await jobApi.listVersions(42, 'ta')
      expect(mg).toHaveBeenCalledWith('/api/console/job-definitions/42/versions', {
        tenantId: 'ta',
      })
    })

    it('getVersion GET /api/console/job-definitions/{id}/versions/{version}', async () => {
      mg.mockResolvedValue({ version: 1 })
      await jobApi.getVersion(42, 1, 'ta')
      expect(mg).toHaveBeenCalledWith('/api/console/job-definitions/42/versions/1', {
        tenantId: 'ta',
      })
    })

    it('diffVersions GET /api/console/job-definitions/{id}/versions/diff', async () => {
      mg.mockResolvedValue({ identical: false, differences: [] })
      await jobApi.diffVersions(42, 'ta', 1, 2)
      expect(mg).toHaveBeenCalledWith('/api/console/job-definitions/42/versions/diff', {
        tenantId: 'ta',
        fromVersion: 1,
        toVersion: 2,
      })
    })

    it('rollbackVersion POST /api/console/job-definitions/{id}/versions/{targetVersion}/rollback', async () => {
      mp.mockResolvedValue({ version: 3 })
      const body = { tenantId: 'ta', expectedVersion: 2, reason: 'revert timeout' }
      await jobApi.rollbackVersion(42, 1, body)
      expect(mp).toHaveBeenCalledWith('/api/console/job-definitions/42/versions/1/rollback', body)
    })
  })
})

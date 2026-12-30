import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'
import type { Router } from 'vue-router'
import { ElMessage } from 'element-plus'
import { resolveRerunCommandReceipt } from './rerunCommandReceipt'
import { useJobInstanceActions } from './useJobInstanceActions'
import type { ConsoleJobInstanceResponse } from '@/types/console-api'

const mocks = vi.hoisted(() => ({
  tenantId: 'tenant-a',
  retry: vi.fn(),
  getCompensationCommandStatus: vi.fn(),
  confirmDanger: vi.fn(),
  showCreateSuccess: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => ({ tenantId: mocks.tenantId }),
}))
vi.mock('@/api/instance', () => ({
  instanceApi: {
    retry: mocks.retry,
    getCompensationCommandStatus: mocks.getCompensationCommandStatus,
  },
}))
vi.mock('@/composables/useDangerConfirm', () => ({
  confirmDanger: mocks.confirmDanger,
}))
vi.mock('@/composables/useCreateSuccess', () => ({
  showCreateSuccess: mocks.showCreateSuccess,
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

describe('resolveRerunCommandReceipt & useJobInstanceActions.confirmRerun', () => {
  beforeEach(() => {
    mocks.tenantId = 'tenant-a'
    mocks.retry.mockReset()
    mocks.getCompensationCommandStatus.mockReset()
    mocks.confirmDanger.mockReset().mockResolvedValue(undefined)
    mocks.showCreateSuccess.mockReset()
    mocks.push.mockReset()
    vi.mocked(ElMessage.error).mockClear()
  })

  it('命令在第二次轮询落库时立即返回 materialized 并提供新实例直达', async () => {
    const fetchStatus = vi
      .fn()
      .mockResolvedValueOnce({
        commandNo: 'CMD-1',
        tenantId: 'tenant-a',
        commandStatus: 'PENDING',
        newJobInstanceId: null,
      })
      .mockResolvedValueOnce({
        commandNo: 'CMD-1',
        tenantId: 'tenant-a',
        commandStatus: 'SUCCEEDED',
        newJobInstanceId: 9001,
        newInstanceNo: 'inst-new-9001',
      })

    const receipt = await resolveRerunCommandReceipt({
      commandNo: 'CMD-1',
      tenantId: 'tenant-a',
      isCurrent: () => true,
      fetchStatus,
      pollIntervalMs: 0,
    })

    expect(receipt).toEqual({
      kind: 'materialized',
      commandNo: 'CMD-1',
      newJobInstanceId: 9001,
      newInstanceNo: 'inst-new-9001',
      commandStatus: 'SUCCEEDED',
    })
    expect(fetchStatus).toHaveBeenCalledTimes(2)
  })

  it('轮询期间切换租户立即中止且不产生提示', async () => {
    let active = true
    const fetchStatus = vi.fn().mockImplementation(async () => {
      active = false
      return {
        commandNo: 'CMD-2',
        tenantId: 'tenant-a',
        commandStatus: 'SUCCEEDED',
        newJobInstanceId: 9002,
      }
    })

    const receipt = await resolveRerunCommandReceipt({
      commandNo: 'CMD-2',
      tenantId: 'tenant-a',
      isCurrent: () => active,
      fetchStatus,
      pollIntervalMs: 0,
    })

    expect(receipt).toBeNull()
  })

  it('重跑落库后主按钮直达新实例详情，失败命令如实报错', async () => {
    const row = ref<ConsoleJobInstanceResponse | null>({
      id: 100,
      instanceNo: 'inst-old-100',
      jobCode: 'JOB_A',
      bizDate: '2026-12-28',
      instanceStatus: 'FAILED',
      tenantId: 'tenant-a',
    } as ConsoleJobInstanceResponse)

    const actions = useJobInstanceActions({
      t: (key, params) => `${key}${params ? JSON.stringify(params) : ''}`,
      router: { push: mocks.push } as unknown as Router,
      tenantId: () => mocks.tenantId,
      operatorKey: () => 'admin',
      instanceId: computed(() => 100),
      row,
      isTerminal: computed(() => true),
      canRetryFailedPartitions: computed(() => false),
      canWriteSystem: computed(() => true),
      lifecycleAction: computed(() => null),
      ensureWriteAvailable: () => true,
      reloadAll: vi.fn().mockResolvedValue(undefined),
      reloadSteps: vi.fn().mockResolvedValue(undefined),
    })

    mocks.retry.mockResolvedValueOnce('CMD-OK')
    mocks.getCompensationCommandStatus.mockResolvedValueOnce({
      commandNo: 'CMD-OK',
      tenantId: 'tenant-a',
      commandStatus: 'SUCCEEDED',
      newJobInstanceId: 9527,
      newInstanceNo: 'inst-new-9527',
    })

    await actions.confirmRerun()
    expect(mocks.getCompensationCommandStatus).toHaveBeenCalledWith('CMD-OK', 'tenant-a', true)
    expect(mocks.showCreateSuccess).toHaveBeenCalledTimes(1)
    const callArg = mocks.showCreateSuccess.mock.calls[0][0]
    expect(callArg.title).toBe('monitor.rerunMaterializedTitle')
    callArg.primary.onClick()
    expect(mocks.push).toHaveBeenCalledWith('/monitor/job-instances/9527')

    mocks.retry.mockResolvedValueOnce('CMD-FAIL')
    mocks.getCompensationCommandStatus.mockResolvedValueOnce({
      commandNo: 'CMD-FAIL',
      tenantId: 'tenant-a',
      commandStatus: 'FAILED',
      errorMessage: 'upstream missing',
    })

    await actions.confirmRerun()
    expect(ElMessage.error).toHaveBeenCalledWith(
      'monitor.rerunCommandFailed{"commandNo":"CMD-FAIL","reason":"upstream missing"}',
    )
  })

  it('命令终态失败时即使响应带有旧实例 ID 也必须判为 failed，不误报已创建新实例', async () => {
    const receipt = await resolveRerunCommandReceipt({
      commandNo: 'CMD-FAIL-WITH-OLD-ID',
      tenantId: 'tenant-a',
      isCurrent: () => true,
      fetchStatus: vi.fn().mockResolvedValueOnce({
        commandNo: 'CMD-FAIL-WITH-OLD-ID',
        tenantId: 'tenant-a',
        commandStatus: 'FAILED',
        newJobInstanceId: 100,
        errorMessage: 'source conflict',
      }),
      pollIntervalMs: 0,
    })

    expect(receipt).toEqual({
      kind: 'failed',
      commandNo: 'CMD-FAIL-WITH-OLD-ID',
      commandStatus: 'FAILED',
      errorCode: null,
      errorMessage: 'source conflict',
    })
  })

  it('跨日重跑命令仍在异步受理中时展示诚实受理回执与 commandNo，跳转列表按 exactJobCode + 精确 bizDate + range=all 定位', async () => {
    const row = ref<ConsoleJobInstanceResponse | null>({
      id: 101,
      instanceNo: 'inst-crossday-101',
      jobCode: 'JOB_CROSS_DAY',
      bizDate: '2026-05-10',
      instanceStatus: 'FAILED',
      tenantId: 'tenant-a',
    } as ConsoleJobInstanceResponse)

    const actions = useJobInstanceActions({
      t: (key, params) => `${key}${params ? JSON.stringify(params) : ''}`,
      router: { push: mocks.push } as unknown as Router,
      tenantId: () => mocks.tenantId,
      operatorKey: () => 'admin',
      instanceId: computed(() => 101),
      row,
      isTerminal: computed(() => true),
      canRetryFailedPartitions: computed(() => false),
      canWriteSystem: computed(() => true),
      lifecycleAction: computed(() => null),
      ensureWriteAvailable: () => true,
      reloadAll: vi.fn().mockResolvedValue(undefined),
      reloadSteps: vi.fn().mockResolvedValue(undefined),
    })

    mocks.retry.mockResolvedValueOnce('CMD-CROSS-510')
    mocks.getCompensationCommandStatus.mockResolvedValue({
      commandNo: 'CMD-CROSS-510',
      tenantId: 'tenant-a',
      commandStatus: 'PENDING',
      newJobInstanceId: null,
    })

    await actions.confirmRerun()
    expect(mocks.showCreateSuccess).toHaveBeenCalledTimes(1)
    const arg = mocks.showCreateSuccess.mock.calls[0][0]
    expect(arg.title).toBe('monitor.rerunSuccessTitle')
    expect(arg.message).toContain('CMD-CROSS-510')
    arg.primary.onClick()
    expect(mocks.push).toHaveBeenCalledWith({
      path: '/monitor/job-instances',
      query: { exactJobCode: 'JOB_CROSS_DAY', bizDate: '2026-05-10', range: 'all' },
    })
  })
})

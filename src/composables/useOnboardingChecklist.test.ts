// @vitest-environment jsdom
import { effectScope, reactive } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useOnboardingChecklist } from './useOnboardingChecklist'

const state = vi.hoisted(() => ({
  tenant: { tenantId: '' } as { tenantId: string },
  evidence: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/ops/summary', fullPath: '/ops/summary', query: {} }),
}))
vi.mock('@/api/onboarding', () => ({ getOnboardingEvidence: state.evidence }))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({ userInfo: { userId: 'u1', permissions: ['ROLE_TENANT_USER'] } }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => state.tenant }))
vi.mock('@/utils/logger', () => ({ logClick: vi.fn(), logError: vi.fn() }))
vi.mock('@/composables/useTenantReload', () => ({ useTenantReload: vi.fn() }))

describe('useOnboardingChecklist', () => {
  it('选定租户后在证据加载完成前，“选择租户”一步已完成且不提前展示待完成入口', async () => {
    state.tenant = reactive({ tenantId: '' })
    state.evidence.mockReturnValue(new Promise(() => {}))
    const scope = effectScope()
    const checklist = scope.run(() => useOnboardingChecklist())!
    const tenantStep = () => checklist.checklist.value.steps.find((s) => s.id === 'tenant-context')
    expect(tenantStep()?.status).not.toBe('completed')
    expect(checklist.hasPendingWork.value).toBe(false)

    state.tenant.tenantId = 'ta'
    void checklist.load()
    expect(tenantStep()?.status).toBe('completed')
    expect(checklist.loaded.value).toBe(false)
    expect(checklist.hasPendingWork.value).toBe(false)
    scope.stop()
  })

  it('有未完成步骤时暴露剩余数与阻塞态，全部完成后自动收起待办入口标记', async () => {
    state.tenant = reactive({ tenantId: 'ta' })
    state.evidence.mockResolvedValueOnce({
      tenantId: 'ta',
      jobDefinitionCount: 0,
      runCount: 0,
      successfulRunCount: 0,
      onlineWorkerCount: 1,
      readiness: null,
      readinessSupported: false,
      failedSources: [],
    })
    const scope = effectScope()
    const checklist = scope.run(() => useOnboardingChecklist())!
    await checklist.load()
    expect(checklist.loaded.value).toBe(true)
    expect(checklist.remainingCount.value).toBe(2)
    expect(checklist.hasBlockedStep.value).toBe(true)
    expect(checklist.hasPendingWork.value).toBe(true)

    state.evidence.mockResolvedValueOnce({
      tenantId: 'ta',
      jobDefinitionCount: 3,
      runCount: 5,
      successfulRunCount: 5,
      onlineWorkerCount: 2,
      readiness: null,
      readinessSupported: false,
      failedSources: [],
    })
    await checklist.load()
    expect(checklist.remainingCount.value).toBe(0)
    expect(checklist.checklist.value.activated).toBe(true)
    expect(checklist.hasPendingWork.value).toBe(false)
    scope.stop()
  })
})

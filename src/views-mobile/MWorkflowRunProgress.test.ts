// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'
import MWorkflowRunProgress from './MWorkflowRunProgress.vue'

const state = vi.hoisted(() => ({
  route: { params: { id: '42' } },
  refresh: vi.fn(),
  progress: null as unknown as ReturnType<typeof ref>,
}))

vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => state.route,
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => ({ tenantId: 'ta' }) }))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canWriteSystem: ref(false) }),
}))
vi.mock('@/composables/useWorkflowExecutionProgress', () => ({
  useWorkflowExecutionProgress: () => ({
    progress: state.progress,
    loading: ref(false),
    error: ref(undefined),
    status: ref('live'),
    refresh: state.refresh,
  }),
}))

enableAutoUnmount(afterEach)

describe('移动 Workflow 运行页', () => {
  it('使用原生移动时间线展示节点进度，下拉刷新触发重拉，非法 ID 显示提示', async () => {
    state.route = reactive({ params: { id: '42' } })
    state.refresh.mockReset()
    state.progress = ref({
      snapshotAvailable: true,
      runStatus: 'RUNNING',
      workflowVersion: 3,
      generatedAt: '2026-12-03T10:00:00Z',
      nodes: [
        {
          nodeCode: 'START',
          nodeName: '开始',
          nodeStatus: 'SUCCESS',
          activeSteps: [],
        },
        {
          nodeCode: 'SETTLE_STEP',
          nodeName: '日终清算',
          nodeStatus: 'RUNNING',
          jobInstanceId: 901,
          finishedTasks: 2,
          createdTasks: 5,
          activeSteps: ['LOAD'],
        },
      ],
    })
    const wrapper = mount(MWorkflowRunProgress, {
      global: {
        stubs: {
          MPullRefresh: {
            props: ['onRefresh'],
            template:
              '<div><button data-test="refresh" @click="onRefresh">refresh</button><slot /></div>',
          },
          RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          JobInstanceDiagnosisPanel: true,
        },
      },
    })
    expect(wrapper.text()).toContain('#42')
    expect(wrapper.text()).toContain('日终清算')
    expect(wrapper.find('a[href="/m/jobs/901?workflowRunId=42"]').exists()).toBe(true)
    expect(wrapper.find('job-instance-diagnosis-panel-stub').exists()).toBe(true)
    await wrapper.get('[data-test="refresh"]').trigger('click')
    expect(state.refresh).toHaveBeenCalledOnce()

    state.route.params.id = 'invalid'
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).toContain('mobile.workflowViewer.invalidId')
  })
})

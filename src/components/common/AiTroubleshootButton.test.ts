// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useAiAssistantStore } from '@/stores/aiAssistant'
import AiTroubleshootButton from './AiTroubleshootButton.vue'

const mockState = vi.hoisted(() => ({
  isLoggedIn: true,
  capabilities: ['AI_ASSISTANT_USE'] as string[],
  tenantId: 'tenant-a',
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ fullPath: '/monitor/workflow-runs/1024' }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () =>
    reactive({
      get isLoggedIn() {
        return mockState.isLoggedIn
      },
      hasCapability: (cap: string) => mockState.capabilities.includes(cap),
    }),
}))
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () =>
    reactive({
      get tenantId() {
        return mockState.tenantId
      },
    }),
}))

describe('AiTroubleshootButton 可用性门禁与触发联动', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAiAssistantStore().resetAll()
    mockState.isLoggedIn = true
    mockState.capabilities = ['AI_ASSISTANT_USE']
    mockState.tenantId = 'tenant-a'
  })

  it('AI 可用且有权限时显示按钮，点击写入对象引用与来源路径', async () => {
    const wrapper = mount(AiTroubleshootButton, {
      props: {
        variant: 'mobile-pill',
        objectType: 'WORKFLOW_RUN',
        objectId: 1024,
        pageType: 'workflow-run',
        label: '工作流运行 #1024',
        prompt: '排查 #1024',
      },
    })
    const btn = wrapper.find('button')
    expect(btn.exists()).toBe(true)
    await btn.trigger('click')
    expect(useAiAssistantStore().activeReference).toMatchObject({
      objectType: 'WORKFLOW_RUN',
      objectId: '1024',
      sourcePath: '/monitor/workflow-runs/1024',
    })
  })

  it('AI 关闭或预算耗尽/限额期间不渲染按钮', async () => {
    const store = useAiAssistantStore()
    store.markUnavailable('quota_exhausted')
    const wrapper = mount(AiTroubleshootButton, {
      props: {
        variant: 'mobile-pill',
        label: '工作流运行 #1024',
      },
    })
    expect(wrapper.find('button').exists()).toBe(false)

    store.resetAvailability()
    mockState.capabilities = []
    const wrapperNoCap = mount(AiTroubleshootButton, {
      props: {
        variant: 'mobile-pill',
        label: '工作流运行 #1024',
      },
    })
    expect(wrapperNoCap.find('button').exists()).toBe(false)
  })
})

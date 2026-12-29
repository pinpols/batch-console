// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import type { ConsoleJobDefinitionResponse } from '@/types/console-api'
import JobDefinitionEditDrawer from './JobDefinitionEditDrawer.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a', registerTenantChangeGuard: () => () => {} },
  route: { fullPath: '/jobs/definitions/7' },
  push: vi.fn(),
  updateDefinition: vi.fn(),
  getMetaQueues: vi.fn(),
  success: vi.fn(),
  canMutateConfig: { value: true },
  canManageSystem: { value: true },
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({
    canMutateConfig: computed(() => mocks.canMutateConfig.value),
    canManageSystem: computed(() => mocks.canManageSystem.value),
  }),
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/api/job', () => ({ jobApi: { updateDefinition: mocks.updateDefinition } }))
vi.mock('@/api/meta', () => ({ getMetaQueues: mocks.getMetaQueues }))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: mocks.success },
}))

enableAutoUnmount(afterEach)

const elFormStub = defineComponent({
  name: 'ElForm',
  setup(_, { slots, expose }) {
    expose({
      validate: vi.fn().mockResolvedValue(true),
      clearValidate: vi.fn(),
      scrollToField: vi.fn(),
    })
    return () => h('form', slots.default?.())
  },
})

describe('JobDefinitionEditDrawer', () => {
  beforeEach(() => {
    mocks.tenant = reactive({
      tenantId: 'tenant-a',
      registerTenantChangeGuard: () => () => {},
    })
    mocks.route = reactive({ fullPath: '/jobs/definitions/7' })
    mocks.canMutateConfig.value = true
    mocks.canManageSystem.value = true
    mocks.updateDefinition.mockReset().mockResolvedValue(undefined)
    mocks.getMetaQueues.mockReset().mockResolvedValue([{ value: 'q1', label: 'Queue 1' }])
    mocks.success.mockReset()
  })

  it('打开抽屉时回填作业字段，提交成功后调用更新接口、关闭抽屉并通知父组件刷新', async () => {
    const wrapper = mount(JobDefinitionEditDrawer, {
      props: {
        visible: true,
        job: {
          id: 7,
          tenantId: 'tenant-a',
          jobCode: 'JOB_A',
          jobName: '作业 A',
          jobType: 'GENERAL',
          executionMode: 'FULL',
          workerGroup: 'wg-a',
          queueCode: 'q1',
          enabled: true,
        } as ConsoleJobDefinitionResponse,
      },
      global: {
        stubs: {
          JobDefinitionDrawer: {
            name: 'JobDefinitionDrawer',
            props: ['visible', 'title', 'saving'],
            emits: ['save', 'close', 'cancel'],
            template:
              '<div><slot /><button class="save-btn" @click="$emit(\'save\')">save</button></div>',
          },
          JobConfigBasicForm: {
            name: 'JobConfigBasicForm',
            props: ['model', 'queueOptions', 'workerGroupOptions'],
            template: '<div class="basic-form" />',
          },
          ElForm: elFormStub,
          ElAlert: { template: '<div><slot /></div>' },
          ElButton: { template: '<button><slot /></button>' },
        },
      },
    })

    await flushPromises()
    expect(mocks.getMetaQueues).toHaveBeenCalledWith('tenant-a')

    const form = wrapper.getComponent({ name: 'JobConfigBasicForm' })
    expect(form.props('model')).toEqual(
      expect.objectContaining({
        jobCode: 'JOB_A',
        jobName: '作业 A',
        queueCode: 'q1',
        workerGroup: 'wg-a',
      }),
    )

    await wrapper.get('.save-btn').trigger('click')
    await flushPromises()

    expect(mocks.updateDefinition).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        tenantId: 'tenant-a',
        jobName: '作业 A',
        queueCode: 'q1',
        workerGroup: 'wg-a',
        executionMode: 'FULL',
      }),
    )
    expect(mocks.updateDefinition.mock.calls[0]?.[1]).not.toHaveProperty('enabled')
    expect(wrapper.emitted('update:visible')).toContainEqual([false])
    expect(wrapper.emitted('saved')).toHaveLength(1)
    expect(mocks.success).toHaveBeenCalledOnce()
  })
})

// @vitest-environment jsdom
import { shallowMount } from '@vue/test-utils'
import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { createEmptyJobEditForm } from '../jobEditFormTypes'
import JobConfigBasicForm from './JobConfigBasicForm.vue'

const access = vi.hoisted(() => ({ admin: false }))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canWriteSystem: ref(access.admin) }),
}))

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useMetaCalendarsQuery: () => ({ data: ref([]) }),
  useMetaWindowsQuery: () => ({ data: ref([]) }),
  useMetaBizTypesQuery: () => ({ data: ref([]) }),
}))

describe('JobConfigBasicForm dependency input', () => {
  it.each([false, true])('仅平台管理员可快捷创建日历和窗口 admin=%s', (admin) => {
    access.admin = admin
    const model = createEmptyJobEditForm()
    model.scheduleType = 'CRON'
    const wrapper = shallowMount(JobConfigBasicForm, {
      props: { model, tenantId: 'tenant-a', sections: ['schedule'] },
      global: {
        stubs: {
          ElFormItem: { template: '<div><slot /></div>' },
          ElButton: { template: '<button><slot /></button>' },
        },
      },
    })
    const labels = wrapper.findAll('button').map((button) => button.text())
    expect(labels.includes('jobConfigBasic.inlineCreateCalendar')).toBe(admin)
    expect(labels.includes('jobConfigBasic.inlineCreateWindow')).toBe(admin)
    wrapper.unmount()
  })

  it('exposes the 64 character upstream reference limit', () => {
    const model = createEmptyJobEditForm()
    model.scheduleType = 'CRON'
    const wrapper = shallowMount(JobConfigBasicForm, {
      props: { model, sections: ['schedule'] },
      global: {
        stubs: {
          ElFormItem: { template: '<label><slot /></label>' },
          ElInput: { template: '<input />' },
        },
      },
    })
    expect(
      wrapper
        .get('input[placeholder="jobConfigBasic.placeholderDependsOnJobCode"]')
        .attributes('maxlength'),
    ).toBe('64')
    wrapper.unmount()
  })

  it('collapsibleAdvanced 模式下默认折叠高阶分组并支持按需展开', async () => {
    const model = createEmptyJobEditForm()
    const wrapper = shallowMount(JobConfigBasicForm, {
      props: {
        model,
        sections: ['basic', 'resource', 'retry', 'params'],
        collapsibleAdvanced: true,
      },
      global: {
        stubs: {
          ElFormItem: { template: '<div><slot /></div>' },
        },
      },
    })
    const toggles = wrapper.findAll('.config-group__toggle')
    expect(toggles).toHaveLength(3)
    expect(toggles.every((btn) => btn.attributes('aria-expanded') === 'false')).toBe(true)

    await toggles[0].trigger('click')
    expect(toggles[0].attributes('aria-expanded')).toBe('true')
    expect(toggles[1].attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
  })

  it('编辑态（readonlyIdentity=true）隐藏可写 enabled 开关，新建态（readonlyIdentity=false）保留初始启停选择', () => {
    const model = createEmptyJobEditForm()
    const itemStub = {
      props: ['prop'],
      template: '<div :data-prop="prop"><slot /></div>',
    }
    const editWrapper = shallowMount(JobConfigBasicForm, {
      props: { model, sections: ['basic'], readonlyIdentity: true },
      global: { stubs: { ElFormItem: itemStub } },
    })
    expect(editWrapper.find('[data-prop="enabled"]').exists()).toBe(false)
    editWrapper.unmount()

    const createWrapper = shallowMount(JobConfigBasicForm, {
      props: { model, sections: ['basic'], readonlyIdentity: false },
      global: { stubs: { ElFormItem: itemStub } },
    })
    expect(createWrapper.find('[data-prop="enabled"]').exists()).toBe(true)
    createWrapper.unmount()
  })
})

// @vitest-environment jsdom
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import ElementPlus from 'element-plus'
import { createPinia, setActivePinia } from 'pinia'
import { useTenantStore } from '@/stores/tenant'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import GovernanceCalendarCreateDialog from '@/components/governance/GovernanceCalendarCreateDialog.vue'
import GovernanceWindowCreateDialog from '@/components/governance/GovernanceWindowCreateDialog.vue'

const api = vi.hoisted(() => ({ createCalendar: vi.fn(), createBatchWindow: vi.fn() }))
vi.mock('@/api/governance', () => ({ governanceApi: api }))
vi.mock('@/composables/queries/useConsoleMeta', async () => {
  const { ref } = await import('vue')
  return { useConsoleMetaEnumsQuery: () => ({ data: ref({}) }) }
})

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: {
    'zh-CN': {
      common: { maxLength: '最多 {max} 个字符' },
      jobConfigBasic: { miniTimezoneRequired: '请选择时区' },
    },
  },
  missingWarn: false,
})

function pending<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe.each([
  ['calendar', GovernanceCalendarCreateDialog, api.createCalendar],
  ['window', GovernanceWindowCreateDialog, api.createBatchWindow],
] as const)('%s 快捷创建时区长度', (_kind, Component, submitApi) => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useTenantStore().setTenantId('tenant-a')
    api.createCalendar.mockReset()
    api.createBatchWindow.mockReset()
  })

  it.each([['x'.repeat(65)], ['😀'.repeat(33)]])(
    '拒绝超出后端 UTF-16 64 上限的时区',
    async (timezone) => {
      const wrapper = mount(Component, {
        props: { tenantId: 'tenant-a', visible: true },
        global: { plugins: [i18n, ElementPlus] },
      })
      await flushPromises()
      const state = (
        wrapper.vm.$ as unknown as {
          setupState: {
            form: Record<string, unknown>
            submit: () => Promise<void>
          }
        }
      ).setupState
      const validFields =
        _kind === 'calendar'
          ? { calendarCode: 'CAL', calendarName: 'Name' }
          : { windowCode: 'WIN', windowName: 'Name', startTime: '09:00:00', endTime: '17:00:00' }
      Object.assign(state.form, validFields, { timezone })
      await state.submit()
      await flushPromises()
      expect(submitApi).not.toHaveBeenCalled()
      wrapper.unmount()
    },
  )

  it('允许 64 个 UTF-16 单位通过长度校验', async () => {
    submitApi.mockResolvedValue({})
    const wrapper = mount(Component, {
      props: { tenantId: 'tenant-a', visible: true },
      global: { plugins: [i18n, ElementPlus] },
    })
    await flushPromises()
    const state = (
      wrapper.vm.$ as unknown as {
        setupState: {
          form: Record<string, unknown>
          submit: () => Promise<void>
        }
      }
    ).setupState
    const validFields =
      _kind === 'calendar'
        ? { calendarCode: 'CAL', calendarName: 'Name' }
        : { windowCode: 'WIN', windowName: 'Name', startTime: '09:00:00', endTime: '17:00:00' }
    Object.assign(state.form, validFields, { timezone: 'x'.repeat(64) })
    await state.submit()
    await flushPromises()
    expect(submitApi).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('提交在途时重复提交只发一次，并回填已提交快照而非后续编辑值（H10）', async () => {
    const pendingCreate = pending<Record<string, unknown>>()
    submitApi.mockReturnValueOnce(pendingCreate.promise)
    const wrapper = mount(Component, {
      props: { tenantId: 'tenant-a', visible: true },
      global: { plugins: [i18n, ElementPlus] },
    })
    await flushPromises()
    const state = (
      wrapper.vm.$ as unknown as {
        setupState: {
          form: Record<string, unknown>
          submit: () => Promise<void>
          saving: boolean
        }
      }
    ).setupState
    const codeField = _kind === 'calendar' ? 'calendarCode' : 'windowCode'
    const validFields =
      _kind === 'calendar'
        ? { calendarCode: 'AAA', calendarName: 'Name' }
        : {
            windowCode: 'AAA',
            windowName: 'Name',
            startTime: '09:00:00',
            endTime: '17:00:00',
          }
    Object.assign(state.form, validFields)
    const first = state.submit()
    const second = state.submit()
    await vi.waitFor(() => expect(submitApi).toHaveBeenCalledTimes(1))
    expect(state.saving).toBe(true)
    expect(submitApi.mock.calls[0]?.[0]).toMatchObject({ [codeField]: 'AAA' })
    state.form[codeField] = 'BBB'
    await second
    pendingCreate.resolve({})
    await first
    await flushPromises()
    expect(submitApi).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('created')?.at(-1)?.[0]).toBe('AAA')
    wrapper.unmount()
  })

  it('创建失败释放提交锁，关闭重开后可以再次提交（H10）', async () => {
    submitApi.mockRejectedValueOnce(new Error('create failed')).mockResolvedValueOnce({})
    const wrapper = mount(Component, {
      props: { tenantId: 'tenant-a', visible: true },
      global: { plugins: [i18n, ElementPlus] },
    })
    await flushPromises()
    const state = (
      wrapper.vm.$ as unknown as {
        setupState: {
          form: Record<string, unknown>
          submit: () => Promise<void>
          saving: boolean
        }
      }
    ).setupState
    const codeField = _kind === 'calendar' ? 'calendarCode' : 'windowCode'
    const validFields =
      _kind === 'calendar'
        ? { calendarCode: 'AAA', calendarName: 'Name' }
        : {
            windowCode: 'AAA',
            windowName: 'Name',
            startTime: '09:00:00',
            endTime: '17:00:00',
          }
    Object.assign(state.form, validFields)
    await state.submit()
    await flushPromises()
    expect(submitApi).toHaveBeenCalledTimes(1)
    expect(state.saving).toBe(false)
    expect(wrapper.emitted('created')).toBeUndefined()
    await wrapper.setProps({ visible: false })
    await flushPromises()
    await wrapper.setProps({ visible: true })
    await flushPromises()
    state.form[codeField] = 'CCC'
    await state.submit()
    await flushPromises()
    expect(submitApi).toHaveBeenCalledTimes(2)
    expect(submitApi.mock.calls[1]?.[0]).toMatchObject({ [codeField]: 'CCC' })
    expect(wrapper.emitted('created')?.at(-1)?.[0]).toBe('CCC')
    wrapper.unmount()
  })

  it('校验期间切换租户再切回，旧表单不发送创建请求', async () => {
    const wrapper = mount(Component, {
      props: { tenantId: 'tenant-a', visible: true },
      global: { plugins: [i18n, ElementPlus] },
    })
    await flushPromises()
    const state = (
      wrapper.vm.$ as unknown as {
        setupState: {
          formRef: { validate: () => Promise<boolean> }
          submit: () => Promise<void>
        }
      }
    ).setupState
    let finish!: (valid: boolean) => void
    vi.spyOn(state.formRef, 'validate').mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const pending = state.submit()
    useTenantStore().setTenantId('tenant-b')
    useTenantStore().setTenantId('tenant-a')
    finish(true)
    await pending
    expect(submitApi).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

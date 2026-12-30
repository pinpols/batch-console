// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, reactive } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { ElMessage } from 'element-plus'
import messages from '@/locales/zh-CN'
import Drawer from './BatchDayGovernanceDrawer.vue'

const api = vi.hoisted(() => ({
  preview: vi.fn(),
  window: vi.fn(),
  gaps: vi.fn(),
  operate: vi.fn(),
  control: vi.fn(),
}))
const tenant = reactive({ tenantId: 'tenant-a' })
const role = reactive({ admin: true })
vi.mock('@/api/batchDays', () => ({
  previewBatchDayCatchup: api.preview,
  queryBatchDayWindow: api.window,
  queryHistoricalBatchDayGaps: api.gaps,
  operateBatchDay: api.operate,
  controlBatchDayCatchup: api.control,
}))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ userInfo: { username: 'admin-a' } }) }))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => tenant }))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({
    canManageSystem: computed(() => role.admin),
    canWriteSystem: computed(() => role.admin),
    hasPermission: (permission: string) =>
      role.admin ? permission === 'ROLE_ADMIN' : permission === 'ROLE_AUDITOR',
  }),
}))
vi.mock('element-plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn() },
}))
function preview(
  date: string,
  overrides: Partial<{ catchupPaused: boolean; catchupPauseReason: string }> = {},
) {
  return {
    currentBizDate: date,
    lastScannedBizDate: date,
    cursorSource: 'PERSISTED_CURSOR',
    remainingRawDateCount: 0,
    nextScanRawBizDates: [],
    catchupPaused: false,
    ...overrides,
  }
}
const PassThrough = defineComponent({
  setup(_, { slots }) {
    return () => h('div', [slots.header?.(), slots.default?.(), slots.footer?.()])
  },
})
const ButtonStub = defineComponent({
  props: { disabled: Boolean },
  emits: ['click'],
  setup(props, { slots, emit }) {
    return () =>
      h(
        'button',
        {
          type: 'button',
          disabled: props.disabled,
          onClick: (event: MouseEvent) => emit('click', event),
        },
        slots.default?.(),
      )
  },
})
const AlertStub = defineComponent({
  props: { title: String, type: String },
  setup(props, { slots }) {
    return () =>
      h('div', { role: 'alert', 'data-alert-type': props.type }, [props.title, slots.default?.()])
  },
})
const DialogStub = defineComponent({
  props: { modelValue: Boolean, title: String },
  emits: ['update:modelValue'],
  setup(props, { slots }) {
    return () =>
      props.modelValue
        ? h('div', { role: 'dialog', 'aria-label': props.title }, [
            slots.default?.(),
            slots.footer?.(),
          ])
        : null
  },
})
const InputStub = defineComponent({
  props: { modelValue: String, disabled: Boolean },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () =>
      h('textarea', {
        value: props.modelValue,
        disabled: props.disabled,
        onInput: (event: Event) =>
          emit('update:modelValue', (event.target as HTMLTextAreaElement).value),
      })
  },
})
const DatePickerStub = defineComponent({
  props: { modelValue: String, disabled: Boolean },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    return () =>
      h('input', {
        'data-testid': 'date-picker',
        value: props.modelValue,
        disabled: props.disabled,
        onInput: (event: Event) =>
          emit('update:modelValue', (event.target as HTMLInputElement).value),
      })
  },
})
function render() {
  return mount(Drawer, {
    props: { modelValue: true, calendarCode: 'CAL', bizDate: '2026-10-25' },
    global: {
      plugins: [createI18n({ legacy: false, locale: 'zh-CN', messages: { 'zh-CN': messages } })],
      stubs: {
        ...Object.fromEntries(
          [
            'ElDrawer',
            'ElDescriptions',
            'ElDescriptionsItem',
            'DataState',
            'SectionCard',
            'ElForm',
            'ElFormItem',
            'ElSpace',
            'RouterLink',
          ].map((name) => [name, PassThrough]),
        ),
        ElButton: ButtonStub,
        ElAlert: AlertStub,
        ElDialog: DialogStub,
        ElInput: InputStub,
        ElDatePicker: DatePickerStub,
      },
    },
  })
}
function findButton(wrapper: ReturnType<typeof render>, label: string) {
  return wrapper.findAll('button').find((btn) => btn.text().trim() === label)
}
describe('治理抽屉范围隔离', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    tenant.tenantId = 'tenant-a'
    role.admin = true
    api.window.mockResolvedValue({ dayStatus: 'OPEN', frozen: false })
  })
  it('使用本地化状态展示批次日，并保留未知状态原值', async () => {
    api.preview.mockResolvedValue(preview('2026-11-02'))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('状态：开放')
    api.window.mockResolvedValue({ dayStatus: 'FUTURE_STATE', frozen: false })
    tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(wrapper.text()).toContain('状态：FUTURE_STATE')
    wrapper.unmount()
  })
  it('窄屏使用单列摘要，宽屏保持双列', async () => {
    const originalWidth = window.innerWidth
    api.preview.mockResolvedValue(preview('2026-11-02'))
    try {
      window.innerWidth = 390
      const narrow = render()
      await flushPromises()
      expect(narrow.find('[column="1"]').exists()).toBe(true)
      narrow.unmount()

      window.innerWidth = 1280
      const wide = render()
      await flushPromises()
      expect(wide.find('[column="2"]').exists()).toBe(true)
      wide.unmount()
    } finally {
      window.innerWidth = originalWidth
    }
  })
  it('切租户后迟到的旧响应不得覆盖新快照，清空租户立即清空旧数据', async () => {
    let resolveOld!: (value: unknown) => void
    api.preview.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve
        }),
    )
    api.preview.mockResolvedValue(preview('2026-10-26'))
    const wrapper = render()
    await flushPromises()
    tenant.tenantId = 'tenant-b'
    await flushPromises()
    expect(wrapper.text()).toContain('2026-10-26')
    resolveOld(preview('2026-10-01'))
    await flushPromises()
    expect(wrapper.text()).toContain('2026-10-26')
    expect(wrapper.text()).not.toContain('2026-10-01')
    const calls = api.preview.mock.calls.length
    tenant.tenantId = ''
    await flushPromises()
    expect(wrapper.text()).not.toContain('2026-10-26')
    expect(api.preview).toHaveBeenCalledTimes(calls)
    wrapper.unmount()
  })
  it('审计员可读预览而不呈现治理写按钮', async () => {
    role.admin = false
    api.preview.mockResolvedValue(preview('2026-10-26'))
    const wrapper = render()
    await flushPromises()
    expect(wrapper.text()).toContain('2026-10-26')
    expect(findButton(wrapper, messages.batchDayGovernance.pause)).toBeUndefined()
    expect(findButton(wrapper, messages.batchDayGovernance.actions.FREEZE)).toBeUndefined()
    expect(api.operate).not.toHaveBeenCalled()
    expect(api.control).not.toHaveBeenCalled()
    wrapper.unmount()
  })
  it('取消暂停确认不发起写请求且保持原状态', async () => {
    api.preview.mockResolvedValue(preview('2026-10-26', { catchupPaused: false }))
    const wrapper = render()
    await flushPromises()
    const pauseBtn = findButton(wrapper, messages.batchDayGovernance.pause)
    expect(pauseBtn).toBeDefined()
    await pauseBtn?.trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    const confirmBtn = findButton(wrapper, messages.common.confirm)
    expect(confirmBtn?.attributes('disabled')).toBeDefined()
    const cancelBtn = findButton(wrapper, messages.common.cancel)
    expect(cancelBtn).toBeDefined()
    await cancelBtn?.trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(api.control).not.toHaveBeenCalled()
    expect(api.operate).not.toHaveBeenCalled()
    expect(findButton(wrapper, messages.batchDayGovernance.pause)).toBeDefined()
    wrapper.unmount()
  })
  it('暂停与恢复经过目标载荷、幂等键、权威回读并驱动状态切换', async () => {
    api.preview
      .mockResolvedValueOnce(preview('2026-10-26', { catchupPaused: false }))
      .mockResolvedValueOnce(
        preview('2026-10-26', { catchupPaused: true, catchupPauseReason: 'maintenance pause' }),
      )
      .mockResolvedValueOnce(preview('2026-10-26', { catchupPaused: false }))
    api.control.mockResolvedValue(undefined)
    const wrapper = render()
    await flushPromises()

    await findButton(wrapper, messages.batchDayGovernance.pause)?.trigger('click')
    await flushPromises()
    await wrapper.find('[role="dialog"] textarea').setValue('maintenance pause')
    await findButton(wrapper, messages.common.confirm)?.trigger('click')
    await flushPromises()

    expect(api.control).toHaveBeenNthCalledWith(
      1,
      {
        tenantId: 'tenant-a',
        calendarCode: 'CAL',
        action: 'PAUSE',
        reason: 'maintenance pause',
      },
      expect.any(String),
    )
    expect(findButton(wrapper, messages.batchDayGovernance.resume)).toBeDefined()
    expect(wrapper.emitted('changed')).toHaveLength(1)
    expect(vi.mocked(ElMessage.success)).toHaveBeenCalledTimes(1)

    await findButton(wrapper, messages.batchDayGovernance.resume)?.trigger('click')
    await flushPromises()
    await wrapper.find('[role="dialog"] textarea').setValue('resume after check')
    await findButton(wrapper, messages.common.confirm)?.trigger('click')
    await flushPromises()

    expect(api.control).toHaveBeenNthCalledWith(
      2,
      {
        tenantId: 'tenant-a',
        calendarCode: 'CAL',
        action: 'RESUME',
        reason: 'resume after check',
      },
      expect.any(String),
    )
    expect(findButton(wrapper, messages.batchDayGovernance.pause)).toBeDefined()
    expect(wrapper.emitted('changed')).toHaveLength(2)
    wrapper.unmount()
  })
  it('写成功但权威回读失败时不弹成功提示并展示待回读告警', async () => {
    api.preview
      .mockResolvedValueOnce(preview('2026-10-26', { catchupPaused: false }))
      .mockRejectedValueOnce(new Error('readback network error'))
    api.control.mockResolvedValue(undefined)
    const wrapper = render()
    await flushPromises()

    await findButton(wrapper, messages.batchDayGovernance.pause)?.trigger('click')
    await flushPromises()
    await wrapper.find('[role="dialog"] textarea').setValue('verify readback guard')
    await findButton(wrapper, messages.common.confirm)?.trigger('click')
    await flushPromises()

    expect(api.control).toHaveBeenCalledTimes(1)
    expect(vi.mocked(ElMessage.success)).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain(messages.batchDayGovernance.readbackRequired)
    wrapper.unmount()
  })
  it('切换目标日期后迟到的旧日期响应不得覆盖新日期状态', async () => {
    let resolveOldDay!: (value: unknown) => void
    api.preview.mockResolvedValue(preview('2026-10-26'))
    api.window
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOldDay = resolve
          }),
      )
      .mockResolvedValueOnce({ dayStatus: 'SETTLED', frozen: false })
    const wrapper = render()
    await flushPromises()

    const datePicker = wrapper.find('[data-testid="date-picker"]')
    await datePicker.setValue('2026-10-26')
    await flushPromises()
    expect(wrapper.text()).toContain('状态：已结算')

    resolveOldDay({ dayStatus: 'OPEN', frozen: false })
    await flushPromises()
    expect(wrapper.text()).toContain('状态：已结算')
    expect(wrapper.text()).not.toContain('状态：开放')
    wrapper.unmount()
  })
})

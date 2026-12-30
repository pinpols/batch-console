// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import GovernanceCalendarEditor from '@/views/governance/GovernanceCalendarEditor.vue'
import GovernanceWindowEditor from '@/views/governance/GovernanceWindowEditor.vue'
import GovernanceCalendarCreateDialog from './GovernanceCalendarCreateDialog.vue'
import GovernanceWindowCreateDialog from './GovernanceWindowCreateDialog.vue'
import GovernanceCalendarFormFields from './GovernanceCalendarFormFields.vue'
import GovernanceWindowFormFields from './GovernanceWindowFormFields.vue'
import WorkflowScheduleDialog from '@/components/workflow/WorkflowScheduleDialog.vue'

const mocks = vi.hoisted(() => ({
  detailById: vi.fn(),
  updateSchedule: vi.fn(),
  loadJobCodes: vi.fn(),
  getMetaCalendars: vi.fn(),
  createGovernanceCalendar: vi.fn(),
  createGovernanceBatchWindow: vi.fn(),
  canWriteSystem: true,
}))

vi.mock('@/api/workflow', () => ({
  workflowApi: { detailById: mocks.detailById, updateSchedule: mocks.updateSchedule },
}))
vi.mock('@/api/meta', () => ({
  getMetaCalendars: mocks.getMetaCalendars,
}))
vi.mock('@/composables/governanceResourceMutations', () => ({
  createGovernanceCalendar: mocks.createGovernanceCalendar,
  createGovernanceBatchWindow: mocks.createGovernanceBatchWindow,
}))
vi.mock('@/composables/useJobCodeOptions', () => ({
  useJobCodeOptions: () => ({ load: mocks.loadJobCodes }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canWriteSystem: computed(() => mocks.canWriteSystem) }),
}))
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () =>
    reactive({ tenantId: 'ta', registerTenantChangeGuard: vi.fn(() => () => {}) }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

enableAutoUnmount(afterEach)

const slot = { template: '<div><slot /><slot name="footer" /></div>' }
const sharedStubs = {
  ElDialog: slot,
  ElDrawer: slot,
  ElForm: slot,
  ElFormItem: slot,
  FormSection: slot,
  ElSelect: true,
  ElOption: true,
  ElInput: true,
  ElInputNumber: true,
  ElSwitch: true,
  ElTimePicker: true,
  ElAlert: {
    props: ['title'],
    template: '<div class="el-alert-stub">{{ title }}</div>',
  },
  MetaSelect: true,
  ElButton: {
    props: ['type', 'disabled'],
    emits: ['click'],
    template:
      '<button :class="`btn-${type || \'default\'}`" :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
  },
}

describe('日历与窗口现场创建复用资源管理表单组件 (FE-IA-1228-02 ③)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.canWriteSystem = true
    mocks.detailById.mockResolvedValue({
      version: 2,
      scheduleType: 'CRON',
      scheduleExpr: '0 0 2 * * ?',
      timezone: 'Asia/Shanghai',
      triggerMode: 'SCHEDULED',
      calendarCode: '',
      dependsOnJobCode: '',
    })
    mocks.loadJobCodes.mockResolvedValue(['JOB_A'])
    mocks.getMetaCalendars.mockResolvedValue([{ value: 'CAL_EXISTING', label: 'CAL_EXISTING' }])
    mocks.updateSchedule.mockResolvedValue({ version: 3 })
    mocks.createGovernanceCalendar.mockResolvedValue('CAL_1')
    mocks.createGovernanceBatchWindow.mockResolvedValue('WIN_1')
  })

  it('资源管理编辑器与现场创建弹窗共享 GovernanceCalendarFormFields 与 GovernanceWindowFormFields', () => {
    const calForm = reactive({
      calendarCode: '',
      calendarName: '',
      timezone: 'Asia/Shanghai',
      holidayRollRule: '',
      catchUpPolicy: '',
      catchUpMaxDays: undefined,
      enabled: true,
    })
    const calEditor = mount(GovernanceCalendarEditor, {
      props: { modelValue: true, calendarForm: calForm, calendarEditingId: null, saving: false },
      global: { stubs: sharedStubs },
    })
    expect(calEditor.findComponent(GovernanceCalendarFormFields).exists()).toBe(true)

    const calInline = mount(GovernanceCalendarCreateDialog, {
      props: { visible: true, tenantId: 'ta' },
      global: { stubs: sharedStubs },
    })
    const calInlineFields = calInline.findComponent(GovernanceCalendarFormFields)
    expect(calInlineFields.exists()).toBe(true)
    expect(calInlineFields.props('showIndependentScopeHint')).toBe(true)

    const winForm = reactive({
      windowCode: '',
      windowName: '',
      timezone: 'Asia/Shanghai',
      startTime: '00:00:00',
      endTime: '06:00:00',
      endStrategy: '',
      outOfWindowAction: '',
      allowCrossDay: false,
      enabled: true,
      description: '',
    })
    const winEditor = mount(GovernanceWindowEditor, {
      props: { modelValue: true, windowForm: winForm, windowEditingId: null, saving: false },
      global: { stubs: sharedStubs },
    })
    expect(winEditor.findComponent(GovernanceWindowFormFields).exists()).toBe(true)

    const winInline = mount(GovernanceWindowCreateDialog, {
      props: { visible: true, tenantId: 'ta' },
      global: { stubs: sharedStubs },
    })
    const winInlineFields = winInline.findComponent(GovernanceWindowFormFields)
    expect(winInlineFields.exists()).toBe(true)
    expect(winInlineFields.props('showIndependentScopeHint')).toBe(true)
  })

  it('工作流调度弹窗支持现场新建日历并立即自动选中后保存，非平台管理员不显示现场新建按钮', async () => {
    const wrapper = mount(WorkflowScheduleDialog, {
      props: { modelValue: true, workflowId: 7, tenantId: 'ta', canEdit: true },
      global: {
        directives: { loading: {} },
        stubs: {
          ...sharedStubs,
          GovernanceCalendarCreateDialog: {
            props: ['visible', 'tenantId'],
            emits: ['update:visible', 'created'],
            template:
              '<div data-test="inline-cal-dialog" :data-open="String(visible)"><button class="emit-created" @click="$emit(\'created\', \'CAL_INLINE_2026\')">create</button></div>',
          },
        },
      },
    })
    await flushPromises()

    expect(mocks.getMetaCalendars).toHaveBeenCalledWith('ta')
    const inlineBtn = wrapper
      .findAll('button')
      .find((b) => b.text().includes('jobConfigBasic.inlineCreateCalendar'))
    expect(inlineBtn).toBeTruthy()
    await inlineBtn!.trigger('click')
    expect(wrapper.get('[data-test="inline-cal-dialog"]').attributes('data-open')).toBe('true')

    await wrapper.get('.emit-created').trigger('click')
    await flushPromises()

    const saveBtn = wrapper.findAll('button.btn-primary').find((b) => b.text() === 'common.save')!
    await saveBtn.trigger('click')
    await flushPromises()
    expect(mocks.updateSchedule).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ calendarCode: 'CAL_INLINE_2026' }),
    )
    wrapper.unmount()

    // 非平台管理员不显示现场新建按钮
    mocks.canWriteSystem = false
    const nonAdmin = mount(WorkflowScheduleDialog, {
      props: { modelValue: true, workflowId: 7, tenantId: 'ta', canEdit: true },
      global: { directives: { loading: {} }, stubs: sharedStubs },
    })
    await flushPromises()
    expect(
      nonAdmin
        .findAll('button')
        .some((b) => b.text().includes('jobConfigBasic.inlineCreateCalendar')),
    ).toBe(false)
  })

  it('连续创建第二个日历或窗口时，重置时区、启用/跨日开关并清理校验态', async () => {
    const clearValidate = vi.fn()
    const ElFormStub = {
      template: '<form><slot /></form>',
      methods: {
        validate: vi.fn().mockResolvedValue(true),
        clearValidate,
      },
    }

    const calWrapper = mount(GovernanceCalendarCreateDialog, {
      props: { visible: true, tenantId: 'ta' },
      global: { stubs: { ...sharedStubs, ElForm: ElFormStub } },
    })
    const calState = (
      calWrapper.vm.$ as unknown as {
        setupState: {
          form: { calendarCode: string; calendarName: string; timezone: string; enabled: boolean }
          submit: () => Promise<void>
        }
      }
    ).setupState
    calState.form.calendarCode = 'CAL_1'
    calState.form.calendarName = 'Cal 1'
    calState.form.timezone = 'UTC'
    calState.form.enabled = true
    await calState.submit()
    await flushPromises()

    expect(calState.form.timezone).toBe('Asia/Shanghai')
    expect(calState.form.enabled).toBe(false)
    clearValidate.mockClear()
    await calWrapper.setProps({ visible: false })
    await calWrapper.setProps({ visible: true })
    await flushPromises()
    expect(clearValidate).toHaveBeenCalled()
    calWrapper.unmount()

    const winWrapper = mount(GovernanceWindowCreateDialog, {
      props: { visible: true, tenantId: 'ta' },
      global: { stubs: { ...sharedStubs, ElForm: ElFormStub } },
    })
    const winState = (
      winWrapper.vm.$ as unknown as {
        setupState: {
          form: {
            windowCode: string
            windowName: string
            timezone: string
            startTime: string
            endTime: string
            allowCrossDay: boolean
            enabled: boolean
          }
          submit: () => Promise<void>
        }
      }
    ).setupState
    winState.form.windowCode = 'WIN_1'
    winState.form.windowName = 'Win 1'
    winState.form.timezone = 'UTC'
    winState.form.startTime = '22:00:00'
    winState.form.endTime = '02:00:00'
    winState.form.allowCrossDay = true
    winState.form.enabled = true
    await winState.submit()
    await flushPromises()

    expect(winState.form.timezone).toBe('Asia/Shanghai')
    expect(winState.form.allowCrossDay).toBe(false)
    expect(winState.form.enabled).toBe(false)
    clearValidate.mockClear()
    await winWrapper.setProps({ visible: false })
    await winWrapper.setProps({ visible: true })
    await flushPromises()
    expect(clearValidate).toHaveBeenCalled()
  })
})

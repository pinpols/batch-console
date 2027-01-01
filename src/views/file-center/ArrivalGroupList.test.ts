// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import ArrivalGroupList from './ArrivalGroupList.vue'
import type {
  ConsoleFileArrivalGroupActionResponse,
  ConsoleFileArrivalGroupResponse,
} from '@/types/console-api'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a' },
  listArrivalGroups: vi.fn(),
  operateArrivalGroup: vi.fn(),
  messageSuccess: vi.fn(),
  messageWarning: vi.fn(),
  messageError: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/api/file', () => ({
  fileApi: {
    listArrivalGroups: mocks.listArrivalGroups,
    operateArrivalGroup: mocks.operateArrivalGroup,
  },
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canMutateConfig: ref(true) }),
}))
vi.mock('vue-i18n', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
    te: () => false,
  }),
}))
vi.mock('element-plus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('element-plus')>()),
  ElMessage: {
    success: mocks.messageSuccess,
    warning: mocks.messageWarning,
    error: mocks.messageError,
  },
}))

enableAutoUnmount(afterEach)

function arrivalGroup(
  overrides: Partial<ConsoleFileArrivalGroupResponse> = {},
): ConsoleFileArrivalGroupResponse {
  return {
    tenantId: 'tenant-a',
    bizDate: '2026-06-21',
    fileGroupCode: 'grp-daily',
    waitFileGroupMode: 'ALL_OF',
    requiredFileSet: 'a.csv,b.csv',
    arrivalTimeoutAction: 'MANUAL_CONFIRM',
    arrivalState: 'WAITING_MANUAL_CONFIRM',
    allowEmptyRun: false,
    allowSkipBizDate: false,
    expectedArrivalTime: '2026-06-21T01:00:00Z',
    latestTolerableTime: '2026-06-21T02:00:00Z',
    arrivedCount: 1,
    triggeredCount: 0,
    timeoutCount: 0,
    waitingCount: 1,
    lastUpdatedAt: '2026-06-21T02:01:00Z',
    ...overrides,
  }
}

function mountList() {
  const tableRows = ref<ConsoleFileArrivalGroupResponse[]>([])
  return mount(ArrivalGroupList, {
    props: { embedded: true },
    global: {
      stubs: {
        MetricCard: { template: '<div class="metric-card" />' },
        CopyableText: { props: ['text'], template: '<span>{{ text }}</span>' },
        StatusTag: { props: ['value'], template: '<span>{{ value }}</span>' },
        ProTable: {
          props: ['data'],
          setup(props: Record<string, unknown>) {
            return {
              syncRows: () => {
                tableRows.value = (props.data as ConsoleFileArrivalGroupResponse[]) ?? []
                return true
              },
            }
          },
          template:
            '<div class="pro-table" :data-ready="syncRows()"><slot :isColVisible="() => true" /></div>',
        },
        ElTableColumn: {
          props: ['prop', 'label'],
          setup() {
            return { tableRows }
          },
          template: `
            <div class="col" :data-prop="prop || label">
              <div v-for="(row, idx) in tableRows" :key="idx" class="cell">
                <slot :row="row" />
              </div>
            </div>
          `,
        },
        DatetimeColumn: { template: '<div />' },
        ElDialog: {
          props: ['modelValue'],
          template:
            '<div v-if="modelValue" class="el-dialog-stub"><slot /><div class="dialog-footer"><slot name="footer" /></div></div>',
        },
        ElForm: { template: '<form><slot /></form>' },
        ElFormItem: { template: '<div class="form-item"><slot /></div>' },
        ElRadioGroup: {
          props: ['modelValue'],
          emits: ['update:modelValue'],
          template: '<div class="radio-group"><slot /></div>',
        },
        ElRadio: {
          props: ['value', 'disabled'],
          template:
            '<button class="radio-option" :data-value="value" :disabled="disabled" @click="$parent.$emit(\'update:modelValue\', value)"><slot /></button>',
        },
        ElInputNumber: { template: '<input type="number" />' },
        ElInput: { template: '<textarea />' },
        ElButton: {
          props: ['type', 'loading', 'disabled'],
          emits: ['click'],
          template:
            '<button :data-type="type" :disabled="disabled || loading" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  })
}

beforeEach(() => {
  mocks.tenant = reactive({ tenantId: 'tenant-a' })
  mocks.listArrivalGroups.mockReset()
  mocks.operateArrivalGroup.mockReset()
  mocks.messageSuccess.mockReset()
  mocks.messageWarning.mockReset()
  mocks.messageError.mockReset()
})

describe('ArrivalGroupList 人工处置契约', () => {
  it('选择 TRIGGER_NOW 时提交显式动作与目标 bizDate，并展示 LAUNCHED 回执', async () => {
    mocks.listArrivalGroups.mockResolvedValue([
      arrivalGroup({ bizDate: '2026-06-21' }),
      arrivalGroup({ bizDate: '2026-06-22' }),
    ])
    const receipt: ConsoleFileArrivalGroupActionResponse = {
      status: 'TRIGGERED',
      action: 'TRIGGER_NOW',
      fileGroupCode: 'grp-daily',
      bizDate: '2026-06-22',
      affectedFileCount: 1,
      launchStatus: 'LAUNCHED',
      triggerRequestId: 'bundle-arrival-tenant-a-901-grp-daily-2026-06-22',
      workflowRunId: 8801,
      reason: 'MANUAL_TRIGGER_NOW',
    }
    mocks.operateArrivalGroup.mockResolvedValue(receipt)

    const wrapper = mountList()
    await flushPromises()

    const openButtons = wrapper.findAll('.table-actions button')
    expect(openButtons).toHaveLength(2)
    expect(wrapper.find('[data-prop="bizDate"]').text()).toContain('2026-06-21')
    expect(wrapper.find('[data-prop="bizDate"]').text()).toContain('2026-06-22')
    await openButtons[1].trigger('click')

    // 未开启策略时 EMPTY_RUN 与 SKIP_BATCH 处于禁用态
    expect(wrapper.find('[data-value="EMPTY_RUN"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-value="SKIP_BATCH"]').attributes('disabled')).toBeDefined()

    await wrapper.find('[data-value="TRIGGER_NOW"]').trigger('click')
    await wrapper.find('.dialog-footer button[data-type="primary"]').trigger('click')
    await flushPromises()

    expect(mocks.operateArrivalGroup).toHaveBeenCalledWith({
      tenantId: 'tenant-a',
      fileGroupCode: 'grp-daily',
      bizDate: '2026-06-22',
      action: 'TRIGGER_NOW',
      reason: undefined,
      extendWaitSeconds: undefined,
    })
    expect(mocks.messageSuccess).toHaveBeenCalledWith(
      expect.stringContaining('bundle-arrival-tenant-a-901-grp-daily-2026-06-22'),
    )
    expect(mocks.messageSuccess).toHaveBeenCalledWith(expect.stringContaining('8801'))
  })

  it('后端返回 WAITING 或 REJECTED 回执时分别给出等待与拒绝提示', async () => {
    mocks.listArrivalGroups.mockResolvedValue([arrivalGroup({ bizDate: '2026-06-21' })])
    mocks.operateArrivalGroup.mockResolvedValueOnce({
      status: 'WAITING_ARRIVAL',
      action: 'TRIGGER_NOW',
      fileGroupCode: 'grp-daily',
      bizDate: '2026-06-21',
      affectedFileCount: 1,
      launchStatus: 'WAITING',
      triggerRequestId: 'req-wait-1',
      reason: 'BUNDLE_LAUNCH_WAITING',
    })

    const wrapper = mountList()
    await flushPromises()
    await wrapper.find('.table-actions button').trigger('click')
    await wrapper.find('[data-value="TRIGGER_NOW"]').trigger('click')
    await wrapper.find('.dialog-footer button[data-type="primary"]').trigger('click')
    await flushPromises()

    expect(mocks.messageWarning).toHaveBeenCalledWith(expect.stringContaining('req-wait-1'))

    mocks.operateArrivalGroup.mockResolvedValueOnce({
      status: 'WAITING_MANUAL_CONFIRM',
      action: 'TRIGGER_NOW',
      fileGroupCode: 'grp-daily',
      bizDate: '2026-06-21',
      affectedFileCount: 1,
      launchStatus: 'REJECTED',
      reason: 'TERMINAL_BATCH_DAY',
    })
    await wrapper.find('.table-actions button').trigger('click')
    await wrapper.find('[data-value="TRIGGER_NOW"]').trigger('click')
    await wrapper.find('.dialog-footer button[data-type="primary"]').trigger('click')
    await flushPromises()

    expect(mocks.messageError).toHaveBeenCalledWith(expect.stringContaining('TERMINAL_BATCH_DAY'))
  })

  it('终态到达组（TRIGGERED / TIMEOUT）禁用人工处置按钮且不弹出处置弹窗', async () => {
    mocks.listArrivalGroups.mockResolvedValue([
      arrivalGroup({ bizDate: '2026-06-21', arrivalState: 'TRIGGERED' }),
      arrivalGroup({ bizDate: '2026-06-22', arrivalState: 'TIMEOUT' }),
      arrivalGroup({ bizDate: '2026-06-23', arrivalState: 'WAITING_MANUAL_CONFIRM' }),
    ])

    const wrapper = mountList()
    await flushPromises()

    const buttons = wrapper.findAll('.table-actions button')
    expect(buttons).toHaveLength(3)
    expect(buttons[0].attributes('disabled')).toBeDefined()
    expect(buttons[1].attributes('disabled')).toBeDefined()
    expect(buttons[2].attributes('disabled')).toBeUndefined()

    await buttons[0].trigger('click')
    await buttons[1].trigger('click')
    expect(wrapper.find('.el-dialog-stub').exists()).toBe(false)
    expect(mocks.operateArrivalGroup).not.toHaveBeenCalled()
  })
})

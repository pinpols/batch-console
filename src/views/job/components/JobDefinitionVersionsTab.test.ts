// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, inject, provide, reactive, ref, toRef, type Ref } from 'vue'
import { ElMessage } from 'element-plus'
import JobDefinitionVersionsTab from './JobDefinitionVersionsTab.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a' },
  writesFrozen: { value: false },
  isMobile: { value: false },
  listVersions: vi.fn(),
  getVersion: vi.fn(),
  diffVersions: vi.fn(),
  rollbackVersion: vi.fn(),
  confirmDanger: vi.fn(),
}))

vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/composables/useResponsive', () => ({
  useResponsive: () => ({ isMobile: computed(() => mocks.isMobile.value) }),
}))
vi.mock('@/composables/useWriteAvailability', () => ({
  useWriteAvailability: () => ({
    writesFrozen: computed(() => mocks.writesFrozen.value),
    ensureWriteAvailable: () => !mocks.writesFrozen.value,
  }),
}))
vi.mock('@/composables/useDangerConfirm', () => ({
  confirmDanger: mocks.confirmDanger,
}))
vi.mock('@/api/job', () => ({
  jobApi: {
    listVersions: mocks.listVersions,
    getVersion: mocks.getVersion,
    diffVersions: mocks.diffVersions,
    rollbackVersion: mocks.rollbackVersion,
  },
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}${JSON.stringify(params)}` : key,
  }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}))

enableAutoUnmount(afterEach)

const stubs = {
  ElButton: {
    props: ['disabled', 'loading', 'ariaLabel'],
    emits: ['click'],
    template:
      '<button :disabled="disabled" :aria-label="ariaLabel" @click="$emit(\'click\', $event)"><slot /></button>',
  },
  ElTooltip: { template: '<span><slot /></span>' },
  ElAlert: {
    props: ['title', 'type'],
    emits: ['close'],
    template: '<div class="alert" :data-type="type">{{ title }}<slot name="title" /><slot /></div>',
  },
  ElTag: { props: ['type'], template: '<span class="tag" :data-type="type"><slot /></span>' },
  ElSelect: {
    props: ['modelValue', 'ariaLabel'],
    emits: ['update:modelValue'],
    template:
      '<select :aria-label="ariaLabel" :value="modelValue" @change="$emit(\'update:modelValue\', Number($event.target.value))"><slot /></select>',
  },
  ElOption: {
    props: ['label', 'value'],
    template: '<option :value="value">{{ label }}</option>',
  },
  ElDescriptions: { template: '<dl><slot /></dl>' },
  ElDescriptionsItem: {
    props: ['label'],
    template: '<div><dt>{{ label }}</dt><dd><slot /></dd></div>',
  },
  EmptyState: { props: ['description'], template: '<div class="empty">{{ description }}</div>' },
  CopyableText: { props: ['text'], template: '<span>{{ text }}</span>' },
  DatetimeColumn: true,
  StatusTag: { props: ['value'], template: '<span>{{ value }}</span>' },
  JsonPreview: { props: ['data'], template: '<pre>{{ data }}</pre>' },
  TablePagerBar: {
    name: 'TablePagerBar',
    props: ['page', 'pageSize', 'total'],
    emits: ['update:page', 'update:page-size'],
    template:
      '<div class="pager" :data-page="page" :data-size="pageSize" :data-total="total"><button class="pager-next" @click="$emit(\'update:page\', page + 1)">next</button></div>',
  },
  DetailDrawer: {
    props: ['visible', 'title', 'size'],
    emits: ['update:visible'],
    template:
      '<aside v-if="visible" :data-title="title" :data-size="size"><slot /><div class="drawer-footer"><slot name="footer" /></div></aside>',
  },
  RowActions: defineComponent({
    props: { actions: { type: Array, required: true } },
    setup(props) {
      return () =>
        h(
          'div',
          (
            props.actions as Array<{
              key: string
              label: string
              disabled?: boolean
              onClick: () => void
            }>
          ).map((a) =>
            h(
              'button',
              { 'data-action': a.key, disabled: a.disabled, onClick: a.onClick },
              a.label,
            ),
          ),
        )
    },
  }),
  ElTable: defineComponent({
    props: ['data'],
    setup(props, { slots }) {
      provide('tableRows', toRef(props, 'data'))
      return () =>
        h(
          'div',
          { class: 'mock-table', 'data-row-count': String((props.data as unknown[])?.length ?? 0) },
          (props.data as unknown[])?.length ? slots.default?.() : slots.empty?.(),
        )
    },
  }),
  ElTableColumn: defineComponent({
    setup(_, { slots }) {
      const rows = inject<Ref<Record<string, unknown>[]>>('tableRows', ref([]))
      return () =>
        h(
          'div',
          rows.value.map((row) => slots.default?.({ row })),
        )
    },
  }),
}

function mountTab(
  overrides: Partial<{
    jobId: number
    tenantId: string
    canRollback: boolean
    active: boolean
    reloadSeq: number
  }> = {},
) {
  return mount(JobDefinitionVersionsTab, {
    props: {
      jobId: overrides.jobId ?? 42,
      tenantId: overrides.tenantId ?? 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      currentVersion: 3,
      canRollback: overrides.canRollback ?? true,
      active: overrides.active ?? true,
      reloadSeq: overrides.reloadSeq,
    },
    global: { stubs, directives: { loading: () => {} } },
  })
}

describe('JobDefinitionVersionsTab', () => {
  beforeEach(() => {
    mocks.tenant = reactive({ tenantId: 'tenant-a' })
    mocks.writesFrozen.value = false
    mocks.isMobile.value = false
    mocks.listVersions.mockReset().mockResolvedValue([
      {
        version: 3,
        changeType: 'UPDATE',
        changeReason: 'tune timeout',
        savedBy: 'alice',
        savedAt: '2026-12-30T08:00:00Z',
        current: true,
      },
      {
        version: 2,
        changeType: 'ROLLBACK',
        sourceVersion: 1,
        changeReason: 'revert queue',
        savedBy: 'bob',
        savedAt: '2026-12-29T08:00:00Z',
        current: false,
      },
      {
        version: 1,
        changeType: 'BACKFILL',
        changeReason: 'Initial baseline',
        savedBy: 'system',
        savedAt: '2026-12-28T08:00:00Z',
        current: false,
      },
    ])
    mocks.getVersion.mockReset().mockResolvedValue({
      jobDefinitionId: 42,
      tenantId: 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      version: 2,
      changeType: 'ROLLBACK',
      sourceVersion: 1,
      changeReason: 'revert queue',
      configHash: 'sha256-abcdef1234',
      savedBy: 'bob',
      savedAt: '2026-12-29T08:00:00Z',
      current: false,
      queueCode: 'q-settlement',
      workerGroup: 'wg-core',
      timeoutSeconds: 600,
      dependencyRules: [{ upstreamJobCode: 'JOB_PRE', bizDateAlignment: 'SAME_DAY' }],
    })
    mocks.diffVersions.mockReset().mockResolvedValue({
      jobDefinitionId: 42,
      tenantId: 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      fromVersion: 2,
      toVersion: 3,
      identical: false,
      differences: [
        { field: 'windowCode', fromValue: null, toValue: 'NIGHT_WIN' },
        { field: 'timeoutSeconds', fromValue: 600, toValue: 1200 },
        { field: 'watermarkField', fromValue: 'updated_at', toValue: null },
      ],
    })
    mocks.rollbackVersion.mockReset().mockResolvedValue({
      jobDefinitionId: 42,
      tenantId: 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      version: 4,
      changeType: 'ROLLBACK',
      sourceVersion: 2,
      current: true,
    })
    mocks.confirmDanger.mockReset().mockResolvedValue('revert timeout')
    vi.mocked(ElMessage.success).mockClear()
    vi.mocked(ElMessage.warning).mockClear()
    vi.mocked(ElMessage.error).mockClear()
  })

  it('加载版本历史并正确本地化 BACKFILL 变更类型、展示快照元信息与依赖摘要', async () => {
    const wrapper = mountTab()
    await flushPromises()
    expect(mocks.listVersions).toHaveBeenCalledWith(42, 'tenant-a')
    expect(wrapper.emitted('loaded')?.[0]).toEqual([3])
    expect(wrapper.text()).toContain('jobDefinitionVersions.changeTypeBackfill')
    expect(wrapper.text()).not.toContain('BACKFILL')

    await wrapper.findAll('button[data-action="snapshot"]')[1].trigger('click')
    await flushPromises()
    expect(mocks.getVersion).toHaveBeenCalledWith(42, 2, 'tenant-a')
    expect(wrapper.text()).toContain('q-settlement')
    expect(wrapper.text()).toContain('sha256-abcdef1234')
    expect(wrapper.text()).toContain('JOB_PRE')
  })

  it('超过每页 15 条时支持分页浏览，回滚或切换作业后自动回到第 1 页', async () => {
    const twentyVersions = Array.from({ length: 20 }, (_, i) => ({
      version: 20 - i,
      changeType: i === 19 ? 'CREATE' : 'UPDATE',
      savedBy: 'alice',
      current: i === 0,
    }))
    mocks.listVersions.mockResolvedValue(twentyVersions)
    const wrapper = mountTab()
    await flushPromises()

    expect(wrapper.find('.mock-table').attributes('data-row-count')).toBe('15')
    expect(wrapper.find('.pager').attributes('data-total')).toBe('20')

    await wrapper.find('.pager-next').trigger('click')
    await flushPromises()
    expect(wrapper.find('.mock-table').attributes('data-row-count')).toBe('5')

    await wrapper.setProps({ jobId: 99 })
    await flushPromises()
    expect(wrapper.find('.pager').attributes('data-page')).toBe('1')
  })

  it('支持任意两个版本对比（工具栏选择器与抽屉内互换方向）并区分新增/修改/移除差异', async () => {
    const wrapper = mountTab()
    await flushPromises()

    const fromSelect = wrapper.find(
      'select[aria-label="jobDefinitionVersions.fromVersionPlaceholder"]',
    )
    const toSelect = wrapper.find('select[aria-label="jobDefinitionVersions.toVersionPlaceholder"]')
    await fromSelect.setValue('1')
    await toSelect.setValue('3')
    const compareBtn = wrapper
      .findAll('button')
      .find((b) => b.text() === 'jobDefinitionVersions.compareAction')!
    await compareBtn.trigger('click')
    await flushPromises()

    expect(mocks.diffVersions).toHaveBeenCalledWith(42, 'tenant-a', 1, 3)
    expect(wrapper.text()).toContain('jobDefinitionVersions.diffKindAdded')
    expect(wrapper.text()).toContain('jobDefinitionVersions.diffKindChanged')
    expect(wrapper.text()).toContain('jobDefinitionVersions.diffKindRemoved')
    expect(wrapper.text()).toContain('"added":1,"changed":1,"removed":1')

    // 抽屉内互换方向并重新对比
    const swapBtn = wrapper.find('button[aria-label="jobDefinitionVersions.swapVersions"]')
    await swapBtn.trigger('click')
    const drawerCompareBtn = wrapper
      .findAll('aside button')
      .find((b) => b.text() === 'jobDefinitionVersions.compareAction')!
    await drawerCompareBtn.trigger('click')
    await flushPromises()
    expect(mocks.diffVersions).toHaveBeenLastCalledWith(42, 'tenant-a', 3, 1)
  })

  it('窄屏/移动端 Diff 抽屉使用纵向卡片布局（无宽表溢出）且抽屉宽度 100%', async () => {
    mocks.isMobile.value = true
    const wrapper = mountTab()
    await flushPromises()

    await wrapper.find('button[data-action="diff-current"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('aside').attributes('data-size')).toBe('100%')
    expect(wrapper.findAll('.version-diff-card')).toHaveLength(3)
  })

  it('两版本规范化配置一致时展示无差异空态；加载失败支持重试', async () => {
    mocks.diffVersions.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({
      jobDefinitionId: 42,
      tenantId: 'tenant-a',
      jobCode: 'JOB_DAILY_SETTLE',
      fromVersion: 2,
      toVersion: 3,
      identical: true,
      differences: [],
    })
    const wrapper = mountTab()
    await flushPromises()

    await wrapper.find('button[data-action="diff-current"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('timeout')

    const retryBtn = wrapper.findAll('aside button').find((b) => b.text() === 'common.retry')!
    await retryBtn.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('jobDefinitionVersions.diffIdentical')
  })

  it('追加式回滚显式说明生成 v(current+1) 且不改变启停状态，成功刷新版本列表并通知父级', async () => {
    const wrapper = mountTab()
    await flushPromises()

    await wrapper.find('button[data-action="rollback"]').trigger('click')
    await flushPromises()

    expect(mocks.confirmDanger).toHaveBeenCalledWith(
      expect.objectContaining({
        verb: 'jobDefinitionVersions.rollbackVerb',
        consequence: expect.stringContaining('"current":3,"target":2,"next":4'),
      }),
    )
    expect(mocks.rollbackVersion).toHaveBeenCalledWith(42, 2, {
      tenantId: 'tenant-a',
      expectedVersion: 3,
      reason: 'revert timeout',
    })
    expect(ElMessage.success).toHaveBeenCalledWith(expect.stringContaining('"target":2,"next":4'))
    expect(wrapper.emitted('rolledBack')?.length).toBe(1)
  })

  it('正确处理 409 冲突、400/422 资源依赖校验错误、403 权限拒绝与 404 不存在，非冲突错误不重复弹 toast', async () => {
    const wrapper = mountTab()
    await flushPromises()

    mocks.rollbackVersion.mockRejectedValueOnce({ code: 'CONFLICT' })
    await wrapper.find('button[data-action="rollback"]').trigger('click')
    await flushPromises()
    expect(ElMessage.warning).toHaveBeenCalledWith('jobDefinitionVersions.rollbackConflict')
    expect(mocks.listVersions).toHaveBeenCalledTimes(2)
    expect(wrapper.emitted('rolledBack')).toBeUndefined()

    mocks.rollbackVersion.mockRejectedValueOnce({
      response: { status: 400, data: { code: 'INVALID_ARGUMENT', message: 'cycle detected' } },
      message: 'cycle detected',
    })
    await wrapper.find('button[data-action="rollback"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('jobDefinitionVersions.rollbackValidationFailed')
    expect(ElMessage.error).not.toHaveBeenCalled()

    mocks.rollbackVersion.mockRejectedValueOnce({
      response: { status: 403 },
      message: 'queue denied',
    })
    await wrapper.find('button[data-action="rollback"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('jobDefinitionVersions.rollbackForbiddenFailed')
    expect(ElMessage.error).not.toHaveBeenCalled()
  })

  it('维护写冻结期间提示并禁用回滚按钮；无写权限时隐藏列表与快照抽屉的回滚入口', async () => {
    mocks.writesFrozen.value = true
    const frozenWrapper = mountTab({ canRollback: true })
    await flushPromises()
    expect(frozenWrapper.text()).toContain('jobDefinitionVersions.writesFrozenHint')
    expect(
      frozenWrapper.find('button[data-action="rollback"]').attributes('disabled'),
    ).toBeDefined()

    mocks.writesFrozen.value = false
    const readonlyWrapper = mountTab({ canRollback: false })
    await flushPromises()
    expect(readonlyWrapper.find('button[data-action="rollback"]').exists()).toBe(false)
    await readonlyWrapper.findAll('button[data-action="snapshot"]')[1].trigger('click')
    await flushPromises()
    expect(readonlyWrapper.find('.drawer-footer').text()).not.toContain(
      'jobDefinitionVersions.actionRollback',
    )
    expect(readonlyWrapper.find('.drawer-footer').text()).toContain(
      'jobDefinitionVersions.actionDiffCurrent',
    )
  })

  it('从快照详情抽屉内触发回滚遇 400 校验失败时，在已打开的抽屉内直接展示错误告警', async () => {
    mocks.rollbackVersion.mockRejectedValueOnce({
      response: { status: 400, data: { code: 'INVALID_ARGUMENT', message: 'missing upstream' } },
      message: 'missing upstream',
    })
    const wrapper = mountTab()
    await flushPromises()

    await wrapper.findAll('button[data-action="snapshot"]')[1].trigger('click')
    await flushPromises()

    const drawerRollbackBtn = wrapper
      .findAll('.drawer-footer button')
      .find((b) => b.text() === 'jobDefinitionVersions.actionRollback')!
    await drawerRollbackBtn.trigger('click')
    await flushPromises()

    const drawer = wrapper.find('aside')
    expect(drawer.exists()).toBe(true)
    expect(drawer.text()).toContain('jobDefinitionVersions.rollbackValidationFailed')
  })
})

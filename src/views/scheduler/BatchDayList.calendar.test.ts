// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { onMounted, reactive, ref } from 'vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { i18n } from '@/locales'
import BatchDayList from './BatchDayList.vue'

const mocks = vi.hoisted(() => ({
  tenant: { tenantId: 'tenant-a', revision: 1 },
  canAccess: vi.fn<(role: string) => boolean>(() => false),
  queryBatchDays: vi.fn(),
  calendarMeta: null as unknown as ReturnType<typeof ref<Array<{ value: string; label: string }>>>,
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ path: '/scheduler/batch-days', query: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: () => false }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ canAccess: mocks.canAccess, hasPermission: () => false }),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => mocks.tenant }))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useMetaCalendarsQuery: () => {
    if (!mocks.calendarMeta) mocks.calendarMeta = ref<Array<{ value: string; label: string }>>([])
    return { data: mocks.calendarMeta }
  },
}))
vi.mock('@/composables/useTenantReload', () => ({
  useTenantReload: (load: () => Promise<void>) => onMounted(() => void load()),
}))
vi.mock('@/api/batchDays', () => ({
  queryBatchDays: (...args: unknown[]) => mocks.queryBatchDays(...args),
}))
vi.mock('@/utils/datetime', async (original) => ({
  ...(await original<typeof import('@/utils/datetime')>()),
  businessCalendarDate: () => new Date(2026, 10, 2),
}))

const originalLocale = i18n.global.locale.value
const sampleBatchDaysResponse = {
  items: [
    {
      bizDate: '2026-11-02',
      dayStatus: 'OPEN',
      successJobCount: 3,
      failedJobCount: 1,
      inFlightJobCount: 2,
      lateCount: 1,
    },
    {
      bizDate: '2026-11-03',
      dayStatus: 'FUTURE_STATUS',
      successJobCount: 0,
      failedJobCount: 0,
      inFlightJobCount: 0,
    },
    { bizDate: '2026-11-05', dayStatus: 'CLOSED' },
    { bizDate: '2026-11-06', dayStatus: null },
    { bizDate: '2026-11-07', dayStatus: 'SETTLED' },
  ],
}

afterEach(() => {
  i18n.global.locale.value = originalLocale
  mocks.tenant = reactive({ tenantId: 'tenant-a', revision: 1 })
  mocks.canAccess.mockReset().mockReturnValue(false)
  mocks.queryBatchDays.mockReset().mockResolvedValue(sampleBatchDaysResponse)
  if (mocks.calendarMeta) mocks.calendarMeta.value = []
})

async function renderCalendar(locale: 'zh-CN' | 'en-US') {
  mocks.queryBatchDays.mockResolvedValue(sampleBatchDaysResponse)
  i18n.global.locale.value = locale
  const wrapper = shallowMount(BatchDayList, {
    global: {
      plugins: [i18n],
      directives: { loading: {} },
      stubs: {
        PageContainer: { template: '<main><slot /></main>' },
        ListPageQueryBar: { name: 'ListPageQueryBar', template: '<div><slot /></div>' },
        ElTabs: { name: 'ElTabs', props: ['modelValue'], template: '<div><slot /></div>' },
        ElTabPane: { name: 'ElTabPane', props: ['label', 'name'], template: '<div />' },
        RouterLink: true,
      },
    },
  })
  await flushPromises()
  return wrapper
}

function dateCell(wrapper: Awaited<ReturnType<typeof renderCalendar>>, datePart: string) {
  const match = wrapper
    .findAll('button.batch-calendar__day')
    .find((cell) => cell.attributes('aria-label')?.includes(datePart))
  expect(match).toBeDefined()
  return match!
}

describe('批次日日历无障碍标签', () => {
  it('读出中文状态、未知状态、计数和无数据提示', async () => {
    const wrapper = await renderCalendar('zh-CN')
    expect(dateCell(wrapper, '2026年11月2日').attributes('aria-label')).toContain('开放')
    expect(dateCell(wrapper, '2026年11月2日').attributes('aria-label')).toContain(
      '成功 3 · 失败 1 · 运行 2',
    )
    expect(dateCell(wrapper, '2026年11月2日').attributes('aria-label')).toContain('超时 1')
    expect(dateCell(wrapper, '2026年11月3日').attributes('aria-label')).toContain('FUTURE_STATUS')
    expect(dateCell(wrapper, '2026年11月4日').attributes('aria-label')).toContain('暂无批次数据')
    expect(dateCell(wrapper, '2026年11月4日').attributes('disabled')).toBeDefined()
    expect(dateCell(wrapper, '2026年11月5日').attributes('aria-label')).toContain('关窗')
    expect(dateCell(wrapper, '2026年11月6日').attributes('aria-label')).toContain('未知')
    expect(dateCell(wrapper, '2026年11月7日').attributes('aria-label')).toContain('已结算')
    wrapper.unmount()
  })

  it('切换英文后读出对应本地化状态及无数据提示', async () => {
    const wrapper = await renderCalendar('zh-CN')
    i18n.global.locale.value = 'en-US'
    await flushPromises()
    expect(dateCell(wrapper, 'November 2, 2026').attributes('aria-label')).toContain('Open')
    expect(dateCell(wrapper, 'November 3, 2026').attributes('aria-label')).toContain(
      'FUTURE_STATUS',
    )
    expect(dateCell(wrapper, 'November 4, 2026').attributes('aria-label')).toContain(
      'No batch data',
    )
    expect(dateCell(wrapper, 'November 6, 2026').attributes('aria-label')).toContain('Unknown')
    expect(dateCell(wrapper, 'November 7, 2026').attributes('aria-label')).toContain('Settled')
    wrapper.unmount()
  })

  it('有重放权限时提供历史重放页签并以内嵌模式渲染工作台', async () => {
    mocks.canAccess.mockImplementation((role: string) => role === 'OPERATOR')
    const wrapper = await renderCalendar('zh-CN')
    const panes = wrapper.findAllComponents({ name: 'ElTabPane' })
    expect(panes.map((pane) => pane.props('name'))).toEqual(['calendar', 'table', 'replay'])

    mocks.queryBatchDays.mockClear()
    wrapper.getComponent({ name: 'ElTabs' }).vm.$emit('update:modelValue', 'replay')
    await flushPromises()

    expect(wrapper.findComponent({ name: 'ListPageQueryBar' }).exists()).toBe(false)
    const replay = wrapper.findComponent({ name: 'BatchDayReplay' })
    expect(replay.exists()).toBe(true)
    expect(replay.props('embedded')).toBe(true)
    expect(replay.props('defaultCalendarCode')).toBe('DEFAULT')
    expect(mocks.queryBatchDays).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('已缓存真实业务日历元数据首帧挂载时自动切换且不触发初始化顺序异常', async () => {
    if (!mocks.calendarMeta) mocks.calendarMeta = ref<Array<{ value: string; label: string }>>([])
    mocks.calendarMeta.value = [{ value: 'CN_BIZ', label: 'CN_BIZ' }]
    const wrapper = await renderCalendar('zh-CN')
    expect(mocks.queryBatchDays).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-a',
        calendarCode: 'CN_BIZ',
      }),
    )
    wrapper.unmount()
  })

  it('无租户时切换日历/表格视图不发查询、无报错并展示选租户空态', async () => {
    mocks.tenant = reactive({ tenantId: '', revision: 1 })
    const wrapper = shallowMount(BatchDayList, {
      global: {
        plugins: [i18n],
        directives: { loading: {} },
        stubs: {
          PageContainer: { template: '<main><slot /></main>' },
          ListPageQueryBar: { name: 'ListPageQueryBar', template: '<div><slot /></div>' },
          ElTabs: { name: 'ElTabs', props: ['modelValue'], template: '<div><slot /></div>' },
          ElTabPane: { name: 'ElTabPane', props: ['label', 'name'], template: '<div />' },
          EmptyState: {
            props: ['description'],
            template: '<div class="empty-state-stub">{{ description }}</div>',
          },
          RouterLink: true,
        },
      },
    })
    await flushPromises()
    wrapper.getComponent({ name: 'ElTabs' }).vm.$emit('update:modelValue', 'table')
    await flushPromises()

    expect(mocks.queryBatchDays).not.toHaveBeenCalled()
    expect(wrapper.get('.empty-state-stub').text()).toBe(
      i18n.global.t('apiError.selectTenantFirst'),
    )
    wrapper.unmount()
  })
})

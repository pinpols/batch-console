// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import ReportExportHub from './ReportExportHub.vue'

const mocks = vi.hoisted(() => ({
  permissions: new Set<string>(['ROLE_ADMIN']),
  openable: new Set<string>([
    '/monitor/job-instances',
    '/monitor/workflow-runs',
    '/observability/alerts',
    '/observability/audit',
    '/config/releases',
    '/config/management',
    '/config/tenant-package',
    '/scheduler/snapshot',
    '/workers/management',
    '/observability/outbox',
  ]),
  downloadReportExcel: vi.fn(),
  triggerExcelBlobDownload: vi.fn(),
  tenantPackageExport: vi.fn(),
  routerReplace: vi.fn(),
  route: { path: '/reports', query: {} as Record<string, string> },
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ replace: mocks.routerReplace }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/api/reports', () => ({
  downloadReportExcel: mocks.downloadReportExcel,
  triggerExcelBlobDownload: mocks.triggerExcelBlobDownload,
}))
vi.mock('@/api/tenantPackageExcel', () => ({
  tenantPackageExport: mocks.tenantPackageExport,
  resolveDownloadedFilename: (_blob: Blob, fallback: string) => fallback,
}))
vi.mock('@/api/dashboard', () => ({
  getDashboardJobStats: vi.fn().mockResolvedValue({ dailyTrend: [] }),
  getDashboardSlaCompliance: vi.fn().mockResolvedValue({ onTime: 0, totalWithSla: 0 }),
}))
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () => ({ tenantId: 'ta' }),
}))
vi.mock('@/composables/useTenantReload', () => ({
  useTenantReload: vi.fn(),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: (path: string) => mocks.openable.has(path) }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({ hasPermission: (perm: string) => mocks.permissions.has(perm) }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), error: vi.fn() },
}))

const stubs = {
  PageContainer: { template: '<div><slot /></div>' },
  RelatedPageLinks: { template: '<div />' },
  EmptyState: { template: '<div class="empty-state" />' },
  DateRangePresetPicker: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<div class="date-range-stub" />',
  },
  RouterLink: { props: ['to'], template: '<a class="router-link-stub"><slot /></a>' },
  ElTabs: { props: ['modelValue'], template: '<div><slot /></div>' },
  ElTabPane: { template: '<div />' },
  ElTag: { template: '<span><slot /></span>' },
  ElInput: { props: ['modelValue'], template: '<input />' },
  ElSelect: { props: ['modelValue'], template: '<select><slot /></select>' },
  ElOption: { template: '<option />' },
  ElButton: {
    props: ['loading', 'disabled'],
    emits: ['click'],
    template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
  },
}

function mountHub(query: Record<string, string> = { tab: 'exports' }) {
  mocks.route = reactive({ path: '/reports', query })
  return mount(ReportExportHub, {
    global: {
      stubs,
      directives: { loading: () => {} },
    },
  })
}

describe('ReportExportHub', () => {
  beforeEach(() => {
    mocks.permissions = new Set(['ROLE_ADMIN'])
    mocks.downloadReportExcel.mockReset().mockResolvedValue(undefined)
    mocks.triggerExcelBlobDownload.mockReset()
    mocks.tenantPackageExport.mockReset().mockResolvedValue(new Blob(['xlsx']))
    mocks.routerReplace.mockReset()
  })

  it('趋势页明确标注 7 日趋势与 8 日滚动 SLA 口径', async () => {
    const wrapper = mountHub({ tab: 'trend' })
    await flushPromises()
    expect(wrapper.find('.rp-trend__basis').text()).toBe('reportExportHub.trendWindowHint')
  })

  it('管理员角色可见全部 14 项报表，普通租户用户自动隐藏受限的密钥/操作审计/配置包', () => {
    const adminWrapper = mountHub()
    expect(adminWrapper.findAll('.report-card')).toHaveLength(14)

    mocks.permissions = new Set(['ROLE_TENANT_USER'])
    const userWrapper = mountHub()
    const keys = userWrapper.findAll('.report-card').map((el) => el.attributes('data-report-key'))
    expect(keys).toHaveLength(11)
    expect(keys).not.toContain('secrets')
    expect(keys).not.toContain('operation-audits')
    expect(keys).not.toContain('tenant-config-package')
  })

  it('深链 ?report=alerts&startDate&endDate 自动切到导出中心、高亮卡片并在下载时携带日期与 pageSize=500', async () => {
    const wrapper = mountHub({
      report: 'alerts',
      startDate: '2026-12-01',
      endDate: '2026-12-10',
    })
    await flushPromises()

    const card = wrapper.find('[data-report-key="alerts"]')
    expect(card.exists()).toBe(true)
    expect(card.classes()).toContain('report-card--focused')

    await card.find('button').trigger('click')
    await flushPromises()

    expect(mocks.downloadReportExcel).toHaveBeenCalledWith(
      'alerts',
      {
        tenantId: 'ta',
        pageSize: '500',
        startDate: '2026-12-01',
        endDate: '2026-12-10',
      },
      'alert-events.xlsx',
    )
  })

  it('操作审计导出在日期范围生效时转换并传递 ISO startTime/endTime', async () => {
    const wrapper = mountHub({
      report: 'operation-audits',
      startDate: '2026-12-01',
      endDate: '2026-12-10',
    })
    await flushPromises()

    const card = wrapper.find('[data-report-key="operation-audits"]')
    await card.find('button').trigger('click')
    await flushPromises()

    expect(mocks.downloadReportExcel).toHaveBeenCalledTimes(1)
    const [key, params, file] = mocks.downloadReportExcel.mock.calls[0]
    expect(key).toBe('operation-audits')
    expect(file).toBe('operation-audits.xlsx')
    expect(params.tenantId).toBe('ta')
    expect(params.pageSize).toBe('500')
    expect(params.startTime).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/)
    expect(params.endTime).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/)
  })

  it('租户完整配置包卡片复用 tenantPackageExport 触发下载', async () => {
    const wrapper = mountHub({ tab: 'exports' })
    const card = wrapper.find('[data-report-key="tenant-config-package"]')
    await card.find('button').trigger('click')
    await flushPromises()

    expect(mocks.tenantPackageExport).toHaveBeenCalledTimes(1)
    expect(mocks.triggerExcelBlobDownload).toHaveBeenCalledWith(
      expect.any(Blob),
      'tenant-config-package-ta.xlsx',
    )
  })
})

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import ElementPlus from 'element-plus'
import zhCN from '@/locales/zh-CN'
import WorkerFingerprintBoard from './WorkerFingerprintBoard.vue'
import boardSource from './WorkerFingerprintBoard.vue?raw'
import sectionCardSource from '../common/SectionCard.vue?raw'
import metricCardSource from '../common/MetricCard.vue?raw'
import workerManagementSource from '../../views/worker/WorkerManagement.vue?raw'
import configManagementSource from '../../views/system/ConfigManagement.vue?raw'
import maintenanceSource from '../../views/system/MaintenanceSettings.vue?raw'
import platformSettingsHubSource from '../../views/system/PlatformSettingsHub.vue?raw'
import defaultLayoutSource from '../../layout/DefaultLayout.vue?raw'

vi.mock('@/api/workerFingerprint', () => ({
  getWorkerFingerprintSummary: vi.fn().mockResolvedValue([]),
  listWorkerFingerprints: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => ({ tenantId: 'tenant-a' }) }))
vi.mock('@/composables/useAutoRefresh', () => ({ useAutoRefresh: () => {} }))

enableAutoUnmount(afterEach)

describe('Worker 版本 KPI 卡片与配置同步/维护设置布局契约', () => {
  it('嵌入态 WorkerFingerprintBoard 渲染 4 张真实 MetricCard，且仅通过直接子代选择器修饰外层 SectionCard', async () => {
    const wrapper = mount(WorkerFingerprintBoard, {
      props: { embedded: true },
      global: {
        plugins: [
          ElementPlus,
          createI18n({ legacy: false, locale: 'zh-CN', messages: { 'zh-CN': zhCN } }),
        ],
        stubs: {
          EmptyState: { template: '<div class="empty-stub" />' },
          ProTable: true,
        },
      },
    })
    await flushPromises()

    const cards = wrapper.findAll('.wfb-summary-card--embedded .wfb__metrics .metric-card')
    expect(cards).toHaveLength(4)
    expect(cards.every((card) => card.find(':scope > .el-card__body').exists())).toBe(true)

    expect(boardSource).toContain('.wfb-summary-card--embedded :deep(> .el-card__body)')
    expect(boardSource).toContain('.wfb-summary-card--fill :deep(> .el-card__body)')
    expect(boardSource).not.toMatch(/\.wfb-summary-card[^\n]*:deep\(\.el-card__body\)/)
    expect(boardSource).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))')
    expect(boardSource).toMatch(
      /@media\s*\(max-width:\s*1120px\)\s*\{[\s\S]*?\.wfb__metrics\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    )
    expect(boardSource).toMatch(
      /@media\s*\(max-width:\s*640px\)\s*\{[\s\S]*?\.wfb__metrics\s*\{[^}]*grid-template-columns:\s*1fr/,
    )
    expect(sectionCardSource).toContain('.section-card :deep(> .el-card__body)')
    expect(metricCardSource).toContain(
      'padding: var(--metric-card-py, 10px) var(--metric-card-px, 14px)',
    )
    expect(metricCardSource).toContain(
      'padding-inline-start: calc(var(--metric-card-px, 14px) + 3px)',
    )
    expect(workerManagementSource).toContain('hub-tabs-shell--wide-actions')
  })

  it('ConfigManagement 在 sync/releases 页签启用视口自适应 fit 链，MaintenanceSettings 与 DefaultLayout 约束横向与纵向溢出', () => {
    expect(configManagementSource).toContain(
      ":fit=\"activeTab === 'sync' || activeTab === 'releases'\"",
    )
    expect(configManagementSource).toContain('.config-mgmt--sync')
    expect(configManagementSource).toContain('.config-mgmt--releases')
    expect(maintenanceSource).toMatch(/\.mt-status\s*\{[^}]*margin:\s*0;/s)
    expect(maintenanceSource).toContain('@media (max-height: 860px) and (min-width: 961px)')
    expect(platformSettingsHubSource).toContain('gap: clamp(6px, 0.9dvh, 10px)')
    expect(defaultLayoutSource).toContain('.layout-main__body-view:has(.config-mgmt--sync)')
  })
})

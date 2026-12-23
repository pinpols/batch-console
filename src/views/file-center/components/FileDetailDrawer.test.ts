// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import FileDetailDrawer from './FileDetailDrawer.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

describe('FileDetailDrawer 关联排障入口', () => {
  it('展示文件状态、链路 ID 与关联作业运行直达链接', () => {
    const wrapper = mount(FileDetailDrawer, {
      props: {
        visible: true,
        isMobile: false,
        detail: {
          id: 101,
          tenantId: 'ta',
          fileName: 'orders.csv',
          mimeType: 'text/csv',
          storageType: 'S3',
          storageBucket: 'batch',
          storagePath: '/ta/orders.csv',
        },
        record: {
          id: 101,
          tenantId: 'ta',
          bizType: 'ORDERS',
          fileName: 'orders.csv',
          fileStatus: 'RECEIVED',
          bizDate: '2026-12-23',
          traceId: 'trc-file-0001',
          createdAt: '2026-12-23T01:00:00Z',
          updatedAt: '2026-12-23T01:00:00Z',
        },
      },
      global: {
        stubs: {
          DetailDrawer: { template: '<div><slot /></div>' },
          ElDescriptions: { template: '<div><slot /></div>' },
          ElDescriptionsItem: { template: '<div><slot /></div>' },
          JobInstanceDiagnosisPanel: true,
          JsonPreview: true,
          CopyableText: true,
          StatusTag: { props: ['value'], template: '<span class="status-stub">{{ value }}</span>' },
          RouterLink: {
            props: ['to'],
            template: '<a class="router-link-stub" :data-to="JSON.stringify(to)"><slot /></a>',
          },
        },
      },
    })

    expect(wrapper.find('.status-stub').text()).toBe('RECEIVED')
    const links = wrapper.findAll('.router-link-stub').map((node) => node.attributes('data-to'))
    expect(links).toContain(
      JSON.stringify({ path: '/observability/trace', query: { traceId: 'trc-file-0001' } }),
    )
    expect(links).toContain(
      JSON.stringify({
        path: '/monitor/job-instances',
        query: { bizDate: '2026-12-23', traceId: 'trc-file-0001' },
      }),
    )
  })
})

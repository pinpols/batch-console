// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ExportCenterLink from './ExportCenterLink.vue'

const mocks = vi.hoisted(() => ({
  openable: new Set<string>(),
  push: vi.fn(),
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mocks.push }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: (path: string) => mocks.openable.has(path) }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

const ElTooltip = { template: '<div><slot /></div>' }
const ElButton = {
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
}

describe('ExportCenterLink', () => {
  beforeEach(() => {
    mocks.openable = new Set(['/reports'])
    mocks.push.mockReset()
  })

  it('无报表中心权限时不渲染入口按钮', () => {
    mocks.openable = new Set()
    const wrapper = mount(ExportCenterLink, {
      props: { report: 'alerts' },
      global: { stubs: { ElTooltip, ElButton } },
    })
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('点击后携带 report 与可选日期范围跳转至导出中心', async () => {
    const wrapper = mount(ExportCenterLink, {
      props: { report: 'alerts', startDate: '2026-12-01', endDate: '2026-12-10' },
      global: { stubs: { ElTooltip, ElButton } },
    })
    await wrapper.find('button').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({
      path: '/reports',
      query: {
        tab: 'exports',
        report: 'alerts',
        startDate: '2026-12-01',
        endDate: '2026-12-10',
      },
    })
  })
})

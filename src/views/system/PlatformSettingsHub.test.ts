// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PlatformSettingsHub from './PlatformSettingsHub.vue'

const state = vi.hoisted(() => ({
  replace: vi.fn(),
  query: {} as Record<string, unknown>,
  allowedPaths: new Set<string>(),
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: state.query }),
  useRouter: () => ({ replace: state.replace }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({ canOpenPath: (path: string) => state.allowedPaths.has(path) }),
}))

const slot = { template: '<div><slot /></div>' }

function mountHub() {
  return mount(PlatformSettingsHub, {
    global: {
      stubs: {
        PageContainer: slot,
        PageHeader: true,
        SectionCard: slot,
        EmptyState: {
          props: ['description'],
          template: '<div class="empty">{{ description }}</div>',
        },
        ElTabs: {
          props: ['modelValue'],
          template: '<div class="tabs" :data-active="modelValue"><slot /></div>',
        },
        ElTabPane: {
          props: ['label', 'name'],
          template: '<div class="tab-pane" :data-name="name">{{ label }}</div>',
        },
      },
    },
  })
}

describe('PlatformSettingsHub 页内 Tab 权限与路由同步', () => {
  beforeEach(() => {
    state.replace.mockReset()
    state.query = {}
    state.allowedPaths = new Set()
  })

  it('平台管理员可见合并后的 3 个一级页签，并兼容 ?tab=tags 旧深链直达基础配置分栏', () => {
    state.query = { tab: 'tags' }
    state.allowedPaths = new Set([
      '/system/parameters',
      '/system/tags',
      '/system/atomic-task-types',
      '/system/maintenance',
      '/ops/shard-catalog',
    ])
    const wrapper = mountHub()
    const panes = wrapper.findAll('.tab-pane')
    expect(panes).toHaveLength(3)
    expect(panes.map((node) => node.attributes('data-name'))).toEqual([
      'general',
      'atomic-task-types',
      'maintenance',
    ])
    expect(wrapper.find('.tabs').attributes('data-active')).toBe('general')
  })

  it('租户管理员仅可见基础配置（含标签管理）与原子节点配置两个页签', () => {
    state.allowedPaths = new Set(['/system/tags', '/system/atomic-task-types'])
    const wrapper = mountHub()
    const titles = wrapper.findAll('.tab-pane').map((node) => node.text())
    expect(titles).toEqual(['platformSettingsHub.tabGeneral', 'page.systemAtomicTaskTypes.title'])
    expect(wrapper.find('.tabs').attributes('data-active')).toBe('general')
  })

  it('审计员与租户用户无权项时展示空态', () => {
    const wrapper = mountHub()
    expect(wrapper.findAll('.tab-pane')).toHaveLength(0)
    expect(wrapper.find('.empty').text()).toBe('platformSettingsHub.emptyDescription')
  })
})

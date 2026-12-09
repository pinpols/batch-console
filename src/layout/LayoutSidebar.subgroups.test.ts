// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LayoutSidebar from './LayoutSidebar.vue'
import { navigationGroups, type NavigationGroup } from '@/constants/navigation'

const state = vi.hoisted(() => ({
  collapsed: false,
  visibleGroups: [] as NavigationGroup[],
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({
    path: '/scheduler/snapshot',
    query: {},
    meta: { activeMenu: '/scheduler/snapshot' },
  }),
  useRouter: () => ({ resolve: () => ({ matched: [] }) }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => true }),
}))
vi.mock('@/composables/useResponsive', () => ({
  useResponsive: () => ({ isCompact: ref(false) }),
}))
vi.mock('@/stores/app', () => ({
  useAppStore: () => ({
    get sidebarCollapsed() {
      return state.collapsed
    },
    setSidebarCollapsed: (v: boolean) => {
      state.collapsed = v
    },
    toggleSidebar: () => {
      state.collapsed = !state.collapsed
    },
    maintenance: { active: false, readOnly: false },
    isDegraded: false,
  }),
}))
vi.mock('@/stores/permission', () => ({
  usePermissionStore: () => ({
    get visibleGroups() {
      return state.visibleGroups
    },
  }),
}))

function mountSidebar() {
  return mount(LayoutSidebar, {
    global: {
      stubs: {
        ElAside: { template: '<aside><slot /></aside>' },
        ElIcon: { template: '<span><slot /></span>' },
        ElTooltip: { template: '<span><slot /></span>' },
        ElPopover: {
          template: '<div class="el-popover-stub"><slot name="reference" /><slot /></div>',
        },
        BatchMark: true,
        RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
      },
    },
  })
}

describe('LayoutSidebar 调度资源分组小标题', () => {
  beforeEach(() => {
    state.collapsed = false
    state.visibleGroups = navigationGroups
  })

  it('在调度资源组内用细分隔线区分运行态与资源规则，不额外渲染文字小标题', () => {
    const wrapper = mountSidebar()
    expect(wrapper.findAll('.nav__subgroup-title')).toHaveLength(0)
    expect(wrapper.findAll('.nav__subgroup-divider')).toHaveLength(1)
  })

  it('租户管理员视图下不包含批次窗口、资源队列和租户配额', () => {
    const scheduling = navigationGroups.find((g) => g.key === 'scheduling')!
    const tenantAdminScheduling = {
      ...scheduling,
      children: scheduling.children.filter(
        (item) =>
          item.minRole !== 'ADMIN' &&
          (!item.authorities || item.authorities.includes('ROLE_TENANT_ADMIN')),
      ),
    }
    state.visibleGroups = [tenantAdminScheduling]
    const wrapper = mountSidebar()
    const hrefs = wrapper.findAll('a').map((a) => a.attributes('href'))
    expect(hrefs).toContain('/governance/calendars')
    expect(hrefs).not.toContain('/governance/windows')
    expect(hrefs).not.toContain('/governance/queues')
    expect(hrefs).not.toContain('/governance/quota')
    const govAnchor = wrapper.find('a.nav__item[href="/governance/calendars"]')
    expect(govAnchor.text()).toContain('page.governanceCalendars.title')
  })

  it('多子页 Hub 菜单项在侧栏悬浮浮层中提供二级直达链接，队列与日历按角色动态命名', () => {
    const wrapper = mountSidebar()
    const hrefs = wrapper.findAll('.nav-subflyout__item').map((a) => a.attributes('href'))
    expect(hrefs).toContain('/ops/summary?tab=attention')
    expect(hrefs).toContain('/reports?tab=exports')
    expect(hrefs).toContain('/observability/outbox?tab=delivery')
    expect(hrefs).toContain('/scheduler/snapshot?tab=queues')
    expect(hrefs).toContain('/scheduler/snapshot?tab=waits')
    expect(hrefs).toContain('/system/notifications?tab=webhooks')
    expect(hrefs).toContain('/system/settings?tab=general&section=tags')
    expect(hrefs).toContain('/governance/queues')
    expect(hrefs).toContain('/governance/windows')
    expect(hrefs).toContain('/governance/calendars')

    const govAnchor = wrapper.find('a.nav__item[href="/governance/calendars"]')
    expect(govAnchor.text()).toContain('nav.menuSchedulingRules')
  })

  it('键盘 focus 打开多子页 Hub 浮层，按 Escape 关闭', async () => {
    const wrapper = mountSidebar()
    const hubLink = wrapper.find('.nav__item--hub')
    expect(hubLink.attributes('aria-haspopup')).toBe('menu')
    expect(hubLink.attributes('aria-expanded')).toBe('false')

    await hubLink.trigger('focus')
    expect(hubLink.attributes('aria-expanded')).toBe('true')

    await hubLink.trigger('keydown', { key: 'Escape' })
    expect(hubLink.attributes('aria-expanded')).toBe('false')
  })
})

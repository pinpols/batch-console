// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LayoutSidebar from './LayoutSidebar.vue'
import { navigationGroups, type NavigationGroup } from '@/constants/navigation'

const collapsedRef = ref(false)
const state = vi.hoisted(() => ({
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
      return collapsedRef.value
    },
    setSidebarCollapsed: (v: boolean) => {
      collapsedRef.value = v
    },
    toggleSidebar: () => {
      collapsedRef.value = !collapsedRef.value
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
    collapsedRef.value = false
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
    expect(hrefs).toContain('/system/notifications?tab=deliveryLogs')
    expect(hrefs).not.toContain('/system/notifications?tab=webhooks')
    expect(hrefs).toContain('/system/settings?tab=tags')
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

  it('鼠标离开至主内容区或点击外部后自动收起子菜单浮层，鼠标点击回焦不再误弹出', async () => {
    vi.useFakeTimers()
    try {
      const wrapper = mountSidebar()
      const hubLink = wrapper.find('.nav__item--hub')

      await hubLink.trigger('mouseenter')
      vi.advanceTimersByTime(130)
      await wrapper.vm.$nextTick()
      expect(hubLink.attributes('aria-expanded')).toBe('true')

      // 鼠标移入页面外部区域并持续移动，140ms 后必须收起且不被连续 pointermove 重置计时
      document.dispatchEvent(new Event('pointermove', { bubbles: true }))
      vi.advanceTimersByTime(80)
      document.dispatchEvent(new Event('pointermove', { bubbles: true }))
      vi.advanceTimersByTime(80)
      await wrapper.vm.$nextTick()
      expect(hubLink.attributes('aria-expanded')).toBe('false')

      // 鼠标点击外部或点击菜单项产生的 focus 不应重新弹出浮层
      document.dispatchEvent(new Event('pointerdown', { bubbles: true }))
      await hubLink.trigger('focus')
      expect(hubLink.attributes('aria-expanded')).toBe('false')

      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('侧栏左右收缩时自动收起全部分组并隐藏组箭头，点击分组图标保持收缩并在右侧弹出子菜单浮层', async () => {
    const wrapper = mountSidebar()
    await wrapper.get('.sidebar-foot__toggle').trigger('click')

    expect(collapsedRef.value).toBe(true)
    expect(wrapper.find('.nav__collapsed-groups-toggle').exists()).toBe(false)
    expect(wrapper.findAll('.nav__chevron')).toHaveLength(0)
    const groupButtons = wrapper.findAll('.nav__group-hd')
    expect(groupButtons.length).toBeGreaterThan(0)
    for (const btn of groupButtons) {
      expect(btn.attributes('aria-expanded')).toBe('false')
    }

    await groupButtons[0].trigger('click')
    expect(collapsedRef.value).toBe(true)
    expect(wrapper.findAll('.nav__group-hd')[0].attributes('aria-expanded')).toBe('true')
    // 再次点击同组图标收起浮层
    await wrapper.findAll('.nav__group-hd')[0].trigger('click')
    expect(wrapper.findAll('.nav__group-hd')[0].attributes('aria-expanded')).toBe('false')
  })
})

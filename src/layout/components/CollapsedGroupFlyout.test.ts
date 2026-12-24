// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { defineComponent, markRaw } from 'vue'
import { mount } from '@vue/test-utils'
import type { NavigationGroup, NavigationItem } from '@/constants/navigation'
import CollapsedGroupFlyout from './CollapsedGroupFlyout.vue'

const StubIcon = markRaw(defineComponent({ template: '<svg data-testid="stub-icon" />' }))

const ElPopoverStub = defineComponent({
  name: 'ElPopover',
  props: { visible: Boolean },
  template: '<div class="popover-stub"><slot name="reference" /><div v-if="visible" class="popover-body"><slot /></div></div>',
})

const ElIconStub = defineComponent({
  name: 'ElIcon',
  template: '<span class="el-icon-stub"><slot /></span>',
})

const RouterLinkStub = defineComponent({
  name: 'RouterLink',
  props: { to: { type: String, required: true } },
  template: '<a :href="to"><slot /></a>',
})

const sampleGroup: NavigationGroup = {
  key: 'monitor',
  title: '运行监控',
  icon: StubIcon,
  children: [],
}

const sampleSections: Array<{ key?: string; items: NavigationItem[] }> = [
  {
    key: 'runs',
    items: [
      { path: '/jobs/runs', title: '作业运行', icon: StubIcon },
      { path: '/workflows/runs', title: '工作流运行' },
    ],
  },
  {
    key: 'diag',
    items: [{ path: '/diagnosis/trace', title: '链路诊断' }],
  },
]

function mountFlyout(overrides?: { visible?: boolean; activeMenu?: string | null; isActiveGroup?: boolean }) {
  return mount(CollapsedGroupFlyout, {
    props: {
      group: sampleGroup,
      groupTitle: '运行监控',
      sections: sampleSections,
      activeMenu: overrides?.activeMenu ?? '/jobs/runs',
      isActiveGroup: overrides?.isActiveGroup ?? true,
      visible: overrides?.visible ?? true,
      resolveItemTitle: (item: NavigationItem) => item.title,
    },
    global: {
      stubs: {
        ElPopover: ElPopoverStub,
        ElIcon: ElIconStub,
        RouterLink: RouterLinkStub,
      },
    },
  })
}

describe('CollapsedGroupFlyout 侧栏收缩态右侧浮层菜单', () => {
  it('按钮具备完整无障碍属性并在点击、悬停与键盘事件时派发对应信号', async () => {
    const wrapper = mountFlyout({ visible: false, isActiveGroup: true })
    const btn = wrapper.get('button.nav__group-hd.is-collapsed')

    expect(btn.attributes('aria-label')).toBe('运行监控')
    expect(btn.attributes('aria-haspopup')).toBe('menu')
    expect(btn.attributes('aria-expanded')).toBe('false')
    expect(btn.classes()).toContain('is-active-group')

    await btn.trigger('click')
    await btn.trigger('mouseenter')
    await btn.trigger('mouseleave')
    await btn.trigger('keydown', { key: 'ArrowRight' })
    await btn.trigger('keydown', { key: 'Escape' })

    expect(wrapper.emitted('toggle')).toHaveLength(1)
    expect(wrapper.emitted('enter')).toHaveLength(1)
    expect(wrapper.emitted('leave')).toHaveLength(1)
    expect(wrapper.emitted('open-now')).toHaveLength(1)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('浮层展开时渲染分组标题、分段分隔线、激活态高亮，并在悬停/点击子项时派发预取与关闭', async () => {
    const wrapper = mountFlyout({ visible: true, activeMenu: '/jobs/runs' })

    expect(wrapper.get('.nav-subflyout__head').text()).toBe('运行监控')
    expect(wrapper.findAll('[role="separator"]')).toHaveLength(1)

    const items = wrapper.findAll('a.nav-subflyout__item')
    expect(items).toHaveLength(3)
    expect(items[0]?.classes()).toContain('is-active')
    expect(items[1]?.classes()).not.toContain('is-active')

    await items[2]!.trigger('mouseenter')
    expect(wrapper.emitted('prefetch')?.[0]).toEqual(['/diagnosis/trace'])

    await items[2]!.trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})

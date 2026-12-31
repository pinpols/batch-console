// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computeAutoFitPlan, type AutoFitColumnInput } from './proTableAutoFit'
import ProTable from './ProTable.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))
vi.mock('vue-router', () => ({ useRoute: () => ({ path: '/monitor/job-instances' }) }))

function makeCol(overrides: Partial<AutoFitColumnInput> & { key: string }): AutoFitColumnInput {
  return {
    type: 'default',
    fixed: false,
    origWidth: null,
    origMinWidth: 80,
    userLockedWidth: null,
    headerWidth: 72,
    contentWidth: 0,
    isActionColumn: false,
    ...overrides,
  }
}

describe('computeAutoFitPlan 全局智能列宽算法', () => {
  it('极窄固定 ID 列（64px）按表头与 5 位数字实测自动兜底，不截断不折行', () => {
    const plan = computeAutoFitPlan(1400, [
      makeCol({ key: 'id', origWidth: 64, headerWidth: 78, contentWidth: 84 }),
      makeCol({ key: 'workflow', origMinWidth: 172, headerWidth: 72, contentWidth: 420 }),
      makeCol({ key: 'actions', origWidth: 104, isActionColumn: true, fixed: 'right' }),
    ])

    expect(plan.overflowScroll).toBe(false)
    const idCol = plan.items.find((i) => i.key === 'id')
    expect(idCol?.width).toBeGreaterThanOrEqual(84)
    expect(idCol?.isPrimaryFlex).toBe(false)
    const wfCol = plan.items.find((i) => i.key === 'workflow')
    expect(wfCol?.isPrimaryFlex).toBe(true)
  })

  it('1920px 大屏下短内容弹性列（如「已结束」）封顶，把空间优先给长文本列（工作流名称+编码）', () => {
    const plan = computeAutoFitPlan(1660, [
      makeCol({ key: 'id', origWidth: 84, headerWidth: 76, contentWidth: 80 }),
      makeCol({ key: 'workflow', origMinWidth: 172, headerWidth: 72, contentWidth: 460 }),
      makeCol({ key: 'status', origWidth: 120, headerWidth: 64, contentWidth: 96 }),
      makeCol({ key: 'currentNodeCode', origMinWidth: 120, headerWidth: 84, contentWidth: 86 }),
      makeCol({ key: 'bizDate', origWidth: 120, headerWidth: 72, contentWidth: 112 }),
      makeCol({ key: 'startedAt', origWidth: 164, headerWidth: 64, contentWidth: 158 }),
      makeCol({ key: 'duration', origWidth: 72, headerWidth: 64, contentWidth: 62 }),
      makeCol({ key: 'actions', origWidth: 104, isActionColumn: true, fixed: 'right' }),
    ])

    const wfCol = plan.items.find((i) => i.key === 'workflow')
    const nodeCol = plan.items.find((i) => i.key === 'currentNodeCode')
    // 短内容列封顶，不白吃大屏留白
    expect(nodeCol?.width).toBeLessThanOrEqual(196)
    expect(nodeCol?.isPrimaryFlex).toBe(false)
    // 工作流长列拿到完整展示空间并作为主弹性列
    expect(wfCol?.width).toBeGreaterThanOrEqual(460)
    expect(wfCol?.isPrimaryFlex).toBe(true)
  })

  it('窄屏（总最小宽大于容器宽）保持横向滚动且仍兜底极窄 ID 列', () => {
    const plan = computeAutoFitPlan(600, [
      makeCol({ key: 'id', origWidth: 64, headerWidth: 78, contentWidth: 84 }),
      makeCol({ key: 'workflow', origMinWidth: 260, headerWidth: 72, contentWidth: 420 }),
      makeCol({ key: 'startedAt', origWidth: 168, headerWidth: 64, contentWidth: 160 }),
      makeCol({ key: 'actions', origWidth: 160, isActionColumn: true, fixed: 'right' }),
    ])

    expect(plan.overflowScroll).toBe(true)
    expect(plan.items.find((i) => i.key === 'id')?.width).toBe(84)
    expect(plan.items.find((i) => i.key === 'workflow')?.isPrimaryFlex).toBe(true)
  })

  it('用户手动拖拽过的列（userLockedWidth）严格锁定不被自动改写', () => {
    const plan = computeAutoFitPlan(1600, [
      makeCol({
        key: 'id',
        origWidth: 64,
        userLockedWidth: 150,
        headerWidth: 78,
        contentWidth: 84,
      }),
      makeCol({ key: 'name', origMinWidth: 160, headerWidth: 72, contentWidth: 320 }),
    ])

    expect(plan.items.find((i) => i.key === 'id')?.width).toBe(150)
  })

  it('单列超长文本（如 1400px 错误详情）按比例封顶，不挤占同表其他弹性主体列', () => {
    const plan = computeAutoFitPlan(1400, [
      makeCol({ key: 'id', origWidth: 80, headerWidth: 64, contentWidth: 72 }),
      makeCol({ key: 'name', origMinWidth: 160, headerWidth: 72, contentWidth: 320 }),
      makeCol({ key: 'errorMessage', origMinWidth: 180, headerWidth: 72, contentWidth: 1400 }),
      makeCol({ key: 'actions', origWidth: 140, isActionColumn: true, fixed: 'right' }),
    ])

    const nameCol = plan.items.find((i) => i.key === 'name')
    const errCol = plan.items.find((i) => i.key === 'errorMessage')
    expect(nameCol?.width).toBeGreaterThanOrEqual(320)
    expect(errCol?.width).toBeLessThanOrEqual(900)
  })
})

describe('ProTable showAbove 宽屏渐进补列', () => {
  const stubs = {
    ElTable: {
      template: '<div class="table"><slot /></div>',
    },
    ElButton: { template: '<button><slot /></button>' },
    ElPopover: { template: '<div><slot name="reference" /><slot /></div>' },
    ElCheckbox: { template: '<input type="checkbox" />' },
    TableSkeleton: { template: '<div />' },
    TablePagerBar: { template: '<div />' },
    ProPagination: { template: '<div />' },
    EmptyState: { template: '<div />' },
    ListEmptyState: { template: '<div />' },
  }

  it('1440px 默认容器宽度（<1320px）保持 defaultHidden 隐藏，1920px 宽屏（>=1560px）自动展开 showAbove 列', async () => {
    localStorage.clear()
    let mockWidth = 1160
    const origClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return mockWidth
      },
    })

    try {
      const wrapper = mount(ProTable, {
        props: {
          data: [{ id: 1 }],
          total: 1,
          page: 1,
          pageSize: 15,
          columnConfigId: 'test-show-above',
          columnDefs: [
            { key: 'jobCode', label: '作业编码' },
            { key: 'queueGroup', label: '队列', defaultHidden: true, showAbove: 'xl' },
            { key: 'instanceNo', label: '实例号', defaultHidden: true, showAbove: 'xxl' },
          ],
        },
        slots: {
          default: `<template #default="{ isColVisible }">
            <span v-if="isColVisible('jobCode')" class="col-jobCode" />
            <span v-if="isColVisible('queueGroup')" class="col-queueGroup" />
            <span v-if="isColVisible('instanceNo')" class="col-instanceNo" />
          </template>`,
        },
        global: { stubs },
      })

      await wrapper.vm.$nextTick()
      // 1440px 基准（表体 1160px < 1320px）：不破坏默认列集
      expect(wrapper.find('.col-jobCode').exists()).toBe(true)
      expect(wrapper.find('.col-queueGroup').exists()).toBe(false)
      expect(wrapper.find('.col-instanceNo').exists()).toBe(false)

      // 宽屏 1920px（表体 1640px >= 1560px）：自动补出 xl 与 xxl 工程列
      mockWidth = 1640
      window.dispatchEvent(new Event('resize'))
      await wrapper.vm.$nextTick()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('.col-queueGroup').exists()).toBe(true)
      expect(wrapper.find('.col-instanceNo').exists()).toBe(true)
    } finally {
      if (origClientWidth) {
        Object.defineProperty(HTMLElement.prototype, 'clientWidth', origClientWidth)
      }
    }
  })
})

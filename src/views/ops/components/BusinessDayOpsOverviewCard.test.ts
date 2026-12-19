// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import BusinessDayOpsOverviewCard from './BusinessDayOpsOverviewCard.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: {
    'zh-CN': {
      bizDayOps: {
        ariaLabel: '业务日运营总览',
        planned: '今日应办',
        notStarted: '未启动',
        waitingFiles: '今日等待中',
        slaAlert: 'SLA 预警',
        pendingEffective: '待生效',
        pendingReceipt: '已发未回执',
        readiness: '日结就绪',
      },
    },
  },
})

describe('BusinessDayOpsOverviewCard (O2 路由核对)', () => {
  it('全部 7 个运营卡片均跳转至已注册路由且携带精确筛选参数', async () => {
    const wrapper = mount(BusinessDayOpsOverviewCard, {
      props: {
        input: {
          plannedTotal: 10,
          notStarted: 1,
          waitingFiles: 2,
          slaAlertCount: 1,
          succeededPendingEffective: null,
          sentPendingReceipt: 2,
          completedEffective: null,
        },
      },
      global: { plugins: [i18n] },
    })

    const buttons = wrapper.findAll('button.bizday-ops-tile')
    expect(buttons).toHaveLength(7)

    const emittedRoutes: string[] = []
    for (const btn of buttons) {
      await btn.trigger('click')
    }
    const navEvents = wrapper.emitted('navigate') ?? []
    for (const args of navEvents) {
      emittedRoutes.push(String(args[0]))
    }

    expect(emittedRoutes).toEqual([
      '/monitor/job-instances',
      '/monitor/job-instances?statuses=CREATED,READY',
      '/monitor/job-instances?statuses=WAITING',
      '/observability/alerts',
      '/monitor/job-instances?statuses=SUCCESS',
      '/files/pipeline-obs?tab=dispatches&dispatchStatus=SENT&receiptStatus=PENDING',
      '/scheduler/batch-days',
    ])
    expect(emittedRoutes.some((r) => r.startsWith('/file-center/'))).toBe(false)
  })
})

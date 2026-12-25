// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AiWelcomeStarters from './AiWelcomeStarters.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params?.page ? `${key}:${params.page}` : key,
  }),
}))

describe('AiWelcomeStarters', () => {
  it('完整页展示 4 张预设卡，抽屉紧凑模式展示 3 张并支持当前页面上下文卡片置顶', async () => {
    const full = mount(AiWelcomeStarters)
    expect(full.findAll('.ai-starter-card')).toHaveLength(4)
    full.unmount()

    const drawer = mount(AiWelcomeStarters, {
      props: { compact: true, pageLabel: '作业运行' },
    })
    const cards = drawer.findAll('.ai-starter-card')
    expect(cards).toHaveLength(3)
    expect(cards[0].text()).toContain('aiChat.starterPageTitle:作业运行')

    await cards[0].trigger('click')
    expect(drawer.emitted('select')?.[0]).toEqual(['aiChat.starterPagePrompt:作业运行'])
    drawer.unmount()
  })

  it('移动端展示最多 3 张横向胶囊提问卡并隐藏副标题描述，工作流运行页优先展示「这次为什么没跑完」', async () => {
    const mobile = mount(AiWelcomeStarters, {
      props: {
        compact: true,
        mobile: true,
        scene: 'workflow-run',
        runId: 88,
        pageLabel: '工作流运行',
      },
    })
    expect(mobile.classes()).toContain('ai-welcome--mobile')
    const cards = mobile.findAll('.ai-starter-card')
    expect(cards).toHaveLength(3)
    expect(mobile.find('.ai-starter-card__desc').exists()).toBe(false)
    expect(cards[0].text()).toContain('aiChat.starterWfWhyTitle')

    await cards[0].trigger('click')
    expect(mobile.emitted('select')?.[0]).toEqual(['aiChat.starterWfWhyPromptWithId'])
    mobile.unmount()
  })

  it('桌面完整页传入实时信号时渲染优先级堆叠卡组，支持切卡并在点击前台卡后填入提问', async () => {
    const wrapper = mount(AiWelcomeStarters, {
      props: {
        liveSignals: {
          tenantId: 'ta',
          opsSummary: {
            tenantId: 'ta',
            pendingApprovals: 1,
            openAlerts: 3,
            criticalAlerts: 1,
            runningJobs: 2,
            failedJobs: 2,
            slaBreaches: 0,
            onlineWorkers: 4,
            drainingWorkers: 0,
            offlineWorkers: 1,
            outboxRetryBacklog: 0,
            outboxDeliveryFailures: 0,
          },
        },
      },
    })

    expect(wrapper.classes()).toContain('ai-welcome--deck')
    expect(wrapper.find('.ai-welcome__pulse').classes()).toContain('is-danger')
    expect(wrapper.find('.ai-deck-card.is-front').text()).toContain('aiChat.liveFailedJobsTitle')
    expect(wrapper.findAll('.ai-quick-pill')).toHaveLength(3)

    await wrapper.find('.ai-deck__nav-btn[aria-label="aiChat.liveDeckNext"]').trigger('click')
    expect(wrapper.find('.ai-deck-card.is-front').text()).toContain('aiChat.liveAlertsTitle')

    await wrapper.find('.ai-deck-card.is-front').trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual(['aiChat.liveAlertsPrompt'])
    wrapper.unmount()

    // 运行平稳态静默不打扰：不展示多余的「运行平稳」状态胶囊
    const healthyWrapper = mount(AiWelcomeStarters, {
      props: {
        liveSignals: {
          tenantId: 'ta',
          opsSummary: {
            tenantId: 'ta',
            pendingApprovals: 0,
            openAlerts: 0,
            criticalAlerts: 0,
            runningJobs: 0,
            failedJobs: 0,
            slaBreaches: 0,
            onlineWorkers: 2,
            drainingWorkers: 0,
            offlineWorkers: 0,
            outboxRetryBacklog: 0,
            outboxDeliveryFailures: 0,
          },
        },
      },
    })
    expect(healthyWrapper.find('.ai-welcome__pulse').exists()).toBe(false)
    healthyWrapper.unmount()
  })

  it('pageOnly 模式隐藏大标题区且仅展示当前页专属问题，普通紧凑模式按标题去重避免重复卡片', () => {
    const alertsOnly = mount(AiWelcomeStarters, {
      props: { compact: true, pageOnly: true, scene: 'alerts' },
    })
    expect(alertsOnly.find('.ai-welcome__hero').exists()).toBe(false)
    expect(alertsOnly.findAll('.ai-starter-card')).toHaveLength(2)
    expect(alertsOnly.text()).toContain('aiChat.starterAlertTriageTitle')
    alertsOnly.unmount()

    const opsCompact = mount(AiWelcomeStarters, {
      props: { compact: true, scene: 'ops-summary' },
    })
    const titles = opsCompact.findAll('.ai-starter-card__title').map((node) => node.text())
    expect(new Set(titles).size).toBe(titles.length)
    opsCompact.unmount()
  })
})

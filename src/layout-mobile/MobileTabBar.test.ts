// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import MobileTabBar from './MobileTabBar.vue'

const mocks = vi.hoisted(() => ({
  badges: null as unknown as {
    approvalsBadge: number
    alertsBadge: number
    jobsBadge: number
    failedJobs: number
    summaryBadge: number
  },
  route: null as unknown as { path: string },
}))

vi.mock('@/stores/mobileBadges', () => ({ useMobileBadgesStore: () => mocks.badges }))
vi.mock('@/stores/permission', () => ({
  usePermissionStore: () => ({
    visibleGroups: [
      {
        children: [
          { path: '/ops/summary' },
          { path: '/observability/alerts' },
          { path: '/approvals' },
          { path: '/monitor/job-instances' },
        ],
      },
    ],
  }),
}))
vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
}))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (k: string) => k }),
}))

enableAutoUnmount(afterEach)

beforeEach(() => {
  mocks.route = reactive({ path: '/m/ops/summary' })
  mocks.badges = reactive({
    approvalsBadge: 0,
    alertsBadge: 0,
    jobsBadge: 0,
    failedJobs: 0,
    summaryBadge: 0,
  })
})

function renderBar() {
  return mount(MobileTabBar, {
    global: {
      stubs: {
        RouterLink: {
          props: ['to'],
          template: '<a :href="to" class="router-link-stub"><slot /></a>',
        },
      },
    },
  })
}

describe('MobileTabBar 作业入口落点与角标一致性（IA-01 / IA-02）', () => {
  it('同时存在失败作业与 SLA 违约时，优先直达失败与部分失败列表，角标数字与红色语义保持一致', () => {
    mocks.badges.failedJobs = 3
    mocks.badges.jobsBadge = 2
    const wrapper = renderBar()
    const links = wrapper.findAll('a.router-link-stub')
    const jobsLink = links[3]
    expect(jobsLink.attributes('href')).toBe('/m/jobs?statuses=FAILED,PARTIAL_FAILED')
    const badge = jobsLink.get('.mobile-tab__badge')
    expect(badge.text()).toBe('3')
    expect(badge.classes()).toContain('mobile-tab__badge--danger')
  })

  it('无失败作业但存在 SLA 违约时，直达 SLA 违约列表并展示警告色 SLA 计数', () => {
    mocks.badges.failedJobs = 0
    mocks.badges.jobsBadge = 4
    const wrapper = renderBar()
    const jobsLink = wrapper.findAll('a.router-link-stub')[3]
    expect(jobsLink.attributes('href')).toBe('/m/jobs?slaBreached=1')
    const badge = jobsLink.get('.mobile-tab__badge')
    expect(badge.text()).toBe('4')
    expect(badge.classes()).toContain('mobile-tab__badge--warning')
  })

  it('无失败且无 SLA 违约时，跳回 /m/jobs 默认页且不显示角标', () => {
    const wrapper = renderBar()
    const jobsLink = wrapper.findAll('a.router-link-stub')[3]
    expect(jobsLink.attributes('href')).toBe('/m/jobs')
    expect(jobsLink.find('.mobile-tab__badge').exists()).toBe(false)
  })
})

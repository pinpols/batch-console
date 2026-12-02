// @vitest-environment jsdom

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import zhCN from '@/locales/zh-CN'
import StageProgressDetails from './StageProgressDetails.vue'

const i18n = createI18n({
  legacy: false,
  locale: 'zh-CN',
  messages: { 'zh-CN': zhCN },
})

function mountDetails(props: {
  sample?: {
    milestone?:
      'COMPUTING' | 'WRITING_STAGING' | 'PUBLISHING' | 'CLEANING_STAGING' | 'SYNCING_FILE' | null
    lastAdvanceAt?: number | string | null
    lastHeartbeatAt?: number | string | null
    checkpointRows?: number | null
    checkpointUpdatedAt?: number | string | null
  }
  running: boolean
  now: number
}) {
  return mount(StageProgressDetails, {
    props,
    global: { plugins: [i18n] },
  })
}

describe('StageProgressDetails', () => {
  it('shows noLiveSample when a running step has no sample yet', () => {
    const wrapper = mountDetails({ running: true, now: 100_000 })
    expect(wrapper.text()).toContain('暂无实时样本')
  })

  it('shows milestone, lastAdvance, and checkpoint while running with fresh heartbeat', () => {
    const wrapper = mountDetails({
      running: true,
      now: 100_000,
      sample: {
        milestone: 'WRITING_STAGING',
        lastAdvanceAt: 95_000,
        lastHeartbeatAt: 98_000,
        checkpointRows: 1200,
        checkpointUpdatedAt: 90_000,
      },
    })
    expect(wrapper.text()).toContain('写入暂存中')
    expect(wrapper.text()).toContain('最近推进')
    expect(wrapper.text()).toContain('可续跑 1,200 行')
    expect(wrapper.text()).not.toContain('暂无实时样本')
    expect(wrapper.text()).not.toContain('无响应')
  })

  it('shows stalled warning when running heartbeat exceeds stale threshold', () => {
    const wrapper = mountDetails({
      running: true,
      now: 200_000,
      sample: {
        lastHeartbeatAt: 100_000,
      },
    })
    expect(wrapper.text()).toContain('无响应')
    expect(wrapper.text()).not.toContain('暂无实时样本')
  })

  it('shows only checkpoint for non-running steps and renders nothing when empty', () => {
    const withCheckpoint = mountDetails({
      running: false,
      now: 200_000,
      sample: {
        milestone: 'PUBLISHING',
        lastHeartbeatAt: null,
        checkpointRows: 500,
        checkpointUpdatedAt: 100_000,
      },
    })
    expect(withCheckpoint.text()).toContain('可续跑 500 行')
    expect(withCheckpoint.text()).not.toContain('发布中')
    expect(withCheckpoint.text()).not.toContain('暂无实时样本')

    const empty = mountDetails({ running: false, now: 200_000, sample: {} })
    expect(empty.html()).toBe('<!--v-if-->')
  })
})

// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import aiZh from '@/locales/aiAssistant.zh-CN'
import AiDrawerHistoryPanel from './AiDrawerHistoryPanel.vue'

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: 'zh-CN',
    messages: { 'zh-CN': { ...aiZh, common: { refresh: '刷新', retry: '重试' } } },
  })
}

describe('AiDrawerHistoryPanel', () => {
  it('按时间分组展示历史会话并在点击时派发选中事件', async () => {
    const nowIso = new Date().toISOString()
    const wrapper = mount(AiDrawerHistoryPanel, {
      props: {
        conversations: [
          {
            id: 'sess-1',
            title: '排查昨晚日批超时',
            contextVersion: 'v1',
            createdAt: nowIso,
            updatedAt: nowIso,
            expiresAt: '2027-01-01T00:00:00Z',
          },
        ],
        activeSessionId: 'sess-1',
        loading: false,
        loadError: false,
      },
      global: {
        plugins: [makeI18n()],
        stubs: {
          ElButton: {
            template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
            emits: ['click'],
          },
        },
      },
    })

    expect(wrapper.find('.ai-drawer-history__group-label').text()).toBe('今天')
    const item = wrapper.find('.ai-drawer-history__item')
    expect(item.classes()).toContain('is-active')
    await item.trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual(['sess-1'])
  })

  it('加载中显示骨架屏，失败时允许重试', async () => {
    const loadingWrapper = mount(AiDrawerHistoryPanel, {
      props: { conversations: [], activeSessionId: '', loading: true, loadError: false },
      global: {
        plugins: [makeI18n()],
        stubs: { ElButton: { template: '<button type="button"><slot /></button>' } },
      },
    })
    expect(loadingWrapper.findAll('.ai-drawer-history__skeleton-row')).toHaveLength(4)

    const errorWrapper = mount(AiDrawerHistoryPanel, {
      props: { conversations: [], activeSessionId: '', loading: false, loadError: true },
      global: {
        plugins: [makeI18n()],
        stubs: {
          ElButton: {
            template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
            emits: ['click'],
          },
        },
      },
    })
    await errorWrapper.find('.ai-drawer-history__empty button').trigger('click')
    expect(errorWrapper.emitted('refresh')).toHaveLength(1)
  })
})

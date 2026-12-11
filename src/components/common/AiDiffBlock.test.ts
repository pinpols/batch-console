// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AiDiffBlock from './AiDiffBlock.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

describe('AiDiffBlock', () => {
  it('按增删行着色并汇总变更行数统计', () => {
    const wrapper = mount(AiDiffBlock, {
      props: {
        code: '@@ -1,2 +1,2 @@\n-maxRunningJobs: 4\n+maxRunningJobs: 8\n+burstLimit: 2\n queueCode: Q_CORE',
      },
    })
    expect(wrapper.find('.ai-diff__stat.is-add').text()).toBe('+2')
    expect(wrapper.find('.ai-diff__stat.is-del').text()).toBe('-1')
    expect(wrapper.findAll('.ai-diff__line.is-add')).toHaveLength(2)
    expect(wrapper.findAll('.ai-diff__line.is-del')).toHaveLength(1)
    expect(wrapper.findAll('.ai-diff__line.is-hunk')).toHaveLength(1)
    wrapper.unmount()
  })
})

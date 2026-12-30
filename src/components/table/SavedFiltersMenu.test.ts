// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import SavedFiltersMenu from './SavedFiltersMenu.vue'

vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key }),
}))

vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
  ElMessageBox: { prompt: vi.fn(), confirm: vi.fn(), alert: vi.fn() },
}))

describe('SavedFiltersMenu', () => {
  it('supports declarative handle prop and applies saved filter set', async () => {
    const applySet = vi.fn()
    const handle = {
      sets: ref([{ id: 's1', name: '常用筛选' }]),
      save: vi.fn(),
      applySet,
      remove: vi.fn(),
      rename: vi.fn(),
      exportSets: vi.fn(() => '[]'),
      importSets: vi.fn(() => 0),
    }

    const wrapper = mount(SavedFiltersMenu, {
      props: { handle },
      global: {
        stubs: {
          ElDropdown: { template: '<div><slot /><slot name="dropdown" /></div>' },
          ElDropdownMenu: { template: '<div><slot /></div>' },
          ElDropdownItem: { template: '<div><slot /></div>' },
          ElButton: { template: '<button type="button"><slot /></button>' },
          ElBadge: { props: ['value'], template: '<span class="badge">{{ value }}</span>' },
          ElIcon: { template: '<i />' },
        },
      },
    })

    expect(wrapper.get('.badge').text()).toBe('1')
    expect(wrapper.text()).toContain('常用筛选')
    await wrapper.get('.saved-filters__apply').trigger('click')
    expect(applySet).toHaveBeenCalledWith('s1')
    wrapper.unmount()
  })
})

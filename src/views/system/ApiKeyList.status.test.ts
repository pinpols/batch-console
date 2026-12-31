// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import { createMemoryHistory, createRouter } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/locales'
import { listApiKeys, renameApiKey } from '@/api/apiKeys'
import ApiKeyList from './ApiKeyList.vue'

const record = {
  id: 1,
  keyName: 'preview-key',
  keyPrefix: 'bk_12345',
  createdBy: 'alice',
  lastUsedAt: null,
  scopes: 'worker.read',
  enabled: false,
}
vi.mock('@/stores/tenant', () => ({ useTenantStore: () => ({ tenantId: 'sample' }) }))
vi.mock('@/composables/useWriteAvailability', async () => {
  const { ref } = await import('vue')
  return {
    useWriteAvailability: () => ({ writesFrozen: ref(false), ensureWriteAvailable: () => true }),
  }
})
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useConsoleMetaEnumsQuery: () => ({ data: { value: {} } }),
}))
vi.mock('@/api/apiKeys', () => ({
  listApiKeys: vi.fn(async () => [{ ...record }]),
  getApiKey: vi.fn(async () => ({ ...record })),
  createApiKey: vi.fn(),
  renameApiKey: vi.fn(async (_id: number, _tenantId: string, keyName: string) => ({
    ...record,
    keyName,
  })),
  revokeApiKey: vi.fn(),
}))

afterEach(() => document.body.replaceChildren())

describe('API Key 状态展示', () => {
  it.each([
    ['zh-CN', '停用'],
    ['en-US', 'Disabled'],
  ] as const)('列表直接展示本地化状态且不再渲染冗余详情入口（%s）', async (locale, label) => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div />' } }],
    })
    await router.push('/')
    await router.isReady()
    const originalLocale = i18n.global.locale.value
    i18n.global.locale.value = locale
    const wrapper = mount(ApiKeyList, {
      attachTo: document.body,
      global: {
        plugins: [createPinia(), router, i18n, ElementPlus],
        stubs: { transition: false },
        directives: { 'track-click': () => {} },
      },
    })
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain(label))
      expect(wrapper.text()).toContain('bk_12345…')
      expect(wrapper.text()).toContain('alice')
      expect(wrapper.text()).toContain(i18n.global.t('apiKeyList.neverUsed'))
      const detailButton = wrapper
        .findAll('button')
        .find((button) => button.text() === i18n.global.t('apiKeyList.actionDetail'))
      expect(detailButton).toBeUndefined()
      const revokeButton = wrapper
        .findAll('button')
        .find((button) => button.text() === i18n.global.t('apiKeyList.actionRevoke'))
      expect(revokeButton).toBeDefined()
    } finally {
      wrapper.unmount()
      i18n.global.locale.value = originalLocale
    }
  })

  it('支持在名称列行内重命名 API Key 并调用后端接口', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div />' } }],
    })
    await router.push('/')
    await router.isReady()
    const wrapper = mount(ApiKeyList, {
      attachTo: document.body,
      global: {
        plugins: [createPinia(), router, i18n, ElementPlus],
        stubs: { transition: false },
        directives: { 'track-click': () => {} },
      },
    })
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('preview-key'))
      const trigger = wrapper.get('.apikey-rename-trigger')
      await trigger.trigger('click')
      const input = wrapper.get('.apikey-name-edit input')
      await input.setValue('prod-worker-key')
      await input.trigger('keydown.enter')
      await flushPromises()
      expect(renameApiKey).toHaveBeenCalledWith(1, 'sample', 'prod-worker-key')
      expect(wrapper.text()).toContain('prod-worker-key')
    } finally {
      wrapper.unmount()
    }
  })

  it('提交 A 重命名期间开始编辑 B 时，A 延迟回包不清空 B 的草稿', async () => {
    const secondRecord = { ...record, id: 2, keyName: 'second-key', keyPrefix: 'bk_99999' }
    vi.mocked(listApiKeys).mockResolvedValueOnce([{ ...record }, { ...secondRecord }])
    let resolveA!: (value: Record<string, unknown>) => void
    vi.mocked(renameApiKey).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveA = resolve
        }),
    )

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: { template: '<div />' } }],
    })
    await router.push('/')
    await router.isReady()
    const wrapper = mount(ApiKeyList, {
      attachTo: document.body,
      global: {
        plugins: [createPinia(), router, i18n, ElementPlus],
        stubs: { transition: false },
        directives: { 'track-click': () => {} },
      },
    })
    try {
      await vi.waitFor(() => expect(wrapper.text()).toContain('second-key'))
      const triggers = wrapper.findAll('.apikey-rename-trigger')
      await triggers[0].trigger('click')
      const inputA = wrapper.get('.apikey-name-edit input')
      await inputA.setValue('renamed-a')
      await inputA.trigger('keydown.enter')

      // A 仍在途时切换到编辑 B 并输入草稿
      const triggersWhileInflight = wrapper.findAll('.apikey-rename-trigger')
      await triggersWhileInflight[triggersWhileInflight.length - 1].trigger('click')
      const inputB = wrapper.get('.apikey-name-edit input')
      await inputB.setValue('draft-b')

      // 释放 A 的延迟响应
      resolveA({ ...record, keyName: 'renamed-a' })
      await flushPromises()

      expect(wrapper.text()).toContain('renamed-a')
      expect((wrapper.get('.apikey-name-edit input').element as HTMLInputElement).value).toBe(
        'draft-b',
      )
    } finally {
      wrapper.unmount()
    }
  })
})

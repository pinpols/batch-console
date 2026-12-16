// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { useTenantStore } from '@/stores/tenant'
import { useAiChatSession } from './useAiChatSession'
import { useAiChatInteractions, useAiUserAvatar } from './useAiChatInteractions'

const mocks = vi.hoisted(() => ({
  copyText: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@/utils/clipboard', () => ({
  copyText: mocks.copyText,
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: mocks.success,
    error: mocks.error,
  },
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    userInfo: { username: 'alice', permissions: ['ROLE_ADMIN'] },
  }),
}))

describe('useAiChatInteractions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    useTenantStore().setTenantId('ta')
    mocks.copyText.mockReset().mockResolvedValue(true)
    mocks.success.mockReset()
    mocks.error.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('提供统一的用户头像首字母与角色色调计算', () => {
    const avatar = useAiUserAvatar((k) => k)
    expect(avatar.userInitial.value).toBe('AL')
    expect(avatar.userDisplayName.value).toBe('alice')
    expect(avatar.userAvatarTone.value).toBe('admin')
  })

  it('统一处理复制反馈、排队追问编辑与自动排水', async () => {
    const focusComposer = vi.fn()
    const onReferenceQueued = vi.fn()
    const onApplyReference = vi.fn()
    const onSend = vi.fn().mockResolvedValue(undefined)
    const chat = useAiChatSession()
    let api!: ReturnType<typeof useAiChatInteractions>

    const Host = defineComponent({
      setup() {
        api = useAiChatInteractions({
          chat,
          t: (key) => key,
          canSubmit: () => true,
          getReference: () => ({ objectType: 'JOB_INSTANCE', objectId: '42', label: '作业 #42' }),
          onReferenceQueued,
          onApplyReference,
          focusComposer,
          onSend,
        })
        return () => null
      },
    })

    const wrapper = mount(Host)

    await api.copyAnswer({ id: 'a-1', role: 'assistant', content: '结论文本', status: 'COMPLETE' })
    expect(mocks.copyText).toHaveBeenCalledWith('结论文本')
    expect(api.copiedMessageId.value).toBe('a-1')
    expect(mocks.success).toHaveBeenCalledWith('aiChat.answerCopied')

    vi.advanceTimersByTime(1800)
    expect(api.copiedMessageId.value).toBe('')

    chat.prompt.value = '追问 1'
    api.queueFollowUp()
    expect(onReferenceQueued).toHaveBeenCalledTimes(1)
    expect(chat.queuedPrompts.value).toHaveLength(1)

    const queuedId = chat.queuedPrompts.value[0].id
    api.editQueuedPrompt(queuedId)
    expect(chat.prompt.value).toBe('追问 1')
    expect(onApplyReference).toHaveBeenCalledWith({
      objectType: 'JOB_INSTANCE',
      objectId: '42',
      label: '作业 #42',
    })

    api.queueFollowUp()
    await api.drainQueuedPrompt()
    expect(onSend).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })
})

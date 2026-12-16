import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { AUTHORITY_ROLES, resolveAuthorityRole } from '@/constants/role'
import { useAuthStore } from '@/stores/auth'
import type { AiObjectReference } from '@/stores/aiAssistant'
import type { AiChatMessage, AiChatSession } from '@/composables/useAiChatSession'
import { aiMessageBody } from '@/utils/aiMessagePresentation'
import { copyText } from '@/utils/clipboard'
import { formatUserInitials } from '@/utils/text'

export type AiUserAvatarTone = 'admin' | 'tenant-admin' | 'auditor' | 'user'

/** 抽屉与完整会话页共用的当前用户头像首字母、展示名与角色色阶。 */
export function useAiUserAvatar(t: (key: string) => string) {
  const auth = useAuthStore()
  const userInitial = computed(() => formatUserInitials(auth.userInfo?.username))
  const userDisplayName = computed(() => auth.userInfo?.username || t('aiChat.bubbleMe'))
  const userAvatarTone = computed<AiUserAvatarTone>(() => {
    const role = resolveAuthorityRole(auth.userInfo?.permissions ?? [])
    if (role === AUTHORITY_ROLES.ADMIN) return 'admin'
    if (role === AUTHORITY_ROLES.TENANT_ADMIN) return 'tenant-admin'
    if (role === AUTHORITY_ROLES.AUDITOR) return 'auditor'
    return 'user'
  })

  return {
    userInitial,
    userDisplayName,
    userAvatarTone,
  }
}

/**
 * 抽屉与完整会话页共用的对话交互逻辑：
 * - 回答复制与 1.8s 反馈态（自动清理定时器）
 * - 快捷起手式填充、撤回提问并聚焦输入栏
 * - 追问排队、编辑排队项、立即插队（停止当前流后续发）与自动排水
 */
export function useAiChatInteractions(options: {
  chat: AiChatSession
  t: (key: string) => string
  canSubmit: () => boolean
  getReference: () => AiObjectReference | null
  onReferenceQueued: () => void
  onApplyReference: (reference: AiObjectReference) => void
  focusComposer: () => void
  onSend: () => Promise<void>
}) {
  const {
    chat,
    t,
    canSubmit,
    getReference,
    onReferenceQueued,
    onApplyReference,
    focusComposer,
    onSend,
  } = options

  const copiedMessageId = ref('')
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  function clearCopiedTimer() {
    if (copiedTimer) {
      clearTimeout(copiedTimer)
      copiedTimer = null
    }
  }

  onBeforeUnmount(clearCopiedTimer)

  async function copyAnswer(message: AiChatMessage) {
    const ok = await copyText(aiMessageBody(message, t))
    if (ok) {
      copiedMessageId.value = message.id
      clearCopiedTimer()
      copiedTimer = setTimeout(() => {
        copiedMessageId.value = ''
        copiedTimer = null
      }, 1800)
      ElMessage.success(t('aiChat.answerCopied'))
    } else {
      ElMessage.error(t('aiChat.answerCopyFailed'))
    }
  }

  function applyStarter(value: string) {
    chat.prompt.value = value
    void nextTick(focusComposer)
  }

  function recallUserMessage(messageId: string) {
    if (!canSubmit()) return
    if (chat.recallUserMessage(messageId) !== null) {
      void nextTick(focusComposer)
    }
  }

  function queueFollowUp() {
    if (!canSubmit()) return
    if (chat.enqueuePrompt(undefined, getReference())) {
      onReferenceQueued()
    }
  }

  function applyQueuedPayload(queued: {
    text: string
    attachment?: typeof chat.attachment.value
    images?: typeof chat.images.value
    reference?: AiObjectReference | null
  }) {
    chat.prompt.value = queued.text
    chat.attachment.value = queued.attachment ?? null
    chat.images.value = [...(queued.images ?? [])]
    if (queued.reference) {
      onApplyReference(queued.reference)
    }
  }

  function editQueuedPrompt(queuedId: string) {
    const queued = chat.takeQueuedPrompt(queuedId)
    if (!queued) return
    applyQueuedPayload(queued)
    void nextTick(focusComposer)
  }

  async function steerQueuedPrompt(queuedId: string) {
    if (!canSubmit()) return
    const queued = chat.takeQueuedPrompt(queuedId)
    if (!queued) return
    if (chat.sending.value) {
      chat.stop()
      await nextTick()
      // 等当前 aborted 流退出 finally 释放 sending 后立即续发
      let waitTicks = 0
      while (chat.sending.value && waitTicks < 10) {
        await new Promise((resolve) => setTimeout(resolve, 25))
        waitTicks += 1
      }
    }
    applyQueuedPayload(queued)
    await onSend()
  }

  async function drainQueuedPrompt() {
    if (chat.sending.value || !canSubmit()) return
    const nextQueued = chat.shiftQueuedPrompt()
    if (!nextQueued) return
    applyQueuedPayload(nextQueued)
    await onSend()
  }

  return {
    copiedMessageId,
    copyAnswer,
    applyStarter,
    recallUserMessage,
    queueFollowUp,
    editQueuedPrompt,
    steerQueuedPrompt,
    drainQueuedPrompt,
  }
}

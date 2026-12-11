<template>
  <div
    v-if="chips.length && !hasDraft"
    class="ai-follow-ups"
    :class="{ 'ai-follow-ups--mobile': mobile }"
  >
    <button
      v-for="chip in chips"
      :key="chip.id"
      type="button"
      class="ai-follow-up-chip"
      :class="{ 'ai-follow-up-chip--nav': chip.kind === 'navigate' }"
      @click="onSelectChip(chip)"
    >
      <ExternalLink v-if="chip.kind === 'navigate'" :size="12" aria-hidden="true" />
      <CornerDownRight v-else :size="13" aria-hidden="true" />
      <span>{{ chip.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
  /**
   * 三层情境引导的 L2（证据不足发散排查方向）与 L3（有证据后收敛到具体下一步）实现：
   * - 有实态诊断证据时：按故障根因（跨日依赖 / Worker 失败 / 结果未确认 / 未开始）动态生成业务直达或收敛追问；
   * - 证据不足且用户问宽泛排错（如「日批没跑完」）时：沿文件到达、上游依赖、队列分配、执行结果四方向发散；
   * - 手机端按优先级截取最相关的 2-3 项，避免底部触控区堆叠。
   */
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CornerDownRight, ExternalLink } from '@lucide/vue'
  import type { AiChatMessage } from '@/composables/useAiChatSession'
  import type { DiagnosisNextAction, WorkflowRunDiagnosis } from '@/utils/aiWorkflowDiagnosis'

  interface FollowUpChip {
    id: string
    kind: 'navigate' | 'prompt'
    label: string
    to?: string
    prompt?: string
  }

  const BROAD_TROUBLESHOOT_RE =
    /没跑完|未完成|卡住|阻塞|慢|失败|挂起|incomplete|stuck|blocked|not finished|failed/i

  const props = defineProps<{
    messages: AiChatMessage[]
    hasDraft?: boolean
    diagnosis?: WorkflowRunDiagnosis | null
    nextActions?: DiagnosisNextAction[] | null
    mobile?: boolean
  }>()

  const emit = defineEmits<{
    select: [value: string]
    navigate: [to: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const latestQuestion = computed(() => {
    const last = props.messages.at(-1)
    const lastAssistantTurnAllowsFollowUp =
      last?.role === 'assistant' && last.status === 'COMPLETE' && last.decision === 'APPROVED'
    if (!lastAssistantTurnAllowsFollowUp) return ''
    const newestFirstMessages = [...props.messages].reverse()
    const latestUserMessage = newestFirstMessages.find((item) => item.role === 'user')
    return latestUserMessage?.content.slice(0, 120) ?? ''
  })

  const chips = computed<FollowUpChip[]>(() => {
    if (!latestQuestion.value) return []
    const limit = props.mobile ? 3 : 4

    // L3：已取得实态诊断证据（工作流 / 作业实例 / 容量趋势）时，直接收敛到与当前根因匹配的业务直达或针对性追问
    const contextualActions = props.nextActions?.length
      ? props.nextActions
      : props.diagnosis?.nextActions
    if (contextualActions && contextualActions.length) {
      return contextualActions.slice(0, limit).map((action) => ({
        id: action.id,
        kind: action.kind,
        label: t(action.labelKey, action.params ?? {}),
        to: action.to,
        prompt: action.promptKey ? t(action.promptKey, action.params ?? {}) : undefined,
      }))
    }

    // L2：缺少具体实例证据且问题偏宽泛时，沿 4 个核心排错维度展开可验证方向
    if (BROAD_TROUBLESHOOT_RE.test(latestQuestion.value)) {
      const divergent: FollowUpChip[] = [
        {
          id: 'triage-file',
          kind: 'prompt',
          label: t('aiChat.triageFileLabel'),
          prompt: t('aiChat.triageFilePrompt', { question: latestQuestion.value }),
        },
        {
          id: 'triage-dep',
          kind: 'prompt',
          label: t('aiChat.triageDepLabel'),
          prompt: t('aiChat.triageDepPrompt', { question: latestQuestion.value }),
        },
        {
          id: 'triage-queue',
          kind: 'prompt',
          label: t('aiChat.triageQueueLabel'),
          prompt: t('aiChat.triageQueuePrompt', { question: latestQuestion.value }),
        },
        {
          id: 'triage-confirm',
          kind: 'prompt',
          label: t('aiChat.triageConfirmLabel'),
          prompt: t('aiChat.triageConfirmPrompt', { question: latestQuestion.value }),
        },
      ]
      return divergent.slice(0, limit)
    }

    return [
      {
        id: 'generic-next',
        kind: 'prompt',
        label: t('aiChat.followUpNext'),
        prompt: t('aiChat.followUpNextPrompt', { question: latestQuestion.value }),
      },
      {
        id: 'generic-evidence',
        kind: 'prompt',
        label: t('aiChat.followUpEvidence'),
        prompt: t('aiChat.followUpEvidencePrompt', { question: latestQuestion.value }),
      },
    ]
  })

  function onSelectChip(chip: FollowUpChip) {
    if (chip.kind === 'navigate' && chip.to) {
      emit('navigate', chip.to)
      return
    }
    if (chip.prompt) {
      emit('select', chip.prompt)
    }
  }
</script>

<style scoped>
  .ai-follow-ups {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }

  .ai-follow-ups--mobile {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
    padding-bottom: 2px;
  }

  .ai-follow-ups--mobile::-webkit-scrollbar {
    display: none;
  }

  .ai-follow-up-chip {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 11px;
    border: 1px solid var(--color-border-light);
    border-radius: 999px;
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-follow-up-chip--nav {
    border-color: color-mix(in srgb, var(--color-primary) 35%, var(--color-border-light));
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .ai-follow-up-chip:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .ai-follow-up-chip:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }
</style>

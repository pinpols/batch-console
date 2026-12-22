<template>
  <div
    v-if="visibleChips.length"
    class="ai-follow-ups"
    :class="{ 'ai-follow-ups--mobile': mobile }"
  >
    <div class="ai-follow-ups__chips">
      <div
        v-for="chip in visibleChips"
        :key="chip.id"
        class="ai-follow-up-chip"
        :class="{
          'ai-follow-up-chip--nav': chip.kind === 'navigate',
          'is-selected': selectedId === chip.id,
        }"
        @click="onSelectChip(chip)"
      >
        <button type="button" class="ai-follow-up-chip__main" @click.stop="onSelectChip(chip)">
          <ArrowUpRight v-if="chip.kind === 'navigate'" :size="12" aria-hidden="true" />
          <Check v-else-if="selectedId === chip.id" :size="12" aria-hidden="true" />
          <CornerDownRight v-else :size="12" aria-hidden="true" />
          <span>{{ chip.label }}</span>
        </button>
        <button
          type="button"
          class="ai-follow-up-chip__remove"
          :title="t('common.close')"
          :aria-label="`${t('common.close')} ${chip.label}`"
          @click.stop="dismissChip(chip.id)"
        >
          <X :size="11" aria-hidden="true" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 三层情境引导的 L2（证据不足发散排查方向）与 L3（有证据后收敛到具体下一步）实现：
   * - 有实态诊断证据时：按故障根因（跨日依赖 / Worker 失败 / 结果未确认 / 未开始）动态生成业务直达或收敛追问；
   * - 证据不足且用户问宽泛排错（如「日批没跑完」）时：沿文件到达、上游依赖、队列分配、执行结果四方向发散；
   * - 点击其中一项或发起追问后保留其余排查项并标记已点项，由用户通过右侧 × 按钮手动收起（切会话/新会话自动重置）。
   */
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, CornerDownRight, ArrowUpRight, X } from '@lucide/vue'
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
    /没跑完|未完成|卡住|阻塞|慢|失败|挂起|等待|排查|incomplete|stuck|blocked|not finished|failed/i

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

  const selectedId = ref('')
  const dismissedIds = ref<Set<string>>(new Set())

  // 切换会话或清空为新会话时自动重置选中与单个移除状态
  watch(
    () => props.messages[0]?.id ?? '',
    () => {
      selectedId.value = ''
      dismissedIds.value = new Set()
    },
  )

  // 当输入框被清空时同步取消当前单选高亮
  watch(
    () => props.hasDraft,
    (hasDraft) => {
      if (!hasDraft) selectedId.value = ''
    },
  )

  const hasCompletedApprovedTurn = computed(() =>
    props.messages.some(
      (item) =>
        item.role === 'assistant' &&
        item.status === 'COMPLETE' &&
        (!item.decision || item.decision === 'APPROVED'),
    ),
  )

  const anchorQuestion = computed(() => {
    if (!hasCompletedApprovedTurn.value) return ''
    const userMessages = props.messages.filter((item) => item.role === 'user')
    // 优先锚定最初的原始提问，避免连续追问嵌套出「针对“针对...”」
    const primary = userMessages.find((item) => BROAD_TROUBLESHOOT_RE.test(item.content))
    if (primary) return primary.content.slice(0, 120)
    return userMessages[0]?.content.slice(0, 120) ?? ''
  })

  const chips = computed<FollowUpChip[]>(() => {
    if (!anchorQuestion.value) return []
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

    // L2：缺少具体实例证据且问题偏宽泛时，沿 4 个核心排错维度展开可验证方向并在追问过程中保持可见
    if (BROAD_TROUBLESHOOT_RE.test(anchorQuestion.value)) {
      const divergent: FollowUpChip[] = [
        {
          id: 'triage-file',
          kind: 'prompt',
          label: t('aiChat.triageFileLabel'),
          prompt: t('aiChat.triageFilePrompt', { question: anchorQuestion.value }),
        },
        {
          id: 'triage-dep',
          kind: 'prompt',
          label: t('aiChat.triageDepLabel'),
          prompt: t('aiChat.triageDepPrompt', { question: anchorQuestion.value }),
        },
        {
          id: 'triage-queue',
          kind: 'prompt',
          label: t('aiChat.triageQueueLabel'),
          prompt: t('aiChat.triageQueuePrompt', { question: anchorQuestion.value }),
        },
        {
          id: 'triage-confirm',
          kind: 'prompt',
          label: t('aiChat.triageConfirmLabel'),
          prompt: t('aiChat.triageConfirmPrompt', { question: anchorQuestion.value }),
        },
      ]
      return divergent.slice(0, limit)
    }

    return [
      {
        id: 'generic-next',
        kind: 'prompt',
        label: t('aiChat.followUpNext'),
        prompt: t('aiChat.followUpNextPrompt', { question: anchorQuestion.value }),
      },
      {
        id: 'generic-evidence',
        kind: 'prompt',
        label: t('aiChat.followUpEvidence'),
        prompt: t('aiChat.followUpEvidencePrompt', { question: anchorQuestion.value }),
      },
    ]
  })

  const visibleChips = computed(() =>
    chips.value.filter((chip) => !dismissedIds.value.has(chip.id)),
  )

  function onSelectChip(chip: FollowUpChip) {
    selectedId.value = chip.id
    if (chip.kind === 'navigate' && chip.to) {
      emit('navigate', chip.to)
      return
    }
    if (chip.prompt) {
      emit('select', chip.prompt)
    }
  }

  function dismissChip(id: string) {
    const next = new Set(dismissedIds.value)
    next.add(id)
    dismissedIds.value = next
    if (selectedId.value === id) {
      selectedId.value = ''
    }
  }
</script>

<style scoped>
  .ai-follow-ups {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }

  .ai-follow-ups__chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-xs);
    flex: 1 1 auto;
    min-width: 0;
  }

  .ai-follow-ups--mobile .ai-follow-ups__chips {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
    padding-bottom: 2px;
  }

  .ai-follow-ups--mobile .ai-follow-ups__chips::-webkit-scrollbar {
    display: none;
  }

  .ai-follow-up-chip {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    height: 28px;
    padding: 0 4px 0 10px;
    gap: 2px;
    border: 1px solid color-mix(in srgb, var(--color-border-light) 90%, transparent);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--surface-recessed) 66%, var(--color-bg-card));
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-follow-up-chip__main {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 100%;
    padding: 0 3px 0 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .ai-follow-up-chip__main:focus-visible,
  .ai-follow-up-chip__remove:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
    border-radius: var(--radius-pill);
  }

  .ai-follow-up-chip__remove {
    display: inline-grid;
    place-items: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    opacity: 0.55;
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-follow-up-chip:hover .ai-follow-up-chip__remove,
  .ai-follow-up-chip.is-selected .ai-follow-up-chip__remove {
    opacity: 0.9;
  }

  .ai-follow-up-chip__remove:hover {
    opacity: 1;
    background: color-mix(in srgb, var(--color-border) 45%, transparent);
    color: var(--color-text-primary);
  }

  .ai-follow-up-chip--nav,
  .ai-follow-up-chip.is-selected {
    border-color: color-mix(in srgb, var(--color-primary) 36%, var(--color-border-light));
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .ai-follow-up-chip:hover {
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--color-border));
    background: var(--color-bg-card);
    color: var(--color-primary-text);
  }

  .ai-follow-up-chip.is-selected:hover {
    background: color-mix(in srgb, var(--color-primary) 14%, var(--color-bg-card));
  }
</style>

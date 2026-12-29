<template>
  <div class="ai-composer-wrap">
    <form
      class="composer"
      :class="{
        'composer--compact': compact,
        'composer--mobile': mobile,
        'composer--error': Boolean(chat.sendError.value),
      }"
      @submit.prevent
    >
      <div v-if="chat.sendError.value" class="history-error composer__alert" role="alert">
        <CircleAlert :size="14" class="composer__alert-icon" aria-hidden="true" />
        <span class="composer__alert-text">{{ t(chat.sendErrorKey.value) }}</span>
        <el-button
          v-if="chat.pendingTurnId.value"
          size="small"
          text
          type="primary"
          @click="chat.reconcileTurn()"
        >
          {{ t('aiChat.checkTurnStatus') }}
        </el-button>
      </div>
      <div v-else-if="chat.pendingTurnId.value" class="composer__reconcile">
        <el-button size="small" text type="primary" @click="chat.reconcileTurn()">
          {{ t('aiChat.checkTurnStatus') }}
        </el-button>
      </div>

      <div v-if="reference" class="composer__ref-row">
        <span class="composer__ref-chip" :class="`is-${referenceTone}`">
          <component :is="referenceIcon" :size="12" class="composer__ref-ico" aria-hidden="true" />
          <span class="composer__ref-label">{{ reference.label }}</span>
          <button
            v-if="referenceRoute"
            type="button"
            class="composer__ref-btn"
            :title="t('aiPanel.openTargetObject')"
            :aria-label="t('aiPanel.openTargetObject')"
            @click="emit('open-reference')"
          >
            <ArrowUpRight :size="12" aria-hidden="true" />
          </button>
          <button
            type="button"
            class="composer__ref-btn"
            :title="t('common.close')"
            :aria-label="t('common.close')"
            :disabled="disabled"
            @click="emit('clear-reference')"
          >
            <X :size="12" aria-hidden="true" />
          </button>
        </span>
        <div v-if="reference.quote" class="composer__quote-preview" :title="reference.quote">
          {{ reference.quote }}
        </div>
      </div>

      <div v-if="!mobile && chat.queuedPrompts?.value?.length" class="composer__queue">
        <div
          v-for="(item, idx) in chat.queuedPrompts.value"
          :key="item.id"
          class="composer__queue-item"
        >
          <span class="composer__queue-badge">
            {{ t('aiChat.queueBadge', { index: idx + 1 }) }}
          </span>
          <span v-if="item.reference" class="composer__queue-meta">
            @{{ item.reference.label }}
          </span>
          <span v-if="item.attachment || item.images?.length" class="composer__queue-meta">
            <Paperclip :size="10" aria-hidden="true" />
            <span>{{ (item.attachment ? 1 : 0) + (item.images?.length ?? 0) }}</span>
          </span>
          <span class="composer__queue-text" :title="item.text">{{ item.text }}</span>
          <div class="composer__queue-actions">
            <el-tooltip
              :content="t('aiChat.queueSteer')"
              :trigger-keys="[]"
              :enterable="false"
              popper-style="pointer-events: none"
              :hide-after="0"
              placement="top"
            >
              <button
                type="button"
                class="composer__queue-btn is-primary"
                :aria-label="t('aiChat.queueSteer')"
                @click="emit('steer-queued', item.id)"
              >
                <CornerDownLeft :size="12" aria-hidden="true" />
              </button>
            </el-tooltip>
            <el-tooltip
              :content="t('aiChat.queueEdit')"
              :trigger-keys="[]"
              :enterable="false"
              popper-style="pointer-events: none"
              :hide-after="0"
              placement="top"
            >
              <button
                type="button"
                class="composer__queue-btn"
                :aria-label="t('aiChat.queueEdit')"
                @click="emit('edit-queued', item.id)"
              >
                <Pencil :size="12" aria-hidden="true" />
              </button>
            </el-tooltip>
            <el-tooltip
              :content="t('aiChat.queueRemove')"
              :trigger-keys="[]"
              :enterable="false"
              popper-style="pointer-events: none"
              :hide-after="0"
              placement="top"
            >
              <button
                type="button"
                class="composer__queue-btn"
                :aria-label="t('aiChat.queueRemove')"
                @click="chat.removeQueuedPrompt(item.id)"
              >
                <X :size="12" aria-hidden="true" />
              </button>
            </el-tooltip>
          </div>
        </div>
      </div>

      <div class="composer__editor-wrap" :class="{ 'has-clear': canClearPrompt }">
        <el-input
          ref="editorRef"
          v-model="chat.prompt.value"
          type="textarea"
          :autosize="autosizeConfig"
          :disabled="disabled"
          :aria-label="t('aiChat.promptLabel')"
          :placeholder="
            showTabGhost
              ? ''
              : mobile
                ? t('aiChat.mobileInputPlaceholderTextOnly')
                : compact
                  ? t('aiChat.compactInputPlaceholder')
                  : t('aiChat.inputPlaceholder')
          "
          class="composer__editor"
          @keydown="onEditorKeydown"
        />
        <button
          v-if="canClearPrompt"
          type="button"
          class="composer__clear-btn"
          :title="t('aiChat.clearInput')"
          :aria-label="t('aiChat.clearInput')"
          @click="clearPrompt"
        >
          <X :size="13" aria-hidden="true" />
        </button>
        <span v-if="showTabGhost" class="composer__ghost" aria-hidden="true">
          <span class="composer__ghost-text">{{ tabSuggestionText }}</span>
          <kbd class="composer__tab-kbd">Tab</kbd>
        </span>
      </div>

      <div class="composer__toolbar">
        <div class="composer__tools-left">
          <AiTextAttachmentPicker
            v-if="!mobile && allowAttachment && !disabled"
            v-model="chat.attachment.value"
            compact
            :show-label="!compact && !mobile"
            :disabled="disabled"
            :context-revision="chat.contextRevision.value"
          />
          <slot name="tools-extra" />
        </div>

        <span v-if="!compact" class="composer__disclaimer-inline">
          {{ disclaimerText }}
        </span>

        <div class="composer__tools-right">
          <span
            v-if="showCharCounter"
            class="composer__counter"
            :class="{
              'is-warn': combinedChars >= 3400 && combinedChars <= MAX_PROMPT_CHARS,
              'is-over': combinedChars > MAX_PROMPT_CHARS,
            }"
          >
            {{ t('aiChat.charCounter', { current: combinedChars, max: MAX_PROMPT_CHARS }) }}
          </span>
          <template v-if="chat.sending.value">
            <el-tooltip
              v-if="!mobile && canQueueCurrentPrompt"
              :content="t('aiChat.queueHint')"
              :trigger-keys="[]"
              :enterable="false"
              popper-style="pointer-events: none"
              :disabled="mobile"
              placement="top"
            >
              <button
                type="button"
                class="composer__queue-submit"
                :aria-label="t('aiChat.queueBtn')"
                @click="emit('queue')"
              >
                <ListPlus :size="13" aria-hidden="true" />
                <span v-if="!mobile">{{ t('aiChat.queueBtn') }}</span>
              </button>
            </el-tooltip>
            <el-tooltip
              :content="t('aiChat.btnStop')"
              :trigger-keys="[]"
              :enterable="false"
              popper-style="pointer-events: none"
              :disabled="mobile"
              placement="top"
            >
              <el-button
                class="composer__stop-btn"
                type="danger"
                plain
                circle
                size="small"
                :icon="Square"
                :aria-label="t('aiChat.btnStop')"
                @click="chat.stop()"
              />
            </el-tooltip>
          </template>

          <el-tooltip
            v-else
            :content="t('aiChat.composerHint')"
            :trigger-keys="[]"
            :enterable="false"
            popper-style="pointer-events: none"
            :disabled="mobile"
            placement="top"
          >
            <el-button
              class="composer__send-btn"
              :class="{ 'composer__send-btn--circle': mobile }"
              type="primary"
              size="small"
              :circle="mobile"
              :icon="ArrowUp"
              :disabled="sendDisabled"
              :aria-label="t('aiChat.btnSend')"
              @click="emit('send')"
            >
              <span v-if="!mobile" class="composer__send-label">{{ t('aiChat.btnSend') }}</span>
            </el-button>
          </el-tooltip>
        </div>
      </div>
    </form>
  </div>
</template>

<script setup lang="ts">
  /**
   * 桌面完整页与全局侧栏共用的悬浮圆角胶囊输入栏（参考 Claude / ChatGPT Web 交互体验）：
   * - 无双框自动增高编辑区，Enter 发送（严格过滤 IME 组合键）、Shift+Enter 换行、Cmd/Ctrl+Enter 发送；
   * - 集成文本/图片附件工具条、拖放高亮反馈、接近 4000 字符上限计数及发送/停止态形态切换。
   */
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { InputInstance } from 'element-plus'
  import {
    CircleAlert,
    TriangleAlert,
    ArrowUp,
    ArrowUpRight,
    BellRing,
    Compass,
    CornerDownLeft,
    Cpu,
    FileCode2,
    FileText,
    GitBranch,
    Inbox,
    Layers,
    ListPlus,
    Paperclip,
    Pencil,
    Server,
    SlidersHorizontal,
    Square,
    Stamp,
    X,
  } from '@lucide/vue'
  import AiTextAttachmentPicker from '@/components/ai/AiTextAttachmentPicker.vue'
  import type { useAiChatSession } from '@/composables/useAiChatSession'
  import type { AiObjectReference } from '@/stores/aiAssistant'
  import { aiPromptCombinedLength } from '@/utils/aiTextAttachment'

  const MAX_PROMPT_CHARS = 4000
  const COUNTER_SHOW_THRESHOLD = 2400

  const props = withDefaults(
    defineProps<{
      chat: ReturnType<typeof useAiChatSession>
      compact?: boolean
      mobile?: boolean
      disabled?: boolean
      canMention?: boolean
      allowAttachment?: boolean
      reference?: AiObjectReference | null
      referenceRoute?: string
    }>(),
    {
      compact: false,
      mobile: false,
      disabled: false,
      canMention: true,
      allowAttachment: true,
      reference: null,
      referenceRoute: '',
    },
  )

  const emit = defineEmits<{
    send: []
    queue: []
    'steer-queued': [id: string]
    'edit-queued': [id: string]
    'mention-trigger': []
    'clear-reference': []
    'open-reference': []
  }>()

  const referenceIcon = computed(() => {
    switch (props.reference?.objectType) {
      case 'WORKFLOW_RUN':
        return GitBranch
      case 'JOB_INSTANCE':
        return Cpu
      case 'DEAD_LETTER':
        return TriangleAlert
      case 'ALERT':
        return BellRing
      case 'FILE':
        return FileText
      case 'OUTBOX':
        return Inbox
      case 'JOB_DEFINITION':
        return SlidersHorizontal
      case 'APPROVAL':
        return Stamp
      case 'WORKER':
        return Server
      case 'QUEUE':
        return Layers
      case 'FILE_TEMPLATE':
        return FileCode2
      default:
        return Compass
    }
  })

  const referenceTone = computed<'danger' | 'primary'>(() =>
    props.reference?.objectType === 'DEAD_LETTER' || props.reference?.objectType === 'ALERT'
      ? 'danger'
      : 'primary',
  )
  const { t } = useI18n({ useScope: 'global' })
  const editorRef = ref<InputInstance | null>(null)

  const autosizeConfig = computed(() => {
    if (props.mobile) return { minRows: 1, maxRows: 5 }
    return props.compact ? { minRows: 2, maxRows: 5 } : { minRows: 2, maxRows: 8 }
  })

  const combinedChars = computed(() =>
    aiPromptCombinedLength(props.chat.prompt.value, props.chat.attachment.value),
  )

  const showCharCounter = computed(() => combinedChars.value >= COUNTER_SHOW_THRESHOLD)

  const canQueueCurrentPrompt = computed(
    () =>
      !props.disabled &&
      props.chat.sending.value &&
      Boolean(props.chat.prompt.value.trim()) &&
      !props.chat.pendingTurnId.value,
  )

  const sendDisabled = computed(
    () =>
      props.disabled ||
      props.chat.sending.value ||
      (!props.chat.prompt.value.trim() && !props.reference?.quote?.trim()) ||
      Boolean(props.chat.pendingTurnId.value),
  )

  const tabSuggestionText = computed(() => t('aiChat.tabPromptSuggestion'))
  const showTabGhost = computed(
    () => !props.mobile && !props.disabled && !props.chat.prompt.value && !props.reference?.quote,
  )
  const canClearPrompt = computed(() => !props.disabled && props.chat.prompt.value.length > 0)

  function clearPrompt() {
    props.chat.prompt.value = ''
    focus()
  }

  const disclaimerText = computed(() => {
    if (props.chat.attachment.value) return t('aiChat.attachmentRetention')
    if (props.chat.images.value.length > 0) return t('aiChat.imageProviderNotice')
    return t('aiChat.disclaimer')
  })

  function onEditorKeydown(event: Event | KeyboardEvent) {
    if (!(event instanceof KeyboardEvent)) return
    // 中文/日文输入法组字期间按下 Enter 绝不触发提交
    if (event.isComposing || event.keyCode === 229) return
    // 输入框为空时按 Tab 直接填入示例提问，便于回车即问或二次编辑
    if (
      showTabGhost.value &&
      event.key === 'Tab' &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault()
      props.chat.prompt.value = tabSuggestionText.value
      return
    }
    // 在行首或空白后键入 @ 快捷唤起站内对象选择器（仅在支持 @ 的页面拦截，避免吞掉普通 @ 输入）
    if (
      props.canMention &&
      event.key === '@' &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !props.disabled
    ) {
      const target = event.target as HTMLTextAreaElement | null
      const cursor = target?.selectionStart ?? props.chat.prompt.value.length
      const prevChar = cursor > 0 ? props.chat.prompt.value[cursor - 1] : ''
      if (cursor === 0 || /\s/.test(prevChar)) {
        event.preventDefault()
        emit('mention-trigger')
        return
      }
    }
    // 输入框为空时再按一次 Backspace，移除当前内嵌的 @ 引用胶囊
    if (
      event.key === 'Backspace' &&
      props.reference &&
      !props.disabled &&
      !props.chat.prompt.value
    ) {
      event.preventDefault()
      emit('clear-reference')
      return
    }
    const isMetaSend = event.key === 'Enter' && (event.metaKey || event.ctrlKey)
    // 手机端软键盘按回车保持换行，避免触控误发；桌面端 Enter 发送、Shift+Enter 换行
    const isPlainEnterSend =
      !props.mobile && event.key === 'Enter' && !event.shiftKey && !event.altKey
    if (!isMetaSend && !isPlainEnterSend) return
    event.preventDefault()
    if (canQueueCurrentPrompt.value) {
      emit('queue')
      return
    }
    if (!sendDisabled.value) emit('send')
  }

  function focus() {
    editorRef.value?.focus()
  }

  defineExpose({ focus })
</script>

<style scoped>
  .ai-composer-wrap {
    display: grid;
    gap: 6px;
    width: 100%;
  }

  .composer {
    position: relative;
    display: grid;
    gap: 6px;
    padding: 10px 14px 8px;
    border-radius: 16px;
    border: 1px solid color-mix(in srgb, var(--color-border) 82%, transparent);
    background: color-mix(in srgb, var(--color-bg-card) 82%, transparent);
    backdrop-filter: blur(18px) saturate(150%);
    -webkit-backdrop-filter: blur(18px) saturate(150%);
    box-shadow: var(--shadow-sm);
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .composer:focus-within {
    border-color: color-mix(in srgb, var(--color-primary) 58%, var(--color-border));
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    box-shadow:
      0 0 0 3px var(--color-primary-soft),
      var(--shadow-sm);
  }

  @media (prefers-reduced-transparency: reduce) {
    .composer {
      background: var(--color-bg-card);
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }
  }

  .composer--error {
    border-color: color-mix(in srgb, var(--color-danger) 55%, var(--color-border));
  }

  .composer--dragging {
    border-style: dashed;
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-card));
  }

  .composer__drop-mask {
    position: absolute;
    inset: 4px;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 12px;
    background: color-mix(in srgb, var(--color-bg-card) 88%, var(--color-primary-soft));
    color: var(--color-primary-text);
    font-size: var(--font-size-sm);
    font-weight: 500;
    pointer-events: none;
  }

  .composer__alert {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border-radius: var(--radius-control);
    background: var(--color-danger-light);
    color: var(--color-danger-text);
    font-size: var(--font-size-xs);
    line-height: 1.45;
  }

  .composer__alert-icon {
    flex: none;
  }

  .composer__alert-text {
    flex: 1;
    min-width: 0;
  }

  .composer__reconcile {
    display: flex;
    justify-content: flex-end;
  }

  .composer__ref-row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    min-width: 0;
  }

  .composer__quote-preview {
    width: 100%;
    max-height: 3.5rem;
    box-sizing: border-box;
    padding: var(--space-xs) var(--space-sm);
    margin-bottom: 0;
    border-left: 2px solid var(--color-primary);
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    background: color-mix(in srgb, var(--color-bg-subtle) 84%, var(--color-bg-card));
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1.45;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    word-break: break-word;
  }

  .composer__ref-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    max-width: 100%;
    padding: 3px 6px 3px 8px;
    border-radius: var(--radius-pill);
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    font-weight: 550;
  }

  .composer__ref-chip.is-danger {
    border-color: color-mix(in srgb, var(--color-danger) 30%, var(--color-border-light));
    background: var(--color-danger-light);
    color: var(--color-danger-text);
  }

  .composer__ref-ico {
    flex: none;
  }

  .composer__ref-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .composer__ref-btn {
    display: inline-grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: inherit;
    opacity: 0.75;
    cursor: pointer;
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .composer__ref-btn:hover {
    opacity: 1;
    background: color-mix(in srgb, currentColor 12%, transparent);
  }

  .composer__ref-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  /* 去除嵌套内边框，对标 Claude/ChatGPT 悬浮输入体验：克制 13.5px 字号 + 平滑纵滚 */
  .composer :deep(.composer__editor .el-textarea__inner) {
    padding: 2px 2px 4px;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    resize: none;
    font-size: 13.5px;
    line-height: 1.5;
    color: var(--color-text-primary);
    max-height: 180px;
    overflow-y: auto !important;
    overscroll-behavior: contain;
    scrollbar-width: thin;
  }

  .composer--compact :deep(.composer__editor .el-textarea__inner) {
    max-height: 120px;
  }

  .composer :deep(.composer__editor .el-textarea__inner::placeholder) {
    color: var(--color-text-tertiary);
    font-size: 13px;
  }

  .composer :deep(.composer__editor .el-textarea__inner:focus) {
    box-shadow: none;
  }

  /* 移动端对标 Claude / ChatGPT App：24px 胶囊底盒、16px 防 iOS 缩放、36px 拇指圆形主按钮 */
  .composer--mobile {
    padding: 10px 12px 8px;
    border-radius: 22px;
    background: var(--surface-recessed);
    border-color: var(--color-border-light);
    box-shadow: none;
  }

  .composer--mobile:focus-within {
    background: var(--color-bg-card);
  }

  .composer--mobile :deep(.composer__editor .el-textarea__inner) {
    font-size: 16px;
    line-height: 1.48;
    padding: 2px 4px;
  }

  .composer--mobile .composer__toolbar {
    border-top: 0;
    padding-top: 2px;
  }

  .composer--mobile .composer__tools-left :deep(.el-button) {
    width: var(--control-height-md);
    height: var(--control-height-md);
    padding: 0;
    border-radius: 50%;
  }

  .composer__send-btn--circle {
    width: 34px;
    height: 34px;
    padding: 0;
    border-radius: 50%;
    transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .composer__send-btn--circle:active:not(:disabled) {
    transform: scale(0.92);
  }

  .composer--mobile .composer__stop-btn {
    width: 34px;
    height: 34px;
  }

  .composer__toolbar {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    flex-wrap: wrap;
    padding-top: 4px;
    border-top: 1px solid color-mix(in srgb, var(--color-border-light) 70%, transparent);
  }

  .composer__tools-left {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .composer__tools-right {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-left: auto;
    flex: none;
  }

  .composer__counter {
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary);
  }

  .composer__counter.is-warn {
    color: var(--color-warning-text);
  }

  .composer__counter.is-over {
    color: var(--color-danger-text);
    font-weight: 600;
  }

  .composer__hint {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .composer__queue {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 0 2px 6px;
    border-bottom: 1px solid color-mix(in srgb, var(--color-border-light) 75%, transparent);
    margin-bottom: 4px;
  }

  .composer__queue-item {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 4px 6px 4px 8px;
    border-radius: 9px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 22%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary-soft) 52%, var(--color-bg-card));
  }

  .composer__queue-badge {
    flex: none;
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-primary) 14%, var(--color-bg-card));
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .composer__queue-text {
    flex: 1 1 auto;
    min-width: 0;
    font-size: 12px;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .composer__queue-meta {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    flex: none;
    max-width: 140px;
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .composer__queue-actions {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 3px;
  }

  .composer__queue-btn {
    width: 22px;
    height: 22px;
    display: inline-grid;
    place-items: center;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .composer__queue-btn:hover {
    background: var(--surface-recessed);
    color: var(--color-text-primary);
  }

  .composer__queue-btn.is-primary:hover {
    background: color-mix(in srgb, var(--color-primary) 14%, var(--color-bg-card));
    color: var(--color-primary-text);
  }

  .composer__queue-submit {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 28px;
    padding: 0 11px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    border-radius: var(--radius-pill);
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font: inherit;
    font-size: 12px;
    font-weight: 550;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .composer__queue-submit:hover {
    border-color: color-mix(in srgb, var(--color-primary) 45%, var(--color-border));
    background: color-mix(in srgb, var(--color-primary) 16%, var(--color-bg-card));
  }

  .composer .composer__send-btn {
    --el-button-size: 28px;
    border-radius: var(--radius-pill);
    padding: 0 13px !important;
    height: 28px !important;
    min-height: 28px !important;
    line-height: 1;
    font-size: 12px;
    font-weight: 600;
  }

  .composer--compact .composer__send-btn {
    padding: 0 11px !important;
    height: 28px !important;
  }

  .composer .composer__stop-btn {
    --el-button-size: 28px;
    width: 28px !important;
    height: 28px !important;
    min-height: 28px !important;
    padding: 0 !important;
  }

  .composer__editor-wrap {
    position: relative;
  }

  .composer__editor-wrap.has-clear :deep(.composer__editor .el-textarea__inner) {
    padding-right: 28px;
  }

  .composer__clear-btn {
    position: absolute;
    top: 2px;
    right: 2px;
    display: inline-grid;
    place-items: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    opacity: 0.72;
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .composer__clear-btn:hover {
    opacity: 1;
    background: var(--surface-recessed);
    color: var(--color-text-primary);
  }

  .composer__clear-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .composer__ghost {
    position: absolute;
    inset: 2px 2px auto 2px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    font-size: var(--font-size-md);
    line-height: 1.6;
    color: var(--color-text-tertiary);
    pointer-events: none;
    user-select: none;
  }

  .composer__ghost-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .composer__tab-kbd {
    flex: none;
    display: inline-flex;
    align-items: center;
    height: 18px;
    padding: 0 5px;
    border-radius: 5px;
    border: 1px solid color-mix(in srgb, var(--color-border) 78%, transparent);
    background: color-mix(in srgb, var(--surface-recessed) 75%, var(--color-bg-card));
    color: var(--color-text-tertiary);
    font-family: var(--font-family-mono);
    font-size: 11px;
    line-height: 1;
    opacity: 0.85;
  }

  .composer__disclaimer-inline {
    position: absolute;
    left: 50%;
    top: calc(50% + 2px);
    transform: translate(-50%, -50%);
    max-width: calc(100% - 280px);
    text-align: center;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    opacity: 0.56;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    user-select: none;
    pointer-events: none;
  }

  @media (max-width: 1100px) {
    .composer__editor-wrap {
      position: relative;
    }

    .composer__editor-wrap.has-clear :deep(.composer__editor .el-textarea__inner) {
      padding-right: 28px;
    }

    .composer__clear-btn {
      position: absolute;
      top: 2px;
      right: 2px;
      display: inline-grid;
      place-items: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--color-text-tertiary);
      cursor: pointer;
      opacity: 0.72;
      transition:
        opacity var(--motion-duration-fast) var(--motion-ease-standard),
        background-color var(--motion-duration-fast) var(--motion-ease-standard),
        color var(--motion-duration-fast) var(--motion-ease-standard);
    }

    .composer__clear-btn:hover {
      opacity: 1;
      background: var(--surface-recessed);
      color: var(--color-text-primary);
    }

    .composer__clear-btn:focus-visible {
      outline: 2px solid var(--button-focus-ring);
      outline-offset: 1px;
    }

    .composer__ghost {
      position: absolute;
      inset: 2px 2px auto 2px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      max-width: 100%;
      font-size: var(--font-size-md);
      line-height: 1.6;
      color: var(--color-text-tertiary);
      pointer-events: none;
      user-select: none;
    }

    .composer__ghost-text {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .composer__tab-kbd {
      flex: none;
      display: inline-flex;
      align-items: center;
      height: 18px;
      padding: 0 5px;
      border-radius: 5px;
      border: 1px solid color-mix(in srgb, var(--color-border) 78%, transparent);
      background: color-mix(in srgb, var(--surface-recessed) 75%, var(--color-bg-card));
      color: var(--color-text-tertiary);
      font-family: var(--font-family-mono);
      font-size: 11px;
      line-height: 1;
      opacity: 0.85;
    }

    .composer__disclaimer-inline {
      display: none;
    }
  }

  @media (max-width: 900px) {
    .composer__hint {
      display: none;
    }
  }
</style>

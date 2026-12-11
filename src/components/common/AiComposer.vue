<template>
  <div class="ai-composer-wrap">
    <form
      class="composer"
      :class="{
        'composer--compact': compact,
        'composer--mobile': mobile,
        'composer--dragging': isDragging,
        'composer--error': Boolean(chat.sendError.value),
      }"
      @submit.prevent
      @paste="onPaste"
      @drop="onDrop"
      @dragover="onDragOver"
      @dragenter="onDragEnter"
      @dragleave="onDragLeave"
    >
      <div v-if="isDragging" class="composer__drop-mask" aria-hidden="true">
        <Paperclip :size="16" />
        <span>{{ t('aiChat.dropHint') }}</span>
      </div>

      <div v-if="chat.sendError.value" class="history-error composer__alert" role="alert">
        <AlertCircle :size="14" class="composer__alert-icon" aria-hidden="true" />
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

      <el-input
        ref="editorRef"
        v-model="chat.prompt.value"
        type="textarea"
        :autosize="autosizeConfig"
        :disabled="disabled"
        :aria-label="t('aiChat.promptLabel')"
        :placeholder="t('aiChat.inputPlaceholder')"
        class="composer__editor"
        @keydown="onEditorKeydown"
      />

      <div class="composer__toolbar">
        <div class="composer__tools-left">
          <AiTextAttachmentPicker
            v-model="chat.attachment.value"
            compact
            :disabled="chat.sending.value || disabled"
            :context-revision="chat.contextRevision.value"
          />
          <AiImageAttachmentPicker
            ref="imagePicker"
            compact
            :chat="chat"
            :disabled="chat.sending.value || disabled"
          />
          <slot name="tools-extra" />
        </div>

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
          <span v-if="!compact" class="composer__hint">{{ t('aiChat.composerHint') }}</span>

          <el-tooltip
            v-if="chat.sending.value"
            :content="t('aiChat.btnStop')"
            :trigger-keys="[]"
            :disabled="mobile"
            placement="top"
          >
            <el-button
              class="composer__stop-btn"
              type="danger"
              plain
              circle
              :icon="Square"
              :aria-label="t('aiChat.btnStop')"
              @click="chat.stop()"
            />
          </el-tooltip>

          <el-button
            v-else
            class="composer__send-btn"
            :class="{ 'composer__send-btn--circle': mobile }"
            type="primary"
            :circle="mobile"
            :icon="ArrowUp"
            :disabled="sendDisabled"
            :aria-label="t('aiChat.btnSend')"
            @click="emit('send')"
          >
            <span v-if="!mobile" class="composer__send-label">{{ t('aiChat.btnSend') }}</span>
          </el-button>
        </div>
      </div>
    </form>
    <p v-if="!compact" class="composer__disclaimer">
      {{ disclaimerText }}
    </p>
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
  import { AlertCircle, ArrowUp, Paperclip, Square } from '@lucide/vue'
  import AiImageAttachmentPicker from '@/components/common/AiImageAttachmentPicker.vue'
  import AiTextAttachmentPicker from '@/components/common/AiTextAttachmentPicker.vue'
  import type { useAiChatSession } from '@/composables/useAiChatSession'
  import { aiPromptWithAttachment } from '@/utils/aiTextAttachment'

  const MAX_PROMPT_CHARS = 4000
  const COUNTER_SHOW_THRESHOLD = 2400

  const props = withDefaults(
    defineProps<{
      chat: ReturnType<typeof useAiChatSession>
      compact?: boolean
      mobile?: boolean
      disabled?: boolean
    }>(),
    { compact: false, mobile: false, disabled: false },
  )

  const emit = defineEmits<{ send: []; 'mention-trigger': [] }>()
  const { t } = useI18n({ useScope: 'global' })
  const editorRef = ref<InputInstance | null>(null)
  const imagePicker = ref<InstanceType<typeof AiImageAttachmentPicker> | null>(null)
  const isDragging = ref(false)
  let dragDepth = 0

  const autosizeConfig = computed(() => {
    if (props.mobile) return { minRows: 1, maxRows: 5 }
    return props.compact ? { minRows: 2, maxRows: 5 } : { minRows: 2, maxRows: 8 }
  })

  const combinedChars = computed(
    () => aiPromptWithAttachment(props.chat.prompt.value, props.chat.attachment.value).length,
  )

  const showCharCounter = computed(() => combinedChars.value >= COUNTER_SHOW_THRESHOLD)

  const sendDisabled = computed(
    () =>
      props.disabled ||
      props.chat.sending.value ||
      !props.chat.prompt.value.trim() ||
      Boolean(props.chat.pendingTurnId.value),
  )

  const disclaimerText = computed(() => {
    if (props.chat.attachment.value) return t('aiChat.attachmentRetention')
    if (props.chat.images.value.length > 0) return t('aiChat.imageProviderNotice')
    return t('aiChat.disclaimer')
  })

  function onEditorKeydown(event: Event | KeyboardEvent) {
    if (!(event instanceof KeyboardEvent)) return
    // 中文/日文输入法组字期间按下 Enter 绝不触发提交
    if (event.isComposing || event.keyCode === 229) return
    // 在行首或空白后键入 @ 快捷唤起站内异常对象选择器，避免误把 @ 留进提问正文
    if (
      event.key === '@' &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !props.disabled &&
      !props.chat.sending.value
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
    const isMetaSend = event.key === 'Enter' && (event.metaKey || event.ctrlKey)
    // 手机端软键盘按回车保持换行，避免触控误发；桌面端 Enter 发送、Shift+Enter 换行
    const isPlainEnterSend =
      !props.mobile && event.key === 'Enter' && !event.shiftKey && !event.altKey
    if (!isMetaSend && !isPlainEnterSend) return
    event.preventDefault()
    if (!sendDisabled.value) emit('send')
  }

  function onPaste(event: Event) {
    imagePicker.value?.onPaste(event as ClipboardEvent)
  }

  function onDragEnter(event: Event) {
    const dragEvent = event as DragEvent
    if (props.disabled || props.chat.sending.value) return
    if (!dragEvent.dataTransfer?.types.includes('Files')) return
    dragDepth += 1
    isDragging.value = true
  }

  function onDragLeave() {
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0) isDragging.value = false
  }

  function onDragOver(event: Event) {
    imagePicker.value?.onDragOver(event as DragEvent)
  }

  function onDrop(event: Event) {
    dragDepth = 0
    isDragging.value = false
    imagePicker.value?.onDrop(event as DragEvent)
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
    padding: 10px 12px 8px;
    border-radius: 16px;
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-sm);
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .composer:focus-within {
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px var(--color-primary-soft);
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

  /* 去除嵌套内边框，避免与外层圆角胶囊形成框套框 */
  .composer :deep(.composer__editor .el-textarea__inner) {
    padding: 2px 2px 4px;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    resize: none;
    font-size: var(--font-size-md);
    line-height: 1.6;
    color: var(--color-text-primary);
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
    width: 34px;
    height: 34px;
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

  .composer__send-btn {
    border-radius: 999px;
    padding: 6px 14px;
    height: 32px;
    font-weight: 600;
  }

  .composer--compact .composer__send-btn {
    padding: 6px 12px;
    height: 30px;
  }

  .composer__stop-btn {
    width: 32px;
    height: 32px;
  }

  .composer__disclaimer {
    margin: 0;
    text-align: center;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.45;
  }

  @media (max-width: 900px) {
    .composer__hint {
      display: none;
    }
  }
</style>

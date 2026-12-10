<template>
  <div
    v-if="visible"
    class="ai-launcher"
    :class="{ 'ai-launcher--open': open, 'ai-launcher--mobile': mobile }"
  >
    <el-tooltip :content="t('aiPanel.open')" placement="bottom">
      <button
        ref="trigger"
        type="button"
        class="ai-launcher__button"
        :aria-label="t('aiPanel.open')"
        @click="openPanel"
      >
        <Sparkles :size="18" aria-hidden="true" />
      </button>
    </el-tooltip>
    <el-drawer
      v-model="open"
      append-to-body
      direction="rtl"
      :modal="false"
      :size="mobile ? '100%' : 'var(--drawer-w-sm)'"
      :title="t('aiPanel.title')"
      class="ai-assistant-drawer"
      @opened="input?.focus()"
      @closed="restoreLauncherFocus"
    >
      <div class="ai-panel">
        <el-segmented v-model="mode" :options="modeOptions" :disabled="chat.sending.value" />
        <div v-if="mode === 'page'" class="ai-panel__context">
          <span>{{ t('aiPanel.pageContext', { page: capturedPageLabel }) }}</span>
          <el-button v-if="contextStale" text type="primary" @click="capturePage">{{
            t('aiPanel.updateContext')
          }}</el-button>
        </div>
        <div v-if="!chat.messages.value.length" class="ai-panel__empty">
          {{ t('aiPanel.empty') }}
        </div>
        <div
          v-else
          ref="messageList"
          class="ai-panel__messages"
          aria-live="polite"
          @scroll="onMessageScroll"
        >
          <div
            v-for="message in chat.messages.value"
            :key="message.id"
            class="ai-panel__message"
            :class="`ai-panel__message--${message.role}`"
          >
            <strong>{{
              message.role === 'user' ? t('aiChat.bubbleMe') : t('aiChat.bubbleAi')
            }}</strong>
            <AiMessageContent
              :content="aiMessageBody(message, t)"
              :role="message.role"
              :streaming="message.status === 'IN_PROGRESS'"
            />
            <AiMessageImages v-if="message.role === 'user'" :images="message.images ?? []" />
            <AiSourceReferences
              v-if="message.role === 'assistant'"
              :sources="message.sources ?? []"
            />
          </div>
        </div>
        <AiFollowUpSuggestions
          :messages="chat.messages.value"
          :has-draft="Boolean(chat.prompt.value.trim())"
          @select="(value) => (chat.prompt.value = value)"
        />
        <div
          class="ai-panel__composer"
          @paste="handleImagePaste"
          @drop="handleImageDrop"
          @dragover="handleImageDragOver"
        >
          <div v-if="chat.sendError.value" class="ai-panel__error" role="alert">
            {{ t(chat.sendErrorKey.value) }}
          </div>
          <el-button v-if="chat.pendingTurnId.value" text @click="chat.reconcileTurn()">
            {{ t('aiChat.checkTurnStatus') }}
          </el-button>
          <el-input
            ref="input"
            v-model="chat.prompt.value"
            type="textarea"
            :rows="4"
            :placeholder="t('aiChat.inputPlaceholder')"
            :aria-label="t('aiChat.promptLabel')"
            @keydown.ctrl.enter.prevent="onShortcutSend"
            @keydown.meta.enter.prevent="onShortcutSend"
          />
          <AiTextAttachmentPicker
            v-model="chat.attachment.value"
            :disabled="chat.sending.value"
            :context-revision="chat.contextRevision.value"
          />
          <AiImageAttachmentPicker ref="imagePicker" :chat="chat" :disabled="chat.sending.value" />
          <div class="ai-panel__actions">
            <div class="ai-panel__actions-left">
              <el-tooltip
                v-if="chat.sending.value"
                :content="t('aiChat.btnStop')"
                :trigger-keys="[]"
                placement="top"
              >
                <el-button :icon="Square" :aria-label="t('aiChat.btnStop')" @click="chat.stop()" />
              </el-tooltip>
              <el-tooltip :content="t('aiChat.btnNewSession')" :trigger-keys="[]" placement="top">
                <el-button
                  :icon="Plus"
                  :aria-label="t('aiChat.btnNewSession')"
                  :disabled="chat.sending.value"
                  @click="chat.reset()"
                />
              </el-tooltip>
            </div>
            <el-button
              type="primary"
              :icon="Send"
              :loading="chat.sending.value"
              :disabled="!chat.prompt.value.trim() || !!chat.pendingTurnId.value"
              @click="send"
            >
              {{ t('aiChat.btnSend') }}
            </el-button>
          </div>
          <RouterLink
            v-if="!mobile"
            to="/system/ai-chat"
            class="ai-panel__full-link"
            @click="open = false"
            >{{ t('aiPanel.fullPage') }}</RouterLink
          >
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Plus, Send, Sparkles, Square } from '@lucide/vue'
  import type { InputInstance } from 'element-plus'
  import AiMessageContent from '@/components/common/AiMessageContent.vue'
  import AiMessageImages from '@/components/common/AiMessageImages.vue'
  import AiImageAttachmentPicker from '@/components/common/AiImageAttachmentPicker.vue'
  import AiFollowUpSuggestions from '@/components/common/AiFollowUpSuggestions.vue'
  import AiSourceReferences from '@/components/common/AiSourceReferences.vue'
  import AiTextAttachmentPicker from '@/components/common/AiTextAttachmentPicker.vue'
  import { useAiChatSession } from '@/composables/useAiChatSession'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { useAiAutoScroll } from '@/composables/useAiAutoScroll'
  import { aiMessageBody } from '@/utils/aiMessagePresentation'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { aiPageLabelKey, aiPageType } from '@/utils/aiPageContext'

  defineProps<{ mobile?: boolean }>()
  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const route = useRoute()
  const chat = useAiChatSession()
  useTenantChangeGuard(chat.hasUnsavedDraft, chat.tenantGuardState)
  const imagePicker = ref<InstanceType<typeof AiImageAttachmentPicker> | null>(null)
  function handleImagePaste(event: Event) {
    imagePicker.value?.onPaste(event as ClipboardEvent)
  }
  function handleImageDrop(event: Event) {
    imagePicker.value?.onDrop(event as DragEvent)
  }
  function handleImageDragOver(event: Event) {
    imagePicker.value?.onDragOver(event as DragEvent)
  }
  const { element: messageList, onScroll: onMessageScroll } = useAiAutoScroll(
    computed(() => [chat.messages.value.length, chat.messages.value.at(-1)?.content]),
  )
  const trigger = ref<HTMLElement | null>(null)
  const input = ref<InputInstance | null>(null)
  const open = ref(false)
  const mode = ref<'system' | 'page'>('system')
  const capturedPageType = ref<string | undefined>()
  const capturedPageLabel = computed(() => {
    const key = aiPageLabelKey(capturedPageType.value)
    return key ? t(key) : t('aiPanel.noPageContext')
  })
  const visible = computed(
    () => auth.isLoggedIn && auth.hasCapability('AI_ASSISTANT_USE') && Boolean(tenant.tenantId),
  )
  const currentPageType = computed(() => aiPageType(route.name))
  const contextStale = computed(
    () => mode.value === 'page' && currentPageType.value !== capturedPageType.value,
  )
  const modeOptions = computed(() => [
    { label: t('aiPanel.systemMode'), value: 'system' },
    { label: t('aiPanel.pageMode'), value: 'page', disabled: !currentPageType.value },
  ])

  function capturePage() {
    capturedPageType.value = currentPageType.value
    if (!capturedPageType.value) mode.value = 'system'
  }

  function openPanel() {
    capturePage()
    open.value = true
  }

  function restoreLauncherFocus() {
    // Element Plus 在离场过渡后才关闭焦点陷阱；延迟到后续绘制再恢复焦点，避免陷阱拆除时将焦点抢回。
    requestAnimationFrame(() => {
      requestAnimationFrame(() => trigger.value?.focus({ preventScroll: true }))
    })
  }

  async function send() {
    await chat.send(
      t('aiChat.emptyAnswer'),
      mode.value === 'page' ? capturedPageType.value : undefined,
      t('aiChat.stopped'),
    )
  }

  function onShortcutSend() {
    if (chat.sending.value || !chat.prompt.value.trim() || chat.pendingTurnId.value) return
    void send()
  }

  useTenantReload(() => {
    chat.reset(true)
    open.value = false
    if (visible.value) void chat.loadImageCapabilities()
  })
</script>

<style scoped>
  .ai-launcher {
    position: fixed;
    right: var(--space-lg);
    bottom: calc(var(--space-lg) + env(safe-area-inset-bottom, 0px));
    z-index: var(--z-ai-fab);
  }

  .ai-launcher__button {
    display: inline-grid;
    place-items: center;
    width: 46px;
    height: 46px;
    border: 1px solid var(--color-primary);
    border-radius: 50%;
    color: var(--color-primary-text);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-surface-hover);
    cursor: pointer;
    transition:
      color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      border-color var(--motion-duration-sm) var(--motion-ease-standard);
  }
  .ai-launcher--open .ai-launcher__button {
    visibility: hidden;
    pointer-events: none;
  }
  .ai-launcher--open {
    pointer-events: none;
  }
  .ai-launcher--open :deep(.el-overlay),
  .ai-launcher--open :deep(.el-drawer) {
    pointer-events: auto;
  }
  .ai-launcher__button:hover {
    color: var(--button-primary-text);
    background: var(--color-primary);
  }
  .ai-launcher__button:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  @media (max-width: 860px) {
    .ai-launcher {
      right: var(--space-md);
      bottom: calc(76px + var(--space-md) + env(safe-area-inset-bottom, 0px));
    }
    .ai-launcher--mobile {
      position: static;
      right: auto;
      bottom: auto;
    }
  }
  .ai-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    gap: var(--space-md);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .ai-panel__context {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
  }
  .ai-panel__empty {
    flex: 1;
    display: grid;
    place-items: center;
    color: var(--color-text-tertiary);
  }
  .ai-panel__messages {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
  }
  .ai-panel__message {
    display: grid;
    gap: var(--space-xs);
    max-width: 90%;
    padding: var(--space-sm);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .ai-panel__message--user {
    align-self: flex-end;
    background: var(--color-fill-light);
  }
  .ai-panel__message--assistant {
    align-self: flex-start;
    background: var(--color-bg-card);
  }
  .ai-panel__message strong,
  .ai-panel__message small {
    font-size: var(--font-size-sm);
  }
  .ai-panel__composer {
    display: grid;
    gap: var(--space-sm);
    flex-shrink: 0;
    padding-top: var(--space-md);
    border-top: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }
  .ai-panel__actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
  }
  .ai-panel__actions-left {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
  }
  .ai-panel__actions-left :deep(.el-button + .el-button) {
    margin-left: 0;
  }
  .ai-panel__full-link {
    justify-self: end;
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-primary-text);
    text-decoration: none;
  }
  .ai-panel__full-link:hover {
    text-decoration: underline;
  }
  .ai-panel__error {
    color: var(--color-danger-text);
    font-size: var(--font-size-sm);
  }
  @media (prefers-reduced-motion: reduce) {
    .ai-launcher__button {
      transition: none;
    }
  }
</style>

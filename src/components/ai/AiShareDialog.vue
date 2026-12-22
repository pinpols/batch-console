<template>
  <el-dialog
    :model-value="modelValue"
    width="min(500px, 92vw)"
    append-to-body
    destroy-on-close
    class="ai-share-dialog"
    @update:model-value="(val: boolean) => emit('update:modelValue', val)"
  >
    <template #header>
      <div class="ai-share__head">
        <span class="ai-share__head-icon" aria-hidden="true">
          <Share2 :size="15" />
        </span>
        <div class="ai-share__head-text">
          <h3 class="ai-share__title">{{ t('aiChat.shareTitle') }}</h3>
          <p class="ai-share__subtitle">
            <ShieldCheck :size="12" class="ai-share__subtitle-ico" aria-hidden="true" />
            <span>{{ t('aiChat.shareScopeNotice') }}</span>
          </p>
        </div>
      </div>
    </template>

    <div class="ai-share__body">
      <div class="ai-share__create-row">
        <span class="ai-share__label">{{ t('aiChat.shareExpireLabel') }}</span>
        <div
          class="ai-share__ttl-group"
          role="radiogroup"
          :aria-label="t('aiChat.shareExpireLabel')"
        >
          <button
            v-for="option in ttlOptions"
            :key="option.days"
            type="button"
            role="radio"
            class="ai-share__ttl-btn"
            :class="{ 'is-active': expireDays === option.days }"
            :aria-checked="expireDays === option.days"
            @click="expireDays = option.days"
          >
            {{ option.label }}
          </button>
        </div>
        <el-button
          type="primary"
          size="small"
          :icon="Share2"
          :loading="creating"
          :disabled="!conversationId"
          class="ai-share__create-btn"
          @click="createShare"
        >
          {{ t('aiChat.shareCreateBtn') }}
        </el-button>
      </div>

      <div v-if="latestShareUrl" class="ai-share__latest">
        <code class="ai-share__latest-url" :title="latestShareUrl">{{ latestShareUrl }}</code>
        <div class="ai-share__latest-actions">
          <button type="button" class="ai-share__copy-pill" @click="copyUrl(latestShareUrl)">
            <Copy :size="12" aria-hidden="true" />
            <span>{{ t('aiChat.shareCopyLink') }}</span>
          </button>
          <el-tooltip :content="t('aiChat.shareOpenPreview')" :trigger-keys="[]" placement="top">
            <button
              type="button"
              class="ai-share__icon-btn"
              :aria-label="t('aiChat.shareOpenPreview')"
              @click="openShareUrl(latestShareUrl)"
            >
              <ExternalLink :size="13" aria-hidden="true" />
            </button>
          </el-tooltip>
        </div>
      </div>

      <div class="ai-share__section">
        <div class="ai-share__section-head">
          <span class="ai-share__section-title">{{ t('aiChat.shareActiveListTitle') }}</span>
          <span v-if="shares.length" class="ai-share__count">{{ shares.length }}</span>
        </div>
        <div v-loading="loading" class="ai-share__list-wrap">
          <p v-if="!loading && !shares.length" class="ai-share__empty">
            {{ t('aiChat.shareActiveEmpty') }}
          </p>
          <div v-else class="ai-share__list">
            <div v-for="item in shares" :key="item.shareToken" class="ai-share__item">
              <div class="ai-share__item-meta">
                <span class="ai-share__item-turns">
                  {{ t('aiChat.shareTurnsCount', { count: item.maxTurnNo }) }}
                </span>
                <span class="ai-share__item-sep" aria-hidden="true">·</span>
                <span class="ai-share__item-exp">
                  {{ t('aiChat.shareExpiresAt', { time: formatTime(item.expiresAt) }) }}
                </span>
              </div>
              <div class="ai-share__item-actions">
                <el-tooltip :content="t('aiChat.shareCopyLink')" :trigger-keys="[]" placement="top">
                  <button
                    type="button"
                    class="ai-share__icon-btn"
                    :aria-label="t('aiChat.shareCopyLink')"
                    @click="copyUrl(shareUrlFor(item.shareToken))"
                  >
                    <Copy :size="13" aria-hidden="true" />
                  </button>
                </el-tooltip>
                <el-tooltip
                  :content="t('aiChat.shareOpenPreview')"
                  :trigger-keys="[]"
                  placement="top"
                >
                  <button
                    type="button"
                    class="ai-share__icon-btn"
                    :aria-label="t('aiChat.shareOpenPreview')"
                    @click="openShareUrl(shareUrlFor(item.shareToken))"
                  >
                    <ExternalLink :size="13" aria-hidden="true" />
                  </button>
                </el-tooltip>
                <el-tooltip :content="t('aiChat.shareRevoke')" :trigger-keys="[]" placement="top">
                  <button
                    type="button"
                    class="ai-share__icon-btn is-danger"
                    :disabled="revokingToken === item.shareToken"
                    :aria-label="t('aiChat.shareRevoke')"
                    @click="revoke(item.shareToken)"
                  >
                    <Trash2 :size="13" aria-hidden="true" />
                  </button>
                </el-tooltip>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="ai-share__footer-row">
        <button type="button" class="ai-share__personal-btn" @click="emit('copy-personal-link')">
          <Link2 :size="13" aria-hidden="true" />
          <span>{{ t('aiChat.copySessionLink') }}</span>
        </button>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Copy, ExternalLink, Link2, Share2, ShieldCheck, Trash2 } from '@lucide/vue'
  import {
    createAiConversationShare,
    listAiConversationShares,
    revokeAiConversationShare,
    type AiConversationShare,
  } from '@/api/ai'
  import { copyText } from '@/utils/clipboard'
  import { fmtDatetime } from '@/utils/datetime'

  const props = defineProps<{
    modelValue: boolean
    conversationId: string
  }>()

  const emit = defineEmits<{
    'update:modelValue': [value: boolean]
    'copy-personal-link': []
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const expireDays = ref<1 | 7 | 30>(7)
  const shares = ref<AiConversationShare[]>([])
  const loading = ref(false)
  const creating = ref(false)
  const revokingToken = ref('')
  const latestShareToken = ref('')
  let loadSeq = 0

  const ttlOptions = computed(() => [
    { days: 1 as const, label: t('aiChat.shareExpire1d') },
    { days: 7 as const, label: t('aiChat.shareExpire7d') },
    { days: 30 as const, label: t('aiChat.shareExpire30d') },
  ])

  const latestShareUrl = computed(() =>
    latestShareToken.value ? shareUrlFor(latestShareToken.value) : '',
  )

  function shareUrlFor(token: string): string {
    if (typeof window === 'undefined') return `/system/ai-chat/shared/${encodeURIComponent(token)}`
    return `${window.location.origin}/system/ai-chat/shared/${encodeURIComponent(token)}`
  }

  function formatTime(iso: string): string {
    return fmtDatetime(iso) || iso
  }

  async function loadShares() {
    if (!props.conversationId) {
      shares.value = []
      return
    }
    const seq = ++loadSeq
    loading.value = true
    try {
      const list = await listAiConversationShares(props.conversationId)
      if (seq !== loadSeq) return
      shares.value = list
    } catch {
      if (seq === loadSeq) shares.value = []
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  async function createShare() {
    if (!props.conversationId || creating.value) return
    creating.value = true
    try {
      const created = await createAiConversationShare(props.conversationId, expireDays.value)
      latestShareToken.value = created.shareToken
      shares.value = [
        created,
        ...shares.value.filter((item) => item.shareToken !== created.shareToken),
      ]
      const copied = await copyText(shareUrlFor(created.shareToken))
      ElMessage.success(copied ? t('aiChat.shareCreated') : t('aiChat.shareLinkCopied'))
    } catch {
      ElMessage.error(t('aiChat.shareCreateFailed'))
    } finally {
      creating.value = false
    }
  }

  async function copyUrl(url: string) {
    const ok = await copyText(url)
    if (ok) ElMessage.success(t('aiChat.shareLinkCopied'))
    else ElMessage.error(t('aiChat.sessionLinkCopyFailed'))
  }

  function openShareUrl(url: string) {
    if (typeof window === 'undefined') return
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  async function revoke(token: string) {
    if (!props.conversationId || revokingToken.value) return
    revokingToken.value = token
    try {
      await revokeAiConversationShare(props.conversationId, token)
      shares.value = shares.value.filter((item) => item.shareToken !== token)
      if (latestShareToken.value === token) latestShareToken.value = ''
      ElMessage.success(t('aiChat.shareRevoked'))
    } catch {
      ElMessage.error(t('aiChat.shareRevokeFailed'))
    } finally {
      revokingToken.value = ''
    }
  }

  watch(
    () => [props.modelValue, props.conversationId] as const,
    ([open]) => {
      if (open) {
        latestShareToken.value = ''
        void loadShares()
      }
    },
  )
</script>

<style scoped>
  .ai-share__head {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding-right: 24px;
  }

  .ai-share__head-icon {
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    flex: none;
    border-radius: 9px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 20%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 8%, var(--surface-recessed));
    color: var(--color-primary-text);
  }

  .ai-share__head-text {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .ai-share__title {
    margin: 0;
    font-size: 14.5px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.3;
  }

  .ai-share__subtitle {
    margin: 0;
    display: flex;
    align-items: flex-start;
    gap: 5px;
    font-size: 12px;
    line-height: 1.45;
    color: var(--color-text-tertiary);
  }

  .ai-share__subtitle-ico {
    flex: none;
    margin-top: 2px;
    color: var(--color-primary-text);
  }

  .ai-share__body {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .ai-share__create-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ai-share__label {
    font-size: 12px;
    font-weight: 550;
    color: var(--color-text-secondary);
  }

  .ai-share__ttl-group {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: 8px;
    border: 1px solid var(--color-border-light);
    background: var(--surface-recessed);
    gap: 2px;
  }

  .ai-share__ttl-btn {
    height: 24px;
    padding: 0 9px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-share__ttl-btn.is-active {
    background: var(--color-bg-card);
    color: var(--color-primary-text);
    font-weight: 600;
    box-shadow: var(--shadow-sm);
  }

  .ai-share__create-btn {
    margin-left: auto;
  }

  .ai-share__latest {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px 6px 10px;
    border-radius: 10px;
    border: 1px solid color-mix(in srgb, var(--color-success) 32%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-success-light) 48%, var(--color-bg-card));
  }

  .ai-share__latest-url {
    flex: 1 1 auto;
    min-width: 0;
    font-family: var(--font-family-mono);
    font-size: 11.5px;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ai-share__latest-actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }

  .ai-share__copy-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 9px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    border-radius: 7px;
    background: var(--color-bg-card);
    color: var(--color-primary-text);
    font: inherit;
    font-size: 11.5px;
    font-weight: 550;
    cursor: pointer;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-share__copy-pill:hover {
    background: var(--color-primary-soft);
  }

  .ai-share__section {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ai-share__section-head {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .ai-share__section-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .ai-share__count {
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
  }

  .ai-share__list-wrap {
    min-height: 36px;
  }

  .ai-share__empty {
    margin: 0;
    padding: 8px 0;
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .ai-share__list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 200px;
    overflow-y: auto;
  }

  .ai-share__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 8px;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-share__item:hover {
    background: var(--color-bg-subtle);
  }

  .ai-share__item-meta {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
    min-width: 0;
    font-size: 12px;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .ai-share__item-turns {
    font-weight: 550;
    color: var(--color-text-primary);
  }

  .ai-share__item-sep {
    color: var(--color-text-tertiary);
  }

  .ai-share__item-exp {
    color: var(--color-text-tertiary);
    font-size: 11.5px;
  }

  .ai-share__item-actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    flex: none;
  }

  .ai-share__icon-btn {
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-share__icon-btn:hover:not(:disabled) {
    background: var(--surface-recessed);
    color: var(--color-text-primary);
  }

  .ai-share__icon-btn.is-danger:hover:not(:disabled) {
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
    color: var(--color-danger-text);
  }

  .ai-share__icon-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .ai-share__icon-btn:focus-visible,
  .ai-share__copy-pill:focus-visible,
  .ai-share__personal-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .ai-share__footer-row {
    display: flex;
    align-items: center;
    padding-top: 8px;
    border-top: 1px solid color-mix(in srgb, var(--color-border-light) 75%, transparent);
  }

  .ai-share__personal-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 8px;
    margin-left: -8px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--color-text-tertiary);
    font: inherit;
    font-size: 12px;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-share__personal-btn:hover {
    background: var(--surface-recessed);
    color: var(--color-text-primary);
  }
</style>

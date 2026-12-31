<template>
  <PageContainer>
    <PageHeader />

    <div class="workspace-card workspace-card--flat-body ai-shared">
      <div v-loading="loading" class="workspace-card__body ai-shared__body">
        <div v-if="!hasTenant" class="ai-shared__empty">
          <EmptyState :description="t('apiError.selectTenantFirst')" />
        </div>
        <div v-else-if="!loading && notFound" class="ai-shared__empty">
          <div class="ai-shared__empty-icon" aria-hidden="true">
            <ShieldAlert :size="22" />
          </div>
          <h2 class="ai-shared__empty-title">{{ t('aiChat.sharedNotFoundTitle') }}</h2>
          <p class="ai-shared__empty-desc">{{ t('aiChat.sharedNotFoundDesc') }}</p>
          <el-button type="primary" :icon="ArrowLeft" @click="goToAiChat">
            {{ t('aiChat.sharedBackToAi') }}
          </el-button>
        </div>

        <template v-else-if="detail">
          <header class="ai-shared__head">
            <div class="ai-shared__head-main">
              <span class="ai-shared__badge">
                <Share2 :size="12" aria-hidden="true" />
                <span>{{ t('aiChat.sharedBadge') }}</span>
              </span>
              <h2 class="ai-shared__title">{{ displayTitle }}</h2>
              <p class="ai-shared__meta">
                {{
                  t('aiChat.sharedMeta', {
                    owner: detail.sharedBy,
                    expires: fmtDatetime(detail.expiresAt) || detail.expiresAt,
                    count: detail.turns.length,
                  })
                }}
              </p>
            </div>
            <div class="ai-shared__head-actions">
              <el-button size="small" plain :icon="Download" @click="downloadMarkdown">
                {{ t('aiChat.exportAnswerMd') }}
              </el-button>
              <el-button size="small" plain :icon="Copy" @click="copyCurrentLink">
                {{ t('aiChat.shareCopyLink') }}
              </el-button>
              <el-button size="small" type="primary" :icon="ArrowLeft" @click="goToAiChat">
                {{ t('aiChat.sharedBackToAi') }}
              </el-button>
            </div>
          </header>

          <div class="ai-shared__transcript">
            <div
              v-for="item in displayMessages"
              :key="item.id"
              class="ai-shared__bubble"
              :class="`is-${item.role}`"
            >
              <template v-if="item.role === 'user'">
                <div class="ai-shared__user-pill">
                  <AiMessageContent :content="item.content" role="user" :show-copy-button="false" />
                </div>
              </template>
              <template v-else>
                <div class="ai-shared__ai-avatar" aria-hidden="true">
                  <Sparkles :size="14" />
                </div>
                <div class="ai-shared__ai-col">
                  <AiMessageContent
                    :content="item.content"
                    role="assistant"
                    :show-copy-button="false"
                    @navigate="(to) => void router.push(to)"
                  />
                  <AiMessageEntityLinks
                    :content="item.content"
                    @navigate="(to) => void router.push(to)"
                  />
                  <AiSourceReferences :sources="item.sources" />
                  <div v-if="item.modelName" class="ai-shared__model">
                    {{ t('aiChat.modelBy', { model: item.modelName }) }}
                  </div>
                </div>
              </template>
            </div>
          </div>
        </template>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { ArrowLeft, Copy, Download, Share2, ShieldAlert, Sparkles } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import AiMessageContent from '@/components/ai/AiMessageContent.vue'
  import AiMessageEntityLinks from '@/components/ai/AiMessageEntityLinks.vue'
  import AiSourceReferences from '@/components/ai/AiSourceReferences.vue'
  import { getAiSharedConversation, type AiSharedConversation } from '@/api/ai'
  import { extractInlineSources } from '@/composables/useAiChatSession'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantStore } from '@/stores/tenant'
  import { buildConversationMarkdown, downloadTextFile } from '@/utils/aiExport'
  import { copyText } from '@/utils/clipboard'
  import { fmtDatetime } from '@/utils/datetime'

  const route = useRoute()
  const router = useRouter()
  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const hasTenant = computed(() => Boolean(tenant.tenantId?.trim()))

  const loading = ref(Boolean(tenant.tenantId?.trim()))
  const notFound = ref(false)
  const detail = ref<AiSharedConversation | null>(null)
  let loadSeq = 0

  const shareToken = computed(() => String(route.params.shareToken ?? '').trim())

  const displayTitle = computed(() => {
    const raw = detail.value?.title?.trim()
    if (raw && raw !== 'AI conversation') return raw
    const firstPrompt = detail.value?.turns[0]?.prompt?.replace(/\s+/g, ' ').trim()
    if (firstPrompt) return firstPrompt.length > 72 ? `${firstPrompt.slice(0, 72)}…` : firstPrompt
    return t('aiChat.tabChat')
  })

  const displayMessages = computed(() => {
    const turns = detail.value?.turns ?? []
    return turns.flatMap((turn) => {
      const parsed = extractInlineSources(turn.response || t('aiChat.emptyAnswer'))
      return [
        {
          id: `${turn.turnNo}-u`,
          role: 'user' as const,
          content: turn.prompt,
          sources: [] as Array<{ source: string }>,
          modelName: undefined as string | undefined,
        },
        {
          id: `${turn.turnNo}-a`,
          role: 'assistant' as const,
          content: parsed.content,
          sources: parsed.sources,
          modelName: turn.modelName ?? undefined,
        },
      ]
    })
  })

  async function loadShared() {
    const token = shareToken.value
    if (!hasTenant.value) {
      detail.value = null
      notFound.value = false
      loading.value = false
      return
    }
    if (!token) {
      detail.value = null
      notFound.value = true
      loading.value = false
      return
    }
    const seq = ++loadSeq
    loading.value = true
    notFound.value = false
    try {
      const res = await getAiSharedConversation(token)
      if (seq !== loadSeq) return
      detail.value = res
    } catch {
      if (seq !== loadSeq) return
      detail.value = null
      notFound.value = true
    } finally {
      if (seq === loadSeq) loading.value = false
    }
  }

  function downloadMarkdown() {
    if (!detail.value || !displayMessages.value.length) return
    const md = buildConversationMarkdown({
      title: displayTitle.value,
      messages: displayMessages.value,
    })
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
    if (downloadTextFile(`ai-shared-${stamp}.md`, md, 'text/markdown;charset=utf-8')) {
      ElMessage.success(t('aiChat.answerExported'))
    }
  }

  async function copyCurrentLink() {
    if (typeof window === 'undefined') return
    const ok = await copyText(window.location.href)
    if (ok) ElMessage.success(t('aiChat.shareLinkCopied'))
    else ElMessage.error(t('aiChat.sessionLinkCopyFailed'))
  }

  function goToAiChat() {
    void router.push('/system/ai-chat')
  }

  watch(
    () => tenant.tenantId,
    () => {
      loadSeq += 1
      detail.value = null
      notFound.value = false
      loading.value = Boolean(tenant.tenantId?.trim())
    },
    { flush: 'sync' },
  )

  useTenantReload(() => loadShared())

  watch(shareToken, () => {
    void loadShared()
  })
</script>

<style scoped>
  .ai-shared {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .ai-shared__body {
    flex: 1 1 auto;
    min-height: 420px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 18px 22px 28px;
  }

  .ai-shared__empty {
    margin: auto;
    max-width: 420px;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 10px;
    padding: 36px 16px;
  }

  .ai-shared__empty-icon {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: inline-grid;
    place-items: center;
    background: var(--color-warning-light);
    color: var(--color-warning-text);
  }

  .ai-shared__empty-title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .ai-shared__empty-desc {
    margin: 0 0 6px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  .ai-shared__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 12px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .ai-shared__head-main {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    flex: 1 1 320px;
  }

  .ai-shared__badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    align-self: flex-start;
    padding: 2px 9px;
    border-radius: var(--radius-pill);
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font-size: 11.5px;
    font-weight: 600;
  }

  .ai-shared__title {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.4;
  }

  .ai-shared__meta {
    margin: 0;
    font-size: 12.5px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .ai-shared__head-actions {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ai-shared__transcript {
    width: 100%;
    max-width: 860px;
    margin: 4px auto 0;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .ai-shared__bubble.is-user {
    display: flex;
    justify-content: flex-end;
  }

  .ai-shared__user-pill {
    max-width: min(76%, 620px);
    padding: 10px 14px;
    border-radius: 14px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 22%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary-soft) 68%, var(--color-bg-card));
  }

  .ai-shared__bubble.is-assistant {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 12px;
    align-items: start;
  }

  .ai-shared__ai-avatar {
    width: 28px;
    height: 28px;
    border-radius: 9px;
    display: inline-grid;
    place-items: center;
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .ai-shared__ai-col {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ai-shared__model {
    margin-top: 6px;
    font-size: 11.5px;
    color: var(--color-text-tertiary);
  }
</style>

<template>
  <PageContainer>
    <PageHeader />

    <div class="workspace-card workspace-card--flat-body ai-workspace">
      <div class="workspace-card__bar ai-workspace__bar">
        <div class="ai-workspace__bar-left">
          <el-tooltip
            v-if="activeTab === 'chat'"
            :content="t('aiChat.toggleSidebar')"
            :trigger-keys="[]"
            placement="bottom"
          >
            <el-button
              text
              size="small"
              :icon="sidebarOpen ? PanelLeftClose : PanelLeftOpen"
              :aria-label="t('aiChat.toggleSidebar')"
              @click="sidebarOpen = !sidebarOpen"
            />
          </el-tooltip>
          <span class="ai-workspace__bar-title">{{ activeHeaderTitle }}</span>
        </div>

        <div class="ai-workspace__bar-right">
          <el-segmented v-model="activeTab" size="small" :options="tabOptions" />
        </div>
      </div>

      <div v-if="activeTab === 'chat'" class="workspace-card__body ai-workspace__body">
        <div class="chat-layout" :class="{ 'chat-layout--sidebar-collapsed': !sidebarOpen }">
          <aside
            v-show="sidebarOpen"
            class="conversation-list"
            :aria-label="t('aiChat.historyTitle')"
          >
            <div class="conversation-list__top">
              <el-button
                class="conversation-list__new-btn"
                type="primary"
                plain
                :icon="Plus"
                :disabled="sending"
                @click="resetSession()"
              >
                {{ t('aiChat.btnNewSession') }}
              </el-button>
              <el-input
                v-if="conversations.length >= 3"
                v-model="historySearch"
                size="small"
                clearable
                :prefix-icon="Search"
                :placeholder="t('aiChat.historySearchPlaceholder')"
                :aria-label="t('aiChat.historySearchPlaceholder')"
              />
              <div class="conversation-list__head">
                <span>{{ t('aiChat.historyTitle') }}</span>
              </div>
            </div>

            <div class="conversation-list__scroll">
              <div v-if="historyLoading" v-loading="true" class="conversation-list__loading" />
              <div v-else-if="!historyAvailable" class="conversation-list__fallback">
                <p class="conversation-list__empty">{{ t('aiChat.historyUnavailable') }}</p>
                <el-button size="small" text @click="loadConversations">
                  {{ t('common.retry') }}
                </el-button>
              </div>
              <p v-else-if="!conversations.length" class="conversation-list__empty">
                {{ t('aiChat.historyEmpty') }}
              </p>
              <p v-else-if="!filteredConversations.length" class="conversation-list__empty">
                {{ t('aiChat.historySearchEmpty') }}
              </p>
              <div v-else class="conversation-list__items">
                <div
                  v-for="conversation in filteredConversations"
                  :key="conversation.id"
                  class="conversation-list__item"
                  :class="{ 'is-active': sessionId === conversation.id }"
                  :data-conversation-id="conversation.id"
                >
                  <el-button
                    text
                    class="conversation-list__open"
                    :type="sessionId === conversation.id ? 'primary' : 'default'"
                    @click="openConversation(conversation.id)"
                  >
                    {{ conversation.title }}
                  </el-button>
                  <el-button
                    text
                    size="small"
                    :icon="Trash2"
                    class="conversation-list__delete"
                    :disabled="writesFrozen"
                    :aria-label="t('aiChat.deleteConversation')"
                    @click="removeConversation(conversation.id)"
                  />
                </div>
                <el-button
                  v-if="historyHasMore && !historySearch.trim()"
                  size="small"
                  text
                  :loading="historyMoreLoading"
                  @click="loadMoreConversations"
                >
                  {{ t('aiChat.loadOlderConversations') }}
                </el-button>
                <p v-if="historyPageError" class="conversation-list__empty" role="alert">
                  {{ t('aiChat.historyLoadError') }}
                </p>
              </div>
            </div>

            <div
              v-if="costSummary"
              class="conversation-list__cost"
              :title="quotaTooltipText"
              role="status"
            >
              <div class="quota-ring" aria-hidden="true">
                <svg class="quota-ring__svg" viewBox="0 0 36 36">
                  <circle class="quota-ring__track" cx="18" cy="18" r="14" />
                  <circle
                    class="quota-ring__fill"
                    :class="{
                      'is-warn': quotaPercent !== null && quotaPercent >= 75 && quotaPercent < 90,
                      'is-danger': quotaPercent !== null && quotaPercent >= 90,
                    }"
                    cx="18"
                    cy="18"
                    r="14"
                    :stroke-dasharray="QUOTA_RING_CIRCUMFERENCE"
                    :stroke-dashoffset="quotaRingOffset"
                  />
                </svg>
                <span class="quota-ring__pct">
                  {{ quotaPercent !== null ? `${quotaPercent}%` : costSummary.requestCount }}
                </span>
              </div>
              <div class="quota-ring__meta">
                <div class="conversation-list__cost-title">{{ t('aiChat.quotaTitle') }}</div>
                <div class="quota-ring__sub">{{ quotaStatusText }}</div>
              </div>
            </div>
          </aside>

          <div class="chat-panel">
            <AiChatContextBanner
              :reference="linkedReference"
              :source-path="handoffSourcePath"
              :source-label="handoffSourceLabel"
              @navigate="(to) => void router.push(to)"
              @prompt="applyStarter"
              @select-run="selectLinkedWorkflowRun"
              @diagnosis-change="onContextDiagnosisChange"
              @clear="clearLinkedContext"
            />
            <div v-if="!aiAssistantStore.available" class="chat-panel__banner">
              <div class="history-error" role="status">{{ unavailableReasonText }}</div>
            </div>
            <div v-if="historyError" class="chat-panel__banner">
              <div class="history-error" role="alert">{{ t(historyErrorKey) }}</div>
            </div>

            <div
              ref="chatList"
              v-loading="historyTurnsLoading"
              class="chat-list"
              aria-live="polite"
              @scroll="onChatScroll"
            >
              <div class="chat-list__inner">
                <el-button
                  v-if="hasOlderTurns"
                  class="chat-list__older"
                  size="small"
                  text
                  :loading="historyTurnsLoading"
                  @click="loadOlderTurns"
                >
                  {{ t('aiChat.loadOlder') }}
                </el-button>

                <AiWelcomeStarters
                  v-if="!messages.length && !historyTurnsLoading"
                  :scene="activeGuideScene"
                  :run-id="linkedWorkflowRunId"
                  @select="applyStarter"
                />

                <template v-else>
                  <div
                    v-for="item in messages"
                    :key="item.id"
                    class="bubble"
                    :class="`bubble--${item.role}`"
                  >
                    <template v-if="item.role === 'user'">
                      <span class="bubble__meta-sr">{{ t('aiChat.bubbleMe') }}</span>
                      <AiMessageContent
                        class="bubble__body"
                        :content="messageBody(item)"
                        role="user"
                        :show-copy-button="false"
                      />
                      <AiMessageImages :images="item.images ?? []" />
                    </template>

                    <template v-else>
                      <div class="bubble__avatar" aria-hidden="true">
                        <Sparkles :size="14" />
                      </div>
                      <div class="bubble__content-col">
                        <span class="bubble__meta-sr">{{ t('aiChat.bubbleAi') }}</span>
                        <div
                          v-if="item.decision && item.decision !== 'APPROVED'"
                          class="gate-notice"
                        >
                          <div class="gate-notice__head">
                            <span class="gate-notice__title">{{ t('aiChat.gateTitle') }}</span>
                            <span class="gate-notice__tag">{{ decisionLabel(item.decision) }}</span>
                          </div>
                        </div>
                        <AiStreamSteps
                          v-if="item.traceSteps?.length"
                          :steps="item.traceSteps"
                          :streaming="item.status === 'IN_PROGRESS'"
                        />
                        <AiServerDiagnosisCard
                          v-if="item.diagnosis && item.status !== 'IN_PROGRESS'"
                          :diagnosis="item.diagnosis"
                          @navigate="(to) => void router.push(to)"
                          @prompt="applyStarter"
                        />
                        <AiMessageContent
                          class="bubble__body"
                          :content="messageBody(item)"
                          role="assistant"
                          :streaming="item.status === 'IN_PROGRESS'"
                          :show-copy-button="false"
                          @navigate="(to) => void router.push(to)"
                        />
                        <AiMessageEntityLinks
                          v-if="item.status !== 'IN_PROGRESS'"
                          :content="messageBody(item)"
                          @navigate="(to) => void router.push(to)"
                        />
                        <AiSourceReferences :sources="item.sources ?? []" />
                        <div
                          v-if="
                            item.status !== 'IN_PROGRESS' && (messageBody(item) || item.modelName)
                          "
                          class="bubble__footer"
                        >
                          <button
                            v-if="messageBody(item)"
                            type="button"
                            class="bubble__action-btn"
                            :class="{ 'is-copied': copiedMessageId === item.id }"
                            :aria-label="t('aiChat.copyAnswer')"
                            @click="copyAssistantMessage(item)"
                          >
                            <Check
                              v-if="copiedMessageId === item.id"
                              :size="13"
                              aria-hidden="true"
                            />
                            <Copy v-else :size="13" aria-hidden="true" />
                            <span>
                              {{
                                copiedMessageId === item.id
                                  ? t('aiChat.copiedShort')
                                  : t('aiChat.copyAnswer')
                              }}
                            </span>
                          </button>
                          <button
                            v-if="messageBody(item)"
                            type="button"
                            class="bubble__action-btn"
                            :aria-label="t('aiChat.copySummary')"
                            @click="copyTroubleshootSummary(item)"
                          >
                            <ClipboardList :size="13" aria-hidden="true" />
                            <span>{{ t('aiChat.copySummary') }}</span>
                          </button>
                          <button
                            v-if="
                              item.id === lastAssistantMessageId &&
                              !sending &&
                              !writesFrozen &&
                              aiAssistantStore.available
                            "
                            type="button"
                            class="bubble__action-btn"
                            :aria-label="t('aiChat.regenerate')"
                            @click="regenerateAnswer(item.id)"
                          >
                            <RefreshCw :size="13" aria-hidden="true" />
                            <span>{{ t('aiChat.regenerate') }}</span>
                          </button>
                          <span v-if="item.modelName" class="bubble__model">
                            {{ t('aiChat.modelBy', { model: item.modelName }) }}
                          </span>
                        </div>
                      </div>
                    </template>
                  </div>
                </template>
              </div>
            </div>

            <div v-if="!isAtBottom && messages.length" class="chat-panel__jump-wrap">
              <button
                type="button"
                class="chat-panel__jump-btn"
                :aria-label="t('aiChat.scrollToBottom')"
                @click="followChat(true)"
              >
                <ArrowDown :size="14" aria-hidden="true" />
                <span>{{ t('aiChat.scrollToBottom') }}</span>
              </button>
            </div>

            <div class="chat-panel__dock">
              <AiFollowUpSuggestions
                :messages="messages"
                :has-draft="Boolean(prompt.trim())"
                :diagnosis="contextWorkflowDiagnosis"
                :next-actions="contextNextActions"
                @select="applyStarter"
                @navigate="(to) => void router.push(to)"
              />
              <AiComposer
                ref="composerRef"
                :chat="chat"
                :disabled="historyTurnsLoading || writesFrozen || !aiAssistantStore.available"
                @send="send"
                @mention-trigger="openObjectPicker"
              >
                <template #tools-extra>
                  <AiObjectReferencePicker
                    ref="objectPickerRef"
                    :disabled="
                      sending || historyTurnsLoading || writesFrozen || !aiAssistantStore.available
                    "
                    @select="attachReferenceFromPicker"
                  />
                </template>
              </AiComposer>
            </div>
          </div>
        </div>
      </div>

      <div v-else class="workspace-card__body ai-workspace__audit-body">
        <ProTable
          class="audit-table-shell"
          :data="auditRows"
          :loading="auditTableBlocking"
          :total="auditTotal"
          pagination-mode="cursor"
          :has-more="auditHasMore"
          :has-prev="auditCursorStack.length > 0"
          v-model:page="auditPage"
          v-model:page-size="auditPageSize"
          @change="resetAuditCursorAndLoad"
          @cursor-next="nextAuditPage"
          @cursor-prev="prevAuditPage"
        >
          <template #query>
            <ListPageQueryBar
              :filter-busy="auditQueryBusy"
              :refresh-busy="auditLoading"
              :disabled="auditLoading"
              @search="onAuditSearch"
              @reset="onAuditReset"
              @refresh="() => runAuditRefresh(loadAudits)"
            >
              <el-form-item :label="t('aiChat.traceLabel')">
                <el-input
                  class="query-w-260"
                  v-model="auditTraceDraft"
                  clearable
                  :placeholder="t('aiChat.tracePlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('aiChat.operatorLabel')">
                <el-input
                  class="query-w-160"
                  v-model="auditOperatorDraft"
                  clearable
                  :placeholder="t('aiChat.operatorPlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('aiChat.categoryLabel')">
                <MetaSelect
                  class="query-w-180"
                  v-model="auditCategoryDraft"
                  clearable
                  filterable
                  allow-create
                  default-first-option
                  :placeholder="t('aiChat.categoryPlaceholder')"
                  :options="auditCategoryOptions"
                />
              </el-form-item>
            </ListPageQueryBar>
          </template>
          <DatetimeColumn prop="createdAt" :label="t('aiChat.colTime')" width="164" />
          <el-table-column prop="operatorId" :label="t('aiChat.colOperator')" width="120">
            <template #default="{ row }">
              <CopyableText
                v-if="row.operatorId"
                :text="String(row.operatorId)"
                :copyable="false"
              />
              <span v-else>{{ row.operatorId }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="promptCategory" :label="t('aiChat.colCategory')" min-width="130" />
          <el-table-column prop="promptDecision" :label="t('aiChat.colDecision')" width="116">
            <template #default="{ row }">
              <StatusTag :value="String(row.promptDecision ?? '')" category="approval" />
            </template>
          </el-table-column>
          <el-table-column prop="modelName" :label="t('aiChat.colModel')" min-width="150">
            <template #default="{ row }">
              <CopyableText v-if="row.modelName" :text="String(row.modelName)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('common.detail')" width="110" fixed="right">
            <template #default="{ row }">
              <el-button
                size="small"
                :icon="Eye"
                @click="openAuditDetail(row as AiAuditLogResponse)"
              >
                {{ t('common.detail') }}
              </el-button>
            </template>
          </el-table-column>
        </ProTable>
      </div>
    </div>

    <AiAuditDetailDrawer
      v-model:visible="auditDetailOpen"
      :audit="selectedAudit"
      :usage-text="selectedAuditUsage"
    />
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    ArrowDown,
    Check,
    ClipboardList,
    Copy,
    Eye,
    PanelLeftClose,
    PanelLeftOpen,
    Plus,
    RefreshCw,
    Search,
    Sparkles,
    Trash2,
  } from '@lucide/vue'
  import { currentAuthSession, isSharedAuthRevisionCurrent } from '@/api/authSession'
  import {
    deleteAiConversation,
    getAiCostSummary,
    pageAiConversations,
    listAiTurns,
  } from '@/api/ai'
  import { useAiChatSession } from '@/composables/useAiChatSession'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useAiAutoScroll } from '@/composables/useAiAutoScroll'
  import { useAiAssistantStore, type AiObjectReference } from '@/stores/aiAssistant'
  import { aiMessageBody } from '@/utils/aiMessagePresentation'
  import { formatAiTroubleshootSummary } from '@/utils/aiTroubleshootSummary'
  import type { AiGuideScene } from '@/utils/aiPageContext'
  import type { DiagnosisNextAction, WorkflowRunDiagnosis } from '@/utils/aiWorkflowDiagnosis'
  import { copyText } from '@/utils/clipboard'
  import { formatAiUsd } from '@/utils/formatAiUsd'
  import { queryAiAuditsPage } from '@/api/observabilityQueries'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import PageContainer from '@/components/common/PageContainer.vue'
  import AiComposer from '@/components/common/AiComposer.vue'
  import AiChatContextBanner from '@/components/common/AiChatContextBanner.vue'
  import AiObjectReferencePicker from '@/components/common/AiObjectReferencePicker.vue'
  import AiServerDiagnosisCard from '@/components/common/AiServerDiagnosisCard.vue'
  import AiStreamSteps from '@/components/common/AiStreamSteps.vue'
  import AiWelcomeStarters from '@/components/common/AiWelcomeStarters.vue'
  import AiMessageContent from '@/components/common/AiMessageContent.vue'
  import AiMessageEntityLinks from '@/components/common/AiMessageEntityLinks.vue'
  import AiMessageImages from '@/components/common/AiMessageImages.vue'
  import AiFollowUpSuggestions from '@/components/common/AiFollowUpSuggestions.vue'
  import AiSourceReferences from '@/components/common/AiSourceReferences.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import AiAuditDetailDrawer from './components/AiAuditDetailDrawer.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import type { AiAuditLogResponse } from '@/types/console-api'
  import type { AiConversation, AiCostSummary } from '@/api/ai'
  import type { AiChatMessage } from '@/composables/useAiChatSession'
  import { trimmedText } from '@/utils/trimmedText'

  type PromptDecision = NonNullable<AiChatMessage['decision']>

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const aiAssistantStore = useAiAssistantStore()
  const { writesFrozen } = useWriteAvailability()
  const route = useRoute()
  const router = useRouter()
  const activeTab = ref<'chat' | 'audits'>('chat')
  const sidebarOpen = ref(true)
  const historySearch = ref('')
  const composerRef = ref<InstanceType<typeof AiComposer> | null>(null)
  const objectPickerRef = ref<InstanceType<typeof AiObjectReferencePicker> | null>(null)
  const copiedMessageId = ref('')
  const linkedReference = ref<AiObjectReference | null>(null)
  const handoffSourcePath = ref<string | undefined>()
  const handoffSourceLabel = ref<string | undefined>()
  const contextWorkflowDiagnosis = ref<WorkflowRunDiagnosis | null>(null)
  const contextNextActions = ref<DiagnosisNextAction[] | null>(null)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  const unavailableReasonText = computed(() => {
    if (aiAssistantStore.availability === 'quota_exhausted') return t('aiChat.unavailableQuota')
    if (aiAssistantStore.availability === 'rate_limited') return t('aiChat.unavailableRateLimited')
    return t('aiChat.unavailableDisabled')
  })

  const linkedWorkflowRunId = computed(() => {
    if (linkedReference.value?.objectType !== 'WORKFLOW_RUN') return undefined
    const parsed = Number(linkedReference.value.objectId)
    return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
  })

  const activeGuideScene = computed<AiGuideScene | undefined>(() => {
    const refType = linkedReference.value?.objectType
    if (refType === 'WORKFLOW_RUN') return 'workflow-run'
    if (refType === 'JOB_INSTANCE') return 'job-instance'
    if (refType === 'DEAD_LETTER') return 'trace'
    const pt = linkedReference.value?.pageType
    if (pt === 'ops-summary' || pt === 'workflow-run' || pt === 'job-instance' || pt === 'trace') {
      return pt
    }
    return undefined
  })

  function onContextDiagnosisChange(payload: {
    workflowDiagnosis: WorkflowRunDiagnosis | null
    nextActions: DiagnosisNextAction[] | null
  }) {
    contextWorkflowDiagnosis.value = payload.workflowDiagnosis
    contextNextActions.value = payload.nextActions
  }

  function selectLinkedWorkflowRun(runId: number) {
    linkedReference.value = {
      pageType: 'workflow-run',
      objectType: 'WORKFLOW_RUN',
      objectId: String(runId),
      label: t('aiDiag.evWorkflowRun', { id: runId }),
    }
  }

  function openObjectPicker() {
    objectPickerRef.value?.open()
  }

  function attachReferenceFromPicker(reference: AiObjectReference) {
    linkedReference.value = reference
    if (reference.prompt && !prompt.value.trim()) {
      prompt.value = reference.prompt
    }
    void nextTick(() => composerRef.value?.focus())
  }

  function clearLinkedContext() {
    linkedReference.value = null
    handoffSourcePath.value = undefined
    handoffSourceLabel.value = undefined
    contextWorkflowDiagnosis.value = null
    contextNextActions.value = null
    aiAssistantStore.clearReference()
  }

  function applyPendingHandoff() {
    const handoff = aiAssistantStore.consumeFullPageHandoff()
    if (!handoff) return
    if (handoff.reference) {
      linkedReference.value = handoff.reference
    }
    if (handoff.sourcePath) {
      handoffSourcePath.value = handoff.sourcePath
      handoffSourceLabel.value = handoff.sourceLabel
    }
    if (handoff.prompt) {
      prompt.value = handoff.prompt
    }
    if (handoff.sessionId) {
      void openConversation(handoff.sessionId)
    }
  }

  const chat = useAiChatSession()
  useTenantChangeGuard(chat.hasUnsavedDraft, chat.tenantGuardState)
  const { prompt, sending, sessionId, messages } = chat
  const lastAssistantMessageId = computed(() => {
    for (let i = messages.value.length - 1; i >= 0; i -= 1) {
      if (messages.value[i].role === 'assistant') return messages.value[i].id
    }
    return ''
  })

  const {
    element: chatList,
    isAtBottom,
    onScroll: onChatScroll,
    follow: followChat,
  } = useAiAutoScroll(computed(() => [messages.value.length, messages.value.at(-1)?.content]))

  const tabOptions = computed(() => [
    { label: t('aiChat.tabChat'), value: 'chat' },
    { label: t('aiChat.tabAudits'), value: 'audits' },
  ])

  const conversations = ref<AiConversation[]>([])
  const filteredConversations = computed(() => {
    const keyword = historySearch.value.trim().toLowerCase()
    if (!keyword) return conversations.value
    return conversations.value.filter((item) => item.title.toLowerCase().includes(keyword))
  })

  const activeHeaderTitle = computed(() => {
    if (activeTab.value === 'audits') return t('aiChat.tabAudits')
    const current = conversations.value.find((item) => item.id === sessionId.value)
    return current?.title || t('aiChat.tabChat')
  })

  const QUOTA_RING_CIRCUMFERENCE = 2 * Math.PI * 14
  const costSummary = ref<AiCostSummary | null>(null)
  const quotaPercent = computed<number | null>(() => {
    const cost = costSummary.value?.estimatedCostUsd
    const budget = costSummary.value?.monthlyBudgetUsd
    if (typeof cost !== 'number' || typeof budget !== 'number' || budget <= 0) return null
    const reserved =
      typeof costSummary.value?.reservedCostUsd === 'number' &&
      costSummary.value.reservedCostUsd > 0
        ? costSummary.value.reservedCostUsd
        : 0
    const rawPct = Math.round(((cost + reserved) / budget) * 100)
    return Math.max(0, Math.min(100, rawPct))
  })
  const quotaRingOffset = computed(() => {
    const pct = quotaPercent.value ?? (costSummary.value?.requestCount ? 18 : 0)
    return QUOTA_RING_CIRCUMFERENCE * (1 - pct / 100)
  })
  const quotaStatusText = computed(() => {
    if (quotaPercent.value !== null) {
      return t('aiChat.quotaRemaining', { percent: Math.max(0, 100 - quotaPercent.value) })
    }
    return t('aiChat.quotaCallsOnly', { count: costSummary.value?.requestCount ?? 0 })
  })
  const quotaTooltipText = computed(() => {
    if (quotaPercent.value !== null) {
      return t('aiChat.quotaTooltipWithBudget', {
        used: quotaPercent.value,
        count: costSummary.value?.requestCount ?? 0,
      })
    }
    return t('aiChat.quotaCallsOnly', { count: costSummary.value?.requestCount ?? 0 })
  })

  const historyAvailable = ref(true)
  const historyLoading = ref(false)
  const historyMoreLoading = ref(false)
  const historyHasMore = ref(false)
  const historyNextCursor = ref<string | null>(null)
  const historyPageError = ref(false)
  const historyTurnsLoading = ref(false)
  const openingConversationId = ref<string | null>(null)
  const historyError = ref(false)
  const historyErrorKey = ref<'aiChat.historyLoadError' | 'aiChat.conversationUnavailable'>(
    'aiChat.historyLoadError',
  )
  const oldestTurnNo = ref<number | null>(null)
  const hasOlderTurns = ref(false)
  let historyRequestSequence = 0
  let turnRequestSequence = 0
  let auditRequestSequence = 0

  const DECISION_LABEL_KEY: Record<Exclude<PromptDecision, 'APPROVED'>, string> = {
    REJECTED_SCOPE: 'aiChat.decision.rejectedScope',
    REJECTED_AUTH: 'aiChat.decision.rejectedAuth',
    REJECTED_DISABLED: 'aiChat.decision.rejectedDisabled',
    REJECTED_SAFETY: 'aiChat.decision.rejectedSafety',
    REJECTED_BUDGET: 'aiChat.decision.rejectedBudget',
    FAILED: 'aiChat.decision.failed',
  }

  function decisionLabel(decision: PromptDecision): string {
    if (decision === 'APPROVED') return ''
    return t(DECISION_LABEL_KEY[decision])
  }

  function messageBody(message: AiChatMessage): string {
    return aiMessageBody(message, t)
  }

  function applyStarter(value: string) {
    prompt.value = value
    void nextTick(() => composerRef.value?.focus())
  }

  async function copyAssistantMessage(item: AiChatMessage) {
    const ok = await copyText(messageBody(item))
    if (ok) {
      copiedMessageId.value = item.id
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copiedMessageId.value = ''
      }, 1800)
      ElMessage.success(t('aiChat.answerCopied'))
    } else {
      ElMessage.error(t('aiChat.answerCopyFailed'))
    }
  }

  async function copyTroubleshootSummary(item: AiChatMessage) {
    const summary = formatAiTroubleshootSummary(item, {
      contextLabel: linkedReference.value?.label || handoffSourceLabel.value,
      t,
    })
    const ok = await copyText(summary)
    if (ok) ElMessage.success(t('aiChat.summaryCopied'))
    else ElMessage.error(t('aiChat.answerCopyFailed'))
  }

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
  })

  const { loading: auditLoading, run: runLoadAudits } = useListLoadState()
  const {
    filterBusy: auditQueryBusy,
    tableBlocking: auditTableBlocking,
    runSearch: runAuditSearch,
    runReset: runAuditReset,
    runRefresh: runAuditRefresh,
  } = useListFilterFeedback(auditLoading)
  const auditRows = ref<AiAuditLogResponse[]>([])
  const selectedAudit = ref<AiAuditLogResponse | null>(null)
  const selectedAuditUsage = computed(() => {
    const audit = selectedAudit.value
    if (!audit) return ''
    const cost = audit.estimatedCostUsd == null ? '—' : formatAiUsd(audit.estimatedCostUsd)
    return t('aiChat.auditUsageValue', {
      prompt: audit.promptTokens ?? '—',
      completion: audit.completionTokens ?? '—',
      cost,
    })
  })
  const auditDetailOpen = ref(false)
  const auditTotal = ref(0)
  const auditPage = ref(1)
  const auditPageSize = ref(15)
  const auditCursor = ref<string | null>(null)
  const auditNextCursor = ref<string | null>(null)
  const auditCursorStack = ref<(string | null)[]>([])
  const auditHasMore = ref(false)
  const auditTraceDraft = ref('')
  const auditOperatorDraft = ref('')
  const auditCategoryDraft = ref('')
  const auditTraceApplied = ref('')
  const auditOperatorApplied = ref('')
  const auditCategoryApplied = ref('')

  function openAuditDetail(row: AiAuditLogResponse) {
    selectedAudit.value = row
    auditDetailOpen.value = true
  }

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const auditCategoryOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'aiPromptCategory'),
  )

  function onAuditSearch() {
    return runAuditSearch(async () => {
      auditTraceApplied.value = auditTraceDraft.value.trim()
      auditOperatorApplied.value = auditOperatorDraft.value.trim()
      auditCategoryApplied.value = trimmedText(auditCategoryDraft.value)
      resetAuditCursor()
      await loadAudits()
    })
  }

  function onAuditReset() {
    return runAuditReset(async () => {
      auditTraceDraft.value = ''
      auditOperatorDraft.value = ''
      auditCategoryDraft.value = ''
      auditTraceApplied.value = ''
      auditOperatorApplied.value = ''
      auditCategoryApplied.value = ''
      resetAuditCursor()
      await loadAudits()
    })
  }

  function resetSession(clearDrafts = false) {
    turnRequestSequence += 1
    historyTurnsLoading.value = false
    openingConversationId.value = null
    chat.reset(clearDrafts)
    oldestTurnNo.value = null
    hasOlderTurns.value = false
    historyError.value = false
    historyErrorKey.value = 'aiChat.historyLoadError'
    void nextTick(() => composerRef.value?.focus())
  }

  function isMissingConversation(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false
    const response = (error as { response?: { status?: number; data?: { code?: string } } })
      .response
    return response?.status === 404 || response?.data?.code === 'NOT_FOUND'
  }

  function markConversationUnavailable(id: string) {
    conversations.value = conversations.value.filter((item) => item.id !== id)
    if (sessionId.value === id) resetSession()
    historyErrorKey.value = 'aiChat.conversationUnavailable'
    historyError.value = true
  }

  async function loadConversations() {
    const sequence = ++historyRequestSequence
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const isCurrent = () =>
      sequence === historyRequestSequence &&
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision
    historyLoading.value = true
    historyMoreLoading.value = false
    historyPageError.value = false
    try {
      const result = await pageAiConversations({ limit: 20 })
      if (!isCurrent()) return
      conversations.value = result.items
      historyNextCursor.value = result.nextCursor
      historyHasMore.value = result.hasMore && Boolean(result.nextCursor)
      historyAvailable.value = true
      const cost = await getAiCostSummary().catch(() => null)
      if (isCurrent()) {
        costSummary.value = cost
        aiAssistantStore.syncCostSummary(cost)
      }
    } catch {
      if (!isCurrent()) return
      conversations.value = []
      historyNextCursor.value = null
      historyHasMore.value = false
      historyAvailable.value = false
      costSummary.value = null
    } finally {
      if (sequence === historyRequestSequence) historyLoading.value = false
    }
  }

  async function loadMoreConversations() {
    const cursor = historyNextCursor.value
    const cannotLoadMoreConversations =
      !cursor || !historyHasMore.value || historyLoading.value || historyMoreLoading.value
    if (cannotLoadMoreConversations) return
    const sequence = historyRequestSequence
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const isCurrent = () =>
      sequence === historyRequestSequence &&
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision
    historyMoreLoading.value = true
    historyPageError.value = false
    try {
      const result = await pageAiConversations({ cursor, limit: 20 })
      if (!isCurrent()) return
      const loadedIds = new Set(conversations.value.map((item) => item.id))
      conversations.value = [
        ...conversations.value,
        ...result.items.filter((item) => !loadedIds.has(item.id)),
      ]
      historyNextCursor.value = result.nextCursor
      historyHasMore.value =
        result.hasMore && Boolean(result.nextCursor) && result.nextCursor !== cursor
    } catch {
      if (isCurrent()) historyPageError.value = true
    } finally {
      if (sequence === historyRequestSequence) historyMoreLoading.value = false
    }
  }

  async function openConversation(id: string) {
    if (sending.value) return
    const sequence = ++turnRequestSequence
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const isCurrent = () =>
      sequence === turnRequestSequence &&
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision
    historyTurnsLoading.value = true
    openingConversationId.value = id
    historyError.value = false
    historyErrorKey.value = 'aiChat.historyLoadError'
    try {
      const turns = await listAiTurns(id, { limit: 50 })
      if (!isCurrent()) return
      chat.restore(id, turns, t('aiChat.emptyAnswer'))
      aiAssistantStore.syncActiveSession(id)
      followChat()
      oldestTurnNo.value = turns.length ? Math.min(...turns.map((turn) => turn.turnNo)) : null
      hasOlderTurns.value = turns.length === 50
    } catch (error) {
      if (isCurrent()) {
        if (isMissingConversation(error)) markConversationUnavailable(id)
        else historyError.value = true
      }
    } finally {
      if (sequence === turnRequestSequence) {
        historyTurnsLoading.value = false
        openingConversationId.value = null
      }
    }
  }

  async function loadOlderTurns() {
    if (!sessionId.value || oldestTurnNo.value == null) return
    const sequence = ++turnRequestSequence
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const selectedSessionId = sessionId.value
    const isCurrentTurn = () =>
      sequence === turnRequestSequence &&
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision &&
      sessionId.value === selectedSessionId
    historyTurnsLoading.value = true
    try {
      const turns = await listAiTurns(selectedSessionId, {
        beforeTurnNo: oldestTurnNo.value,
        limit: 50,
      })
      if (!isCurrentTurn()) return
      chat.prepend(turns, t('aiChat.emptyAnswer'))
      oldestTurnNo.value = turns.length ? Math.min(...turns.map((turn) => turn.turnNo)) : null
      hasOlderTurns.value = turns.length === 50
    } catch (error) {
      if (isCurrentTurn()) {
        if (isMissingConversation(error)) markConversationUnavailable(selectedSessionId)
        else historyError.value = true
      }
    } finally {
      if (sequence === turnRequestSequence) historyTurnsLoading.value = false
    }
  }

  async function removeConversation(id: string) {
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const session = currentAuthSession()
    const isCurrent = () =>
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision &&
      currentAuthSession() === session &&
      isSharedAuthRevisionCurrent()
    try {
      await ElMessageBox.confirm(t('aiChat.deleteConfirm'), t('aiChat.deleteConversation'), {
        type: 'warning',
      })
    } catch {
      return
    }
    if (!isCurrent()) return
    if (openingConversationId.value === id) {
      turnRequestSequence += 1
      historyTurnsLoading.value = false
      openingConversationId.value = null
    }
    await deleteAiConversation(id)
    if (!isCurrent()) return
    if (sessionId.value === id) resetSession()
    await loadConversations()
  }

  async function regenerateAnswer(messageId: string) {
    if (historyTurnsLoading.value || writesFrozen.value || !aiAssistantStore.available) return
    followChat()
    const refItem = linkedReference.value
    const objectContext =
      refItem?.objectType && refItem.objectId
        ? { objectType: refItem.objectType, objectId: refItem.objectId }
        : undefined
    if (
      await chat.regenerate(
        messageId,
        t('aiChat.emptyAnswer'),
        refItem?.pageType,
        t('aiChat.stopped'),
        objectContext,
      )
    ) {
      void loadAudits()
      if (historyAvailable.value) void loadConversations()
    }
  }

  async function send() {
    if (historyTurnsLoading.value || writesFrozen.value || !aiAssistantStore.available) return
    followChat()
    const refItem = linkedReference.value
    const objectContext =
      refItem?.objectType && refItem.objectId
        ? { objectType: refItem.objectType, objectId: refItem.objectId }
        : undefined
    if (
      await chat.send(
        t('aiChat.emptyAnswer'),
        refItem?.pageType,
        t('aiChat.stopped'),
        objectContext,
      )
    ) {
      void loadAudits()
      if (historyAvailable.value) void loadConversations()
    }
  }

  async function loadAudits() {
    const sequence = ++auditRequestSequence
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const isCurrent = () =>
      sequence === auditRequestSequence &&
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision
    await runLoadAudits(async () => {
      const resp = await queryAiAuditsPage(
        tenant.tenantId,
        auditPageSize.value,
        auditCursor.value,
        {
          traceId: auditTraceApplied.value.trim() || undefined,
          operatorId: auditOperatorApplied.value.trim() || undefined,
          promptCategory: trimmedText(auditCategoryApplied.value) || undefined,
        },
      )
      if (!isCurrent()) return
      auditRows.value = resp.items ?? []
      auditTotal.value = resp.total ?? 0
      auditNextCursor.value = resp.nextCursor ?? null
      auditHasMore.value = Boolean(resp.hasMore)
    }).catch(() => {
      if (!isCurrent()) return
      auditRows.value = []
      auditTotal.value = 0
      auditNextCursor.value = null
      auditHasMore.value = false
    })
  }

  function resetAuditCursor() {
    auditCursor.value = null
    auditNextCursor.value = null
    auditCursorStack.value = []
    auditHasMore.value = false
    auditPage.value = 1
  }

  async function resetAuditCursorAndLoad() {
    resetAuditCursor()
    await loadAudits()
  }

  async function nextAuditPage() {
    if (!auditHasMore.value || !auditNextCursor.value) return
    auditCursorStack.value.push(auditCursor.value)
    auditCursor.value = auditNextCursor.value
    auditPage.value += 1
    await loadAudits()
  }

  async function prevAuditPage() {
    const prev = auditCursorStack.value.pop()
    auditCursor.value = prev ?? null
    auditPage.value = Math.max(1, auditPage.value - 1)
    await loadAudits()
  }

  if (route.query.tab === 'audits') activeTab.value = 'audits'

  useTenantReload(async () => {
    historyRequestSequence += 1
    auditRequestSequence += 1
    resetSession(true)
    linkedReference.value = null
    handoffSourcePath.value = undefined
    handoffSourceLabel.value = undefined
    conversations.value = []
    historySearch.value = ''
    historyNextCursor.value = null
    historyHasMore.value = false
    historyPageError.value = false
    costSummary.value = null
    applyPendingHandoff()
    await Promise.all([loadAudits(), loadConversations(), chat.loadImageCapabilities()])
  })

  watch(
    () => aiAssistantStore.handoffSeq,
    () => {
      applyPendingHandoff()
    },
  )

  watch(
    () => route.query.tab,
    (tab) => {
      activeTab.value = tab === 'audits' ? 'audits' : 'chat'
    },
  )

  watch(activeTab, (tab) => {
    void router.replace({
      path: '/system/ai-chat',
      query: tab === 'audits' ? { ...route.query, tab: 'audits' } : {},
    })
  })

  defineExpose({ removeConversation })
</script>

<style scoped src="./AiChat.css"></style>

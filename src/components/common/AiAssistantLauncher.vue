<template>
  <div
    v-if="visible"
    class="ai-launcher"
    :class="{ 'ai-launcher--open': open, 'ai-launcher--mobile': mobile }"
  >
    <el-tooltip
      :content="t('aiPanel.open')"
      :trigger-keys="[]"
      :disabled="Boolean(mobile)"
      placement="bottom"
    >
      <button
        ref="trigger"
        type="button"
        class="ai-launcher__button"
        :aria-label="t('aiPanel.open')"
        @click="openPanel"
      >
        <Sparkles :size="mobile ? 16 : 18" aria-hidden="true" />
      </button>
    </el-tooltip>

    <el-drawer
      v-model="open"
      append-to-body
      :direction="mobile ? 'btt' : 'rtl'"
      :modal="Boolean(mobile)"
      :show-close="!mobile"
      :size="mobile ? mobileSheetSize : 'min(520px, 92vw)'"
      :class="['ai-assistant-drawer', { 'ai-assistant-drawer--mobile': mobile }]"
      @opened="onDrawerOpened"
      @closed="restoreLauncherFocus"
    >
      <template #header>
        <div class="ai-drawer-head-wrap" :class="{ 'ai-drawer-head-wrap--mobile': mobile }">
          <div v-if="mobile" class="ai-drawer-handle" aria-hidden="true" />
          <div class="ai-drawer-head">
            <div class="ai-drawer-head__brand">
              <span class="ai-drawer-head__icon" aria-hidden="true">
                <Sparkles :size="15" />
              </span>
              <span class="ai-drawer-head__title">{{ t('aiPanel.title') }}</span>
              <el-tooltip
                v-if="showQuotaWarnRing"
                :content="t('aiPanel.quotaWarnTooltip', { percent: aiAssistantStore.quotaPercent })"
                :trigger-keys="[]"
                :disabled="Boolean(mobile)"
                placement="bottom"
              >
                <span
                  class="ai-drawer-head__quota-pill"
                  :class="{ 'is-critical': (aiAssistantStore.quotaPercent ?? 0) >= 95 }"
                  role="status"
                >
                  <svg class="ai-drawer-head__quota-svg" viewBox="0 0 20 20" aria-hidden="true">
                    <circle class="ai-drawer-head__quota-track" cx="10" cy="10" r="7" />
                    <circle
                      class="ai-drawer-head__quota-fill"
                      cx="10"
                      cy="10"
                      r="7"
                      :stroke-dasharray="DRAWER_QUOTA_CIRCUMFERENCE"
                      :stroke-dashoffset="drawerQuotaOffset"
                    />
                  </svg>
                  <span>{{ aiAssistantStore.quotaPercent }}%</span>
                </span>
              </el-tooltip>
            </div>
            <div class="ai-drawer-head__tools">
              <el-tooltip
                :content="t('aiChat.btnNewSession')"
                :trigger-keys="[]"
                :disabled="Boolean(mobile)"
                placement="bottom"
              >
                <el-button
                  class="ai-drawer-head__btn"
                  text
                  :size="mobile ? 'default' : 'small'"
                  :icon="Plus"
                  :aria-label="t('aiChat.btnNewSession')"
                  :disabled="chat.sending.value || !chat.messages.value.length"
                  @click="resetDrawerSession"
                />
              </el-tooltip>
              <el-tooltip
                v-if="!mobile"
                :content="t('aiPanel.fullPage')"
                :trigger-keys="[]"
                placement="bottom"
              >
                <el-button
                  class="ai-drawer-head__btn"
                  text
                  size="small"
                  :icon="Maximize2"
                  :aria-label="t('aiPanel.fullPage')"
                  @click="openFullPage"
                />
              </el-tooltip>
              <el-button
                v-if="mobile"
                class="ai-drawer-head__btn ai-drawer-head__close"
                text
                :icon="X"
                :aria-label="t('common.close')"
                @click="open = false"
              />
            </div>
          </div>
        </div>
      </template>

      <div class="ai-panel" :class="{ 'ai-panel--mobile': mobile }">
        <div class="ai-panel__mode-row">
          <el-segmented
            v-model="mode"
            size="small"
            :options="modeOptions"
            :disabled="chat.sending.value"
          />
        </div>

        <div v-if="referencedObject" class="ai-panel__context">
          <Link2 :size="13" class="ai-panel__context-icon" aria-hidden="true" />
          <span class="ai-panel__context-text">
            {{ t('aiPanel.referencedObject', { label: referencedObject.label }) }}
          </span>
          <el-button
            v-if="referencedObjectRoute"
            size="small"
            text
            type="primary"
            :icon="ArrowUpRight"
            @click="navigateFromAssistant(referencedObjectRoute)"
          >
            {{ t('aiPanel.openTargetObject') }}
          </el-button>
          <el-button size="small" text @click="clearReferencedObject">
            {{ t('common.close') }}
          </el-button>
        </div>

        <div v-if="mode === 'page'" class="ai-panel__context" :class="{ 'is-stale': contextStale }">
          <Compass :size="14" class="ai-panel__context-icon" aria-hidden="true" />
          <span class="ai-panel__context-text">
            {{
              contextStale
                ? t('aiPanel.pageContextStale', { page: capturedContextSummary })
                : t('aiPanel.pageContext', { page: capturedContextSummary })
            }}
          </span>
          <el-button v-if="contextStale" size="small" text type="primary" @click="capturePage">
            {{ t('aiPanel.updateContext') }}
          </el-button>
        </div>

        <div v-if="canResumeRecentSession" class="ai-panel__context ai-panel__resume-bar">
          <History :size="13" class="ai-panel__context-icon" aria-hidden="true" />
          <span class="ai-panel__context-text">{{ t('aiPanel.resumeRecentHint') }}</span>
          <el-button
            size="small"
            text
            type="primary"
            :loading="resumingSession"
            @click="resumeRecentSession"
          >
            {{ t('aiPanel.resumeRecentAction') }}
          </el-button>
        </div>

        <div
          ref="messageList"
          class="ai-panel__messages"
          aria-live="polite"
          @scroll="onMessageScroll"
        >
          <div v-if="pickedRunId && mode === 'page'" class="ai-panel__picked-bar">
            <span>{{ t('aiDiag.pickedRunBanner', { id: pickedRunId }) }}</span>
            <button type="button" class="ai-panel__picked-back" @click="pickedRunId = undefined">
              {{ t('aiDiag.backToOverview') }}
            </button>
          </div>

          <!-- 第一期闭环：工作流运行详情（或总览页手动选定实例）实态诊断卡 -->
          <AiWorkflowDiagnosisCard
            v-if="mode === 'page' && activeDiagnosis"
            :diagnosis="activeDiagnosis"
            :loading="diagnosisLoading"
            :mobile="mobile"
            @navigate="navigateFromAssistant"
            @prompt="applyStarter"
            @refresh="refreshDiagnosis"
          />

          <!-- 第二期闭环：作业实例详情实态诊断卡与预计/实际耗时、重试对比表 -->
          <AiJobDiagnosisCard
            v-else-if="mode === 'page' && activeJobDiagnosis"
            :diagnosis="activeJobDiagnosis"
            :loading="jobDiagnosisLoading"
            :mobile="mobile"
            @navigate="navigateFromAssistant"
            @prompt="applyStarter"
            @refresh="refreshJobDiagnosis"
          />

          <!-- 第三期闭环：今日运行与列表页的趋势容量诊断卡 + 按需选实例 -->
          <AiOpsCapacityCard
            v-else-if="mode === 'page' && activeOpsDiagnosis"
            :diagnosis="activeOpsDiagnosis"
            :loading="opsDiagnosisLoading"
            :mobile="mobile"
            @navigate="navigateFromAssistant"
            @prompt="applyStarter"
            @select-run="selectRunFromOverview"
            @refresh="refreshOpsDiagnosis"
          />

          <AiWelcomeStarters
            v-if="!chat.messages.value.length"
            compact
            :mobile="mobile"
            :scene="activeGuideScene"
            :run-id="mode === 'page' ? effectiveRunId : undefined"
            :page-label="mode === 'page' && capturedPageType ? capturedPageLabel : ''"
            @select="applyStarter"
          />

          <div
            v-if="mobile && !chat.messages.value.length"
            class="ai-panel__mobile-oncall"
            :aria-label="t('aiPanel.mobileOnCallAria')"
          >
            <button
              v-for="pill in mobileOnCallPills"
              :key="pill.key"
              type="button"
              class="ai-panel__oncall-pill"
              @click="applyStarter(pill.prompt)"
            >
              {{ pill.label }}
            </button>
          </div>

          <template v-else>
            <div
              v-for="message in chat.messages.value"
              :key="message.id"
              class="ai-panel__message"
              :class="`ai-panel__message--${message.role}`"
            >
              <template v-if="message.role === 'user'">
                <span class="ai-panel__sr">{{ t('aiChat.bubbleMe') }}</span>
                <AiMessageContent
                  :content="aiMessageBody(message, t)"
                  role="user"
                  :mobile="mobile"
                  :show-copy-button="false"
                />
                <AiMessageImages :images="message.images ?? []" />
              </template>

              <template v-else>
                <div v-if="!mobile" class="ai-panel__avatar" aria-hidden="true">
                  <Sparkles :size="13" />
                </div>
                <div class="ai-panel__content-col">
                  <div v-if="mobile" class="ai-panel__mobile-ai-eyebrow">
                    <span class="ai-panel__avatar ai-panel__avatar--sm" aria-hidden="true">
                      <Sparkles :size="11" />
                    </span>
                    <span>{{ t('aiChat.bubbleAi') }}</span>
                  </div>
                  <span v-else class="ai-panel__sr">{{ t('aiChat.bubbleAi') }}</span>
                  <AiStreamSteps
                    v-if="message.traceSteps?.length"
                    :steps="message.traceSteps"
                    :streaming="message.status === 'IN_PROGRESS'"
                  />
                  <AiServerDiagnosisCard
                    v-if="message.diagnosis && message.status !== 'IN_PROGRESS'"
                    :diagnosis="message.diagnosis"
                    :mobile="mobile"
                    @navigate="navigateFromAssistant"
                    @prompt="applyStarter"
                  />
                  <AiMessageContent
                    :content="aiMessageBody(message, t)"
                    role="assistant"
                    :mobile="mobile"
                    :streaming="message.status === 'IN_PROGRESS'"
                    :show-copy-button="false"
                    @navigate="navigateFromAssistant"
                  />
                  <AiMessageEntityLinks
                    v-if="message.status !== 'IN_PROGRESS'"
                    :content="aiMessageBody(message, t)"
                    :mobile="mobile"
                    @navigate="navigateFromAssistant"
                  />
                  <AiSourceReferences :sources="message.sources ?? []" />
                  <div
                    v-if="message.status !== 'IN_PROGRESS' && aiMessageBody(message, t)"
                    class="ai-panel__msg-footer"
                  >
                    <button
                      type="button"
                      class="ai-panel__copy-btn"
                      :class="{ 'is-copied': copiedMessageId === message.id }"
                      :aria-label="t('aiChat.copyAnswer')"
                      @click="copyAnswer(message)"
                    >
                      <Check v-if="copiedMessageId === message.id" :size="12" aria-hidden="true" />
                      <Copy v-else :size="12" aria-hidden="true" />
                      <span>
                        {{
                          copiedMessageId === message.id
                            ? t('aiChat.copiedShort')
                            : t('aiChat.copyAnswer')
                        }}
                      </span>
                    </button>
                    <button
                      type="button"
                      class="ai-panel__copy-btn"
                      :aria-label="t('aiChat.copySummary')"
                      @click="copyTroubleshootSummary(message)"
                    >
                      <ClipboardList :size="12" aria-hidden="true" />
                      <span>{{ t('aiChat.copySummary') }}</span>
                    </button>
                    <button
                      v-if="
                        message.id === lastAssistantMessageId &&
                        !chat.sending.value &&
                        !writesFrozen &&
                        aiAssistantStore.available
                      "
                      type="button"
                      class="ai-panel__copy-btn"
                      :aria-label="t('aiChat.regenerate')"
                      @click="regenerateAnswer(message.id)"
                    >
                      <RefreshCw :size="12" aria-hidden="true" />
                      <span>{{ t('aiChat.regenerate') }}</span>
                    </button>
                  </div>
                </div>
              </template>
            </div>
          </template>
        </div>

        <div v-if="!isAtBottom && chat.messages.value.length" class="ai-panel__jump-wrap">
          <button
            type="button"
            class="ai-panel__jump-btn"
            :class="{ 'ai-panel__jump-btn--circle': mobile }"
            :aria-label="t('aiChat.scrollToBottom')"
            @click="followMessages(true)"
          >
            <ArrowDown :size="mobile ? 16 : 13" aria-hidden="true" />
            <span v-if="!mobile">{{ t('aiChat.scrollToBottom') }}</span>
          </button>
        </div>

        <div class="ai-panel__dock">
          <AiFollowUpSuggestions
            :messages="chat.messages.value"
            :has-draft="Boolean(chat.prompt.value.trim())"
            :diagnosis="mode === 'page' ? activeDiagnosis : null"
            :next-actions="mode === 'page' ? activeNextActions : null"
            :mobile="mobile"
            @select="applyStarter"
            @navigate="navigateFromAssistant"
          />
          <AiComposer
            ref="composerRef"
            :chat="chat"
            compact
            :mobile="mobile"
            :disabled="writesFrozen || !aiAssistantStore.available"
            @send="send"
            @mention-trigger="openObjectPicker"
          >
            <template #tools-extra>
              <AiObjectReferencePicker
                ref="objectPickerRef"
                :disabled="chat.sending.value || writesFrozen || !aiAssistantStore.available"
                :mobile="mobile"
                @select="attachReferenceFromPicker"
              />
            </template>
          </AiComposer>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import {
    ArrowDown,
    ArrowUpRight,
    Check,
    ClipboardList,
    Compass,
    Copy,
    History,
    Link2,
    Maximize2,
    Plus,
    RefreshCw,
    Sparkles,
    X,
  } from '@lucide/vue'
  import { listAiTurns } from '@/api/ai'
  import AiComposer from '@/components/common/AiComposer.vue'
  import AiObjectReferencePicker from '@/components/common/AiObjectReferencePicker.vue'
  import AiServerDiagnosisCard from '@/components/common/AiServerDiagnosisCard.vue'
  import AiStreamSteps from '@/components/common/AiStreamSteps.vue'
  import AiWelcomeStarters from '@/components/common/AiWelcomeStarters.vue'
  import AiMessageContent from '@/components/common/AiMessageContent.vue'
  import AiMessageEntityLinks from '@/components/common/AiMessageEntityLinks.vue'
  import AiMessageImages from '@/components/common/AiMessageImages.vue'
  import AiFollowUpSuggestions from '@/components/common/AiFollowUpSuggestions.vue'
  import AiSourceReferences from '@/components/common/AiSourceReferences.vue'
  import AiWorkflowDiagnosisCard from '@/components/common/AiWorkflowDiagnosisCard.vue'
  import AiJobDiagnosisCard from '@/components/common/AiJobDiagnosisCard.vue'
  import AiOpsCapacityCard from '@/components/common/AiOpsCapacityCard.vue'
  import { useAiChatSession, type AiChatMessage } from '@/composables/useAiChatSession'
  import { useAiWorkflowDiagnosis } from '@/composables/useAiWorkflowDiagnosis'
  import { useAiJobDiagnosis } from '@/composables/useAiJobDiagnosis'
  import { useAiOpsCapacityDiagnosis } from '@/composables/useAiOpsCapacityDiagnosis'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useAiAutoScroll } from '@/composables/useAiAutoScroll'
  import { aiMessageBody } from '@/utils/aiMessagePresentation'
  import { formatAiTroubleshootSummary } from '@/utils/aiTroubleshootSummary'
  import { copyText } from '@/utils/clipboard'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import {
    resolveAiReferenceRoute,
    useAiAssistantStore,
    type AiObjectReference,
  } from '@/stores/aiAssistant'
  import {
    aiGuideScene,
    aiJobInstanceIdFromRoute,
    aiPageLabelKey,
    aiPageType,
    aiWorkflowRunIdFromRoute,
    type AiGuideScene,
  } from '@/utils/aiPageContext'

  const props = defineProps<{ mobile?: boolean }>()
  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const aiAssistantStore = useAiAssistantStore()
  const route = useRoute()
  const router = useRouter()
  const chat = useAiChatSession()
  const { writesFrozen } = useWriteAvailability()
  useTenantChangeGuard(chat.hasUnsavedDraft, chat.tenantGuardState)

  const {
    element: messageList,
    isAtBottom,
    onScroll: onMessageScroll,
    follow: followMessages,
  } = useAiAutoScroll(
    computed(() => [chat.messages.value.length, chat.messages.value.at(-1)?.content]),
  )

  const trigger = ref<HTMLElement | null>(null)
  const composerRef = ref<InstanceType<typeof AiComposer> | null>(null)
  const objectPickerRef = ref<InstanceType<typeof AiObjectReferencePicker> | null>(null)
  const open = ref(false)
  const mode = ref<'system' | 'page'>('system')
  const capturedPageType = ref<string | undefined>()
  const capturedScene = ref<AiGuideScene | undefined>()
  const capturedRunId = ref<number | undefined>()
  const capturedJobId = ref<number | undefined>()
  const pickedRunId = ref<number | undefined>()
  const pickedJobId = ref<number | undefined>()
  const referencedObject = computed(() => aiAssistantStore.activeReference)
  const referencedObjectRoute = computed(() =>
    resolveAiReferenceRoute(referencedObject.value, Boolean(props.mobile)),
  )
  const copiedMessageId = ref('')
  const visualViewportHeight = ref<number | null>(null)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  const mobileRef = computed(() => Boolean(props.mobile))
  const tenantIdRef = computed(() => tenant.tenantId ?? '')
  const effectiveRunId = computed(() => pickedRunId.value ?? capturedRunId.value)
  const effectiveJobId = computed(() => pickedJobId.value ?? capturedJobId.value)
  const diagnosisEnabled = computed(
    () => open.value && mode.value === 'page' && Boolean(effectiveRunId.value),
  )
  const jobDiagnosisEnabled = computed(
    () =>
      open.value && mode.value === 'page' && !effectiveRunId.value && Boolean(effectiveJobId.value),
  )
  const opsDiagnosisEnabled = computed(
    () =>
      open.value &&
      mode.value === 'page' &&
      !effectiveRunId.value &&
      !effectiveJobId.value &&
      capturedPageType.value === 'ops-summary',
  )

  const {
    loading: diagnosisLoading,
    diagnosis: activeDiagnosis,
    refresh: refreshDiagnosis,
    reset: resetDiagnosis,
  } = useAiWorkflowDiagnosis(effectiveRunId, tenantIdRef, diagnosisEnabled, mobileRef)

  const {
    loading: jobDiagnosisLoading,
    diagnosis: activeJobDiagnosis,
    refresh: refreshJobDiagnosis,
    reset: resetJobDiagnosis,
  } = useAiJobDiagnosis(effectiveJobId, tenantIdRef, jobDiagnosisEnabled, mobileRef)

  const {
    loading: opsDiagnosisLoading,
    diagnosis: activeOpsDiagnosis,
    refresh: refreshOpsDiagnosis,
    reset: resetOpsDiagnosis,
  } = useAiOpsCapacityDiagnosis(tenantIdRef, opsDiagnosisEnabled, mobileRef)

  const activeNextActions = computed(() => {
    if (activeDiagnosis.value?.nextActions.length) return activeDiagnosis.value.nextActions
    if (activeJobDiagnosis.value?.nextActions.length) return activeJobDiagnosis.value.nextActions
    if (activeOpsDiagnosis.value?.nextActions.length) return activeOpsDiagnosis.value.nextActions
    return null
  })

  // 移动端弹起软键盘时跟随 visualViewport 收缩抽屉高度，确保底部输入栏始终贴紧键盘上方
  const mobileSheetSize = computed(() => {
    if (visualViewportHeight.value && visualViewportHeight.value > 240) {
      return `${Math.round(visualViewportHeight.value * 0.94)}px`
    }
    return '92dvh'
  })

  function syncVisualViewport() {
    if (typeof window === 'undefined' || !window.visualViewport) return
    visualViewportHeight.value = window.visualViewport.height
  }

  watch(
    () => props.mobile && open.value,
    (active) => {
      if (typeof window === 'undefined' || !window.visualViewport) return
      if (active) {
        syncVisualViewport()
        window.visualViewport.addEventListener('resize', syncVisualViewport)
      } else {
        window.visualViewport.removeEventListener('resize', syncVisualViewport)
        visualViewportHeight.value = null
      }
    },
  )

  function onDrawerOpened() {
    // 移动端不自动拉起软键盘，先让用户看到完整欢迎语、诊断卡与快捷提问胶囊；桌面端自动聚焦输入
    if (!props.mobile) composerRef.value?.focus()
  }

  const capturedPageLabel = computed(() => {
    const key = aiPageLabelKey(capturedPageType.value)
    return key ? t(key) : t('aiPanel.noPageContext')
  })

  const capturedContextSummary = computed(() => {
    if (effectiveRunId.value) return `${capturedPageLabel.value} #${effectiveRunId.value}`
    if (effectiveJobId.value) return `${capturedPageLabel.value} #${effectiveJobId.value}`
    return capturedPageLabel.value
  })

  const hasAiAccess = computed(
    () => auth.isLoggedIn && auth.hasCapability('AI_ASSISTANT_USE') && Boolean(tenant.tenantId),
  )
  const visible = computed(() => hasAiAccess.value && (aiAssistantStore.available || open.value))
  const currentPageType = computed(() => aiPageType(route.name))
  const currentScene = computed(() => aiGuideScene(route.name))
  const currentRunId = computed(() =>
    aiWorkflowRunIdFromRoute(route.name, route.params as Record<string, unknown> | undefined),
  )
  const currentJobId = computed(() =>
    aiJobInstanceIdFromRoute(route.name, route.params as Record<string, unknown> | undefined),
  )
  const contextStale = computed(
    () =>
      mode.value === 'page' &&
      (currentPageType.value !== capturedPageType.value ||
        currentRunId.value !== capturedRunId.value ||
        currentJobId.value !== capturedJobId.value),
  )
  const activeGuideScene = computed<AiGuideScene | undefined>(() => {
    if (mode.value === 'page' && pickedRunId.value) return 'workflow-run'
    return mode.value === 'page' ? capturedScene.value : currentScene.value
  })
  const modeOptions = computed(() => [
    { label: t('aiPanel.systemMode'), value: 'system' },
    { label: t('aiPanel.pageMode'), value: 'page', disabled: !currentPageType.value },
  ])

  function capturePage() {
    capturedPageType.value = currentPageType.value
    capturedScene.value = currentScene.value
    capturedRunId.value = currentRunId.value
    capturedJobId.value = currentJobId.value
    pickedRunId.value = undefined
    pickedJobId.value = undefined
    if (!capturedPageType.value) mode.value = 'system'
  }

  function clearReferencedObject() {
    aiAssistantStore.clearReference()
    pickedRunId.value = undefined
    pickedJobId.value = undefined
  }

  function openPanel() {
    capturePage()
    // 工作流运行详情、作业实例详情与今日运行页默认进入「当前页面」模式，第一时间呈现卡点与容量诊断
    if (
      capturedPageType.value &&
      (capturedRunId.value || capturedJobId.value || capturedPageType.value === 'ops-summary')
    ) {
      mode.value = 'page'
    }
    open.value = true
  }

  function selectRunFromOverview(runId: number) {
    pickedRunId.value = runId
  }

  watch(
    () => aiAssistantStore.requestSeq,
    () => {
      const refItem = aiAssistantStore.activeReference
      if (!refItem || !hasAiAccess.value || !aiAssistantStore.available) return
      capturePage()
      if (refItem.pageType) {
        capturedPageType.value = refItem.pageType
      }
      const numericId = Number(refItem.objectId)
      if (refItem.objectType === 'WORKFLOW_RUN' && Number.isInteger(numericId) && numericId > 0) {
        capturedPageType.value = 'workflow-run'
        capturedScene.value = 'workflow-run'
        pickedRunId.value = numericId
        pickedJobId.value = undefined
      } else if (
        refItem.objectType === 'JOB_INSTANCE' &&
        Number.isInteger(numericId) &&
        numericId > 0
      ) {
        capturedPageType.value = 'job-instance'
        capturedScene.value = 'job-instance'
        pickedJobId.value = numericId
        pickedRunId.value = undefined
      }
      if (capturedPageType.value) {
        mode.value = 'page'
      }
      if (refItem.prompt) {
        chat.prompt.value = refItem.prompt
      }
      open.value = true
    },
  )

  const DRAWER_QUOTA_CIRCUMFERENCE = 2 * Math.PI * 7
  const resumingSession = ref(false)
  const showQuotaWarnRing = computed(
    () => typeof aiAssistantStore.quotaPercent === 'number' && aiAssistantStore.quotaPercent >= 80,
  )
  const drawerQuotaOffset = computed(() => {
    const pct = aiAssistantStore.quotaPercent ?? 0
    return DRAWER_QUOTA_CIRCUMFERENCE * (1 - pct / 100)
  })
  const canResumeRecentSession = computed(
    () =>
      !chat.messages.value.length &&
      !chat.sending.value &&
      Boolean(aiAssistantStore.activeSessionId) &&
      aiAssistantStore.activeSessionId !== chat.sessionId.value,
  )
  const mobileOnCallPills = computed(() => [
    {
      key: 'failed',
      label: t('aiPanel.onCallFailed'),
      prompt: t('aiPanel.onCallFailedPrompt'),
    },
    {
      key: 'blocked',
      label: t('aiPanel.onCallBlocked'),
      prompt: t('aiPanel.onCallBlockedPrompt'),
    },
    {
      key: 'deadLetters',
      label: t('aiPanel.onCallDeadLetters'),
      prompt: t('aiPanel.onCallDeadLettersPrompt'),
    },
  ])

  const lastAssistantMessageId = computed(() => {
    for (let i = chat.messages.value.length - 1; i >= 0; i -= 1) {
      if (chat.messages.value[i].role === 'assistant') return chat.messages.value[i].id
    }
    return ''
  })

  function openObjectPicker() {
    objectPickerRef.value?.open()
  }

  function attachReferenceFromPicker(reference: AiObjectReference) {
    aiAssistantStore.openWithReference(reference)
  }

  async function resumeRecentSession() {
    const targetSessionId = aiAssistantStore.activeSessionId
    if (!targetSessionId || resumingSession.value) return
    resumingSession.value = true
    try {
      const turns = await listAiTurns(targetSessionId, { limit: 30 })
      if (aiAssistantStore.activeSessionId !== targetSessionId) return
      chat.restore(targetSessionId, turns, t('aiChat.emptyAnswer'))
      followMessages(true)
    } catch {
      aiAssistantStore.syncActiveSession('')
      ElMessage.error(t('aiChat.conversationUnavailable'))
    } finally {
      resumingSession.value = false
    }
  }

  function openFullPage() {
    let handoffReference = referencedObject.value
    if (!handoffReference && mode.value === 'page' && effectiveRunId.value) {
      handoffReference = {
        pageType: 'workflow-run',
        objectType: 'WORKFLOW_RUN',
        objectId: String(effectiveRunId.value),
        label: t('aiDiag.evWorkflowRun', { id: effectiveRunId.value }),
      }
    } else if (!handoffReference && mode.value === 'page' && effectiveJobId.value) {
      handoffReference = {
        pageType: 'job-instance',
        objectType: 'JOB_INSTANCE',
        objectId: String(effectiveJobId.value),
        label: t('aiPanel.entityJobInstance', { id: effectiveJobId.value }),
      }
    } else if (
      !handoffReference &&
      mode.value === 'page' &&
      capturedPageType.value === 'ops-summary'
    ) {
      handoffReference = {
        pageType: 'ops-summary',
        label: capturedPageLabel.value,
      }
    }
    aiAssistantStore.handoffToFullPage({
      sessionId: chat.sessionId.value,
      prompt: chat.prompt.value,
      reference: handoffReference,
      sourcePath: route.fullPath,
      sourceLabel: capturedContextSummary.value,
    })
    open.value = false
    void router.push('/system/ai-chat')
  }

  function navigateFromAssistant(to: string) {
    if (props.mobile) open.value = false
    void router.push(to)
  }

  function resetDrawerSession() {
    chat.reset()
    // 移动端新建会话后展示欢迎屏与底部快捷提问胶囊，不自动拉起软键盘遮挡首屏
    if (!props.mobile) void nextTick(() => composerRef.value?.focus())
  }

  function applyStarter(value: string) {
    chat.prompt.value = value
    void nextTick(() => composerRef.value?.focus())
  }

  function restoreLauncherFocus() {
    // Element Plus 在离场过渡后才关闭焦点陷阱；延迟到后续绘制再恢复焦点，避免陷阱拆除时将焦点抢回。
    requestAnimationFrame(() => {
      requestAnimationFrame(() => trigger.value?.focus({ preventScroll: true }))
    })
  }

  async function copyAnswer(message: AiChatMessage) {
    const ok = await copyText(aiMessageBody(message, t))
    if (ok) {
      copiedMessageId.value = message.id
      if (copiedTimer) clearTimeout(copiedTimer)
      copiedTimer = setTimeout(() => {
        copiedMessageId.value = ''
      }, 1800)
      ElMessage.success(t('aiChat.answerCopied'))
    } else {
      ElMessage.error(t('aiChat.answerCopyFailed'))
    }
  }

  async function copyTroubleshootSummary(message: AiChatMessage) {
    const summary = formatAiTroubleshootSummary(message, {
      contextLabel: referencedObject.value?.label || capturedContextSummary.value,
      mobile: Boolean(props.mobile),
      t,
    })
    const ok = await copyText(summary)
    if (ok) ElMessage.success(t('aiChat.summaryCopied'))
    else ElMessage.error(t('aiChat.answerCopyFailed'))
  }

  async function regenerateAnswer(messageId: string) {
    if (writesFrozen.value || !aiAssistantStore.available) return
    followMessages()
    const explicitRef = referencedObject.value
    let objectContext: { objectType: string; objectId: string } | undefined
    if (explicitRef?.objectType && explicitRef.objectId) {
      objectContext = { objectType: explicitRef.objectType, objectId: explicitRef.objectId }
    } else if (mode.value === 'page' && effectiveRunId.value) {
      objectContext = { objectType: 'WORKFLOW_RUN', objectId: String(effectiveRunId.value) }
    } else if (mode.value === 'page' && effectiveJobId.value) {
      objectContext = { objectType: 'JOB_INSTANCE', objectId: String(effectiveJobId.value) }
    }
    await chat.regenerate(
      messageId,
      t('aiChat.emptyAnswer'),
      mode.value === 'page' ? capturedPageType.value : undefined,
      t('aiChat.stopped'),
      objectContext,
    )
  }

  async function send() {
    if (writesFrozen.value || !aiAssistantStore.available) return
    followMessages()
    const explicitRef = referencedObject.value
    let objectContext: { objectType: string; objectId: string } | undefined
    if (explicitRef?.objectType && explicitRef.objectId) {
      objectContext = { objectType: explicitRef.objectType, objectId: explicitRef.objectId }
    } else if (mode.value === 'page' && effectiveRunId.value) {
      objectContext = { objectType: 'WORKFLOW_RUN', objectId: String(effectiveRunId.value) }
    } else if (mode.value === 'page' && effectiveJobId.value) {
      objectContext = { objectType: 'JOB_INSTANCE', objectId: String(effectiveJobId.value) }
    }
    await chat.send(
      t('aiChat.emptyAnswer'),
      mode.value === 'page' ? capturedPageType.value : undefined,
      t('aiChat.stopped'),
      objectContext,
    )
  }

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.removeEventListener('resize', syncVisualViewport)
    }
  })

  watch(
    () => route.path,
    (path) => {
      if (path === '/system/ai-chat') open.value = false
    },
  )

  useTenantReload(() => {
    chat.reset(true)
    pickedRunId.value = undefined
    pickedJobId.value = undefined
    aiAssistantStore.resetAll()
    resetDiagnosis()
    resetJobDiagnosis()
    resetOpsDiagnosis()
    open.value = false
    if (hasAiAccess.value) {
      void chat.loadImageCapabilities()
      void aiAssistantStore.probeAvailability()
    }
  })
</script>

<style scoped src="./AiAssistantLauncher.css"></style>

<style>
  /* 移动端底部弹出式 AI 助手圆角卡片（append-to-body 需非 scoped 命中） */
  .el-drawer.btt.ai-assistant-drawer--mobile {
    border-radius: 20px 20px 0 0;
    overflow: hidden;
  }

  .el-drawer.btt.ai-assistant-drawer--mobile .el-drawer__header {
    padding: 12px 16px;
    margin-bottom: 0;
  }

  .el-drawer.btt.ai-assistant-drawer--mobile .el-drawer__body {
    padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px));
  }
</style>

<template>
  <PageContainer>
    <PageHeader />

    <div class="workspace-card workspace-card--flat-body ai-workspace">
      <div class="workspace-card__body ai-workspace__shell">
        <div class="ai-workspace__stage">
          <div class="chat-layout" :class="{ 'is-sidebar-open': sidebarOpen }">
            <aside
              v-show="sidebarOpen"
              class="conversation-list"
              :aria-label="t('aiChat.historyTitle')"
            >
              <div class="conversation-list__top">
                <div class="conversation-list__head">
                  <div class="conversation-list__head-left">
                    <button
                      type="button"
                      class="chat-card__history-trigger is-open"
                      :title="t('aiChat.toggleSidebar')"
                      :aria-label="t('aiChat.toggleSidebar')"
                      aria-expanded="true"
                      @click="sidebarOpen = false"
                    >
                      <History :size="16" aria-hidden="true" />
                    </button>
                    <span>{{ t('aiChat.historyTitle') }}</span>
                    <span v-if="conversations.length" class="conversation-list__count">
                      {{ conversations.length }}
                    </span>
                  </div>
                  <div class="conversation-list__head-actions">
                    <el-tooltip
                      v-if="visibleGroupKeys.length"
                      :content="
                        anyGroupExpanded
                          ? t('aiChat.historyCollapseAll')
                          : t('aiChat.historyExpandAll')
                      "
                      :trigger-keys="[]"
                      :show-after="220"
                      :hide-after="0"
                      placement="bottom"
                    >
                      <button
                        type="button"
                        class="chat-card__icon-btn"
                        :aria-label="
                          anyGroupExpanded
                            ? t('aiChat.historyCollapseAll')
                            : t('aiChat.historyExpandAll')
                        "
                        @click="toggleAllGroups"
                      >
                        <ChevronsDownUp v-if="anyGroupExpanded" :size="14" aria-hidden="true" />
                        <ChevronsUpDown v-else :size="14" aria-hidden="true" />
                      </button>
                    </el-tooltip>
                    <el-tooltip
                      :content="`${
                        historyGroupMode === 'page'
                          ? t('aiChat.historyGroupByPage')
                          : t('aiChat.historyGroupByDate')
                      } · ${t('aiChat.historyGroupToggleTip')}`"
                      :trigger-keys="[]"
                      :show-after="220"
                      :hide-after="0"
                      placement="bottom"
                    >
                      <button
                        type="button"
                        class="chat-card__icon-btn"
                        :class="{ 'is-active': historyGroupMode === 'page' }"
                        :aria-label="t('aiChat.historyGroupToggleTip')"
                        @click="historyGroupMode = historyGroupMode === 'date' ? 'page' : 'date'"
                      >
                        <Folder v-if="historyGroupMode === 'page'" :size="14" aria-hidden="true" />
                        <Calendar v-else :size="14" aria-hidden="true" />
                      </button>
                    </el-tooltip>
                    <el-tooltip
                      :content="
                        historySort === 'latest'
                          ? t('aiChat.historySortLatest')
                          : t('aiChat.historySortOldest')
                      "
                      :trigger-keys="[]"
                      :show-after="220"
                      :hide-after="0"
                      placement="bottom"
                    >
                      <button
                        type="button"
                        class="chat-card__icon-btn"
                        :class="{ 'is-active': historySort === 'oldest' }"
                        :aria-label="
                          historySort === 'latest'
                            ? t('aiChat.historySortLatest')
                            : t('aiChat.historySortOldest')
                        "
                        @click="historySort = historySort === 'latest' ? 'oldest' : 'latest'"
                      >
                        <ArrowUpDown :size="14" aria-hidden="true" />
                      </button>
                    </el-tooltip>
                  </div>
                </div>
                <el-input
                  v-if="conversations.length >= 3"
                  v-model="historySearch"
                  size="small"
                  clearable
                  class="conversation-list__search"
                  :prefix-icon="Search"
                  :placeholder="t('aiChat.historySearchPlaceholder')"
                  :aria-label="t('aiChat.historySearchPlaceholder')"
                />
              </div>

              <div class="conversation-list__scroll">
                <div v-if="historyLoading" v-loading="true" class="conversation-list__loading" />
                <div v-else-if="!historyAvailable" class="conversation-list__fallback">
                  <p class="conversation-list__empty">{{ t('aiChat.historyUnavailable') }}</p>
                  <el-button size="small" text @click="loadConversations">
                    {{ t('common.retry') }}
                  </el-button>
                </div>
                <p
                  v-else-if="!conversations.length && !inProgressSessions.length"
                  class="conversation-list__empty"
                >
                  {{ t('aiChat.historyEmpty') }}
                </p>
                <p
                  v-else-if="!filteredConversations.length && !inProgressSessions.length"
                  class="conversation-list__empty"
                >
                  {{ t('aiChat.historySearchEmpty') }}
                </p>
                <div v-else class="conversation-list__groups">
                  <section v-if="inProgressSessions.length" class="conversation-list__group">
                    <button
                      type="button"
                      class="conversation-list__group-label is-live"
                      :aria-expanded="!isGroupCollapsed('__in_progress__')"
                      @click="toggleGroup('__in_progress__')"
                    >
                      <span class="conversation-list__group-title is-live">
                        <ChevronDown
                          :size="12"
                          class="conversation-list__chevron"
                          :class="{ 'is-collapsed': isGroupCollapsed('__in_progress__') }"
                          aria-hidden="true"
                        />
                        <Folder
                          :size="13"
                          class="conversation-list__folder-ico is-live"
                          aria-hidden="true"
                        />
                        <span>{{ t('aiChat.historyGroupInProgress') }}</span>
                      </span>
                      <span class="conversation-list__group-count">{{
                        inProgressSessions.length
                      }}</span>
                    </button>
                    <div
                      v-show="!isGroupCollapsed('__in_progress__')"
                      class="conversation-list__items is-indented"
                    >
                      <div
                        v-for="item in inProgressSessions"
                        :key="item.key"
                        class="conversation-list__item"
                        :class="{ 'is-active': item.isActive }"
                      >
                        <button
                          type="button"
                          class="conversation-list__open"
                          :title="item.title"
                          @click="openInProgressSession(item)"
                        >
                          <span class="conversation-list__item-title">{{ item.title }}</span>
                        </button>
                        <span
                          v-if="item.status === 'streaming'"
                          class="conv-loading-dots"
                          :title="t('aiChat.sessionStatusStreaming')"
                          :aria-label="t('aiChat.sessionStatusStreaming')"
                        >
                          <i /><i /><i /><i />
                        </span>
                        <span
                          v-else
                          class="conversation-list__status-dot"
                          :class="`is-${item.status}`"
                          :title="
                            item.status === 'failed'
                              ? t('aiChat.sessionStatusFailed')
                              : t('aiChat.sessionStatusReady')
                          "
                        />
                      </div>
                    </div>
                  </section>

                  <div
                    v-if="inProgressSessions.length && groupedConversations.length"
                    class="conversation-list__archive-divider"
                  >
                    <span>{{ t('aiChat.historyGroupArchived') }}</span>
                  </div>

                  <section
                    v-for="group in groupedConversations"
                    :key="group.key"
                    class="conversation-list__group"
                  >
                    <button
                      type="button"
                      class="conversation-list__group-label"
                      :aria-expanded="!isGroupCollapsed(group.key)"
                      @click="toggleGroup(group.key)"
                    >
                      <span class="conversation-list__group-title">
                        <ChevronDown
                          :size="12"
                          class="conversation-list__chevron"
                          :class="{ 'is-collapsed': isGroupCollapsed(group.key) }"
                          aria-hidden="true"
                        />
                        <Folder
                          :size="13"
                          class="conversation-list__folder-ico"
                          aria-hidden="true"
                        />
                        <span class="conversation-list__group-name">{{ group.label }}</span>
                      </span>
                      <span class="conversation-list__group-count">{{ group.items.length }}</span>
                    </button>
                    <div
                      v-show="!isGroupCollapsed(group.key)"
                      class="conversation-list__items is-indented"
                    >
                      <div
                        v-for="conversation in group.items"
                        :key="conversation.id"
                        class="conversation-list__item"
                        :class="{ 'is-active': sessionId === conversation.id }"
                        :data-conversation-id="conversation.id"
                      >
                        <button
                          type="button"
                          class="conversation-list__open"
                          :title="conversationItemTooltip(conversation)"
                          @click="openConversation(conversation.id)"
                        >
                          <span class="conversation-list__item-title">
                            {{ displayConversationTitle(conversation.title) }}
                          </span>
                        </button>
                        <span class="conversation-list__item-time">
                          {{ formatRelativeAge(conversation.updatedAt || conversation.createdAt) }}
                        </span>
                      </div>
                    </div>
                  </section>
                  <el-button
                    v-if="historyHasMore && !historySearch.trim()"
                    size="small"
                    text
                    class="conversation-list__more"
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
                v-if="showQuotaFooter"
                class="conversation-list__cost"
                :title="quotaTooltipText"
                role="status"
              >
                <div class="conversation-list__cost-line">
                  <span class="conversation-list__cost-title">{{ t('aiChat.quotaTitle') }}</span>
                  <span class="conversation-list__cost-value">{{ quotaStatusText }}</span>
                </div>
                <div
                  v-if="quotaPercent !== null"
                  class="conversation-list__cost-bar"
                  aria-hidden="true"
                >
                  <span
                    class="conversation-list__cost-bar-fill"
                    :class="{
                      'is-warn': quotaPercent >= 75 && quotaPercent < 90,
                      'is-danger': quotaPercent >= 90,
                    }"
                    :style="{ width: `${Math.min(100, quotaPercent)}%` }"
                  />
                </div>
              </div>
            </aside>

            <div class="chat-panel">
              <header class="chat-card__head">
                <div class="chat-card__head-inner">
                  <button
                    v-if="!sidebarOpen"
                    type="button"
                    class="chat-card__history-trigger"
                    :title="
                      conversations.length
                        ? `${t('aiChat.historyTitle')} (${conversations.length})`
                        : t('aiChat.historyTitle')
                    "
                    :aria-label="t('aiChat.toggleSidebar')"
                    @click="sidebarOpen = true"
                  >
                    <History :size="16" aria-hidden="true" />
                    <span
                      v-if="inProgressSessions.length"
                      class="chat-card__sidebar-dot"
                      aria-hidden="true"
                    />
                  </button>
                  <span
                    v-if="!sidebarOpen && hasActiveConversation"
                    class="chat-card__head-divider"
                    aria-hidden="true"
                  />
                  <div v-if="hasActiveConversation" class="chat-card__title-group">
                    <span v-if="activeConversationModuleLabel" class="chat-card__module-pill">
                      {{ activeConversationModuleLabel }}
                    </span>
                    <span class="chat-card__title" :title="activeConversationTitle">{{
                      activeConversationTitle
                    }}</span>
                    <span
                      v-if="sessionHeaderStatus"
                      class="chat-card__status-badge"
                      :class="`is-${sessionHeaderStatus}`"
                    >
                      <span
                        v-if="sessionHeaderStatus === 'streaming'"
                        class="chat-card__beacon"
                        aria-hidden="true"
                      >
                        <span class="chat-card__beacon-ring" />
                        <span class="chat-card__beacon-core" />
                      </span>
                      <Check
                        v-else-if="sessionHeaderStatus === 'done'"
                        :size="11"
                        aria-hidden="true"
                      />
                      <Square
                        v-else-if="sessionHeaderStatus === 'stopped'"
                        :size="9"
                        aria-hidden="true"
                      />
                      <AlertCircle v-else :size="11" aria-hidden="true" />
                      <span>{{ sessionHeaderStatusLabel }}</span>
                    </span>
                  </div>
                  <div class="chat-card__head-actions">
                    <button
                      v-if="sessionId && messages.length"
                      type="button"
                      class="chat-card__head-btn"
                      @click="shareDialogOpen = true"
                    >
                      <Share2 :size="14" aria-hidden="true" />
                      <span>{{ t('aiChat.shareBtn') }}</span>
                    </button>
                    <el-tooltip
                      v-if="messages.length"
                      :content="t('aiChat.exportConversationMd')"
                      :trigger-keys="[]"
                      placement="bottom"
                    >
                      <button
                        type="button"
                        class="chat-card__head-btn"
                        :aria-label="t('aiChat.exportConversationMd')"
                        @click="exportConversationMarkdown"
                      >
                        <Download :size="14" aria-hidden="true" />
                        <span>{{ t('aiChat.exportShort') }}</span>
                      </button>
                    </el-tooltip>
                    <button
                      v-if="canOpenAiAudit"
                      type="button"
                      class="chat-card__head-btn"
                      @click="openAiAudit"
                    >
                      <ShieldCheck :size="14" aria-hidden="true" />
                      <span>{{ t('aiChat.tabAudits') }}</span>
                    </button>
                    <button
                      v-if="hasActiveConversation"
                      type="button"
                      class="chat-card__head-btn chat-card__head-btn--primary"
                      @click="resetSession()"
                    >
                      <Plus :size="14" aria-hidden="true" />
                      <span>{{ t('aiChat.btnNewSession') }}</span>
                    </button>
                  </div>
                </div>
              </header>

              <AiChatContextBanner
                :reference="linkedReference"
                :source-path="handoffSourcePath"
                :source-label="handoffSourceLabel"
                :has-diagnosis="hasLinkedDiagnosis"
                :diagnosis-open="diagnosisCardOpen"
                :diagnosis-tone="linkedDiagnosisTone"
                @navigate="(to) => void router.push(to)"
                @toggle-diagnosis="toggleDiagnosisCard"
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
                  <!-- 实态诊断卡位于可滚动阅读列内（居中 780px）并支持顶栏一键收起，避免固定占位遮挡对话区 -->
                  <div v-if="hasLinkedDiagnosis && diagnosisCardOpen" class="chat-list__diagnosis">
                    <AiWorkflowDiagnosisCard
                      v-if="linkedWorkflowDiagnosis"
                      :diagnosis="linkedWorkflowDiagnosis"
                      :loading="linkedWorkflowLoading"
                      @navigate="(to) => void router.push(to)"
                      @prompt="applyStarter"
                      @refresh="refreshLinkedWorkflow"
                    />
                    <AiJobDiagnosisCard
                      v-else-if="linkedJobDiagnosis"
                      :diagnosis="linkedJobDiagnosis"
                      :loading="linkedJobLoading"
                      @navigate="(to) => void router.push(to)"
                      @prompt="applyStarter"
                      @refresh="refreshLinkedJob"
                    />
                    <AiOpsCapacityCard
                      v-else-if="linkedOpsDiagnosis"
                      :diagnosis="linkedOpsDiagnosis"
                      :loading="linkedOpsLoading"
                      @navigate="(to) => void router.push(to)"
                      @prompt="applyStarter"
                      @select-run="selectLinkedWorkflowRun"
                      @refresh="refreshLinkedOps"
                    />
                  </div>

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
                    :live-signals="welcomeLiveSignals"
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
                        <div class="bubble__user-pill">
                          <span class="bubble__meta-sr">{{ t('aiChat.bubbleMe') }}</span>
                          <AiMessageContent
                            class="bubble__body"
                            :content="messageBody(item)"
                            role="user"
                            :show-copy-button="false"
                          />
                          <AiMessageImages :images="item.images ?? []" />
                        </div>
                        <span
                          class="bubble__avatar bubble__avatar--user"
                          :class="`is-${userAvatarTone}`"
                          :title="userDisplayName"
                          aria-hidden="true"
                        >
                          {{ userInitial }}
                        </span>
                      </template>

                      <template v-else>
                        <!-- 用户主动终止（未产出正文前）：展示中性提示与“用户已终止”标记，而非红色故障框 -->
                        <div
                          v-if="item.stoppedByUser && item.content === t('aiChat.stopped')"
                          class="chat-error-notice is-muted"
                          role="status"
                        >
                          <Square :size="13" class="chat-error-notice__icon" aria-hidden="true" />
                          <div class="chat-error-notice__body">
                            <span class="chat-error-notice__text">{{ item.content }}</span>
                            <span class="chat-error-notice__tag">{{
                              t('aiChat.stoppedBadge')
                            }}</span>
                          </div>
                          <button
                            v-if="
                              item.id === lastAssistantMessageId &&
                              !sending &&
                              !writesFrozen &&
                              aiAssistantStore.available
                            "
                            type="button"
                            class="chat-error-notice__retry"
                            @click="regenerateAnswer(item.id)"
                          >
                            <RefreshCw :size="13" aria-hidden="true" />
                            <span>{{ t('common.retry') }}</span>
                          </button>
                        </div>

                        <!-- 报错 / 门禁拦截：对标 Claude / ChatGPT 单层极简内联提示，去除笨重嵌套黄框与无效复制操作 -->
                        <div
                          v-else-if="item.decision && item.decision !== 'APPROVED'"
                          class="chat-error-notice"
                          :class="
                            item.decision === 'FAILED' || item.decision === 'REJECTED_SAFETY'
                              ? 'is-danger'
                              : 'is-warn'
                          "
                          role="status"
                        >
                          <AlertCircle
                            :size="16"
                            class="chat-error-notice__icon"
                            aria-hidden="true"
                          />
                          <div class="chat-error-notice__body">
                            <span class="chat-error-notice__text">{{ messageBody(item) }}</span>
                            <span class="chat-error-notice__tag">{{
                              decisionLabel(item.decision)
                            }}</span>
                          </div>
                          <button
                            v-if="
                              item.decision === 'FAILED' &&
                              item.id === lastAssistantMessageId &&
                              !sending &&
                              !writesFrozen &&
                              aiAssistantStore.available
                            "
                            type="button"
                            class="chat-error-notice__retry"
                            @click="regenerateAnswer(item.id)"
                          >
                            <RefreshCw :size="13" aria-hidden="true" />
                            <span>{{ t('common.retry') }}</span>
                          </button>
                        </div>

                        <template v-else>
                          <div
                            class="bubble__avatar"
                            :class="{ 'is-streaming': item.status === 'IN_PROGRESS' }"
                            aria-hidden="true"
                          >
                            <Sparkles :size="14" />
                          </div>
                          <div class="bubble__content-col">
                            <span class="bubble__meta-sr">{{ t('aiChat.bubbleAi') }}</span>
                            <div
                              v-if="item.status === 'IN_PROGRESS' || item.traceSteps?.length"
                              class="bubble__stream-row"
                            >
                              <AiStreamSteps
                                :steps="item.traceSteps ?? []"
                                :streaming="item.status === 'IN_PROGRESS'"
                                :has-content="Boolean(item.content)"
                                :failed="!item.stoppedByUser && item.status === 'FAILED'"
                                :stopped-by-user="Boolean(item.stoppedByUser)"
                              />
                              <button
                                v-if="item.status === 'IN_PROGRESS'"
                                type="button"
                                class="bubble__cancel-btn"
                                @click="cancelInProgressTurn(item)"
                              >
                                <Square :size="11" aria-hidden="true" />
                                <span>{{ t('aiChat.btnStop') }}</span>
                              </button>
                            </div>
                            <AiServerDiagnosisCard
                              v-if="item.diagnosis && item.status !== 'IN_PROGRESS'"
                              :diagnosis="item.diagnosis"
                              @navigate="(to) => void router.push(to)"
                              @prompt="applyStarter"
                            />
                            <AiMessageContent
                              v-if="item.status !== 'IN_PROGRESS' || Boolean(item.content)"
                              class="bubble__body"
                              :content="messageBody(item)"
                              role="assistant"
                              :streaming="item.status === 'IN_PROGRESS'"
                              :has-live-steps="Boolean(item.traceSteps?.length)"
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
                                item.status !== 'IN_PROGRESS' &&
                                (messageBody(item) || item.modelName)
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
                                :aria-label="t('aiChat.exportAnswerMd')"
                                @click="exportAssistantMessage(item)"
                              >
                                <Download :size="13" aria-hidden="true" />
                                <span>{{ t('aiChat.exportAnswerMd') }}</span>
                              </button>
                              <button
                                v-if="!sending && !writesFrozen && aiAssistantStore.available"
                                type="button"
                                class="bubble__action-btn"
                                :aria-label="t('aiChat.regenerate')"
                                @click="regenerateAnswer(item.id)"
                              >
                                <RefreshCw :size="13" aria-hidden="true" />
                                <span>{{ t('aiChat.regenerate') }}</span>
                              </button>
                              <span v-if="item.stoppedByUser" class="bubble__stopped-badge">
                                <Square :size="10" aria-hidden="true" />
                                <span>{{ t('aiChat.stoppedBadge') }}</span>
                              </span>
                              <span
                                v-if="item.modelName"
                                class="bubble__model"
                                :title="t('aiChat.modelBy', { model: item.modelName })"
                              >
                                {{ formatModelBadge(item.modelName) }}
                              </span>
                            </div>
                          </div>
                        </template>
                      </template>
                    </div>
                  </template>
                </div>
              </div>

              <div
                v-if="canScroll && messages.length && (!isAtTop || !isAtBottom)"
                class="chat-panel__jump-wrap"
              >
                <div class="chat-panel__jump-stack">
                  <el-tooltip
                    v-if="!isAtTop"
                    :content="t('aiChat.scrollToTop')"
                    :trigger-keys="[]"
                    :hide-after="0"
                    placement="left"
                  >
                    <button
                      type="button"
                      class="chat-panel__jump-btn"
                      :aria-label="t('aiChat.scrollToTop')"
                      @click="scrollChatToTop(true)"
                    >
                      <ArrowUp :size="14" aria-hidden="true" />
                    </button>
                  </el-tooltip>
                  <el-tooltip
                    v-if="!isAtBottom"
                    :content="t('aiChat.scrollToBottom')"
                    :trigger-keys="[]"
                    :hide-after="0"
                    placement="left"
                  >
                    <button
                      type="button"
                      class="chat-panel__jump-btn"
                      :aria-label="t('aiChat.scrollToBottom')"
                      @click="followChat(true)"
                    >
                      <ArrowDown :size="14" aria-hidden="true" />
                    </button>
                  </el-tooltip>
                </div>
              </div>

              <div class="chat-panel__dock">
                <div class="chat-panel__dock-inner">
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
                    :reference="linkedReference"
                    :reference-route="linkedReferenceRoute"
                    @send="send"
                    @queue="queueFollowUp"
                    @steer-queued="steerQueuedPrompt"
                    @edit-queued="editQueuedPrompt"
                    @mention-trigger="openObjectPicker"
                    @clear-reference="clearLinkedContext"
                    @open-reference="openLinkedReference"
                  >
                    <template #tools-extra>
                      <AiObjectReferencePicker
                        ref="objectPickerRef"
                        show-label
                        :disabled="
                          historyTurnsLoading || writesFrozen || !aiAssistantStore.available
                        "
                        :has-reference="Boolean(linkedReference)"
                        :scene="activeGuideScene"
                        @select="attachReferenceFromPicker"
                      />
                    </template>
                  </AiComposer>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <AiShareDialog
      v-model="shareDialogOpen"
      :conversation-id="sessionId"
      @copy-personal-link="copySessionLink"
    />
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    AlertCircle,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Calendar,
    Check,
    ChevronDown,
    ChevronsDownUp,
    ChevronsUpDown,
    Copy,
    Download,
    Folder,
    History,
    Plus,
    RefreshCw,
    Search,
    Share2,
    ShieldCheck,
    Sparkles,
    Square,
  } from '@lucide/vue'
  import { currentAuthSession, isSharedAuthRevisionCurrent } from '@/api/authSession'
  import { getOpsSummary } from '@/api/ops'
  import {
    deleteAiConversation,
    getAiCostSummary,
    pageAiConversations,
    listAiTurns,
  } from '@/api/ai'
  import { useSharedAiChatSession } from '@/composables/useAiChatSession'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useAiAutoScroll } from '@/composables/useAiAutoScroll'
  import {
    isServerObjectContextType,
    resolveAiReferenceRoute,
    useAiAssistantStore,
    type AiObjectReference,
  } from '@/stores/aiAssistant'
  import { aiMessageBody } from '@/utils/aiMessagePresentation'
  import type { AiGuideScene } from '@/utils/aiPageContext'
  import type { DiagnosisNextAction, WorkflowRunDiagnosis } from '@/utils/aiWorkflowDiagnosis'
  import { copyText } from '@/utils/clipboard'
  import {
    buildAnswerMarkdown,
    buildConversationMarkdown,
    downloadTextFile,
  } from '@/utils/aiExport'
  import { formatAiUsd } from '@/utils/formatAiUsd'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useAppStore } from '@/stores/app'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import type { AiStarterLiveSignals } from '@/utils/aiStarterStrategy'
  import { AUTHORITY_ROLES, resolveAuthorityRole } from '@/constants/role'
  import { formatUserInitials } from '@/utils/text'
  import { useTenantReload } from '@/composables/useTenantReload'
  import PageContainer from '@/components/common/PageContainer.vue'
  import AiComposer from '@/components/common/AiComposer.vue'
  import AiChatContextBanner from '@/components/common/AiChatContextBanner.vue'
  import AiJobDiagnosisCard from '@/components/common/AiJobDiagnosisCard.vue'
  import AiOpsCapacityCard from '@/components/common/AiOpsCapacityCard.vue'
  import AiWorkflowDiagnosisCard from '@/components/common/AiWorkflowDiagnosisCard.vue'
  import AiObjectReferencePicker from '@/components/common/AiObjectReferencePicker.vue'
  import AiServerDiagnosisCard from '@/components/common/AiServerDiagnosisCard.vue'
  import AiStreamSteps from '@/components/common/AiStreamSteps.vue'
  import AiWelcomeStarters from '@/components/common/AiWelcomeStarters.vue'
  import AiShareDialog from '@/components/common/AiShareDialog.vue'
  import AiMessageContent from '@/components/common/AiMessageContent.vue'
  import AiMessageEntityLinks from '@/components/common/AiMessageEntityLinks.vue'
  import AiMessageImages from '@/components/common/AiMessageImages.vue'
  import AiFollowUpSuggestions from '@/components/common/AiFollowUpSuggestions.vue'
  import AiSourceReferences from '@/components/common/AiSourceReferences.vue'
  import { useAiLinkedDiagnosis } from '@/composables/useAiLinkedDiagnosis'
  import PageHeader from '@/components/common/PageHeader.vue'
  import type { ConsoleOpsSummaryResponse } from '@/types/console-api'
  import type { AiConversation, AiCostSummary } from '@/api/ai'
  import type { AiChatMessage } from '@/composables/useAiChatSession'

  type PromptDecision = NonNullable<AiChatMessage['decision']>

  const { t } = useI18n({ useScope: 'global' })
  const app = useAppStore()
  const tenant = useTenantStore()
  const aiAssistantStore = useAiAssistantStore()
  const welcomeOpsSummary = ref<ConsoleOpsSummaryResponse | null>(null)
  let welcomeOpsSequence = 0
  const welcomeLiveSignals = computed<AiStarterLiveSignals>(() => ({
    tenantId: tenant.tenantId,
    opsSummary: welcomeOpsSummary.value,
    systemComponents: app.systemStatus.components,
    degradedSources: app.activeDegradationSources,
    maintenanceActive: app.maintenance.active,
  }))

  async function loadWelcomeOpsSummary() {
    const seq = ++welcomeOpsSequence
    const tenantId = tenant.tenantId
    const revision = tenant.revision
    if (!tenantId) {
      welcomeOpsSummary.value = null
      return
    }
    const resp = await getOpsSummary(tenantId, true).catch(() => null)
    if (
      seq === welcomeOpsSequence &&
      tenant.tenantId === tenantId &&
      tenant.revision === revision
    ) {
      welcomeOpsSummary.value = resp
    }
  }
  const { writesFrozen } = useWriteAvailability()
  const { canOpenPath } = useRouteAccess()
  const route = useRoute()
  const router = useRouter()
  const canOpenAiAudit = computed(() => canOpenPath('/observability/audit'))

  function openAiAudit() {
    void router.push({ path: '/observability/audit', query: { tab: 'ai' } })
  }
  // 历史会话栏默认收起，由顶栏按钮就近展开
  const sidebarOpen = ref(false)
  const shareDialogOpen = ref(false)
  const historySearch = ref('')
  const historySort = ref<'latest' | 'oldest'>('latest')
  // 默认按时间分组（今天 / 本周 / 本月 / 更早），可随时切换按页面分组
  const historyGroupMode = ref<'date' | 'page'>('date')
  const groupExpandOverrides = ref<Record<string, boolean>>({})
  const sessionPageLabels = new Map<string, string>()

  function defaultGroupExpanded(groupKey: string): boolean {
    if (groupKey === '__in_progress__') return true
    if (historyGroupMode.value === 'date') {
      const hasToday = groupedConversations.value.some((g) => g.key === 'today')
      return hasToday ? groupKey === 'today' : groupedConversations.value[0]?.key === groupKey
    }
    // 按页面分组默认仅展开排在首位的当前项目/页面分组
    return groupedConversations.value[0]?.key === groupKey
  }

  function isGroupCollapsed(groupKey: string): boolean {
    if (historySearch.value.trim()) return false
    const scopedKey = `${historyGroupMode.value}:${groupKey}`
    const override = groupExpandOverrides.value[scopedKey]
    if (typeof override === 'boolean') return !override
    return !defaultGroupExpanded(groupKey)
  }

  function toggleGroup(groupKey: string) {
    const scopedKey = `${historyGroupMode.value}:${groupKey}`
    const currentlyCollapsed = isGroupCollapsed(groupKey)
    groupExpandOverrides.value = {
      ...groupExpandOverrides.value,
      [scopedKey]: currentlyCollapsed,
    }
  }
  const composerRef = ref<InstanceType<typeof AiComposer> | null>(null)
  const objectPickerRef = ref<InstanceType<typeof AiObjectReferencePicker> | null>(null)
  const copiedMessageId = ref('')
  const linkedReference = ref<AiObjectReference | null>(null)
  const handoffSourcePath = ref<string | undefined>()
  const handoffSourceLabel = ref<string | undefined>()
  const diagnosisCardOpen = ref(true)
  let copiedTimer: ReturnType<typeof setTimeout> | null = null

  const {
    workflowDiagnosis: linkedWorkflowDiagnosis,
    workflowLoading: linkedWorkflowLoading,
    refreshWorkflow: refreshLinkedWorkflow,
    jobDiagnosis: linkedJobDiagnosis,
    jobLoading: linkedJobLoading,
    refreshJob: refreshLinkedJob,
    opsDiagnosis: linkedOpsDiagnosis,
    opsLoading: linkedOpsLoading,
    refreshOps: refreshLinkedOps,
    hasDiagnosis: hasLinkedDiagnosis,
    diagnosisTone: linkedDiagnosisTone,
    nextActions: contextNextActions,
  } = useAiLinkedDiagnosis(linkedReference)
  const contextWorkflowDiagnosis = linkedWorkflowDiagnosis

  function toggleDiagnosisCard() {
    diagnosisCardOpen.value = !diagnosisCardOpen.value
    if (diagnosisCardOpen.value) {
      void nextTick(() => {
        chatList.value?.scrollTo({ top: 0, behavior: 'smooth' })
      })
    }
  }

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

  const linkedReferenceRoute = computed(() => resolveAiReferenceRoute(linkedReference.value, false))

  function openLinkedReference() {
    if (linkedReferenceRoute.value) {
      void router.push(linkedReferenceRoute.value)
    }
  }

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

  function selectLinkedWorkflowRun(runId: number) {
    linkedReference.value = {
      pageType: 'workflow-run',
      objectType: 'WORKFLOW_RUN',
      objectId: String(runId),
      label: t('aiDiag.evWorkflowRun', { id: runId }),
    }
    diagnosisCardOpen.value = true
  }

  function openObjectPicker() {
    objectPickerRef.value?.open()
  }

  function attachReferenceFromPicker(reference: AiObjectReference) {
    linkedReference.value = reference
    diagnosisCardOpen.value = !messages.value.length
    if (reference.prompt && !prompt.value.trim()) {
      prompt.value = reference.prompt
    }
    void nextTick(() => composerRef.value?.focus())
  }

  function clearLinkedContext() {
    linkedReference.value = null
    handoffSourcePath.value = undefined
    handoffSourceLabel.value = undefined
    diagnosisCardOpen.value = true
    aiAssistantStore.clearReference()
  }

  function applyPendingHandoff() {
    const handoff = aiAssistantStore.consumeFullPageHandoff()
    if (!handoff) return
    const keepLive = Boolean(handoff.preserveLiveStream || chat.sending.value)
    if (handoff.reference) {
      linkedReference.value = handoff.reference
      // 仅空会话时默认展开实态诊断卡；若同时携带既有会话或活跃流则默认收起到顶栏胶囊，避免挤占对话阅读区
      diagnosisCardOpen.value = !handoff.sessionId && !keepLive && !messages.value.length
    }
    if (handoff.sourcePath) {
      handoffSourcePath.value = handoff.sourcePath
      handoffSourceLabel.value = handoff.sourceLabel
    }
    if (handoff.prompt && !keepLive) {
      prompt.value = handoff.prompt
    }
    if (keepLive) {
      followChat(true)
      return
    }
    if (handoff.sessionId) {
      void openConversation(handoff.sessionId)
    }
  }

  const chat = useSharedAiChatSession()
  useTenantChangeGuard(chat.hasUnsavedDraft, chat.tenantGuardState)
  const { prompt, sending, sessionId, messages } = chat
  const lastAssistantMessage = computed(() => {
    for (let i = messages.value.length - 1; i >= 0; i -= 1) {
      if (messages.value[i].role === 'assistant') return messages.value[i]
    }
    return null
  })

  const lastAssistantMessageId = computed(() => lastAssistantMessage.value?.id ?? '')

  const sessionHeaderStatus = computed<'streaming' | 'done' | 'stopped' | 'failed' | null>(() => {
    if (sending.value) return 'streaming'
    const last = lastAssistantMessage.value
    if (!last) return null
    if (last.stoppedByUser) return 'stopped'
    if (last.status === 'FAILED' || last.decision === 'FAILED') return 'failed'
    if (last.status === 'COMPLETE') return 'done'
    return null
  })

  const sessionHeaderStatusLabel = computed(() => {
    switch (sessionHeaderStatus.value) {
      case 'streaming':
        return t('aiChat.sessionStatusStreaming')
      case 'done':
        return t('aiChat.sessionStatusDone')
      case 'stopped':
        return t('aiChat.sessionStatusStopped')
      case 'failed':
        return t('aiChat.sessionStatusFailed')
      default:
        return ''
    }
  })

  const {
    element: chatList,
    isAtBottom,
    isAtTop,
    canScroll,
    onScroll: onChatScroll,
    follow: followChat,
    scrollToTop: scrollChatToTop,
  } = useAiAutoScroll(
    computed(() => {
      const last = messages.value.at(-1)
      return [
        messages.value.length,
        last?.content,
        last?.traceSteps?.length,
        last?.status,
        last?.sources?.length,
      ]
    }),
  )

  const conversations = ref<AiConversation[]>([])
  interface SidebarLiveSession {
    key: string
    sessionId: string
    title: string
    status: 'streaming' | 'completed' | 'failed'
    isActive: boolean
  }

  const inProgressSessions = computed<SidebarLiveSession[]>(() => {
    const items: SidebarLiveSession[] = []
    if (sending.value) {
      const activeTitle =
        activeConversationTitle.value ||
        messages.value
          .find((m) => m.role === 'user')
          ?.content?.trim()
          .slice(0, 48) ||
        t('aiChat.btnNewSession')
      items.push({
        key: sessionId.value || '__foreground__',
        sessionId: sessionId.value,
        title: activeTitle,
        status: 'streaming',
        isActive: true,
      })
    }
    for (const bg of chat.backgroundStreams.value) {
      if (bg.status === 'streaming' || bg.unread) {
        items.push({
          key: bg.key,
          sessionId: bg.sessionId,
          title: displayConversationTitle(bg.title),
          status: bg.status,
          isActive: false,
        })
      }
    }
    return items
  })

  const inProgressSessionIds = computed(
    () => new Set(inProgressSessions.value.map((item) => item.sessionId).filter(Boolean)),
  )

  const filteredConversations = computed(() => {
    const keyword = historySearch.value.trim().toLowerCase()
    const base = conversations.value.filter((item) => {
      if (inProgressSessionIds.value.has(item.id)) return false
      if (!keyword) return true
      return displayConversationTitle(item.title).toLowerCase().includes(keyword)
    })
    base.sort((a, b) => {
      const ta = Date.parse(a.updatedAt || a.createdAt || '') || 0
      const tb = Date.parse(b.updatedAt || b.createdAt || '') || 0
      return historySort.value === 'latest' ? tb - ta : ta - tb
    })
    return base
  })

  type HistoryGroupKey = 'today' | 'thisWeek' | 'thisMonth' | 'older'

  function inferPageGroupLabel(item: AiConversation): string {
    const recorded = sessionPageLabels.get(item.id)
    if (recorded) return recorded
    const text = (item.title || '').toLowerCase()
    if (/工作流|workflow|dag/.test(text)) return t('aiChat.historyPageWorkflow')
    if (/告警|alert|outbox|死信|dead|链路|trace/.test(text)) return t('aiChat.historyPageAlerts')
    if (/文件|file|模板|导入|import/.test(text)) return t('aiChat.historyPageFiles')
    if (/作业|job|分片|批次日|队列|worker|调度/.test(text)) return t('aiChat.historyPageJobs')
    if (/控制面板|日批|今日|ops/.test(text)) return t('aiChat.historyPageOps')
    return t('aiChat.historyPageGeneral')
  }

  const groupedConversations = computed(() => {
    if (historyGroupMode.value === 'page') {
      const buckets = new Map<string, AiConversation[]>()
      for (const item of filteredConversations.value) {
        const label = inferPageGroupLabel(item)
        const list = buckets.get(label) ?? []
        list.push(item)
        buckets.set(label, list)
      }
      const entries = [...buckets.entries()].map(([label, items]) => ({
        key: `page-${label}`,
        label,
        items,
      }))
      // 当前会话或上下文所属页面/项目分组始终置顶
      const activeItem = conversations.value.find((item) => item.id === sessionId.value)
      const preferredLabel = activeItem ? inferPageGroupLabel(activeItem) : ''
      if (preferredLabel) {
        const idx = entries.findIndex((entry) => entry.label === preferredLabel)
        if (idx > 0) {
          const [pinned] = entries.splice(idx, 1)
          entries.unshift(pinned)
        }
      }
      return entries
    }

    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    // 以周一为一周起点，划分为「今天 / 本周 / 本月 / 更早」
    const daysSinceMonday = (now.getDay() + 6) % 7
    const startOfWeek = startOfToday - daysSinceMonday * 86_400_000
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime()

    const buckets = new Map<HistoryGroupKey, AiConversation[]>()
    for (const item of filteredConversations.value) {
      const ts = Date.parse(item.updatedAt || item.createdAt || '') || 0
      let key: HistoryGroupKey = 'older'
      if (ts >= startOfToday) key = 'today'
      else if (ts >= startOfWeek) key = 'thisWeek'
      else if (ts >= startOfMonth) key = 'thisMonth'
      const list = buckets.get(key) ?? []
      list.push(item)
      buckets.set(key, list)
    }

    // 「今天」始终排在最前面，再依次展示本周、本月、更早
    const order: HistoryGroupKey[] = ['today', 'thisWeek', 'thisMonth', 'older']

    const labelMap: Record<HistoryGroupKey, string> = {
      today: t('aiChat.historyGroupToday'),
      thisWeek: t('aiChat.historyGroupThisWeek'),
      thisMonth: t('aiChat.historyGroupThisMonth'),
      older: t('aiChat.historyGroupOlder'),
    }

    return order
      .filter((key) => (buckets.get(key)?.length ?? 0) > 0)
      .map((key) => ({ key, label: labelMap[key], items: buckets.get(key) ?? [] }))
  })

  const visibleGroupKeys = computed(() => [
    ...(inProgressSessions.value.length ? ['__in_progress__'] : []),
    ...groupedConversations.value.map((group) => group.key),
  ])

  const anyGroupExpanded = computed(() =>
    visibleGroupKeys.value.some((key) => !isGroupCollapsed(key)),
  )

  function toggleAllGroups() {
    const nextExpanded = !anyGroupExpanded.value
    const nextOverrides = { ...groupExpandOverrides.value }
    for (const key of visibleGroupKeys.value) {
      nextOverrides[`${historyGroupMode.value}:${key}`] = nextExpanded
    }
    groupExpandOverrides.value = nextOverrides
  }

  /** 极简相对时间（刚刚 / 4m / 13h / 7d），贴合参考图右列紧凑扫读 */
  function formatRelativeAge(iso?: string | null): string {
    if (!iso) return ''
    const ts = Date.parse(iso)
    if (Number.isNaN(ts)) return ''
    const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60_000))
    if (diffMin < 1) return t('aiChat.historyTimeJustNow')
    if (diffMin < 60) return `${diffMin}m`
    const diffHour = Math.floor(diffMin / 60)
    if (diffHour < 24) return `${diffHour}h`
    const diffDay = Math.floor(diffHour / 24)
    return `${diffDay}d`
  }

  function formatConversationTime(iso?: string | null): string {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const now = new Date()
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    const pad = (n: number) => String(n).padStart(2, '0')
    if (sameDay) return `${pad(d.getHours())}:${pad(d.getMinutes())}`
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  }

  function cancelInProgressTurn(item: AiChatMessage) {
    if (sending.value) {
      chat.stop()
      return
    }
    // 针对刷新/热更新或历史加载遗留的未结束 IN_PROGRESS 消息，允许用户直接终止等待并恢复重试入口
    item.status = 'FAILED'
    item.stoppedByUser = true
    if (!item.content.trim()) {
      item.content = t('aiChat.stopped')
    }
  }

  function formatModelBadge(raw: string): string {
    const withoutProvider = raw.includes(':') ? raw.slice(raw.indexOf(':') + 1) : raw
    return withoutProvider.replace(/-\d{6,}$/, '').replace(/-economy$/i, '')
  }

  function displayConversationTitle(rawTitle?: string | null): string {
    const trimmed = rawTitle?.trim()
    if (!trimmed || trimmed === 'AI conversation') return t('aiChat.tabChat')
    return trimmed
  }

  function conversationItemTooltip(conversation: {
    title?: string | null
    updatedAt?: string | null
    createdAt?: string | null
  }): string {
    const title = displayConversationTitle(conversation.title)
    const time = formatConversationTime(conversation.updatedAt || conversation.createdAt)
    return time ? `${title} · ${time}` : title
  }

  const authStore = useAuthStore()
  const userInitial = computed(() => formatUserInitials(authStore.userInfo?.username))
  const userDisplayName = computed(() => authStore.userInfo?.username || t('aiChat.bubbleMe'))
  const userAvatarTone = computed<'admin' | 'tenant-admin' | 'auditor' | 'user'>(() => {
    const role = resolveAuthorityRole(authStore.userInfo?.permissions ?? [])
    if (role === AUTHORITY_ROLES.ADMIN) return 'admin'
    if (role === AUTHORITY_ROLES.TENANT_ADMIN) return 'tenant-admin'
    if (role === AUTHORITY_ROLES.AUDITOR) return 'auditor'
    return 'user'
  })

  const hasActiveConversation = computed(
    () => messages.value.length > 0 || Boolean(sessionId.value),
  )

  const activeConversationTitle = computed(() => {
    const firstUserMsg = messages.value.find((m) => m.role === 'user')
    const current = conversations.value.find((item) => item.id === sessionId.value)
    if (current) {
      const stored = displayConversationTitle(current.title)
      // 后端列表摘要标题在 24~48 字符处截断，顶部宽栏优先还原当前会话完整首句（由 CSS 弹性省略）
      if (firstUserMsg?.content && (stored.endsWith('...') || stored.endsWith('…'))) {
        const full = firstUserMsg.content.replace(/\s+/g, ' ').trim()
        return full.length > 72 ? `${full.slice(0, 72)}…` : full
      }
      return stored
    }
    if (firstUserMsg?.content) {
      const text = firstUserMsg.content.replace(/\s+/g, ' ').trim()
      return text.length > 72 ? `${text.slice(0, 72)}…` : text
    }
    return t('aiChat.btnNewSession')
  })

  const activeConversationModuleLabel = computed(() => {
    if (!hasActiveConversation.value) return ''
    const current = conversations.value.find((item) => item.id === sessionId.value)
    if (current) return inferPageGroupLabel(current)
    return inferPageGroupLabel({
      id: sessionId.value || 'draft',
      title: activeConversationTitle.value,
    } as AiConversation)
  })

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
  const showQuotaFooter = computed(
    () =>
      Boolean(costSummary.value) &&
      (quotaPercent.value !== null || (costSummary.value?.requestCount ?? 0) > 0),
  )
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

  onBeforeUnmount(() => {
    if (copiedTimer) clearTimeout(copiedTimer)
  })

  function resetSession(clearDrafts = false) {
    turnRequestSequence += 1
    historyTurnsLoading.value = false
    openingConversationId.value = null
    chat.reset(clearDrafts)
    aiAssistantStore.syncActiveSession('')
    clearLinkedContext()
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

  function openInProgressSession(item: SidebarLiveSession) {
    if (item.isActive) return
    if (chat.attachBackgroundStream(item.key)) {
      if (messages.value.length > 0) diagnosisCardOpen.value = false
      if (sessionId.value) aiAssistantStore.syncActiveSession(sessionId.value)
      followChat(true)
      return
    }
    if (item.sessionId) {
      void openConversation(item.sessionId)
    }
  }

  async function openConversation(id: string) {
    if (id === sessionId.value && sending.value) return
    // 若目标会话正在后台生成或刚生成完，直接无缝重新挂载而不重拉或断流
    if (chat.attachBackgroundStream(id)) {
      if (messages.value.length > 0) diagnosisCardOpen.value = false
      aiAssistantStore.syncActiveSession(id)
      followChat(true)
      return
    }
    // 当前正在生成时托管到后台继续跑完，绝不掐断旧会话流
    if (sending.value) chat.detachActiveStream()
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
      if (turns.length > 0) diagnosisCardOpen.value = false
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
      refItem?.objectType && refItem.objectId && isServerObjectContextType(refItem.objectType)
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
      if (historyAvailable.value) void loadConversations()
    }
  }

  function queueFollowUp() {
    if (historyTurnsLoading.value || writesFrozen.value || !aiAssistantStore.available) return
    if (chat.enqueuePrompt(undefined, linkedReference.value)) {
      linkedReference.value = null
    }
  }

  function applyQueuedPayload(queued: {
    text: string
    attachment?: typeof chat.attachment.value
    images?: typeof chat.images.value
    reference?: AiObjectReference | null
  }) {
    prompt.value = queued.text
    chat.attachment.value = queued.attachment ?? null
    chat.images.value = [...(queued.images ?? [])]
    if (queued.reference) {
      linkedReference.value = queued.reference
    }
  }

  function editQueuedPrompt(queuedId: string) {
    const queued = chat.takeQueuedPrompt(queuedId)
    if (!queued) return
    applyQueuedPayload(queued)
    void nextTick(() => composerRef.value?.focus())
  }

  async function steerQueuedPrompt(queuedId: string) {
    if (historyTurnsLoading.value || writesFrozen.value || !aiAssistantStore.available) return
    const queued = chat.takeQueuedPrompt(queuedId)
    if (!queued) return
    if (sending.value) {
      chat.stop()
      await nextTick()
      // 等当前 aborted 流退出 finally 释放 sending 后立即续发
      let waitTicks = 0
      while (sending.value && waitTicks < 10) {
        await new Promise((resolve) => setTimeout(resolve, 25))
        waitTicks += 1
      }
    }
    applyQueuedPayload(queued)
    await send()
  }

  async function drainQueuedPrompt() {
    if (
      sending.value ||
      historyTurnsLoading.value ||
      writesFrozen.value ||
      !aiAssistantStore.available
    ) {
      return
    }
    const nextQueued = chat.shiftQueuedPrompt()
    if (!nextQueued) return
    applyQueuedPayload(nextQueued)
    await send()
  }

  async function send() {
    if (historyTurnsLoading.value || writesFrozen.value || !aiAssistantStore.available) return
    // 开始提问后自动收起实态诊断卡到顶栏状态胶囊，让整个对话区完整展示问答流
    diagnosisCardOpen.value = false
    followChat(true)
    const refItem = linkedReference.value
    const objectContext =
      refItem?.objectType && refItem.objectId && isServerObjectContextType(refItem.objectType)
        ? { objectType: refItem.objectType, objectId: refItem.objectId }
        : undefined
    const ok = await chat.send(
      t('aiChat.emptyAnswer'),
      refItem?.pageType,
      t('aiChat.stopped'),
      objectContext,
    )
    if (ok) {
      if (historyAvailable.value) void loadConversations()
      await drainQueuedPrompt()
    }
  }

  // 兼容旧链接 `/system/ai-chat?tab=audits`：有审计权限时自动归位至审计中心 AI 审计标签
  if (route.query.tab === 'audits' && canOpenAiAudit.value) {
    void router.replace({ path: '/observability/audit', query: { tab: 'ai' } })
  }

  let lastLoadedTenantKey = ''

  useTenantReload(async () => {
    historyRequestSequence += 1
    const tenantKey = `${tenant.tenantId}#${tenant.revision}`
    const isInitialMount = !lastLoadedTenantKey
    const isTenantChanged = !isInitialMount && lastLoadedTenantKey !== tenantKey
    lastLoadedTenantKey = tenantKey
    const keepSharedLiveStream =
      !isTenantChanged &&
      Boolean(
        aiAssistantStore.pendingHandoff?.preserveLiveStream ||
        chat.sending.value ||
        (isInitialMount && chat.messages.value.length > 0),
      )

    if (!keepSharedLiveStream) {
      resetSession(true)
    }
    linkedReference.value = null
    handoffSourcePath.value = undefined
    handoffSourceLabel.value = undefined
    conversations.value = []
    historySearch.value = ''
    historyNextCursor.value = null
    historyHasMore.value = false
    historyPageError.value = false
    costSummary.value = null
    welcomeOpsSummary.value = null
    applyPendingHandoff()
    const querySessionId = typeof route.query.session === 'string' ? route.query.session.trim() : ''
    if (!keepSharedLiveStream && !sessionId.value && querySessionId) {
      void openConversation(querySessionId)
    }
    await Promise.all([loadConversations(), chat.loadImageCapabilities(), loadWelcomeOpsSummary()])
  })

  function exportAssistantMessage(item: AiChatMessage) {
    const body = messageBody(item)
    if (!body) return
    const idx = messages.value.findIndex((m) => m.id === item.id)
    const prevUser =
      idx > 0 && messages.value[idx - 1]?.role === 'user' ? messages.value[idx - 1] : null
    const md = buildAnswerMarkdown({
      question: prevUser?.content,
      answer: body,
      modelName: item.modelName,
      sources: item.sources,
    })
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
    if (downloadTextFile(`ai-answer-${stamp}.md`, md, 'text/markdown;charset=utf-8')) {
      ElMessage.success(t('aiChat.answerExported'))
    }
  }

  function exportConversationMarkdown() {
    if (!messages.value.length) return
    const md = buildConversationMarkdown({
      title: activeConversationTitle.value,
      messages: messages.value,
    })
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)
    if (downloadTextFile(`ai-chat-${stamp}.md`, md, 'text/markdown;charset=utf-8')) {
      ElMessage.success(t('aiChat.answerExported'))
    }
  }

  async function copySessionLink() {
    if (!sessionId.value || typeof window === 'undefined') return
    const url = `${window.location.origin}/system/ai-chat?session=${encodeURIComponent(sessionId.value)}`
    const ok = await copyText(url)
    if (ok) {
      ElMessage.success(t('aiChat.sessionLinkCopied'))
    } else {
      ElMessage.error(t('aiChat.sessionLinkCopyFailed'))
    }
  }

  // 同步当前会话 ID 到 URL 查询参数，支持书签收藏与刷新直达原会话
  watch(sessionId, (id) => {
    if (route.path !== '/system/ai-chat') return
    const current = typeof route.query.session === 'string' ? route.query.session : ''
    if (id && id !== current) {
      void router.replace({ path: '/system/ai-chat', query: { ...route.query, session: id } })
    } else if (!id && current) {
      const rest = { ...route.query }
      delete rest.session
      void router.replace({ path: '/system/ai-chat', query: rest })
    }
  })

  // 若从抽屉带着进行中的流式回答切到完整页，或后台托管流结束时，自动刷新历史列表
  watch([sending, () => chat.backgroundCompletedSeq.value], ([isSending], [wasSending]) => {
    if ((wasSending && !isSending) || chat.backgroundCompletedSeq.value > 0) {
      if (historyAvailable.value) void loadConversations()
    }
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
      if (tab === 'audits' && canOpenAiAudit.value) {
        void router.replace({ path: '/observability/audit', query: { tab: 'ai' } })
      }
    },
  )

  defineExpose({ removeConversation })
</script>

<style scoped src="./AiChat.css"></style>

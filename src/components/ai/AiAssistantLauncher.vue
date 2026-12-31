<template>
  <div
    v-if="visible"
    class="ai-launcher"
    :class="{ 'ai-launcher--open': open, 'ai-launcher--mobile': mobile }"
  >
    <el-tooltip
      :content="`${t('aiPanel.open')} (${aiShortcutLabel})`"
      v-bind="NO_HOVER_TOOLTIP"
      placement="bottom"
      :trigger-keys="[]"
      :disabled="Boolean(mobile)"
    >
      <button
        ref="trigger"
        type="button"
        class="ai-launcher__button"
        :class="{ 'is-open': open, 'is-busy': isAiBusy }"
        :aria-label="t('aiPanel.open')"
        :aria-expanded="open"
        @click="togglePanel"
      >
        <Sparkles :size="mobile ? 16 : 15" class="ai-launcher__icon" aria-hidden="true" />
        <span v-if="isAiBusy && !mobile" class="ai-launcher__busy-dot" aria-hidden="true" />
      </button>
    </el-tooltip>

    <!-- 移动端专属原生底部弹窗（不套用桌面 el-drawer 与桌面复合输入栏） -->
    <Teleport v-if="mobile" to="body">
      <Transition name="ai-mobile-sheet">
        <div
          v-if="open"
          class="ai-mobile-backdrop"
          role="dialog"
          aria-modal="true"
          :aria-label="t('aiPanel.title')"
          @click.self="open = false"
          @keydown.esc.stop="open = false"
        >
          <div
            class="ai-mobile-sheet"
            :class="{ 'is-fullscreen': mobileFullscreen, 'is-dragging': mobileDragOffset !== 0 }"
            :style="mobileSheetStyle"
          >
            <div
              class="ai-mobile-sheet__drag-zone"
              @touchstart.passive="onMobileSheetTouchStart"
              @touchmove="onMobileSheetTouchMove"
              @touchend="onMobileSheetTouchEnd"
              @touchcancel="onMobileSheetTouchEnd"
            >
              <button
                type="button"
                class="ai-mobile-sheet__handle-btn"
                :aria-label="
                  mobileFullscreen ? t('aiPanel.restoreDrawer') : t('aiPanel.expandDrawer')
                "
                @click="mobileFullscreen = !mobileFullscreen"
              >
                <span class="ai-mobile-sheet__handle" aria-hidden="true" />
              </button>
              <header
                class="ai-mobile-sheet__head"
                :class="{
                  'is-empty': !chat.messages.value.length,
                  'is-scrolled': chat.messages.value.length > 0 && !isAtTop,
                }"
              >
                <button
                  type="button"
                  class="ai-mobile-sheet__icon-btn is-close"
                  :aria-label="t('common.close')"
                  @click="open = false"
                >
                  <X :size="17" aria-hidden="true" />
                </button>
                <button
                  v-if="chat.messages.value.length"
                  type="button"
                  class="ai-mobile-sheet__ai-pill"
                  :aria-label="t('aiChat.scrollToTop')"
                  @click="scrollMessagesToTop(true)"
                >
                  <Sparkles :size="14" aria-hidden="true" />
                  <span>{{ t('aiPanel.title') }}</span>
                </button>
                <button
                  v-if="chat.messages.value.length"
                  type="button"
                  class="ai-mobile-sheet__icon-btn"
                  :aria-label="t('aiChat.btnNewSession')"
                  @click="resetDrawerSession"
                >
                  <Plus :size="18" aria-hidden="true" />
                </button>
                <button
                  v-else-if="canReturnPreviousMobileSession"
                  type="button"
                  class="ai-mobile-sheet__icon-btn is-return"
                  :disabled="resumingSession"
                  :aria-label="t('aiPanel.returnPreviousSession')"
                  @click="restorePreviousMobileSession"
                >
                  <History :size="16" aria-hidden="true" />
                </button>
                <span v-else class="ai-mobile-sheet__head-spacer" aria-hidden="true" />
              </header>
            </div>

            <div ref="messageList" class="ai-mobile-sheet__messages" @scroll="onMessageScroll">
              <div
                v-if="!chat.messages.value.length"
                class="ai-panel__mobile-oncall"
                :aria-label="t('aiPanel.mobileOnCallAria')"
              >
                <div class="ai-panel__mobile-oncall-head">
                  <span class="ai-panel__mobile-oncall-icon" aria-hidden="true">
                    <OtterMascot class="ai-otto-avatar" :size="null" motion="none" />
                  </span>
                  <p class="ai-panel__mobile-oncall-title">{{ t('aiPanel.title') }}</p>
                </div>

                <!-- 仿 iOS 极简三层堆叠卡片：固定 DOM 顺序 + 实时跟手景深插值 + 弹簧过渡 -->
                <div
                  class="ai-mobile-deck"
                  @touchstart.passive="onMobileDeckTouchStart"
                  @touchmove="onMobileDeckTouchMove"
                  @touchend="onMobileDeckTouchEnd"
                  @touchcancel="onMobileDeckTouchCancel"
                >
                  <button
                    v-for="(item, idx) in mobileOnCallPrompts"
                    :key="item.key"
                    type="button"
                    class="ai-mobile-deck__card"
                    :class="[
                      `is-layer-${mobileDeckLayer(idx)}`,
                      `is-tone-${item.tone}`,
                      { 'is-dragging': mobileDeckDragging },
                    ]"
                    :style="mobileDeckCardStyle(idx)"
                    :disabled="writesFrozen || !aiAssistantStore.available || chat.sending.value"
                    @click="onMobileDeckCardClick(mobileDeckLayer(idx), item.prompt)"
                  >
                    <div class="ai-mobile-deck__card-head">
                      <span
                        class="ai-mobile-deck__icon"
                        :class="`is-${item.tone}`"
                        aria-hidden="true"
                      >
                        <component :is="item.icon" :size="18" />
                      </span>
                      <span class="ai-mobile-deck__title">{{ item.label }}</span>
                      <span
                        v-if="item.badge"
                        class="ai-mobile-deck__badge"
                        :class="`is-${item.tone}`"
                      >
                        {{ item.badge }}
                      </span>
                    </div>
                    <p class="ai-mobile-deck__desc">{{ item.desc }}</p>
                  </button>
                </div>

                <div
                  v-if="mobileOnCallPrompts.length > 1"
                  class="ai-mobile-deck__dots"
                  aria-hidden="true"
                >
                  <button
                    v-for="(item, idx) in mobileOnCallPrompts"
                    :key="item.key"
                    type="button"
                    tabindex="-1"
                    class="ai-mobile-deck__dot"
                    :class="{ 'is-active': mobileDeckIndex === idx }"
                    @click="mobileDeckIndex = idx"
                  />
                </div>
              </div>

              <template v-else>
                <div
                  v-for="message in chat.messages.value"
                  :key="message.id"
                  class="ai-mobile-msg"
                  :class="message.role === 'user' ? 'ai-mobile-msg--user' : 'ai-mobile-msg--ai'"
                >
                  <template v-if="message.role === 'user'">
                    <div class="ai-mobile-msg__user-bubble">
                      <AiMessageContent
                        :content="aiMessageBody(message, t)"
                        role="user"
                        mobile
                        :show-copy-button="false"
                      />
                      <AiMessageImages :images="message.images ?? []" />
                    </div>
                    <AiUserMessageActions
                      :content="aiMessageBody(message, t)"
                      :can-recall="!writesFrozen && aiAssistantStore.available"
                      variant="mobile"
                      @recall="recallUserQuestion(message.id)"
                    />
                  </template>
                  <template v-else>
                    <AiStreamSteps
                      v-if="message.status === 'IN_PROGRESS' || message.traceSteps?.length"
                      :steps="message.traceSteps ?? []"
                      :streaming="message.status === 'IN_PROGRESS'"
                      :has-content="Boolean(message.content)"
                      :started-at="message.startedAt"
                      :failed="
                        !message.stoppedByUser &&
                        (message.status === 'FAILED' || message.decision === 'FAILED')
                      "
                      :stopped-by-user="Boolean(message.stoppedByUser)"
                    />
                    <div
                      v-if="
                        message.status !== 'IN_PROGRESS' &&
                        (message.stoppedByUser ||
                          (message.decision && message.decision !== 'APPROVED'))
                      "
                      class="ai-mobile-msg__notice"
                      :class="message.stoppedByUser ? 'is-muted' : 'is-danger'"
                      role="status"
                    >
                      <span>{{ aiMessageBody(message, t) }}</span>
                      <button
                        v-if="!chat.sending.value && !writesFrozen && aiAssistantStore.available"
                        type="button"
                        class="ai-mobile-msg__retry-pill"
                        @click="regenerateAnswer(message.id)"
                      >
                        <RefreshCw :size="12" aria-hidden="true" />
                        <span>{{ t('aiChat.regenerate') }}</span>
                      </button>
                    </div>
                    <template v-else>
                      <AiMessageContent
                        v-if="message.status !== 'IN_PROGRESS' || Boolean(message.content)"
                        :content="aiMessageBody(message, t)"
                        role="assistant"
                        mobile
                        :streaming="message.status === 'IN_PROGRESS'"
                        :has-live-steps="Boolean(message.traceSteps?.length)"
                        :show-copy-button="false"
                        @navigate="navigateFromAssistant"
                      />
                      <AiMessageEntityLinks
                        v-if="message.status !== 'IN_PROGRESS'"
                        :content="aiMessageBody(message, t)"
                        mobile
                        @navigate="navigateFromAssistant"
                      />
                      <div
                        v-if="message.status !== 'IN_PROGRESS' && aiMessageBody(message, t)"
                        class="ai-mobile-msg__actions"
                      >
                        <button
                          type="button"
                          class="ai-mobile-msg__action-btn"
                          :class="{ 'is-copied': copiedMessageId === message.id }"
                          :aria-label="t('aiChat.copyAnswer')"
                          @click="copyAnswer(message)"
                        >
                          <Check
                            v-if="copiedMessageId === message.id"
                            :size="12"
                            aria-hidden="true"
                          />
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
                          v-if="!chat.sending.value && !writesFrozen && aiAssistantStore.available"
                          type="button"
                          class="ai-mobile-msg__action-btn"
                          :aria-label="t('aiChat.regenerate')"
                          @click="regenerateAnswer(message.id)"
                        >
                          <RefreshCw :size="12" aria-hidden="true" />
                          <span>{{ t('aiChat.regenerate') }}</span>
                        </button>
                      </div>
                    </template>
                  </template>
                </div>
              </template>
            </div>

            <footer class="ai-mobile-sheet__dock">
              <div v-if="chat.sendError.value" class="ai-mobile-sheet__error" role="alert">
                {{ t(chat.sendErrorKey.value) }}
              </div>
              <div v-if="chat.images.value.length" class="ai-mobile-images">
                <div
                  v-for="img in chat.images.value"
                  :key="img.clientAttachmentId"
                  class="ai-mobile-images__thumb"
                >
                  <img :src="img.previewUrl" :alt="img.name" />
                  <button
                    type="button"
                    class="ai-mobile-images__remove"
                    :aria-label="t('aiChat.removeImage', { name: img.name })"
                    @click="chat.removeImage(img)"
                  >
                    <X :size="10" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <!-- 仿 iOS ChatGPT 自适应圆角输入栏：单行紧凑胶囊，多行自动切换为上全宽输入 + 下操作条 -->
              <div
                class="ai-mobile-composer"
                :class="{
                  'ai-mobile-composer--text-only': !chat.imageCapabilities.value?.imageInput,
                  'ai-mobile-composer--multiline': mobileComposerMultiline,
                }"
              >
                <input
                  v-if="chat.imageCapabilities.value?.imageInput"
                  ref="mobileImageInputRef"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  class="ai-mobile-composer__file"
                  @change="onMobileImageChange"
                />
                <button
                  v-if="chat.imageCapabilities.value?.imageInput"
                  type="button"
                  class="ai-mobile-composer__plus"
                  :disabled="writesFrozen || !aiAssistantStore.available"
                  :aria-label="t('aiChat.addImage')"
                  @click="onMobilePlusClick"
                >
                  <Plus :size="18" aria-hidden="true" />
                </button>
                <textarea
                  ref="mobileInputRef"
                  v-model="chat.prompt.value"
                  rows="1"
                  class="ai-mobile-composer__input"
                  :disabled="writesFrozen || !aiAssistantStore.available"
                  :aria-label="t('aiChat.promptLabel')"
                  :placeholder="
                    chat.imageCapabilities.value?.imageInput
                      ? t('aiChat.mobileInputPlaceholder')
                      : t('aiChat.mobileInputPlaceholderTextOnly')
                  "
                  @input="autoResizeMobileInput"
                />
                <button
                  v-if="chat.prompt.value && !chat.sending.value"
                  type="button"
                  class="ai-mobile-composer__clear"
                  :aria-label="t('aiChat.clearInput')"
                  @click="clearMobilePrompt"
                >
                  <X :size="14" aria-hidden="true" />
                </button>
                <span
                  v-if="chat.prompt.value.length >= 3400"
                  class="ai-mobile-composer__counter"
                  :class="chat.prompt.value.length > 4000 ? 'is-over' : 'is-warn'"
                >
                  {{ chat.prompt.value.length }}/4000
                </span>
                <button
                  v-if="chat.sending.value"
                  type="button"
                  class="ai-mobile-composer__send is-stop"
                  :aria-label="t('aiChat.btnStop')"
                  @click="chat.stop()"
                >
                  <Square :size="11" fill="currentColor" aria-hidden="true" />
                </button>
                <button
                  v-else
                  type="button"
                  class="ai-mobile-composer__send"
                  :disabled="
                    !chat.prompt.value.trim() ||
                    chat.prompt.value.length > 4000 ||
                    writesFrozen ||
                    !aiAssistantStore.available ||
                    chat.images.value.some((img) => img.status === 'uploading')
                  "
                  :aria-label="t('aiChat.btnSend')"
                  @click="send"
                >
                  <ArrowUp :size="16" aria-hidden="true" />
                </button>
              </div>
            </footer>
          </div>
        </div>
      </Transition>
    </Teleport>

    <el-drawer
      v-else
      v-model="open"
      append-to-body
      direction="rtl"
      :modal="false"
      modal-penetrable
      :lock-scroll="false"
      :close-on-click-modal="false"
      show-close
      :size="drawerSize"
      :class="['ai-assistant-drawer', { 'ai-assistant-drawer--expanded': expanded }]"
      @opened="onDrawerOpened"
      @closed="restoreLauncherFocus"
    >
      <template #header>
        <div class="ai-drawer-head-wrap" :class="{ 'ai-drawer-head-wrap--mobile': mobile }">
          <div v-if="mobile" class="ai-drawer-handle" aria-hidden="true" />
          <div class="ai-drawer-head">
            <div class="ai-drawer-head__brand">
              <span class="ai-drawer-head__icon" aria-hidden="true">
                <OtterMascot class="ai-otto-avatar" :size="null" motion="none" />
              </span>
              <span class="ai-drawer-head__title">{{ t('aiPanel.title') }}</span>
              <el-tooltip
                v-if="showQuotaWarnRing"
                :content="t('aiPanel.quotaWarnTooltip', { percent: aiAssistantStore.quotaPercent })"
                v-bind="NO_HOVER_TOOLTIP"
                placement="bottom-start"
                :trigger-keys="[]"
                :disabled="Boolean(mobile)"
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
                v-bind="NO_HOVER_TOOLTIP"
                :trigger-keys="[]"
                :disabled="Boolean(mobile)"
              >
                <el-button
                  class="ai-drawer-head__btn"
                  text
                  :size="mobile ? 'default' : 'small'"
                  :icon="Plus"
                  :aria-label="t('aiChat.btnNewSession')"
                  :disabled="!chat.messages.value.length"
                  @click="resetDrawerSession"
                />
              </el-tooltip>
              <el-tooltip
                v-if="!mobile"
                :content="expanded ? t('aiPanel.restoreDrawer') : t('aiPanel.expandDrawer')"
                v-bind="NO_HOVER_TOOLTIP"
                :trigger-keys="[]"
              >
                <el-button
                  class="ai-drawer-head__btn"
                  text
                  size="small"
                  :icon="expanded ? Minimize2 : Maximize2"
                  :aria-label="expanded ? t('aiPanel.restoreDrawer') : t('aiPanel.expandDrawer')"
                  @click="expanded = !expanded"
                />
              </el-tooltip>
              <el-tooltip
                v-if="!mobile"
                :content="t('aiPanel.fullPage')"
                v-bind="NO_HOVER_TOOLTIP"
                placement="bottom-end"
                :trigger-keys="[]"
              >
                <el-button
                  class="ai-drawer-head__btn"
                  text
                  size="small"
                  :icon="ExternalLink"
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
        <!-- 自动绑定当前页面上下文，不区分「系统/页面」双模式；移动端隐式携带不占屏 -->
        <div
          v-if="
            !mobile && mode === 'page' && capturedPageType && !referencedObject && !contextStale
          "
          class="ai-panel__mode-row"
        >
          <span
            class="ai-panel__page-pill"
            :title="t('aiPanel.pageContext', { page: capturedContextSummary })"
          >
            <Compass :size="12" class="ai-panel__page-pill-icon" aria-hidden="true" />
            <span class="ai-panel__page-pill-text">{{ capturedContextSummary }}</span>
            <button
              type="button"
              class="ai-panel__page-pill-clear"
              :aria-label="t('common.close')"
              :disabled="chat.sending.value"
              @click="mode = 'system'"
            >
              <X :size="11" aria-hidden="true" />
            </button>
          </span>
        </div>

        <div
          v-if="!mobile && mode === 'page' && !referencedObject && contextStale"
          class="ai-panel__context is-stale"
        >
          <Compass :size="14" class="ai-panel__context-icon" aria-hidden="true" />
          <span class="ai-panel__context-text">
            {{ t('aiPanel.pageContextStale', { page: capturedContextSummary }) }}
          </span>
          <el-button size="small" text type="primary" @click="capturePage">
            {{ t('aiPanel.updateContext') }}
          </el-button>
        </div>

        <div
          v-if="!mobile && canResumeRecentSession"
          class="ai-panel__context ai-panel__resume-bar"
        >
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
          <div
            v-if="!mobile && pickedRunId && mode === 'page' && !referencedObject"
            class="ai-panel__picked-bar"
          >
            <span>{{ t('aiDiag.pickedRunBanner', { id: pickedRunId }) }}</span>
            <button type="button" class="ai-panel__picked-back" @click="pickedRunId = undefined">
              {{ t('aiDiag.backToOverview') }}
            </button>
          </div>

          <!-- 第一期闭环：工作流运行详情（或总览页手动选定实例）实态诊断卡（桌面端专属） -->
          <AiWorkflowDiagnosisCard
            v-if="!mobile && mode === 'page' && activeDiagnosis"
            :diagnosis="activeDiagnosis"
            :loading="diagnosisLoading"
            :mobile="mobile"
            @navigate="navigateFromAssistant"
            @prompt="applyStarter"
            @refresh="refreshDiagnosis"
          />

          <!-- 第二期闭环：作业实例详情实态诊断卡与预计/实际耗时、重试对比表（桌面端专属） -->
          <AiJobDiagnosisCard
            v-else-if="!mobile && mode === 'page' && activeJobDiagnosis"
            :diagnosis="activeJobDiagnosis"
            :loading="jobDiagnosisLoading"
            :mobile="mobile"
            @navigate="navigateFromAssistant"
            @prompt="applyStarter"
            @refresh="refreshJobDiagnosis"
          />

          <!-- 第三期闭环：今日运行与列表页的趋势容量诊断卡 + 按需选实例（桌面端专属） -->
          <AiOpsCapacityCard
            v-else-if="!mobile && mode === 'page' && activeOpsDiagnosis"
            :diagnosis="activeOpsDiagnosis"
            :loading="opsDiagnosisLoading"
            :mobile="mobile"
            @navigate="navigateFromAssistant"
            @prompt="applyStarter"
            @select-run="selectRunFromOverview"
            @refresh="refreshOpsDiagnosis"
          />

          <!-- 移动端极简空态：3 个值班一键速问按钮，点击直发 -->
          <div
            v-if="mobile && !chat.messages.value.length"
            class="ai-panel__mobile-oncall"
            :aria-label="t('aiPanel.mobileOnCallAria')"
          >
            <div class="ai-panel__mobile-oncall-head">
              <span class="ai-panel__blank-icon" aria-hidden="true">
                <Sparkles :size="18" />
              </span>
              <p class="ai-panel__mobile-oncall-title">{{ t('aiPanel.title') }}</p>
            </div>
            <div class="ai-panel__mobile-oncall-list">
              <button
                v-for="item in mobileOnCallPrompts"
                :key="item.key"
                type="button"
                class="ai-panel__mobile-oncall-btn"
                :disabled="writesFrozen || !aiAssistantStore.available || chat.sending.value"
                @click="sendQuickOnCall(item.prompt)"
              >
                <span>{{ item.label }}</span>
                <ArrowUp :size="14" class="ai-panel__mobile-oncall-arrow" aria-hidden="true" />
              </button>
            </div>
          </div>

          <AiWelcomeStarters
            v-else-if="
              !mobile &&
              !chat.messages.value.length &&
              !hasActiveDiagnosisCard &&
              (drawerPageScene || (mode === 'page' && capturedPageType))
            "
            compact
            page-only
            :scene="drawerPageScene"
            :run-id="mode === 'page' ? effectiveRunId : undefined"
            :page-label="mode === 'page' && capturedPageType ? capturedPageLabel : ''"
            @select="applyStarter"
          />

          <div
            v-else-if="!mobile && !chat.messages.value.length && !hasActiveDiagnosisCard"
            class="ai-panel__blank-empty"
          >
            <span class="ai-panel__blank-icon" aria-hidden="true">
              <Sparkles :size="18" />
            </span>
            <p class="ai-panel__blank-hint">{{ t('aiPanel.systemEmptyHint') }}</p>
            <div class="ai-panel__system-chips">
              <button
                type="button"
                class="ai-panel__page-guide-chip"
                @click="applyStarter(t('aiPanel.systemUsageStarterPrompt'))"
              >
                <span>{{ t('aiPanel.systemUsageStarterTitle') }}</span>
              </button>
              <button
                type="button"
                class="ai-panel__page-guide-chip"
                @click="applyStarter(t('aiChat.starterTodayPrompt'))"
              >
                <span>{{ t('aiChat.starterTodayTitle') }}</span>
              </button>
            </div>
          </div>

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

          <template v-if="chat.messages.value.length">
            <div
              v-for="message in chat.messages.value"
              :key="message.id"
              class="ai-panel__message"
              :class="`ai-panel__message--${message.role}`"
            >
              <template v-if="message.role === 'user'">
                <div class="ai-panel__user-col">
                  <div class="ai-panel__user-pill">
                    <span class="ai-panel__sr">{{ t('aiChat.bubbleMe') }}</span>
                    <AiMessageContent
                      :content="aiMessageBody(message, t)"
                      role="user"
                      :mobile="mobile"
                      :show-copy-button="false"
                    />
                    <AiMessageImages :images="message.images ?? []" />
                  </div>
                  <AiUserMessageActions
                    :content="aiMessageBody(message, t)"
                    :can-recall="!writesFrozen && aiAssistantStore.available"
                    variant="panel"
                    @recall="recallUserQuestion(message.id)"
                  />
                </div>
                <span
                  v-if="!mobile"
                  class="ai-panel__avatar ai-panel__avatar--user"
                  :class="`is-${userAvatarTone}`"
                  :title="userDisplayName"
                  aria-hidden="true"
                >
                  {{ userInitial }}
                </span>
              </template>

              <template v-else>
                <div
                  v-if="!mobile"
                  class="ai-panel__avatar"
                  :class="{ 'is-streaming': message.status === 'IN_PROGRESS' }"
                  aria-hidden="true"
                >
                  <OtterMascot class="ai-otto-avatar" :size="null" motion="none" />
                </div>
                <div class="ai-panel__content-col">
                  <div v-if="mobile" class="ai-panel__mobile-ai-eyebrow">
                    <span class="ai-panel__avatar ai-panel__avatar--sm" aria-hidden="true">
                      <OtterMascot class="ai-otto-avatar" :size="null" motion="none" />
                    </span>
                    <span>{{ t('aiChat.bubbleAi') }}</span>
                  </div>
                  <span v-else class="ai-panel__sr">{{ t('aiChat.bubbleAi') }}</span>
                  <AiStreamSteps
                    v-if="message.status === 'IN_PROGRESS' || message.traceSteps?.length"
                    :steps="message.traceSteps ?? []"
                    :streaming="message.status === 'IN_PROGRESS'"
                    :has-content="Boolean(message.content)"
                    :started-at="message.startedAt"
                    :failed="
                      !message.stoppedByUser &&
                      (message.status === 'FAILED' || message.decision === 'FAILED')
                    "
                    :stopped-by-user="Boolean(message.stoppedByUser)"
                  />
                  <AiServerDiagnosisCard
                    v-if="!mobile && message.diagnosis && message.status !== 'IN_PROGRESS'"
                    :diagnosis="message.diagnosis"
                    :mobile="mobile"
                    @navigate="navigateFromAssistant"
                    @prompt="applyStarter"
                  />
                  <AiMessageContent
                    v-if="message.status !== 'IN_PROGRESS' || Boolean(message.content)"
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
                  <AiSourceReferences v-if="!mobile" :sources="message.sources ?? []" />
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
                      v-if="!chat.sending.value && !writesFrozen && aiAssistantStore.available"
                      type="button"
                      class="ai-panel__copy-btn"
                      :aria-label="t('aiChat.regenerate')"
                      @click="regenerateAnswer(message.id)"
                    >
                      <RefreshCw :size="12" aria-hidden="true" />
                      <span>{{ t('aiChat.regenerate') }}</span>
                    </button>
                    <span v-if="message.stoppedByUser" class="ai-panel__stopped-badge">
                      {{ t('aiChat.stoppedBadge') }}
                    </span>
                  </div>
                </div>
              </template>
            </div>
          </template>
        </div>

        <div
          v-if="canScroll && chat.messages.value.length && (!isAtTop || !isAtBottom)"
          class="ai-panel__jump-wrap"
        >
          <div class="ai-panel__jump-stack">
            <el-tooltip
              v-if="!isAtTop"
              :content="t('aiChat.scrollToTop')"
              :trigger-keys="[]"
              :disabled="mobile"
              :hide-after="0"
              placement="left"
            >
              <button
                type="button"
                class="ai-panel__jump-btn"
                :aria-label="t('aiChat.scrollToTop')"
                @click="scrollMessagesToTop(true)"
              >
                <ArrowUp :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
            <el-tooltip
              v-if="!isAtBottom"
              :content="t('aiChat.scrollToBottom')"
              :trigger-keys="[]"
              :disabled="mobile"
              :hide-after="0"
              placement="left"
            >
              <button
                type="button"
                class="ai-panel__jump-btn"
                :aria-label="t('aiChat.scrollToBottom')"
                @click="followMessages(true)"
              >
                <ArrowDown :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
          </div>
        </div>

        <div class="ai-panel__dock">
          <AiFollowUpSuggestions
            v-if="!mobile"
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
            :can-mention="!mobile && canMentionCurrentPage"
            :allow-attachment="true"
            :reference="mobile ? null : referencedObject"
            :reference-route="mobile ? '' : referencedObjectRoute"
            @send="send"
            @queue="queueFollowUp"
            @steer-queued="steerQueuedPrompt"
            @edit-queued="editQueuedPrompt"
            @mention-trigger="openObjectPicker"
            @clear-reference="clearReferencedObject"
            @open-reference="openReferencedObject"
          >
            <template #tools-extra>
              <AiObjectReferencePicker
                v-if="!mobile && canMentionCurrentPage"
                ref="objectPickerRef"
                :disabled="writesFrozen || !aiAssistantStore.available"
                :mobile="mobile"
                :has-reference="Boolean(referencedObject)"
                :scene="currentScene"
                :route-name="typeof route.name === 'string' ? route.name : ''"
                :route-path="route.path"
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
  import { ROUTE_PATHS } from '@/constants/routes'
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import {
    TriangleAlert,
    ArrowDown,
    ArrowUp,
    Check,
    Clock,
    Compass,
    Copy,
    ExternalLink,
    History,
    Inbox,
    Maximize2,
    Minimize2,
    Plus,
    RefreshCw,
    Sparkles,
    Square,
    X,
  } from '@lucide/vue'
  import { listAiTurns } from '@/api/ai'
  import { getOpsSummary } from '@/api/ops'
  import OtterMascot from '@/components/common/OtterMascot.vue'
  import { buildLiveStarterStrategy, type StarterIconKind } from '@/utils/aiStarterStrategy'
  import { useAppStore } from '@/stores/app'
  import type { ConsoleOpsSummaryResponse } from '@/types/console-api'
  import AiComposer from '@/components/ai/AiComposer.vue'
  import { useAiMobileComposerResize } from '@/components/ai/useAiMobileComposerResize'
  import AiObjectReferencePicker from '@/components/ai/AiObjectReferencePicker.vue'
  import AiServerDiagnosisCard from '@/components/ai/AiServerDiagnosisCard.vue'
  import AiStreamSteps from '@/components/ai/AiStreamSteps.vue'
  import AiWelcomeStarters from '@/components/ai/AiWelcomeStarters.vue'
  import AiMessageContent from '@/components/ai/AiMessageContent.vue'
  import AiUserMessageActions from '@/components/ai/AiUserMessageActions.vue'
  import AiMessageEntityLinks from '@/components/ai/AiMessageEntityLinks.vue'
  import AiMessageImages from '@/components/ai/AiMessageImages.vue'
  import AiFollowUpSuggestions from '@/components/ai/AiFollowUpSuggestions.vue'
  import AiSourceReferences from '@/components/ai/AiSourceReferences.vue'
  import AiWorkflowDiagnosisCard from '@/components/ai/AiWorkflowDiagnosisCard.vue'
  import AiJobDiagnosisCard from '@/components/ai/AiJobDiagnosisCard.vue'
  import AiOpsCapacityCard from '@/components/ai/AiOpsCapacityCard.vue'
  import { useSharedAiChatSession } from '@/composables/useAiChatSession'
  import { useAiChatInteractions, useAiUserAvatar } from '@/composables/useAiChatInteractions'
  import {
    useAiPageSessionBridge,
    type AiPageSessionSnapshot,
  } from '@/composables/useAiSessionHandoff'
  import { useAiWorkflowDiagnosis } from '@/composables/useAiWorkflowDiagnosis'
  import { useAiJobDiagnosis } from '@/composables/useAiJobDiagnosis'
  import { useAiOpsCapacityDiagnosis } from '@/composables/useAiOpsCapacityDiagnosis'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useAiAutoScroll } from '@/composables/useAiAutoScroll'
  import { resolveMobileDeckIcon, useAiMobileDeck } from '@/composables/useAiMobileDeck'
  import { useMobileSheetGesture } from '@/composables/useMobileSheetGesture'
  import { isAiMentionableRoute, useMobileSheetViewport } from './useMobileSheetViewport'
  import { aiMessageBody, resolveAiLauncherHandoffReference } from '@/utils/aiMessagePresentation'
  import { useTenantReload } from '@/composables/useTenantReload'
  import {
    aiLauncherToggleSeq,
    formatShortcutLabel,
    useKeyboardShortcuts,
  } from '@/composables/useKeyboardShortcuts'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { consumeReferenceQuote } from '@/composables/useSmartContextMenu'
  import {
    isServerObjectContextType,
    resolveAiReferenceRoute,
    useAiAssistantStore,
    type AiObjectReference,
  } from '@/stores/aiAssistant'
  import {
    aiEffectivePageType,
    aiGuideScene,
    aiJobInstanceIdFromRoute,
    aiPageLabelKey,
    aiWorkflowRunIdFromRoute,
    resolveAiRoutePageLabel,
    type AiGuideScene,
  } from '@/utils/aiPageContext'

  const props = defineProps<{ mobile?: boolean }>()
  const { t, te } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const { userInitial, userDisplayName, userAvatarTone } = useAiUserAvatar(t)
  const tenant = useTenantStore()
  const aiAssistantStore = useAiAssistantStore()
  const route = useRoute()
  const router = useRouter()
  const chat = useSharedAiChatSession()
  const pageSessionBridge = useAiPageSessionBridge({ chat, route, router })
  const { writesFrozen } = useWriteAvailability()
  useTenantChangeGuard(chat.hasUnsavedDraft, chat.tenantGuardState)

  const {
    element: messageList,
    isAtBottom,
    isAtTop,
    canScroll,
    onScroll: onMessageScroll,
    follow: followMessages,
    scrollToTop: scrollMessagesToTop,
  } = useAiAutoScroll(
    computed(() => {
      const last = chat.messages.value.at(-1)
      return [
        chat.messages.value.length,
        last?.content,
        last?.traceSteps?.length,
        last?.status,
        last?.sources?.length,
      ]
    }),
  )

  const trigger = ref<HTMLElement | null>(null)
  const composerRef = ref<InstanceType<typeof AiComposer> | null>(null)
  const objectPickerRef = ref<InstanceType<typeof AiObjectReferencePicker> | null>(null)
  const open = ref(false)
  const expanded = ref(false)
  const mode = ref<'system' | 'page'>('system')
  const drawerSize = computed(() => {
    if (props.mobile) return mobileSheetSize.value
    return expanded.value ? 'min(960px, 84vw)' : 'min(520px, 92vw)'
  })
  const capturedPageType = ref<string | undefined>()
  const capturedPageTitle = ref<string>('')
  const capturedScene = ref<AiGuideScene | undefined>()
  const capturedRunId = ref<number | undefined>()
  const capturedJobId = ref<number | undefined>()
  const pickedRunId = ref<number | undefined>()
  const pickedJobId = ref<number | undefined>()
  const referencedObject = computed(() => aiAssistantStore.activeReference)
  const referencedObjectRoute = computed(() =>
    resolveAiReferenceRoute(referencedObject.value, Boolean(props.mobile)),
  )
  const { visualViewportHeight, mobileSheetSize } = useMobileSheetViewport(
    () => Boolean(props.mobile) && open.value,
  )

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

  function onDrawerOpened() {
    // 移动端不自动拉起软键盘，先让用户看到完整欢迎语、诊断卡与快捷提问胶囊；桌面端自动聚焦输入
    if (!props.mobile) composerRef.value?.focus()
  }

  const capturedPageLabel = computed(() => {
    const key = aiPageLabelKey(capturedPageType.value)
    if (key) return t(key)
    return capturedPageTitle.value || t('aiPanel.noPageContext')
  })

  const capturedContextSummary = computed(() => {
    if (effectiveRunId.value) return `${capturedPageLabel.value} #${effectiveRunId.value}`
    if (effectiveJobId.value) return `${capturedPageLabel.value} #${effectiveJobId.value}`
    return capturedPageLabel.value
  })

  const isFullAiChatPage = computed(
    () => route.name === 'ai-chat' || route.path === '/system/ai-chat',
  )
  const hasAiAccess = computed(
    () => auth.isLoggedIn && auth.hasCapability('AI_ASSISTANT_USE') && Boolean(tenant.tenantId),
  )
  const currentPageType = computed(() => aiEffectivePageType(route.name))
  const currentScene = computed(() => aiGuideScene(route.name))
  const canMentionCurrentPage = computed(() =>
    isAiMentionableRoute(route.name, route.path, Boolean(currentScene.value)),
  )
  const currentPageTitle = computed(() =>
    resolveAiRoutePageLabel(route, {
      exists: (key: string) => te(key),
      translate: (key: string) => t(key),
    }),
  )
  // 除完整 AI 助手页外，所有受认证业务界面均提供悬浮入口，支持随时了解当前页面功能或排查故障
  const visible = computed(
    () =>
      hasAiAccess.value &&
      !isFullAiChatPage.value &&
      (open.value || Boolean(referencedObject.value) || aiAssistantStore.available),
  )
  const currentRunId = computed(() =>
    aiWorkflowRunIdFromRoute(route.name, route.params as Record<string, unknown> | undefined),
  )
  const currentJobId = computed(() =>
    aiJobInstanceIdFromRoute(route.name, route.params as Record<string, unknown> | undefined),
  )
  const contextStale = computed(
    () =>
      !referencedObject.value &&
      mode.value === 'page' &&
      (currentPageType.value !== capturedPageType.value ||
        currentRunId.value !== capturedRunId.value ||
        currentJobId.value !== capturedJobId.value),
  )
  const hasActiveDiagnosisCard = computed(
    () =>
      mode.value === 'page' &&
      Boolean(
        activeDiagnosis.value ||
        activeJobDiagnosis.value ||
        activeOpsDiagnosis.value ||
        diagnosisLoading.value ||
        jobDiagnosisLoading.value ||
        opsDiagnosisLoading.value,
      ),
  )
  const activeGuideScene = computed<AiGuideScene | undefined>(() => {
    if (mode.value === 'page' && pickedRunId.value) return 'workflow-run'
    return mode.value === 'page' ? capturedScene.value : currentScene.value
  })
  const drawerPageScene = computed<AiGuideScene | undefined>(() => {
    if (mode.value === 'page') {
      return pickedRunId.value ? 'workflow-run' : capturedScene.value
    }
    return undefined
  })

  function capturePage() {
    capturedPageType.value = currentPageType.value
    capturedPageTitle.value = currentPageTitle.value
    capturedScene.value = currentScene.value
    capturedRunId.value = currentRunId.value
    capturedJobId.value = currentJobId.value
    pickedRunId.value = undefined
    pickedJobId.value = undefined
    mode.value = capturedPageType.value ? 'page' : 'system'
  }
  function clearReferencedObject() {
    aiAssistantStore.clearReference()
    capturePage()
  }
  function openReferencedObject() {
    if (referencedObjectRoute.value) {
      navigateFromAssistant(referencedObjectRoute.value)
    }
  }
  // 顶栏 AI 入口忙态标识：当前会话或后台挂起流式任务进行中时展示柔和呼吸提示
  const isAiBusy = computed(() => chat.sending.value || chat.backgroundStreams.value.length > 0)
  const aiShortcutLabel = formatShortcutLabel('mod+i')
  watch(aiLauncherToggleSeq, () => {
    if (props.mobile || !visible.value) return
    togglePanel()
  })
  useKeyboardShortcuts([
    {
      combo: 'escape',
      priority: 20,
      allowInInput: true,
      when: () => !props.mobile && open.value && chat.sending.value,
      handler: () => {
        chat.stop()
      },
    },
    {
      combo: 'mod+shift+o',
      priority: 10,
      allowInInput: true,
      when: () => !props.mobile && open.value,
      handler: () => {
        resetDrawerSession()
      },
    },
  ])
  function togglePanel() {
    if (!props.mobile && open.value) {
      open.value = false
      return
    }
    openPanel()
  }

  function openPanel() {
    capturePage()
    // 支持页面上下文的路由默认进入「当前页面」模式，聚焦当前页面使用与排错
    if (capturedPageType.value) {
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
      void nextTick(() => focusActiveComposer())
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
    const handoffReference = resolveAiLauncherHandoffReference({
      referencedObject: referencedObject.value,
      mode: mode.value,
      effectiveRunId: effectiveRunId.value,
      effectiveJobId: effectiveJobId.value,
      capturedPageType: capturedPageType.value,
      capturedPageLabel: capturedPageLabel.value,
      translate: t,
    })
    open.value = false
    pageSessionBridge.handoffToFullPage({
      reference: handoffReference,
      sourcePath: route.fullPath,
      sourceLabel: capturedContextSummary.value,
    })
  }

  async function navigateFromAssistant(to: string) {
    await closeAndPopForNavigation()
    void router.push(to)
  }

  function resetDrawerSession() {
    if (props.mobile && chat.messages.value.length > 0) {
      previousMobileSession.value = pageSessionBridge.captureSessionSnapshot()
    }
    pageSessionBridge.clearCurrentPageSession()
    chat.reset()
    clearReferencedObject()
    // 移动端新建会话后展示欢迎屏与底部快捷提问胶囊，不自动拉起软键盘遮挡首屏
    if (!props.mobile) void nextTick(() => composerRef.value?.focus())
  }

  const mobileInputRef = ref<HTMLTextAreaElement | null>(null)
  const mobileImageInputRef = ref<HTMLInputElement | null>(null)
  const {
    mobileFullscreen,
    mobileDragOffset,
    mobileSheetStyle,
    onMobileSheetTouchStart,
    onMobileSheetTouchMove,
    onMobileSheetTouchEnd,
    closeAndPopForNavigation,
    closeOnRouteSwitch,
    cleanupMobileSheetHistory,
  } = useMobileSheetGesture({
    mobile: () => Boolean(props.mobile),
    open,
    visualViewportHeight,
  })

  function onMobilePlusClick() {
    if (!chat.imageCapabilities.value?.imageInput) {
      ElMessage.info(t('aiChat.imageNotSupported'))
      return
    }
    mobileImageInputRef.value?.click()
  }

  function onMobileImageChange(event: Event) {
    const input = event.target as HTMLInputElement | null
    const files = input?.files ? Array.from(input.files) : []
    if (files.length) void chat.addImages(files)
    if (input) input.value = ''
  }

  const appStore = useAppStore()
  const mobileOpsSummary = ref<ConsoleOpsSummaryResponse | null>(null)
  let mobileOpsSeq = 0

  async function loadMobileOpsSummary() {
    if (!props.mobile) return
    const tenantId = tenant.tenantId
    const revision = tenant.revision
    if (!tenantId) {
      mobileOpsSummary.value = null
      return
    }
    const seq = ++mobileOpsSeq
    const resp = await getOpsSummary(tenantId, true).catch(() => null)
    if (seq === mobileOpsSeq && tenant.tenantId === tenantId && tenant.revision === revision) {
      mobileOpsSummary.value = resp
    }
  }

  const mobileOnCallPrompts = computed(() => {
    const strategy = buildLiveStarterStrategy({
      tenantId: tenant.tenantId,
      opsSummary: mobileOpsSummary.value,
      systemComponents: appStore.systemStatus.components,
      degradedSources: appStore.activeDegradationSources,
      maintenanceActive: appStore.maintenance.active,
    })
    return strategy.deck.slice(0, 3).map((item) => ({
      key: item.key,
      label: t(item.titleKey, item.titleParams ?? {}),
      desc: t(item.descKey, item.descParams ?? {}),
      prompt: t(item.promptKey, item.promptParams ?? {}),
      badge: item.badgeKey ? t(item.badgeKey, item.badgeParams ?? {}) : '',
      tone: item.severity,
      icon: resolveMobileDeckIcon(item.icon),
    }))
  })

  const mobileDeck = useAiMobileDeck({
    count: () => mobileOnCallPrompts.value.length,
    onActivate: (prompt) => void sendQuickOnCall(prompt),
  })
  const {
    index: mobileDeckIndex,
    dragging: mobileDeckDragging,
    dragOffset: mobileDeckDragOffset,
    layer: mobileDeckLayer,
    cardStyle: mobileDeckCardStyle,
    onTouchStart: onMobileDeckTouchStart,
    onTouchMove: onMobileDeckTouchMove,
    onTouchEnd: onMobileDeckTouchEnd,
    onTouchCancel: onMobileDeckTouchCancel,
    onCardClick: onMobileDeckCardClick,
  } = mobileDeck

  const {
    multiline: mobileComposerMultiline,
    autoResize: autoResizeMobileInput,
    clearPrompt: clearMobilePrompt,
  } = useAiMobileComposerResize(mobileInputRef, chat.prompt)

  watch(
    () => [chat.prompt.value, open.value] as const,
    ([, isOpen], [, prevOpen]) => {
      if (props.mobile && isOpen) {
        void nextTick(autoResizeMobileInput)
        if (!prevOpen) {
          mobileDeckIndex.value = 0
          void loadMobileOpsSummary()
        }
      }
    },
  )

  async function sendQuickOnCall(promptText: string) {
    if (writesFrozen.value || !aiAssistantStore.available || chat.sending.value) return
    chat.prompt.value = promptText
    await send()
  }

  function restoreLauncherFocus() {
    // Element Plus 在离场过渡后才关闭焦点陷阱；延迟到后续绘制再恢复焦点，避免陷阱拆除时将焦点抢回。
    requestAnimationFrame(() => {
      requestAnimationFrame(() => trigger.value?.focus({ preventScroll: true }))
    })
  }

  function focusActiveComposer() {
    if (props.mobile) {
      autoResizeMobileInput()
      const el = mobileInputRef.value
      if (el) {
        el.focus()
        const end = el.value.length
        el.setSelectionRange?.(end, end)
      }
      return
    }
    composerRef.value?.focus()
  }

  const {
    copiedMessageId,
    copyAnswer,
    applyStarter,
    recallUserMessage: recallUserQuestion,
    queueFollowUp,
    editQueuedPrompt,
    steerQueuedPrompt,
    drainQueuedPrompt,
  } = useAiChatInteractions({
    chat,
    t,
    canSubmit: () => !writesFrozen.value && aiAssistantStore.available,
    getReference: () => referencedObject.value,
    onReferenceQueued: () => aiAssistantStore.clearReference(),
    onApplyReference: (reference) => aiAssistantStore.openWithReference(reference),
    focusComposer: focusActiveComposer,
    onSend: send,
  })

  function resolveActiveObjectContext(): { objectType: string; objectId: string } | undefined {
    const refObj = referencedObject.value
    if (refObj?.objectType && refObj.objectId && isServerObjectContextType(refObj.objectType)) {
      return { objectType: refObj.objectType, objectId: refObj.objectId }
    }
    if (mode.value !== 'page') return undefined
    if (effectiveRunId.value)
      return { objectType: 'WORKFLOW_RUN', objectId: String(effectiveRunId.value) }
    if (effectiveJobId.value)
      return { objectType: 'JOB_INSTANCE', objectId: String(effectiveJobId.value) }
    return undefined
  }

  async function regenerateAnswer(messageId: string) {
    if (writesFrozen.value || !aiAssistantStore.available) return
    followMessages()
    await chat.regenerate(
      messageId,
      t('aiChat.emptyAnswer'),
      mode.value === 'page' ? capturedPageType.value : undefined,
      t('aiChat.stopped'),
      resolveActiveObjectContext(),
    )
  }

  async function send() {
    if (writesFrozen.value || !aiAssistantStore.available) return
    consumeReferenceQuote(chat.prompt, aiAssistantStore, (p) =>
      t('contextMenu.askOttoWithSnippet', p),
    )
    previousMobileSession.value = null
    followMessages(true)
    const ok = await chat.send(
      t('aiChat.emptyAnswer'),
      mode.value === 'page' ? capturedPageType.value : undefined,
      t('aiChat.stopped'),
      resolveActiveObjectContext(),
    )
    if (ok) await drainQueuedPrompt()
  }

  onBeforeUnmount(() => cleanupMobileSheetHistory())

  const previousMobileSession = ref<AiPageSessionSnapshot | null>(null)
  const canReturnPreviousMobileSession = computed(
    () =>
      Boolean(props.mobile) &&
      !chat.messages.value.length &&
      (Boolean(previousMobileSession.value?.messages.length) || canResumeRecentSession.value),
  )

  async function restorePreviousMobileSession() {
    const saved = previousMobileSession.value
    if (saved) {
      previousMobileSession.value = null
      const reattachTarget = saved.streamKey || saved.sessionId
      if (reattachTarget && chat.attachBackgroundStream(reattachTarget)) {
        if (saved.prompt) chat.prompt.value = saved.prompt
        followMessages(true)
        return
      }
      chat.reset(false)
      chat.sessionId.value = saved.sessionId
      chat.messages.value = [...saved.messages]
      chat.prompt.value = saved.prompt
      followMessages(true)
      return
    }
    if (canResumeRecentSession.value) {
      await resumeRecentSession()
    }
  }

  watch(
    () => [route.path, route.name] as const,
    ([path]) => {
      pageSessionBridge.handleRouteChange(path, {
        onEnterFullPage: () => {
          open.value = false
        },
        onBeforePageSwitch: () => closeOnRouteSwitch(),
        shouldKeepOpenDesktopStream: () => !props.mobile && open.value && chat.sending.value,
        onPageSwitched: () => {
          previousMobileSession.value = null
          clearReferencedObject()
          capturePage()
        },
        onIdleSamePage: () => {
          // 尚未发出消息时，左侧切换页面自动跟随更新上下文与当前页推荐卡片，无需手动点「更新页面」
          if (open.value && !chat.messages.value.length && !referencedObject.value) capturePage()
        },
      })
    },
  )

  const NO_HOVER_TOOLTIP = {
    enterable: false,
    popperStyle: 'pointer-events: none',
    placement: 'bottom' as const,
  }

  useTenantReload(() => {
    pageSessionBridge.resetAllPageSessions(route.path)
    previousMobileSession.value = null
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

<style src="./AiAssistantLauncher.global.css"></style>

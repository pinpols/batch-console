<template>
  <el-container
    class="layout-root"
    :class="{ 'is-focus': app.focusMode, 'is-standalone-status': isStandaloneOfflineStatus }"
  >
    <LayoutSidebar v-if="!isStandaloneOfflineStatus" />

    <el-container class="layout-shell">
      <template v-if="!isStandaloneOfflineStatus">
        <MaintenanceBanner />
        <DegradationBanner />
        <TenantSwitchRecoveryBanner />
        <NoTenantBanner />
        <PasswordNoticeBanner />
        <LayoutHeader @open-palette="paletteOpen = true" />
      </template>

      <el-main class="layout-main">
        <!-- 外层 surface 固定不缩放；内层 body 为实际纵向滚动层（整页不滚）。 -->
        <div class="layout-main__surface layout-panel">
          <FocusExitPill
            :visible="
              app.focusMode && !isStandaloneOfflineStatus && route.name !== 'workflow-designer'
            "
            @exit="app.setFocusMode(false)"
          />
          <el-scrollbar
            ref="mainBodyRef"
            class="layout-main__body app-overlay-scrollbar app-overlay-scrollbar--y-only"
            wrap-class="layout-main__body-wrap"
            view-class="layout-main__body-view"
          >
            <div class="layout-main__content">
              <RouterView v-slot="{ Component, route: r }">
                <ErrorBoundary :route-key="r.fullPath">
                  <Transition name="page-fade" mode="out-in">
                    <!-- 设计器与实时健康页离页时必须销毁，避免残留画布锁或离线轮询节点。 -->
                    <KeepAlive
                      :max="20"
                      :exclude="[
                        'WorkflowDesigner',
                        'JobInstanceDetail',
                        'JobDefinitionDetail',
                        'WorkflowRunDetail',
                        'WorkflowMermaidViewer',
                        'PartitionView',
                        'SystemStatusPage',
                      ]"
                    >
                      <component :is="Component" :key="resolveRouteComponentKey(r)" />
                    </KeepAlive>
                  </Transition>
                </ErrorBoundary>
              </RouterView>
            </div>
          </el-scrollbar>
        </div>
      </el-main>
    </el-container>

    <CommandPalette
      v-if="!isStandaloneOfflineStatus"
      v-model="paletteOpen"
      :groups="visibleGroups"
      :recent-tabs="tabsStore.recentHistory"
    />
    <EasterEggModal v-if="!isStandaloneOfflineStatus" />
    <KeyboardShortcutsModal v-if="!isStandaloneOfflineStatus" v-model="shortcutModalOpen" />
    <ShortcutPeekOverlay v-if="!isStandaloneOfflineStatus" />
    <ReleaseNotesDrawer v-if="!isStandaloneOfflineStatus" />
    <GlobalContextMenu
      v-if="!isStandaloneOfflineStatus"
      :command-palette-shortcut="commandPaletteShortcutLabel"
      @open-palette="paletteOpen = true"
    />
    <SelectionAskPopover v-if="!isStandaloneOfflineStatus" />
    <SwUpdatePrompt />
  </el-container>
</template>

<script setup lang="ts">
  import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
  import { useRoute, type RouteLocationNormalizedLoaded } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  const { t } = useI18n({ useScope: 'global' })
  useKonamiEasterEgg()
  import CommandPalette from '@/components/common/CommandPalette.vue'
  import GlobalContextMenu from '@/components/common/GlobalContextMenu.vue'
  import SelectionAskPopover from '@/components/common/SelectionAskPopover.vue'
  import EasterEggModal from '@/components/common/EasterEggModal.vue'
  import { useKonamiEasterEgg } from '@/composables/useEasterEggs'
  import KeyboardShortcutsModal from '@/components/common/KeyboardShortcutsModal.vue'
  import ShortcutPeekOverlay from '@/components/common/ShortcutPeekOverlay.vue'
  import ReleaseNotesDrawer from '@/components/common/ReleaseNotesDrawer.vue'
  import ErrorBoundary from '@/components/common/ErrorBoundary.vue'
  import MaintenanceBanner from '@/components/common/MaintenanceBanner.vue'
  import DegradationBanner from '@/components/common/DegradationBanner.vue'
  import TenantSwitchRecoveryBanner from '@/components/common/TenantSwitchRecoveryBanner.vue'
  import NoTenantBanner from '@/components/common/NoTenantBanner.vue'
  import PasswordNoticeBanner from '@/components/common/PasswordNoticeBanner.vue'
  import SwUpdatePrompt from '@/components/common/SwUpdatePrompt.vue'
  import LayoutSidebar from '@/layout/LayoutSidebar.vue'
  import LayoutHeader from '@/layout/components/LayoutHeader.vue'
  import FocusExitPill from '@/layout/components/FocusExitPill.vue'
  import { useHeaderLogic } from '@/layout/composables/useHeaderLogic'
  import { useNetworkStatus } from '@/composables/useNetworkStatus'
  import { useMaintenancePolling } from '@/composables/useMaintenancePolling'
  import {
    blurActiveMainInput,
    focusPrimarySearchInput,
    hasBlockingOverlay,
    moveActiveTableRow,
    moveActiveTableRowEdge,
    openActiveTableRow,
    readActiveTableRowIdentifier,
    shortcutModalOpen,
    submitActiveFormOverlay,
    switchPrimaryTabByIndex,
    toggleActiveTableRowSelection,
    toggleShortcutModal,
    triggerPrimaryCreate,
    triggerPrimaryPagination,
    triggerPrimaryRefresh,
    triggerPrimaryReset,
    useKeyboardShortcuts,
    type KeyboardShortcutOptions,
  } from '@/composables/useKeyboardShortcuts'
  import { useShellKeyboardActions } from '@/composables/useShellKeyboardActions'
  import {
    KEYBOARD_ACTION_DEFINITIONS,
    defaultKeyboardActionContext,
    isKeyboardActionAvailable,
    type KeyboardActionContext,
  } from '@/constants/keyboardActions'
  import { holdPeekEnabled, singleCharShortcutsEnabled } from '@/composables/keyboardPreferences'

  const SHARED_ROUTE_COMPONENT_KEYS: Record<string, string> = {
    'workflow-designer': 'workflow-designer',
    'queue-config': 'governance-workspace',
    'governance-windows': 'governance-workspace',
    'governance-calendars': 'governance-workspace',
    'file-template-list': 'file-config-workspace',
    'file-channel-list': 'file-config-workspace',
  }

  function resolveRouteComponentKey(r: RouteLocationNormalizedLoaded): string {
    const name = typeof r.name === 'string' ? r.name : ''
    return SHARED_ROUTE_COMPONENT_KEYS[name] ?? r.path
  }

  interface MainBodyScrollbarRef {
    setScrollTop?: (value: number) => void
    scrollTo?: (options: { top?: number; left?: number }) => void
  }

  const route = useRoute()
  const mainBodyRef = ref<MainBodyScrollbarRef | null>(null)
  const { app, tabsStore, paletteOpen, visibleGroups, commandPaletteShortcutLabel } =
    useHeaderLogic()
  /** console-api 离线进入服务状态页时隐藏侧栏与顶栏，展示完整独立状态页。 */
  const isStandaloneOfflineStatus = computed(
    () =>
      route.name === 'system-status' &&
      (route.query.offline === '1' || app.systemStatus.syncError === 'offline'),
  )
  // 全局网络状态监听:断网/恢复弹消息(配合 axios retry,短抖用户无感)
  useNetworkStatus()
  // 维护模式探活:30s 轮询 /system/maintenance,自动同步 banner / 写按钮 / 降级页
  useMaintenancePolling()

  // 全局键盘快捷键中枢：声明、可用性与提示统一来自 keyboardActions，动作执行与命令面板共用
  const shellActions = useShellKeyboardActions()

  function currentKeyboardActionContext(): KeyboardActionContext {
    return defaultKeyboardActionContext({
      isStandaloneOfflineStatus: isStandaloneOfflineStatus.value,
      isDesignerPage: route.name === 'workflow-designer',
      isAiChatPage: route.name === 'ai-chat' || route.path === '/system/ai-chat',
      focusMode: app.focusMode,
      paletteOpen: paletteOpen.value,
      shortcutModalOpen: shortcutModalOpen.value,
      hasBlockingOverlay: hasBlockingOverlay(),
      singleCharShortcutsEnabled: singleCharShortcutsEnabled.value,
      holdPeekEnabled: holdPeekEnabled.value,
    })
  }

  function copyActiveRowIdentifier(): boolean {
    const text = readActiveTableRowIdentifier()
    if (!text) return false
    void navigator.clipboard?.writeText(text).catch(() => {})
    ElMessage.success(t('common.copied'))
    return true
  }

  function copyCurrentViewUrl(): boolean {
    if (typeof window === 'undefined') return false
    void navigator.clipboard?.writeText(window.location.href).catch(() => {})
    ElMessage.success(t('common.viewLinkCopied'))
    return true
  }

  function executeShellKeyboardAction(id: string, combo: string): boolean | void {
    switch (id) {
      case 'commandPalette':
        paletteOpen.value = !paletteOpen.value
        return
      case 'toggleSidebar':
        return shellActions.toggleSidebar()
      case 'aiAssistant':
        return shellActions.toggleAiAssistant()
      case 'notificationCenter':
        return shellActions.toggleNotificationCenter()
      case 'switchTenant':
        return shellActions.toggleTenantSwitcher()
      case 'toggleLanguage':
        return shellActions.toggleLocaleWithFeedback()
      case 'toggleTheme':
        return shellActions.toggleThemeWithFeedback()
      case 'toggleFullscreen':
        return shellActions.toggleFullscreen()
      case 'openCheatSheet':
        toggleShortcutModal()
        return
      case 'focusSearch':
        return focusPrimarySearchInput()
      case 'refreshPage':
        return triggerPrimaryRefresh()
      case 'resetFilters':
        return triggerPrimaryReset()
      case 'createPrimary':
        return triggerPrimaryCreate()
      case 'navigateTableRow':
        return moveActiveTableRow(combo === 'arrowup' ? -1 : 1)
      case 'openTableRow':
        return openActiveTableRow()
      case 'jumpTableEdge':
        return moveActiveTableRowEdge(combo === 'home' ? 'first' : 'last')
      case 'toggleRowSelect':
        return toggleActiveTableRowSelection()
      case 'copyRowId':
        return copyActiveRowIdentifier()
      case 'copyViewUrl':
        return copyCurrentViewUrl()
      case 'paginateTable':
        return triggerPrimaryPagination(combo === '[' ? -1 : 1)
      case 'switchTab': {
        const index = Number(combo.slice(4))
        return switchPrimaryTabByIndex(index)
      }
      case 'submitForm':
        return submitActiveFormOverlay()
      case 'closeOverlay':
        if (blurActiveMainInput()) return true
        if (app.focusMode) {
          shellActions.exitFocusMode()
          return true
        }
        return false
      default:
        return false
    }
  }

  const shellRegisteredActionIds = new Set([
    'commandPalette',
    'aiAssistant',
    'toggleSidebar',
    'notificationCenter',
    'switchTenant',
    'toggleLanguage',
    'toggleTheme',
    'toggleFullscreen',
    'openCheatSheet',
    'focusSearch',
    'refreshPage',
    'resetFilters',
    'createPrimary',
    'navigateTableRow',
    'openTableRow',
    'jumpTableEdge',
    'toggleRowSelect',
    'copyRowId',
    'copyViewUrl',
    'paginateTable',
    'switchTab',
    'submitForm',
    'closeOverlay',
  ])

  const shellShortcutOptions: KeyboardShortcutOptions[] = KEYBOARD_ACTION_DEFINITIONS.filter(
    (action) => shellRegisteredActionIds.has(action.id),
  ).flatMap((action) =>
    action.combos.map((combo) => ({
      combo,
      allowInInput: action.allowInInput,
      when: () => isKeyboardActionAvailable(action, currentKeyboardActionContext()),
      handler: () => executeShellKeyboardAction(action.id, combo),
    })),
  )

  // 注册顺序保持声明顺序；closeOverlay 已在 handler 内按输入失焦 → 专注退出的顺序逐层消费
  useKeyboardShortcuts(shellShortcutOptions)

  const LAYOUT_SHELL_LOCK_CLASS = 'layout-shell-lock'

  onMounted(() => {
    document.documentElement.classList.add(LAYOUT_SHELL_LOCK_CLASS)
  })
  onUnmounted(() => {
    document.documentElement.classList.remove(LAYOUT_SHELL_LOCK_CLASS)
  })

  watch(
    () => route.path,
    (to, from) => {
      if (from && to !== from) {
        if (typeof mainBodyRef.value?.setScrollTop === 'function') {
          mainBodyRef.value.setScrollTop(0)
        } else {
          mainBodyRef.value?.scrollTo?.({ top: 0 })
        }
      }
    },
  )

  watch(
    () => route.fullPath,
    () => tabsStore.addFromRoute(route),
    { immediate: true },
  )
</script>

<style scoped>
  .layout-root {
    height: 100vh;
    height: 100dvh;
    background: var(--color-bg-canvas);
    /* 三块独立悬浮圆角卡：侧栏、顶栏、主内容区四周保留统一 8px 画布留边 */
    padding: 8px;
    gap: 8px;
    box-sizing: border-box;
    overflow: hidden;
  }

  .layout-shell {
    min-width: 0;
    min-height: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    background: transparent;
    overflow: visible;
    gap: 8px;
    /**
     * 顶栏卡片内边距 = 主内容壳 padding + 主区内层 page-scroll-edge-bleed，
     * 与 el-main 内「白卡片 + layout-main__content」文字起始线同一垂线。
     */
    --layout-main-gutter: 0px;
    --layout-card-border-width: 1px;
    --layout-card-padding: 16px;
    --layout-content-inset-inline: calc(var(--layout-card-padding) + var(--page-scroll-edge-bleed));
  }

  .layout-root.is-focus {
    padding: 0;
    gap: 0;
  }

  .layout-root.is-focus .layout-sidebar {
    display: none;
  }

  .layout-root.is-focus :deep(.layout-header) {
    display: none;
  }

  .layout-root.is-focus .layout-shell,
  .layout-root.is-standalone-status .layout-shell {
    min-height: 0;
    flex: 1;
  }

  .layout-root.is-standalone-status .layout-main__surface,
  .layout-root.is-standalone-status .layout-main__body {
    border: 0;
    border-radius: 0;
    background: var(--color-bg-page);
  }

  /* 全屏内容区：禁用 hover 放大，避免干扰阅读与遮挡 */
  .layout-root.is-focus .app-surface:hover,
  .layout-root.is-focus :deep(.el-card:hover),
  .layout-root.is-focus .layout-main__surface:hover {
    transform: none !important;
    box-shadow:
      var(--shadow-surface),
      inset 0 1px 0 var(--layout-panel-inset-highlight);
    border-color: var(--color-border-light);
  }

  .layout-root.is-focus .app-surface,
  .layout-root.is-focus :deep(.el-card),
  .layout-root.is-focus .layout-main__surface {
    transition: none !important;
  }

  .layout-root.is-focus .layout-main__surface,
  .layout-root.is-focus .layout-main__body {
    padding: 0;
    border-radius: 0;
    border: none;
    box-shadow: none;
  }

  .layout-root.is-focus .layout-main {
    padding: 0;
  }

  .layout-root.is-focus .layout-main__content {
    padding: var(--page-scroll-edge-top) var(--page-scroll-edge-bleed) var(--page-scroll-edge-bleed);
  }

  .layout-main {
    --el-main-padding: 0;
    display: flex;
    flex-direction: column;
    padding: var(--layout-main-gutter) !important;
    min-height: 0;
    flex: 1;
    overflow: visible;
    background: transparent;
    gap: 0;
  }

  /** 主内容卡片外壳：不参与滚动，圆角与侧栏、顶栏统一为 --radius-content。 */
  .layout-main__surface {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    position: relative;
    overflow: hidden;
    /* 悬浮三卡壳：主壳透明承接画布底色，裁切边界与侧栏、顶栏三卡圆角一致 */
    padding: 0;
    background: transparent;
    border: none;
    border-radius: var(--radius-content);
    transform-origin: 50% 50%;
    transition:
      transform var(--motion-duration-sm) var(--motion-ease-emphasized),
      box-shadow var(--motion-duration-md) var(--motion-ease-standard),
      border-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  /** 主壳保持稳定，仅通过描边反馈 hover，避免弹层/点击时定位闪烁。 */
  .layout-main__surface:hover {
    transform: none;
    border-color: var(--color-border-light);
  }

  @media (prefers-reduced-motion: reduce) {
    .layout-main__surface,
    .layout-main__surface:hover {
      transition: none;
      transform: none;
    }
  }

  /** 实际滚动层：复用全局 .app-overlay-scrollbar（0px 占位，确保右侧与顶栏对齐且四角圆角完整）。 */
  .layout-main__body {
    flex: 1;
    min-height: 0;
    border-radius: var(--radius-content);
    box-sizing: border-box;
  }

  .layout-main__body :deep(.layout-main__body-wrap) {
    height: 100%;
    overflow-x: hidden;
    border-radius: var(--radius-content);
  }

  .layout-main__body :deep(.layout-main__body-view) {
    min-height: 100%;
    min-width: 0;
    max-width: 100%;
    display: flex;
    flex-direction: column;
  }

  /* 全屏画布页（如编排设计器、新建作业向导）需要明确的 100% 高度链，避免 flex 嵌套下塌陷或出现外层滚动条 */
  .layout-main__body :deep(.layout-main__body-view:has(.workflow-designer, .wizard-page)) {
    height: 100%;
  }

  /* 一屏适配页（PageContainer fit）：建立确定高度链，内部 flex 收缩适配；内容低于最小高度时仍可由外层滚动兜底 */
  .layout-main__body :deep(.layout-main__body-view:has(.page-container--fit)) {
    height: 100%;
  }

  @media (max-width: 1080px) {
    .layout-main__body :deep(.layout-main__body-view:has(.config-mgmt--sync)),
    .layout-main__body :deep(.layout-main__body-view:has(.config-mgmt--releases)),
    .layout-main__body :deep(.layout-main__body-view:has(.notif-mgmt--fit-pane)),
    .layout-main__body :deep(.layout-main__body-view:has(.settings-hub--fit-pane)) {
      height: auto;
    }
  }

  .layout-main__content:has(.page-container--fit) {
    flex: 1 1 0%;
  }

  .layout-main__content:has(.workflow-designer, .wizard-page) {
    flex: 1 1 0%;
    height: 100%;
    overflow: hidden;
  }

  .layout-root.is-focus .layout-main__body :deep(.layout-main__body-wrap),
  .layout-root.is-standalone-status .layout-main__body :deep(.layout-main__body-wrap) {
    border-radius: 0;
  }

  .layout-main__content {
    flex: 1 0 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    /**
     * 外层 .layout-root(8px) 与 .layout-shell(gap: 8px) 已提供四周画布留边，此处不再叠加内边距以保留完整可视高度。
     */
    padding: 0;
    /* 超宽屏内容上限:>--content-max-width(默认 2400)时内容居中,避免行宽过长;
       2400 让 4K@150%(Win)与 Retina(macOS)两端都填满,消除左右 canvas 色带不一致 */
    max-width: var(--content-max-width, 2400px);
    margin-inline: auto;
    width: 100%;
  }

  .layout-main__body :deep(.page-container) {
    flex: 1 0 auto;
    min-height: 0;
    min-width: 0;
    max-width: 100%;
  }

  .layout-main__body :deep(.page-container.page-container--fit) {
    flex: 1 1 0%;
    min-height: 0;
  }

  @media (max-width: 720px) {
    .layout-root {
      padding: 0;
      gap: 0;
    }
    .layout-shell {
      min-height: 100dvh;
      gap: 0;
      --layout-main-gutter: 0px;
      --layout-card-padding: 12px;
    }
  }
</style>

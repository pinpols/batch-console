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
        <NoTenantBanner />
        <PasswordNoticeBanner />
        <LayoutHeader @open-palette="paletteOpen = true" />
      </template>

      <el-main class="layout-main">
        <!-- 外层 surface 固定不缩放；内层 body 为实际纵向滚动层（整页不滚）。 -->
        <div class="layout-main__surface layout-panel">
          <div
            v-if="app.focusMode && !isStandaloneOfflineStatus && route.name !== 'workflow-designer'"
            class="focus-fab"
          >
            <el-tooltip
              :content="t('layoutHeader.exitFullscreenTooltip')"
              placement="left"
              :trigger-keys="[]"
            >
              <el-button
                circle
                class="focus-fab__btn"
                :aria-label="t('nav.exitFullscreen')"
                @click="app.setFocusMode(false)"
              >
                <el-icon>
                  <FullScreen />
                </el-icon>
              </el-button>
            </el-tooltip>
          </div>
          <div ref="mainBodyRef" class="layout-main__body">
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
          </div>
        </div>
      </el-main>
    </el-container>

    <CommandPalette
      v-if="!isStandaloneOfflineStatus"
      v-model="paletteOpen"
      :groups="visibleGroups"
      :recent-tabs="tabsStore.recentHistory"
    />
    <KeyboardShortcutsModal v-if="!isStandaloneOfflineStatus" v-model="shortcutModalOpen" />
    <SwUpdatePrompt />
  </el-container>
</template>

<script setup lang="ts">
  import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
  import { useRoute, type RouteLocationNormalizedLoaded } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Maximize as FullScreen } from '@lucide/vue'
  const { t } = useI18n({ useScope: 'global' })
  import CommandPalette from '@/components/common/CommandPalette.vue'
  import KeyboardShortcutsModal from '@/components/common/KeyboardShortcutsModal.vue'
  import ErrorBoundary from '@/components/common/ErrorBoundary.vue'
  import MaintenanceBanner from '@/components/common/MaintenanceBanner.vue'
  import DegradationBanner from '@/components/common/DegradationBanner.vue'
  import NoTenantBanner from '@/components/common/NoTenantBanner.vue'
  import PasswordNoticeBanner from '@/components/common/PasswordNoticeBanner.vue'
  import SwUpdatePrompt from '@/components/common/SwUpdatePrompt.vue'
  import LayoutSidebar from '@/layout/LayoutSidebar.vue'
  import LayoutHeader from '@/layout/components/LayoutHeader.vue'
  import { useHeaderLogic } from '@/layout/composables/useHeaderLogic'
  import { useNetworkStatus } from '@/composables/useNetworkStatus'
  import { useMaintenancePolling } from '@/composables/useMaintenancePolling'
  import {
    focusPrimarySearchInput,
    hasBlockingOverlay,
    shortcutModalOpen,
    submitActiveFormOverlay,
    toggleShortcutModal,
    triggerAiLauncherToggle,
    triggerNotificationToggle,
    triggerPrimaryCreate,
    triggerPrimaryRefresh,
    useKeyboardShortcuts,
  } from '@/composables/useKeyboardShortcuts'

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

  const route = useRoute()
  const mainBodyRef = ref<HTMLElement | null>(null)
  const { app, tabsStore, paletteOpen, visibleGroups } = useHeaderLogic()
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

  // 全局键盘快捷键中枢：所有面板型快捷键均支持同键二次按压 Toggle 关闭
  useKeyboardShortcuts([
    {
      combo: 'mod+k',
      allowInInput: true,
      when: () => !isStandaloneOfflineStatus.value,
      handler: () => {
        paletteOpen.value = !paletteOpen.value
      },
    },
    {
      combo: 'mod+b',
      allowInInput: true,
      when: () => !isStandaloneOfflineStatus.value && !app.focusMode,
      handler: () => {
        app.toggleSidebar()
      },
    },
    {
      combo: 'mod+i',
      allowInInput: true,
      when: () => !isStandaloneOfflineStatus.value && !app.focusMode,
      handler: () => {
        triggerAiLauncherToggle()
      },
    },
    {
      combo: 'alt+n',
      allowInInput: true,
      when: () => !isStandaloneOfflineStatus.value && !app.focusMode,
      handler: () => {
        triggerNotificationToggle()
      },
    },
    {
      combo: '?',
      when: () => !isStandaloneOfflineStatus.value && !paletteOpen.value,
      handler: () => {
        toggleShortcutModal()
      },
    },
    {
      combo: '/',
      when: () => !isStandaloneOfflineStatus.value && !paletteOpen.value && !hasBlockingOverlay(),
      handler: () => focusPrimarySearchInput(),
    },
    {
      combo: 'r',
      when: () => !isStandaloneOfflineStatus.value && !paletteOpen.value && !hasBlockingOverlay(),
      handler: () => triggerPrimaryRefresh(),
    },
    {
      combo: 'c',
      when: () => !isStandaloneOfflineStatus.value && !paletteOpen.value && !hasBlockingOverlay(),
      handler: () => triggerPrimaryCreate(),
    },
    {
      combo: 'mod+enter',
      allowInInput: true,
      when: () => !isStandaloneOfflineStatus.value && !paletteOpen.value,
      handler: () => submitActiveFormOverlay(),
    },
    {
      combo: 'escape',
      when: () => app.focusMode && !hasBlockingOverlay(),
      handler: () => {
        app.setFocusMode(false)
      },
    },
  ])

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
        mainBodyRef.value?.scrollTo({ top: 0 })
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
    min-height: 100vh;
    min-height: 100dvh;
    background: var(--color-bg-page);
    /* 还原设计:无缝边到边 shell —— 零内边距 / 零间隙,三区靠 1px 分隔线拼接,非浮起卡片。 */
    padding: 0;
    gap: 0;
    overflow: hidden;
  }

  .layout-shell {
    min-width: 0;
    min-height: calc(100vh - (var(--layout-panel-hover-safe) * 2) - var(--layout-panel-gap));
    display: flex;
    flex-direction: column;
    background: transparent;
    overflow: visible;
    gap: 0;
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

  .layout-root.is-standalone-status .layout-main__surface {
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

  .layout-root.is-focus .layout-main__surface {
    padding: 0;
    border-radius: 0;
    border: none;
    box-shadow: none;
  }

  .layout-root.is-focus .layout-main {
    padding: 0;
  }

  .focus-fab {
    position: fixed;
    right: 14px;
    bottom: 14px;
    /* --z-fab = 2050,高于 EP modal 2000,modal 打开时 FAB 不被遮 */
    z-index: var(--z-fab);
  }

  .focus-fab__btn {
    backdrop-filter: blur(10px);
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

  /** 主内容卡片外壳：不参与滚动。 */
  .layout-main__surface {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    position: relative;
    overflow: visible;
    /* 还原设计:内容区无缝铺满,背景=页面底色,内部各卡片自然浮现;无圆角/边框/阴影。 */
    padding: 0;
    background: var(--color-bg-page);
    border: none;
    border-radius: 0;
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

  /** 实际滚动层：列表/长页仅在白卡片内滚，侧栏与顶栏固定 */
  .layout-main__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-gutter: stable;
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--color-text-tertiary) 38%, transparent) transparent;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
  }

  .layout-main__body::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }

  .layout-main__body::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-text-tertiary) 30%, transparent);
    border: 2px solid transparent;
    background-clip: content-box;
  }

  .layout-main__body::-webkit-scrollbar-thumb:hover {
    background: color-mix(in srgb, var(--color-primary) 46%, transparent);
    background-clip: content-box;
  }

  .layout-main__content {
    flex: 1 0 auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    /**
     * 顶边单独收紧；左右与底边仍用 --page-scroll-edge-bleed。
     */
    padding: var(--page-scroll-edge-top) var(--page-scroll-edge-bleed) var(--page-scroll-edge-bleed);
    /* 超宽屏内容上限:>--content-max-width(默认 2400)时内容居中,避免行宽过长;
       2400 让 4K@150%(Win)与 Retina(macOS)两端都填满,消除左右 canvas 色带不一致 */
    max-width: var(--content-max-width, 2400px);
    margin-inline: auto;
    width: 100%;
  }

  .layout-main__body :deep(.page-container) {
    flex: 1 0 auto;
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

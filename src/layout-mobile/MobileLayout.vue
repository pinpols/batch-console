<template>
  <div class="mobile-layout">
    <MobileAppBar :scrolled="scrolled" :compact="chromeCompact" />
    <MaintenanceBanner />
    <main ref="contentRef" class="mobile-layout__content" @scroll.passive="onScroll">
      <div class="mobile-notification-stack" aria-live="polite">
        <DegradationBanner />
        <PasswordNoticeBanner />
      </div>
      <router-view v-slot="{ Component, route: r }">
        <transition :name="pageTransition">
          <keep-alive :max="10">
            <component :is="Component" :key="r.path" />
          </keep-alive>
        </transition>
      </router-view>
    </main>
    <MobileTabBar :compact="chromeCompact" />
    <CommandPalette
      v-model="paletteOpen"
      :groups="permission.visibleGroups"
      :recent-tabs="tabsStore.list"
    />
    <MInstallHint />
    <SwUpdatePrompt />
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import MobileAppBar from './MobileAppBar.vue'
  import MobileTabBar from './MobileTabBar.vue'
  import MInstallHint from './MInstallHint.vue'
  import MaintenanceBanner from '@/components/common/MaintenanceBanner.vue'
  import DegradationBanner from '@/components/common/DegradationBanner.vue'
  import PasswordNoticeBanner from '@/components/common/PasswordNoticeBanner.vue'
  import SwUpdatePrompt from '@/components/common/SwUpdatePrompt.vue'
  import CommandPalette from '@/components/common/CommandPalette.vue'
  import { useMaintenancePolling } from '@/composables/useMaintenancePolling'
  import './styles/mobile-common.css'
  import { useMobileBadgesStore } from '@/stores/mobileBadges'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermissionStore } from '@/stores/permission'
  import { useTabsStore } from '@/stores/tabs'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { useMobileTracker } from '@/composables/useMobileTracker'
  import { getSchedulerStatus } from '@/api/scheduler'

  const badges = useMobileBadgesStore()
  const tenant = useTenantStore()
  const permission = usePermissionStore()
  const tabsStore = useTabsStore()
  const paletteOpen = ref(false)

  // 维护模式探活共享 DefaultLayout 同一逻辑;两套布局只会有一个挂载,不会双轮询
  useMaintenancePolling()

  // 移动端用户操作埋点:全局 click 委托,覆盖所有 .m-btn / .m-tab / .m-card 等共享组件
  useMobileTracker()

  // Large Title 滚动塌缩:scrollTop > 24px 时 AppBar 显示 inline title + 实底,
  // 否则透明,大标题在内容区(.m-page__title)。阈值 24 是经验值,刚好让大标题
  // 第一行完全滚出 nav bar 视线。
  const contentRef = ref<HTMLElement | null>(null)
  const scrolled = ref(false)
  const chromeCompact = ref(false)
  let lastScrollTop = 0
  function onScroll() {
    const el = contentRef.value
    if (!el) return
    const current = el.scrollTop
    // 滚动迟滞区间（>36 切入、<16 切出），防止下拉回弹临界点反复触发顶栏标题闪烁
    if (!scrolled.value && current > 36) scrolled.value = true
    else if (scrolled.value && current < 16) scrolled.value = false
    const delta = current - lastScrollTop
    if (current <= 24) {
      chromeCompact.value = false
    } else if (current > 64 && delta > 8) {
      chromeCompact.value = true
    } else if (delta < -6) {
      chromeCompact.value = false
    }
    lastScrollTop = current
  }

  // 页面切换 push/pop 方向:
  //   - 路径加深(/m/jobs → /m/jobs/123)= push,从右滑入
  //   - 路径变浅 = pop,从左滑入
  //   - 同层级或 tab 切换 = 默认 fade
  const TAB_ROOT_PATHS = new Set(['/m/ops/summary', '/m/alerts', '/m/approvals', '/m/jobs'])
  const route = useRoute()
  const pageTransition = ref<'page-fade' | 'page-push' | 'page-pop'>('page-fade')
  const routeDepth = (path: string) => {
    // 5 个主 Tab 统一归为同级，避免 /m/ops/summary（3 段路径）切入时被误判为二级页推入
    if (TAB_ROOT_PATHS.has(path)) return 2
    const pathSegments = path.split('/')
    const nonEmptyPathSegments = pathSegments.filter(Boolean)
    return nonEmptyPathSegments.length
  }
  watch(
    () => route.path,
    (to, from) => {
      if (!from) return
      const toDepth = routeDepth(to)
      const fromDepth = routeDepth(from)
      if (toDepth > fromDepth) pageTransition.value = 'page-push'
      else if (toDepth < fromDepth) pageTransition.value = 'page-pop'
      else pageTransition.value = 'page-fade'
      // 切页时把滚动与收缩状态重置,避免新页 nav bar 一开始就 condensed
      scrolled.value = false
      chromeCompact.value = false
      lastScrollTop = 0
      contentRef.value?.scrollTo({ top: 0 })
    },
  )

  onMounted(() => void badges.refresh())
  watch(
    () => tenant.tenantId,
    () => void badges.refresh(),
  )
  // 30s 轮询所有 tab 的徽章，切后台时暂停
  useAutoRefresh(() => badges.refresh(), 30_000)

  // 移动端没有调度页面；主动探测才能接收后端的降级响应头。
  async function refreshSchedulerStatus() {
    try {
      await getSchedulerStatus(true)
    } catch {
      // 网络错误由拦截器记录；定时探测不向用户重复弹错。
    }
  }
  onMounted(() => void refreshSchedulerStatus())
  useAutoRefresh(refreshSchedulerStatus, 30_000)

  // 移动端也支持 ⌘K / Ctrl+K(主要给挂键盘的平板用)
  function onGlobalKeydown(e: KeyboardEvent) {
    const isCommandPaletteShortcut = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'
    if (isCommandPaletteShortcut) {
      const target = e.target as HTMLElement | null
      if (target?.isContentEditable) return
      e.preventDefault()
      paletteOpen.value = true
    }
  }
  onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
  onUnmounted(() => window.removeEventListener('keydown', onGlobalKeydown))
</script>

<style scoped>
  .mobile-layout {
    display: flex;
    flex-direction: column;
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    /* iOS grouped background;mobile-common.css 会再用 var(--ios-bg-grouped) 覆盖一遍 */
    background: #f2f2f7;
  }

  /* 全局提示置于内容流顶部，自然排布在首屏 Hero 上方，避免浮层遮挡标题与卡片 */
  .mobile-notification-stack {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 10px;
  }

  .mobile-notification-stack:not(:has(> *)) {
    display: none;
  }

  .mobile-notification-stack :deep(.degradation-banner),
  .mobile-notification-stack :deep(.password-notice) {
    min-height: 0;
    padding: 10px 12px;
    border: 1px solid color-mix(in srgb, var(--color-border) 72%, transparent);
    border-radius: 14px;
    background: color-mix(
      in srgb,
      var(--ios-bg-elevated, var(--color-bg-elevated)) 92%,
      transparent
    );
    box-shadow: var(--m-card-shadow);
  }

  .mobile-notification-stack :deep(.degradation-banner) {
    border-color: color-mix(in srgb, var(--color-warning) 30%, var(--color-border));
  }

  .mobile-notification-stack :deep(.password-notice) {
    border-color: color-mix(in srgb, var(--color-warning) 26%, var(--color-border));
  }

  .mobile-notification-stack :deep(.password-notice__copy) {
    display: grid;
    gap: 2px;
    align-self: center;
  }

  .mobile-notification-stack :deep(.degradation-banner__text) {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 6px;
  }

  .mobile-notification-stack :deep(.degradation-banner__msg) {
    margin-left: 0;
  }

  .mobile-notification-stack :deep(.auto-dismiss-actions) {
    width: auto;
    align-self: flex-start;
    margin-left: auto;
  }

  .mobile-notification-stack :deep(.auto-dismiss-actions__countdown) {
    display: none;
  }

  .mobile-notification-stack :deep(.auto-dismiss-actions__close) {
    min-width: 44px;
    min-height: 44px;
    margin: -10px -10px -10px 0;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-fill-light) 78%, transparent);
  }

  /* 底部为悬浮胶囊 Dock + Home Indicator 留足安全滚动空间，底部极浅渐隐保持轻透折射 */
  .mobile-layout::after {
    content: '';
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    height: calc(14px + env(safe-area-inset-bottom, 0px));
    background: linear-gradient(
      to top,
      color-mix(in srgb, var(--ios-bg-grouped) 68%, transparent) 0%,
      transparent 100%
    );
    pointer-events: none;
    z-index: calc(var(--z-tab-bar) - 1);
  }

  .mobile-layout__content {
    flex: 1;
    padding: 0 max(10px, env(safe-area-inset-right, 0)) calc(70px + env(safe-area-inset-bottom, 0))
      max(10px, env(safe-area-inset-left, 0));
    overflow-y: auto;
    overflow-x: hidden;
  }

  /* 二级页推入/返回时旧页浮起，加实底避免上下层文字透叠 */
  .mobile-layout__content :deep(.page-push-leave-active),
  .mobile-layout__content :deep(.page-pop-leave-active) {
    position: absolute;
    top: calc(44px + env(safe-area-inset-top, 0px));
    left: max(var(--space-md), env(safe-area-inset-left, 0));
    right: max(var(--space-md), env(safe-area-inset-right, 0));
    bottom: calc(92px + env(safe-area-inset-bottom, 0));
    overflow: hidden;
    background: var(--ios-bg-grouped);
  }
  .mobile-layout__content :deep(.page-push-enter-active),
  .mobile-layout__content :deep(.page-pop-leave-active) {
    position: relative;
    z-index: 2;
    background: var(--ios-bg-grouped);
  }
  .mobile-layout__content {
    position: relative;
  }

  /* Tab 切换：旧页立即退场杜绝重影，新页从 0.86 透明度柔和上浮，零黑屏闪烁 */
  .page-fade-enter-active {
    transition:
      opacity 0.14s ease-out,
      transform 0.18s cubic-bezier(0.32, 0.72, 0, 1);
  }
  .page-fade-leave-active {
    display: none;
  }
  .page-fade-enter-from {
    opacity: 0.86;
    transform: translate3d(0, 4px, 0);
  }

  /* 二级页推入：iOS 原生弹簧减速曲线 + 底层视差退后 */
  .page-push-enter-active,
  .page-push-leave-active {
    will-change: transform, opacity;
    transition:
      transform 0.34s cubic-bezier(0.32, 0.72, 0, 1),
      opacity 0.28s cubic-bezier(0.32, 0.72, 0, 1);
  }
  .page-push-enter-active {
    box-shadow: -12px 0 32px rgb(0 0 0 / 16%);
  }
  .page-push-enter-from {
    transform: translate3d(100%, 0, 0);
    opacity: 0.96;
  }
  .page-push-leave-to {
    transform: translate3d(-20%, 0, 0) scale(0.975);
    opacity: 0.45;
  }

  /* 二级页返回：平滑滑出 + 底层视差复位 */
  .page-pop-enter-active,
  .page-pop-leave-active {
    will-change: transform, opacity;
    transition:
      transform 0.32s cubic-bezier(0.32, 0.72, 0, 1),
      opacity 0.26s cubic-bezier(0.32, 0.72, 0, 1);
  }
  .page-pop-leave-active {
    box-shadow: -12px 0 32px rgb(0 0 0 / 16%);
  }
  .page-pop-enter-from {
    transform: translate3d(-20%, 0, 0) scale(0.975);
    opacity: 0.45;
  }
  .page-pop-leave-to {
    transform: translate3d(100%, 0, 0);
    opacity: 0.96;
  }

  @media (prefers-reduced-motion: reduce) {
    .page-fade-enter-active,
    .page-fade-leave-active,
    .page-push-enter-active,
    .page-push-leave-active,
    .page-pop-enter-active,
    .page-pop-leave-active {
      transition: none;
    }

    .page-push-enter-from,
    .page-push-leave-to,
    .page-pop-enter-from,
    .page-pop-leave-to {
      transform: none;
    }
  }
</style>

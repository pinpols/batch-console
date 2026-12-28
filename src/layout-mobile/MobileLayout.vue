<template>
  <div class="mobile-layout" :class="{ 'is-standalone-status': isStandaloneOfflineStatus }">
    <MobileAppBar v-if="!isStandaloneOfflineStatus" :scrolled="scrolled" :compact="chromeCompact" />
    <MaintenanceBanner v-if="!isStandaloneOfflineStatus" />
    <main ref="contentRef" class="mobile-layout__content" @scroll.passive="onScroll">
      <div v-if="!isStandaloneOfflineStatus" class="mobile-notification-stack" aria-live="polite">
        <DegradationBanner />
        <TenantSwitchRecoveryBanner />
        <PasswordNoticeBanner />
      </div>
      <router-view v-slot="{ Component, route: r }">
        <transition
          :name="pageTransition"
          @before-leave="onBeforeLeave"
          @after-leave="onAfterLeave"
          @leave-cancelled="onAfterLeave"
        >
          <keep-alive
            :max="10"
            :exclude="['MJobInstanceDetail', 'MWorkflowRunProgress', 'MWorkflowViewer']"
          >
            <component :is="Component" :key="r.path" />
          </keep-alive>
        </transition>
      </router-view>
    </main>
    <MobileTabBar v-if="!isStandaloneOfflineStatus" :compact="chromeCompact" />
    <CommandPalette
      v-if="!isStandaloneOfflineStatus"
      v-model="paletteOpen"
      :groups="permission.visibleGroups"
      :recent-tabs="tabsStore.list"
    />
    <MInstallHint v-if="!isStandaloneOfflineStatus" />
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
  import TenantSwitchRecoveryBanner from '@/components/common/TenantSwitchRecoveryBanner.vue'
  import PasswordNoticeBanner from '@/components/common/PasswordNoticeBanner.vue'
  import SwUpdatePrompt from '@/components/common/SwUpdatePrompt.vue'
  import CommandPalette from '@/components/common/CommandPalette.vue'
  import { useMaintenancePolling } from '@/composables/useMaintenancePolling'
  import './styles/mobile-common.css'
  import { useMobileBadgesStore } from '@/stores/mobileBadges'
  import { useAppStore } from '@/stores/app'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermissionStore } from '@/stores/permission'
  import { useTabsStore } from '@/stores/tabs'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { useMobileTracker } from '@/composables/useMobileTracker'
  import { getSchedulerStatus } from '@/api/scheduler'

  const badges = useMobileBadgesStore()
  const app = useAppStore()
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

  // 页面切换 push/pop 方向（按业务导航层级而非单纯 URL 段数，避免 /m/workflow/run/:id → /m/jobs/:id 被误判为 pop）：
  //   - Level 1：主 Tab 根页（/m/ops/summary、/m/alerts、/m/approvals、/m/jobs）
  //   - Level 2：二级列表 / 工具页（/m/workflow-runs、/m/workers、/m/files、/m/logs 等）
  //   - Level 3：工作流运行进度 / 查看页（/m/workflow/...）
  //   - Level 4：最深作业实例详情页（/m/jobs/:id）
  const TAB_ROOT_PATHS = new Set(['/m/ops/summary', '/m/alerts', '/m/approvals', '/m/jobs'])
  const route = useRoute()
  /** console-api 离线进入移动端服务状态页时隐藏顶栏与底栏，避免展示不可用导航。 */
  const isStandaloneOfflineStatus = computed(
    () =>
      route.name === 'm-system-status' &&
      (route.query.offline === '1' || app.systemStatus.syncError === 'offline'),
  )
  const pageTransition = ref<'page-fade' | 'page-push' | 'page-pop'>('page-fade')
  let leavingScrollTop = 0

  function routeDepth(path: string): number {
    if (TAB_ROOT_PATHS.has(path)) return 1
    if (path === '/m/system/status') return 2
    if (/^\/m\/jobs\/[^/]+/.test(path)) return 4
    if (/^\/m\/workflow\/[^/]+/.test(path)) return 3
    const segments = path.split('/').filter(Boolean)
    return Math.max(2, segments.length)
  }

  function onBeforeLeave(el: Element) {
    if (pageTransition.value !== 'page-fade' && leavingScrollTop > 0) {
      // 离开页在绝对定位期间抵消已滚距离，视觉上定格在原位平滑滑走，杜绝回顶闪跳
      ;(el as HTMLElement).style.marginTop = `-${leavingScrollTop}px`
    }
    contentRef.value?.scrollTo({ top: 0 })
  }

  function onAfterLeave(el: Element) {
    ;(el as HTMLElement).style.marginTop = ''
    leavingScrollTop = 0
  }

  watch(
    () => route.path,
    (to, from) => {
      if (!from) return
      leavingScrollTop = contentRef.value?.scrollTop ?? 0
      const toDepth = routeDepth(to)
      const fromDepth = routeDepth(from)
      if (toDepth > fromDepth) pageTransition.value = 'page-push'
      else if (toDepth < fromDepth) pageTransition.value = 'page-pop'
      else pageTransition.value = 'page-fade'
      // 切页时把滚动与收缩状态重置,避免新页 nav bar 一开始就 condensed
      scrolled.value = false
      chromeCompact.value = false
      lastScrollTop = 0
      if (pageTransition.value === 'page-fade') {
        contentRef.value?.scrollTo({ top: 0 })
      }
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
  /* position: fixed; inset: 0 通顶通底铺满物理视口，彻底消除 iOS 全面屏 100dvh 产生的底部黑边「大下巴」 */
  .mobile-layout {
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    /* iOS grouped background;mobile-common.css 会再用 var(--ios-bg-grouped) 覆盖一遍 */
    background: var(--color-bg-page);
  }

  /* 全局提示（如建议更新密码、降级条）自动避开状态栏与悬浮顶栏胶囊，避免被顶部遮挡 */
  .mobile-notification-stack {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-top: calc(46px + env(safe-area-inset-top, 0px));
    margin-bottom: 8px;
  }

  .mobile-notification-stack:not(:has(> *)) {
    display: none;
  }

  /* 当全局提示条存在时，其已承担顶部安全区避让，下方页面不再重复叠加 padding-top */
  .mobile-notification-stack:has(> *) ~ :deep(.m-pull) .m-page,
  .mobile-notification-stack:has(> *) ~ :deep(.m-page) {
    padding-top: 0;
  }

  .mobile-notification-stack :deep(.degradation-banner),
  .mobile-notification-stack :deep(.password-notice) {
    min-height: 0;
    padding: 7px 10px;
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
    gap: 1px;
    align-self: center;
    min-width: 0;
  }

  .mobile-notification-stack :deep(.password-notice__copy span) {
    font-size: 11.5px;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
    align-self: center;
    margin-left: auto;
  }

  .mobile-notification-stack :deep(.auto-dismiss-actions__countdown) {
    display: none;
  }

  .mobile-notification-stack :deep(.auto-dismiss-actions__close) {
    min-width: 28px;
    min-height: 28px;
    width: 28px;
    height: 28px;
    margin: 0;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-fill-light) 78%, transparent);
  }

  .mobile-layout__content {
    flex: 1;
    padding: 0 max(clamp(12px, 3.5vw, 16px), env(safe-area-inset-right, 0px))
      calc(92px + env(safe-area-inset-bottom, 0px))
      max(clamp(12px, 3.5vw, 16px), env(safe-area-inset-left, 0px));
    overflow-y: auto;
    overflow-x: hidden;
    /* 隐藏移动端滚动容器占位轨道，避免桌面 PWA / 窄窗下右侧多出 ~15px 滚动条槽导致左右边距不对称 */
    scrollbar-width: none;
  }

  .mobile-layout__content::-webkit-scrollbar {
    display: none;
  }

  /* 二级页推入/返回时旧页原地绝对定位（top: 0 与 .m-page 自身 padding-top 对齐，杜绝 44px 跳动与左右收缩） */
  .mobile-layout__content :deep(.page-push-leave-active),
  .mobile-layout__content :deep(.page-pop-leave-active) {
    position: absolute;
    top: 0;
    left: max(clamp(12px, 3.5vw, 16px), env(safe-area-inset-left, 0px));
    right: max(clamp(12px, 3.5vw, 16px), env(safe-area-inset-right, 0px));
    min-height: 100%;
    background: var(--ios-bg-grouped);
    pointer-events: none;
  }
  .mobile-layout__content :deep(.page-push-enter-active) {
    position: relative;
    z-index: 2;
    min-height: 100%;
    background: var(--ios-bg-grouped);
  }
  .mobile-layout__content :deep(.page-pop-enter-active) {
    position: relative;
    z-index: 1;
    min-height: 100%;
    background: var(--ios-bg-grouped);
  }
  /* 返回时旧页保持 absolute 盖在新页上方滑出，绝不覆盖为 relative 导致新旧两页上下堆叠跳闪 */
  .mobile-layout__content :deep(.page-pop-leave-active) {
    z-index: 2;
  }
  .mobile-layout__content {
    position: relative;
  }

  /* Tab 切换：旧页立即退场杜绝重影，新页从 0.9 透明度柔和上浮，零黑屏闪烁 */
  .mobile-layout__content :deep(.page-fade-enter-active) {
    transition:
      opacity 0.14s ease-out,
      transform 0.16s cubic-bezier(0.32, 0.72, 0, 1);
  }
  .mobile-layout__content :deep(.page-fade-leave-active),
  .mobile-layout__content :deep(.page-fade-leave-from),
  .mobile-layout__content :deep(.page-fade-leave-to) {
    display: none !important;
    transition: none !important;
  }
  .mobile-layout__content :deep(.page-fade-enter-from) {
    opacity: 0.9;
    transform: translate3d(0, 3px, 0);
  }

  /* 二级页推入：实底从右滑入，底层轻微视差退后（全程高不透明度杜绝半透明透字与惨白闪烁） */
  .page-push-enter-active,
  .page-push-leave-active {
    will-change: transform, opacity;
    transition:
      transform 0.24s cubic-bezier(0.32, 0.72, 0, 1),
      opacity 0.24s cubic-bezier(0.32, 0.72, 0, 1);
  }
  .page-push-enter-active {
    box-shadow: -8px 0 24px rgb(0 0 0 / 12%);
  }
  .page-push-enter-from {
    transform: translate3d(100%, 0, 0);
    opacity: 1;
  }
  .page-push-leave-to {
    transform: translate3d(-16%, 0, 0);
    opacity: 0.92;
  }

  /* 二级页返回：旧页实底向右滑出，新页在底层平滑复位 */
  .page-pop-enter-active,
  .page-pop-leave-active {
    will-change: transform, opacity;
    transition:
      transform 0.24s cubic-bezier(0.32, 0.72, 0, 1),
      opacity 0.24s cubic-bezier(0.32, 0.72, 0, 1);
  }
  .page-pop-leave-active {
    box-shadow: -8px 0 24px rgb(0 0 0 / 12%);
  }
  .page-pop-enter-from {
    transform: translate3d(-16%, 0, 0);
    opacity: 0.92;
  }
  .page-pop-leave-to {
    transform: translate3d(100%, 0, 0);
    opacity: 1;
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

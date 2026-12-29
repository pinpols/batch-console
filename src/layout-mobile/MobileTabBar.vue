<template>
  <div v-if="tabs.length" class="mobile-tab-bar-wrap">
    <div class="mobile-tab-bar-scrim" aria-hidden="true" />
    <nav
      class="mobile-tab-bar"
      :class="{ 'mobile-tab-bar--compact': compact }"
      role="navigation"
      :aria-label="t('nav.mobileTab.ariaLabel')"
      :style="{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }"
    >
      <span
        v-if="activeIndex >= 0"
        class="mobile-tab-bar__indicator"
        aria-hidden="true"
        :style="indicatorStyle"
      />
      <router-link
        v-for="tab in tabs"
        :key="tab.path"
        :to="tabTarget(tab.path)"
        class="mobile-tab"
        :class="{ 'mobile-tab--active': isActive(tab.path) }"
      >
        <div class="mobile-tab__icon-wrap">
          <el-icon class="mobile-tab__icon">
            <component :is="tab.icon" />
          </el-icon>
          <span
            v-if="badgeOf(tab.path) > 0"
            class="mobile-tab__badge"
            :class="badgeToneClass(tab.path)"
          >
            {{ badgeOf(tab.path) > 99 ? '99+' : badgeOf(tab.path) }}
          </span>
          <span
            v-else-if="tab.path === '/m/ops/summary' && badges.summaryBadge > 0"
            class="mobile-tab__dot"
            aria-hidden="true"
          />
        </div>
        <span class="mobile-tab__label">{{ t(tab.labelKey) }}</span>
      </router-link>
    </nav>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Activity, BarChart3, ClipboardCheck, TriangleAlert } from '@lucide/vue'
  import { useMobileBadgesStore } from '@/stores/mobileBadges'
  import { usePermissionStore } from '@/stores/permission'
  import { mobileMenuAccess } from '@/router/mobileMenuAccess'

  withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

  const route = useRoute()
  const badges = useMobileBadgesStore()
  const permission = usePermissionStore()
  const { t } = useI18n({ useScope: 'global' })

  /**
   * 移动端底部 Tab 设计：**4 主功能 + 应急深链/二级页**
   *
   * 底部仅保留最高频的 4 个主 Tab（概览 / 告警 / 审批 / 作业），单手点按更舒展；
   * Worker 健康状态收敛至概览页内卡片入口，工作流运行 / 文件到达 / 执行日志 / Outbox
   * 均作为二级页与应急深链入口。
   */
  // 每个 Tab 保持单一稳定图标语义，避免切换选中态时图标隐喻突变。
  const allTabs = [
    {
      path: '/m/ops/summary',
      routeName: 'm-ops-summary',
      labelKey: 'nav.mobileTab.summary',
      icon: BarChart3,
    },
    {
      path: '/m/alerts',
      routeName: 'm-alerts',
      labelKey: 'nav.mobileTab.alerts',
      icon: TriangleAlert,
    },
    {
      path: '/m/approvals',
      routeName: 'm-approvals',
      labelKey: 'nav.mobileTab.approvals',
      icon: ClipboardCheck,
    },
    {
      path: '/m/jobs',
      routeName: 'm-jobs',
      labelKey: 'nav.mobileTab.jobs',
      icon: Activity,
    },
  ]

  const tabs = computed(() => {
    const visiblePaths = new Set(
      permission.visibleGroups.flatMap((group) =>
        group.children.map((item) => item.path.split('?')[0]),
      ),
    )
    return allTabs.filter((tab) => visiblePaths.has(mobileMenuAccess[tab.routeName]))
  })

  const isActive = computed(() => (path: string) => route.path.startsWith(path))
  const activeIndex = computed(() => tabs.value.findIndex((tab) => isActive.value(tab.path)))
  const indicatorStyle = computed(() => {
    const count = Math.max(tabs.value.length, 1)
    return {
      width: `calc((100% - 10px) / ${count})`,
      transform: `translate3d(${activeIndex.value * 100}%, 0, 0)`,
    }
  })

  function tabTarget(path: string): string {
    if (path !== '/m/jobs') return path
    // 优先直达失败/部分失败作业（与概览失败卡片口径一致），无失败时再跳 SLA 违约
    if ((badges.failedJobs ?? 0) > 0) return '/m/jobs?statuses=FAILED,PARTIAL_FAILED'
    if ((badges.jobsBadge ?? 0) > 0) return '/m/jobs?slaBreached=1'
    return path
  }

  function badgeOf(path: string): number {
    // 概览页作为首页不重复展示汇总数字角标，仅以轻量圆点提示；数字角标由各具体待办 Tab 承担
    if (path === '/m/approvals') return badges.approvalsBadge ?? 0
    if (path === '/m/alerts') return badges.alertsBadge ?? 0
    // 角标计数与 tabTarget 落点一致：存在失败时显示失败数（红），否则显示 SLA 违约数（琥珀）
    if (path === '/m/jobs') {
      return (badges.failedJobs ?? 0) > 0 ? (badges.failedJobs ?? 0) : (badges.jobsBadge ?? 0)
    }
    return 0
  }

  function badgeToneClass(path: string): string {
    if (path === '/m/alerts') return 'mobile-tab__badge--danger'
    if (path === '/m/jobs') {
      return (badges.failedJobs ?? 0) > 0
        ? 'mobile-tab__badge--danger'
        : 'mobile-tab__badge--warning'
    }
    if (path === '/m/approvals') return 'mobile-tab__badge--warning'
    return ''
  }
</script>

<style scoped>
  /* 底部渐隐遮罩：避免页面内容滚动到悬浮 Dock 下方时透出文字和按钮干扰导航 */
  .mobile-tab-bar-scrim {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    height: calc(76px + env(safe-area-inset-bottom, 0px));
    background: linear-gradient(
      180deg,
      transparent 0%,
      color-mix(in srgb, var(--ios-bg-grouped) 72%, transparent) 38%,
      color-mix(in srgb, var(--ios-bg-grouped) 96%, transparent) 78%,
      var(--ios-bg-grouped) 100%
    );
    pointer-events: none;
    z-index: calc(var(--z-tab-bar) - 1);
  }

  /* 磨砂悬浮胶囊 Dock：增强背景不透明度与模糊度，彻底避免底层内容透字 */
  .mobile-tab-bar {
    position: fixed;
    left: 12px;
    right: 12px;
    bottom: max(8px, calc(env(safe-area-inset-bottom, 0px) - 22px));
    max-width: 368px;
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 2px;
    padding: 4px;
    border-radius: 22px;
    background: var(--m-dock-bg);
    backdrop-filter: var(--m-dock-blur);
    -webkit-backdrop-filter: var(--m-dock-blur);
    border: 1px solid var(--m-liquid-border);
    box-shadow: var(--m-liquid-shadow);
    transition:
      max-width 0.22s cubic-bezier(0.32, 0.72, 0, 1),
      padding 0.22s cubic-bezier(0.32, 0.72, 0, 1),
      transform 0.22s cubic-bezier(0.32, 0.72, 0, 1),
      border-radius 0.22s ease;
    z-index: var(--z-tab-bar);
  }

  .mobile-tab-bar--compact {
    max-width: 296px;
    padding: 4px;
    border-radius: var(--m-radius-pill, 999px);
  }

  /* 液态滑动高亮胶囊：切 Tab 时丝滑平移动画 */
  .mobile-tab-bar__indicator {
    position: absolute;
    top: 4px;
    bottom: 4px;
    left: 4px;
    border-radius: 18px;
    background: color-mix(in srgb, var(--ios-blue) 12%, rgb(255 255 255 / 58%));
    box-shadow:
      inset 0 0.5px 0 rgb(255 255 255 / 88%),
      0 1px 4px color-mix(in srgb, var(--ios-blue) 14%, transparent);
    pointer-events: none;
    z-index: 0;
    will-change: transform;
    transition:
      transform 0.32s cubic-bezier(0.32, 0.72, 0, 1),
      border-radius 0.24s ease;
  }

  .mobile-tab-bar--compact .mobile-tab-bar__indicator {
    top: 4px;
    bottom: 4px;
    left: 4px;
    border-radius: var(--m-radius-pill, 999px);
  }

  :global(html.dark .mobile-tab-bar__indicator) {
    background: color-mix(in srgb, var(--ios-blue) 20%, rgb(255 255 255 / 7%));
    box-shadow: inset 0 0.5px 0 rgb(255 255 255 / 18%);
  }

  .mobile-tab {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    min-height: var(--m-touch-primary, 44px);
    padding: 4px 4px 3px;
    border-radius: 18px;
    color: var(--ios-label-secondary);
    text-decoration: none;
    font-size: 11px;
    letter-spacing: 0.01em;
    font-weight: 500;
    transition:
      color 0.16s ease,
      background 0.16s ease,
      min-height 0.22s ease,
      padding 0.22s ease,
      transform 0.1s ease;
  }

  .mobile-tab-bar--compact .mobile-tab {
    min-height: 40px;
    padding: 6px 4px;
    gap: 0;
    border-radius: var(--m-radius-pill, 999px);
  }

  .mobile-tab:active {
    transform: scale(0.95);
    opacity: 0.75;
  }

  .mobile-tab__icon-wrap {
    position: relative;
    display: inline-flex;
  }

  .mobile-tab__icon {
    font-size: 20px;
    transition: transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .mobile-tab--active .mobile-tab__icon {
    transform: translateY(-1.5px) scale(1.1);
  }

  .mobile-tab__badge {
    position: absolute;
    top: -5px;
    left: calc(50% + 5px);
    min-width: 15px;
    height: 15px;
    padding: 0 4px;
    border-radius: var(--m-radius-pill, 999px);
    background: var(--ios-red);
    color: var(--ios-on-danger);
    font-size: 11px;
    font-weight: 700;
    line-height: 15px;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
    text-align: center;
    box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--ios-bg-elevated) 88%, transparent);
    pointer-events: none;
  }

  .mobile-tab__badge--danger {
    background: var(--ios-red);
    color: var(--ios-on-danger);
  }

  .mobile-tab__badge--warning {
    background: var(--ios-orange);
    color: var(--ios-on-accent);
  }

  .mobile-tab__dot {
    position: absolute;
    top: -1px;
    right: -3px;
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--ios-orange);
    box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--ios-bg-elevated) 88%, transparent);
    pointer-events: none;
  }

  .mobile-tab__label {
    font-weight: 500;
    max-height: 16px;
    overflow: hidden;
    transition:
      max-height 0.2s ease,
      opacity 0.18s ease;
  }

  .mobile-tab-bar--compact .mobile-tab__label {
    max-height: 0;
    opacity: 0;
  }

  .mobile-tab--active {
    color: var(--ios-blue);
  }

  :global(html.dark .mobile-tab.mobile-tab--active) {
    color: var(--ios-blue);
  }

  .mobile-tab--active .mobile-tab__label {
    font-weight: 600;
  }
</style>

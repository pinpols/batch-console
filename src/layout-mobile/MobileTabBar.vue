<template>
  <nav
    v-if="tabs.length"
    class="mobile-tab-bar"
    :class="{ 'mobile-tab-bar--compact': compact }"
    role="navigation"
    :aria-label="t('nav.mobileTab.ariaLabel')"
    :style="{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }"
  >
    <router-link
      v-for="tab in tabs"
      :key="tab.path"
      :to="tab.path"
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
          :class="{ 'mobile-tab__badge--danger': isDangerBadge(tab.path) }"
        >
          {{ badgeOf(tab.path) > 99 ? '99+' : badgeOf(tab.path) }}
        </span>
      </div>
      <span class="mobile-tab__label">{{ t(tab.labelKey) }}</span>
    </router-link>
  </nav>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    Activity,
    BarChart3,
    ClipboardCheck,
    Cpu,
    TriangleAlert,
  } from '@lucide/vue'
  import { useMobileBadgesStore } from '@/stores/mobileBadges'
  import { usePermissionStore } from '@/stores/permission'
  import { mobileMenuAccess } from '@/router/mobileMenuAccess'

  withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

  const route = useRoute()
  const badges = useMobileBadgesStore()
  const permission = usePermissionStore()
  const { t } = useI18n({ useScope: 'global' })

  /**
   * 移动端底部 Tab 设计:**5 主功能 + 5 应急深链**
   *
   * 这里只放最高频的 5 个 Tab(告警 / 审批 / 概览 / 作业 / Worker),刻意保持简洁。
   *
   * 另外 5 个路由(/m/catchup、/m/files、/m/outbox、/m/logs、/m/jobs/:id)在 router
   * 里注册但**不放 Tab**,设计为**应急深链入口**:
   *   - PWA 推送通知点开 → /m/catchup(重定向到审批中心补跑分段)、/m/outbox
   *   - 扫码 / 邮件 / 上游链接 → /m/files、/m/logs
   *   - Tab 点击作业 → drill 到 /m/jobs/:id
   *
   * 这是产品决策,不是遗漏。改动前请先确认是否需要把某条提升为常驻 Tab。
   */
  // 每个 Tab 保持单一稳定图标语义，避免切换选中态时图标隐喻突变。
  const allTabs = [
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
      path: '/m/ops/summary',
      routeName: 'm-ops-summary',
      labelKey: 'nav.mobileTab.summary',
      icon: BarChart3,
    },
    {
      path: '/m/jobs',
      routeName: 'm-jobs',
      labelKey: 'nav.mobileTab.jobs',
      icon: Activity,
    },
    {
      path: '/m/workers',
      routeName: 'm-workers',
      labelKey: 'nav.mobileTab.workers',
      icon: Cpu,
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

  function badgeOf(path: string): number {
    if (path === '/m/approvals') return badges.approvalsBadge
    if (path === '/m/alerts') return badges.alertsBadge
    if (path === '/m/jobs') return badges.jobsBadge
    return 0
  }

  function isDangerBadge(path: string): boolean {
    // 只有真正的待办/告警才显示导航徽章；历史失败数在运维摘要中查看。
    if (path === '/m/alerts') return badges.criticalAlerts > 0 || badges.openAlerts > 0
    return false
  }
</script>

<style scoped>
  /* 液态毛玻璃悬浮胶囊 Dock：紧贴底部安全区、高通透折射 + 顶部高光棱线 */
  .mobile-tab-bar {
    position: fixed;
    left: 14px;
    right: 14px;
    bottom: max(8px, calc(env(safe-area-inset-bottom, 0px) - 18px));
    max-width: 384px;
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 2px;
    padding: 5px;
    border-radius: 26px;
    background: color-mix(in srgb, #ffffff 54%, transparent);
    backdrop-filter: saturate(220%) blur(32px);
    -webkit-backdrop-filter: saturate(220%) blur(32px);
    border: 1px solid rgb(255 255 255 / 78%);
    box-shadow:
      0 8px 28px rgb(15 23 42 / 12%),
      0 2px 6px rgb(15 23 42 / 5%),
      inset 0 1px 0 rgb(255 255 255 / 92%),
      inset 0 -0.5px 0 rgb(15 23 42 / 6%);
    transition:
      max-width 0.24s cubic-bezier(0.32, 0.72, 0, 1),
      padding 0.24s cubic-bezier(0.32, 0.72, 0, 1),
      transform 0.24s cubic-bezier(0.32, 0.72, 0, 1),
      border-radius 0.24s ease;
    z-index: var(--z-tab-bar);
  }

  :global(html.dark .mobile-tab-bar) {
    background: color-mix(in srgb, #141923 56%, transparent);
    border-color: rgb(255 255 255 / 16%);
    box-shadow:
      0 12px 36px rgb(0 0 0 / 54%),
      inset 0 1px 0 rgb(255 255 255 / 20%),
      inset 0 -0.5px 0 rgb(255 255 255 / 6%);
  }

  .mobile-tab-bar--compact {
    max-width: 296px;
    padding: 4px;
    border-radius: 999px;
  }

  .mobile-tab {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 48px;
    padding: 7px 4px 5px;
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
    border-radius: 999px;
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
    transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .mobile-tab--active .mobile-tab__icon {
    transform: translateY(-1px) scale(1.07);
  }

  .mobile-tab__badge {
    position: absolute;
    top: -7px;
    right: -16px;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--ios-red);
    color: var(--ios-on-danger);
    font-size: 9.5px;
    font-weight: 700;
    line-height: 16px;
    letter-spacing: 0;
    text-align: center;
    box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--ios-bg-elevated) 85%, transparent);
    pointer-events: none;
  }

  .mobile-tab__badge--danger {
    background: var(--ios-red);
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
    background: color-mix(in srgb, var(--ios-blue) 12%, rgb(255 255 255 / 55%));
    color: var(--ios-blue);
    box-shadow:
      inset 0 0.5px 0 rgb(255 255 255 / 85%),
      0 1px 3px color-mix(in srgb, var(--ios-blue) 12%, transparent);
  }

  :global(html.dark .mobile-tab.mobile-tab--active) {
    background: color-mix(in srgb, var(--ios-blue) 18%, rgb(255 255 255 / 6%));
    box-shadow: inset 0 0.5px 0 rgb(255 255 255 / 16%);
  }

  .mobile-tab--active .mobile-tab__label {
    font-weight: 600;
  }
</style>

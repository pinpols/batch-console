<template>
  <el-tooltip
    :content="`${t('notificationCenter.title')} (${shortcutLabel})`"
    :disabled="popoverVisible"
    placement="bottom"
    :trigger-keys="[]"
  >
    <span class="notif-center__wrap">
      <el-popover
        v-model:visible="popoverVisible"
        :width="320"
        trigger="click"
        placement="bottom-end"
        popper-class="notif-center__popper"
      >
        <template #reference>
          <button
            type="button"
            class="notif-center__trigger"
            :class="{ 'has-count': total > 0, [`is-${severity}`]: total > 0 }"
            :aria-label="bellAria"
            :aria-expanded="popoverVisible"
          >
            <el-icon class="notif-center__bell"><Bell /></el-icon>
            <span v-if="total > 0" class="notif-center__count">{{ badgeText }}</span>
          </button>
        </template>

        <div class="notif-center" role="region" :aria-label="t('notificationCenter.title')">
          <header class="notif-center__head">
            <span class="notif-center__title">{{ t('notificationCenter.title') }}</span>
          </header>

          <p v-if="!hasItems" class="notif-center__empty">
            {{ t('notificationCenter.empty') }}
          </p>

          <ul v-else class="notif-center__list">
            <li v-if="pendingApprovals > 0">
              <button type="button" class="notif-center__row" @click="go('/approvals')">
                <el-icon class="notif-center__icon"><Stamp /></el-icon>
                <span class="notif-center__label">{{
                  t('notificationCenter.pendingApprovals')
                }}</span>
                <el-tag size="small" type="warning" effect="light">{{ pendingApprovals }}</el-tag>
                <el-icon class="notif-center__chev"><ArrowRight /></el-icon>
              </button>
            </li>
            <li v-if="openAlerts > 0">
              <button
                type="button"
                class="notif-center__row"
                @click="go('/observability/alerts', { status: 'OPEN' })"
              >
                <el-icon class="notif-center__icon" :class="{ 'is-critical': criticalAlerts > 0 }">
                  <Warning />
                </el-icon>
                <span class="notif-center__label">
                  {{ t('notificationCenter.openAlerts') }}
                  <small v-if="criticalAlerts > 0" class="notif-center__critical">
                    {{ t('notificationCenter.criticalSuffix', { n: criticalAlerts }) }}
                  </small>
                </span>
                <el-tag
                  size="small"
                  :type="criticalAlerts > 0 ? 'danger' : 'warning'"
                  effect="light"
                  >{{ openAlerts }}</el-tag
                >
                <el-icon class="notif-center__chev"><ArrowRight /></el-icon>
              </button>
            </li>
            <!-- failedJobs 是历史终态失败数，不是待处理队列；保留入口，但不计入铃铛待办徽章。 -->
            <li v-if="failedJobs > 0">
              <button
                type="button"
                class="notif-center__row"
                @click="
                  go(ROUTE_PATHS.jobInstances, { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' })
                "
              >
                <el-icon class="notif-center__icon is-critical"><CircleClose /></el-icon>
                <span class="notif-center__label">{{ t('notificationCenter.failedJobs') }}</span>
                <el-tag size="small" type="danger" effect="light">{{ failedJobs }}</el-tag>
                <el-icon class="notif-center__chev"><ArrowRight /></el-icon>
              </button>
            </li>
          </ul>

          <footer class="notif-center__foot">
            <el-button text type="primary" size="small" @click="go(ROUTE_PATHS.opsSummary)">
              {{ t('notificationCenter.viewOpsSummary') }}
            </el-button>
          </footer>
        </div>

        <!-- 屏幕阅读器实时播报待处理总数 -->
        <span class="sr-only" aria-live="polite">{{
          total > 0 ? t('notificationCenter.srSummary', { n: total }) : ''
        }}</span>
      </el-popover>
    </span>
  </el-tooltip>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import { computed, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { formatShortcutLabel, notificationToggleSeq } from '@/composables/useKeyboardShortcuts'
  import {
    Bell,
    Stamp,
    TriangleAlert as Warning,
    CircleX as CircleClose,
    ArrowRight,
  } from '@lucide/vue'

  const props = defineProps<{
    pendingApprovals: number
    openAlerts: number
    criticalAlerts: number
    failedJobs: number
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const popoverVisible = ref(false)
  const shortcutLabel = formatShortcutLabel('alt+n')

  watch(notificationToggleSeq, () => {
    popoverVisible.value = !popoverVisible.value
  })

  // 失败任务是运维摘要中的历史计数，不能与待审批/未关闭告警相加后伪装成待办数量。
  const total = computed(() => props.pendingApprovals + props.openAlerts)
  const badgeText = computed(() => (total.value > 99 ? '99+' : String(total.value)))
  const hasItems = computed(() => total.value > 0 || props.failedJobs > 0)

  const severity = computed<'danger' | 'warning' | 'info'>(() => {
    if (props.criticalAlerts > 0) return 'danger'
    if (total.value > 0) return 'warning'
    return 'info'
  })

  const bellAria = computed(() =>
    total.value > 0
      ? t('notificationCenter.srSummary', { n: total.value })
      : t('notificationCenter.empty'),
  )

  function go(path: string, query?: Record<string, string>) {
    popoverVisible.value = false
    void router.push({ path, query })
  }
</script>

<style scoped>
  .notif-center__wrap {
    display: inline-flex;
    align-items: center;
  }

  /* 顶栏通知触发器：与相邻「中 EN」和主题切换按钮统一高度/边框；有待办时以水平胶囊展示铃铛+计数，不再用角标遮挡铃铛 */
  .notif-center__trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--control-height-md);
    height: var(--control-height-md);
    padding: 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-button);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    cursor: pointer;
    flex-shrink: 0;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .notif-center__trigger.has-count {
    gap: 6px;
    padding: 0 7px 0 9px;
  }

  .notif-center__trigger:hover {
    color: var(--color-text-primary);
    border-color: var(--color-border);
    background: var(--color-bg-card);
  }

  .notif-center__trigger:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .notif-center__bell {
    font-size: 15px;
    flex-shrink: 0;
    transform-origin: 50% 18%;
  }

  .notif-center__trigger:hover .notif-center__bell,
  .notif-center__trigger:focus-visible .notif-center__bell {
    animation: notif-bell-ring 0.58s ease-in-out;
  }

  @keyframes notif-bell-ring {
    0% {
      transform: rotate(0deg);
    }
    15% {
      transform: rotate(16deg);
    }
    32% {
      transform: rotate(-14deg);
    }
    48% {
      transform: rotate(10deg);
    }
    64% {
      transform: rotate(-7deg);
    }
    80% {
      transform: rotate(3deg);
    }
    100% {
      transform: rotate(0deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .notif-center__trigger:hover .notif-center__bell,
    .notif-center__trigger:focus-visible .notif-center__bell {
      animation: none;
    }
  }

  .notif-center__trigger.is-danger .notif-center__bell {
    color: var(--color-danger-text);
  }

  .notif-center__trigger.is-warning .notif-center__bell {
    color: var(--color-warning-text);
  }

  .notif-center__count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 6px;
    border-radius: 999px;
    font-size: 11px;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    line-height: 1;
  }

  .notif-center__trigger.is-danger .notif-center__count {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger-text);
  }

  .notif-center__trigger.is-warning .notif-center__count {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }

  .notif-center__trigger.is-danger:hover {
    border-color: color-mix(in srgb, var(--color-danger) 32%, var(--color-border));
  }

  .notif-center__trigger.is-warning:hover {
    border-color: color-mix(in srgb, var(--color-warning) 36%, var(--color-border));
  }

  .notif-center__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: var(--space-sm, 8px);
    border-bottom: 1px solid var(--color-border-light);
  }

  .notif-center__title {
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .notif-center__empty {
    padding: var(--space-lg, 16px) 0;
    text-align: center;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-sm, 13px);
  }

  .notif-center__list {
    list-style: none;
    margin: var(--space-sm, 8px) 0;
    padding: 0;
  }

  .notif-center__row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: var(--space-sm, 8px) var(--space-xs, 6px);
    border: none;
    background: none;
    cursor: pointer;
    border-radius: var(--radius-sm, 6px);
    color: var(--color-text-primary);
    font-size: var(--font-size-sm, 13px);
    text-align: left;
    transition: background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .notif-center__row :deep(.el-tag) {
    flex: none;
    min-width: 32px;
    justify-content: center;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }

  .notif-center__row:hover {
    background: var(--color-bg-hover);
  }

  .notif-center__icon {
    color: var(--color-warning);
    flex-shrink: 0;
  }

  .notif-center__icon.is-critical {
    color: var(--color-danger);
  }

  .notif-center__label {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .notif-center__critical {
    color: var(--color-danger);
    margin-left: 4px;
  }

  .notif-center__chev {
    color: var(--color-text-placeholder);
    flex-shrink: 0;
    margin-left: 2px;
  }

  .notif-center__foot {
    padding-top: var(--space-sm, 8px);
    border-top: 1px solid var(--color-border-light);
    text-align: center;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
</style>

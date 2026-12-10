<template>
  <el-popover
    :width="320"
    trigger="click"
    placement="bottom-end"
    popper-class="notif-center__popper"
  >
    <template #reference>
      <el-badge
        :value="total"
        :hidden="total === 0"
        :max="99"
        class="notif-center__badge"
        :type="severity"
      >
        <el-button text class="icon-button" :aria-label="bellAria">
          <el-icon><Bell /></el-icon>
        </el-button>
      </el-badge>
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
            <span class="notif-center__label">{{ t('notificationCenter.pendingApprovals') }}</span>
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
            <el-tag size="small" :type="criticalAlerts > 0 ? 'danger' : 'warning'" effect="light">{{
              openAlerts
            }}</el-tag>
            <el-icon class="notif-center__chev"><ArrowRight /></el-icon>
          </button>
        </li>
        <!-- failedJobs 是历史终态失败数，不是待处理队列；保留入口，但不计入铃铛待办徽章。 -->
        <li v-if="failedJobs > 0">
          <button
            type="button"
            class="notif-center__row"
            @click="
              go('/monitor/job-instances', { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' })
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
        <el-button text type="primary" size="small" @click="go('/ops/summary')">
          {{ t('notificationCenter.viewOpsSummary') }}
        </el-button>
      </footer>
    </div>

    <!-- 屏幕阅读器实时播报待处理总数 -->
    <span class="sr-only" aria-live="polite">{{
      total > 0 ? t('notificationCenter.srSummary', { n: total }) : ''
    }}</span>
  </el-popover>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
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

  // 失败任务是运维摘要中的历史计数，不能与待审批/未关闭告警相加后伪装成待办数量。
  const total = computed(() => props.pendingApprovals + props.openAlerts)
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
    void router.push({ path, query })
  }
</script>

<style scoped>
  .notif-center__badge {
    position: relative;
    display: inline-flex;
    align-items: center;
  }

  .notif-center__badge:has(.el-badge__content) {
    margin-right: 10px;
  }

  .notif-center__badge :deep(.el-badge__content) {
    z-index: 1;
    top: 1px;
    right: 0;
    min-width: 15px;
    height: 15px;
    padding: 0 4px;
    border: 0;
    border-radius: 999px;
    font-size: 9.5px;
    font-family: var(--font-mono);
    font-weight: 700;
    line-height: 15px;
    transform: translate(36%, -22%);
    transform-origin: top right;
    box-shadow: 0 0 0 1.5px var(--layout-header-bg);
  }

  .notif-center__badge :deep(.el-badge__content--warning) {
    /* 角标只用 10px 粗体，必须显式压深底色才满足 4.5:1 */
    background-color: var(--el-color-warning-dark-2);
    color: var(--color-on-warning);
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

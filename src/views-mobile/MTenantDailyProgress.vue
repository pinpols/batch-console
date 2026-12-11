<template>
  <section v-if="tenant.tenantId" class="m-card m-daily" :aria-label="t('dailyProgress.title')">
    <div class="m-daily__heading">
      <div class="m-daily__title-wrap">
        <h2>{{ t('dailyProgress.title') }}</h2>
        <span class="m-daily__date-pill">{{ bizDate }}</span>
      </div>
      <LiveStatusBadge :status="status" :last-refreshed-at="lastRefreshedAt" />
    </div>

    <p v-if="error" class="m-daily__warning" role="status">{{ t('dailyProgress.unavailable') }}</p>

    <template v-if="progress">
      <p v-if="progress.coverage.uncoveredDefinitions" class="m-daily__warning">
        {{
          t('dailyProgress.incomplete', {
            missing: progress.coverage.uncoveredDefinitions,
            total: progress.coverage.scheduledDefinitions,
          })
        }}
      </p>

      <!-- 统一图例列头：全卡只展示一次，按「已结束 / 失败 / 执行中 / 成功」异常优先排列 -->
      <div class="m-daily__legend" aria-hidden="true">
        <span class="m-daily__col-scope" />
        <span class="m-daily__legend-item">{{ t('dailyProgress.ended') }}</span>
        <span class="m-daily__legend-item">
          <i class="m-daily__dot m-daily__dot--danger" />
          {{ t('dailyProgress.failed') }}
        </span>
        <span class="m-daily__legend-item">
          <i class="m-daily__dot m-daily__dot--info" />
          {{ t('dailyProgress.active') }}
        </span>
        <span class="m-daily__legend-item">
          <i class="m-daily__dot m-daily__dot--ok" />
          {{ t('dailyProgress.succeeded') }}
        </span>
      </div>

      <div class="m-daily__rows">
        <div
          v-for="row in rows"
          :key="row.scope"
          class="m-daily__row"
          :class="{ 'm-daily__row--idle': row.total === 0 }"
          :data-scope="row.scope"
        >
          <div class="m-daily__row-grid">
            <div class="m-daily__scope-cell">
              <strong class="m-daily__scope-name">{{ t(`dailyProgress.${row.scope}`) }}</strong>
              <span v-if="row.percentage == null" class="m-daily__pct m-daily__pct--muted">
                {{ t('dailyProgress.unknown') }}
              </span>
            </div>
            <span class="m-daily__num">{{ row.ended }}/{{ row.total }}</span>
            <span class="m-daily__num" :class="{ 'm-daily__num--danger': row.failed > 0 }">
              {{ row.failed }}
            </span>
            <span class="m-daily__num" :class="{ 'm-daily__num--info': row.active > 0 }">
              {{ row.active }}
            </span>
            <span class="m-daily__num" :class="{ 'm-daily__num--ok': row.succeeded > 0 }">
              {{ row.succeeded }}
            </span>
          </div>

          <div v-if="row.percentage != null" class="m-daily__bar-row">
            <el-progress
              class="m-daily__bar"
              :class="barToneClass(row)"
              :percentage="row.percentage"
              :stroke-width="8"
              :show-text="false"
              :aria-label="`${t(`dailyProgress.${row.scope}`)} ${t('dailyProgress.percentage')}`"
            />
            <span class="m-daily__pct m-daily__bar-pct" :class="percentageTone(row)">
              {{ row.percentage }}%
            </span>
          </div>
        </div>
      </div>

      <details class="m-details m-daily__details">
        <summary>{{ t('mobile.summary.scopeHintToggle') }}</summary>
        <p v-if="!progress.coverage.uncoveredDefinitions" class="m-daily__footnote">
          {{
            t(
              progress.coverage.scheduledDefinitions
                ? 'dailyProgress.complete'
                : 'dailyProgress.noSchedules',
            )
          }}
        </p>
        <p class="m-daily__footnote">{{ t('dailyProgress.scopeHint') }}</p>
      </details>
    </template>
    <p v-else-if="loading" class="m-daily__empty">{{ t('common.loading') }}</p>
    <p v-else-if="!error" class="m-daily__empty">{{ t('dailyProgress.noWork') }}</p>
  </section>
</template>

<script setup lang="ts">
  import { computed, onMounted, onUnmounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useTenantStore } from '@/stores/tenant'
  import { useDailyProgress } from '@/composables/useDailyProgress'
  import { dailyProgressRows } from '@/utils/dailyProgress'
  import { todayBusinessDate } from '@/utils/datetime'
  import LiveStatusBadge from '@/components/common/LiveStatusBadge.vue'

  type DailyProgressRow = ReturnType<typeof dailyProgressRows>[number]

  const { t } = useI18n()
  const tenant = useTenantStore()
  const bizDate = ref(todayBusinessDate())
  const { progress, status, loading, error, lastRefreshedAt, refresh } = useDailyProgress(
    () => tenant.tenantId,
    bizDate,
  )
  const rows = computed(() => (progress.value ? dailyProgressRows(progress.value) : []))

  function percentageTone(row: DailyProgressRow) {
    if (row.percentage == null) return 'm-daily__pct--muted'
    if (row.failed > 0) return 'm-daily__pct--danger'
    if (row.percentage >= 100 && row.total > 0) return 'm-daily__pct--ok'
    if (row.active > 0 || row.percentage > 0) return 'm-daily__pct--info'
    return 'm-daily__pct--muted'
  }

  function barToneClass(row: DailyProgressRow) {
    if (row.failed > 0) return 'm-daily__bar--danger'
    if (row.percentage != null && row.percentage >= 100 && row.total > 0) return 'm-daily__bar--ok'
    return ''
  }

  let rollover: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    rollover = setInterval(() => {
      bizDate.value = todayBusinessDate()
    }, 60_000)
  })
  onUnmounted(() => clearInterval(rollover))
  defineExpose({ refresh })
</script>

<style scoped>
  .m-daily {
    margin-bottom: 0;
  }

  .m-daily__heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }

  .m-daily__title-wrap {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    flex-wrap: wrap;
  }

  .m-daily__heading h2 {
    margin: 0;
    font-family:
      'PingFang SC',
      'Hiragino Sans GB',
      'SF Pro Text',
      -apple-system,
      BlinkMacSystemFont,
      'Helvetica Neue',
      sans-serif;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    letter-spacing: 0;
    color: var(--ios-label-primary, var(--color-text-primary));
    text-rendering: optimizeLegibility;
    -webkit-font-smoothing: antialiased;
    text-shadow: 0 1px 0 rgb(255 255 255 / 72%);
  }

  html.dark .m-daily__heading h2 {
    color: color-mix(in srgb, var(--ios-label-primary, var(--color-text-primary)) 96%, white 4%);
    text-shadow: 0 1px 2px rgb(0 0 0 / 42%);
  }

  .m-daily__date-pill {
    padding: 2px 7px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ios-fill) 75%, transparent);
    color: var(--ios-label-secondary);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .m-daily__legend,
  .m-daily__row-grid {
    display: grid;
    grid-template-columns: minmax(106px, 1.45fr) repeat(4, minmax(0, 1fr));
    align-items: center;
    gap: 4px;
  }

  .m-daily__legend {
    padding: 4px 2px 6px;
    border-bottom: 0.5px solid var(--m-border-subtle, var(--ios-separator));
    font-size: 11px;
    color: var(--ios-label-tertiary);
  }

  .m-daily__legend-item {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    white-space: nowrap;
  }

  .m-daily__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    flex-shrink: 0;
  }

  .m-daily__dot--ok {
    background: var(--ios-green);
  }

  .m-daily__dot--danger {
    background: var(--ios-red);
  }

  .m-daily__dot--info {
    background: var(--ios-blue);
  }

  .m-daily__rows {
    display: flex;
    flex-direction: column;
  }

  .m-daily__row {
    padding: 7px 2px;
    border-bottom: 0.5px solid var(--m-border-subtle, var(--ios-separator));
    transition: opacity 0.16s ease;
  }

  .m-daily__row:last-child {
    border-bottom: none;
    padding-bottom: 4px;
  }

  .m-daily__row--idle {
    opacity: 0.58;
  }

  .m-daily__scope-cell {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .m-daily__scope-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--ios-label-primary, var(--color-text-primary));
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .m-daily__pct {
    font-size: 10.5px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .m-daily__pct--muted {
    color: var(--ios-label-tertiary);
  }

  .m-daily__pct--info {
    color: var(--ios-blue);
  }

  .m-daily__pct--ok {
    color: var(--ios-green);
  }

  .m-daily__pct--danger {
    color: var(--ios-red);
  }

  .m-daily__num {
    text-align: center;
    font-size: 13px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--ios-label-secondary);
  }

  .m-daily__num--ok {
    color: var(--ios-green);
  }

  .m-daily__num--danger {
    color: var(--ios-red);
  }

  .m-daily__num--info {
    color: var(--ios-blue);
  }

  .m-daily__bar-row {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: 8px;
  }

  .m-daily__bar {
    flex: 1;
    min-width: 0;
  }

  .m-daily__bar :deep(.el-progress-bar__outer) {
    background-color: rgb(15 23 42 / 9%);
    border: 0.5px solid rgb(15 23 42 / 8%);
    border-radius: 999px;
    box-shadow: inset 0 1px 2px rgb(15 23 42 / 10%);
    overflow: hidden;
  }

  :global(html.dark .m-daily__bar .el-progress-bar__outer) {
    background-color: rgb(148 163 184 / 18%);
    border-color: rgb(148 163 184 / 22%);
    box-shadow: inset 0 1px 2px rgb(0 0 0 / 35%);
  }

  .m-daily__bar :deep(.el-progress-bar__inner) {
    border-radius: 999px;
    background: linear-gradient(90deg, var(--ios-blue) 0%, var(--m-progress-blue-end) 100%);
    box-shadow: 0 0 8px color-mix(in srgb, var(--ios-blue) 45%, transparent);
    transition: width 0.3s cubic-bezier(0.22, 1, 0.36, 1);
  }

  .m-daily__bar--ok :deep(.el-progress-bar__inner) {
    background: linear-gradient(90deg, var(--ios-green) 0%, var(--m-progress-green-end) 100%);
    box-shadow: 0 0 8px color-mix(in srgb, var(--ios-green) 45%, transparent);
  }

  .m-daily__bar--danger :deep(.el-progress-bar__inner) {
    background: linear-gradient(90deg, var(--ios-red) 0%, var(--m-progress-red-end) 100%);
    box-shadow: 0 0 8px color-mix(in srgb, var(--ios-red) 45%, transparent);
  }

  .m-daily__bar-pct {
    flex-shrink: 0;
    min-width: 34px;
    padding: 1px 6px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--ios-fill) 70%, transparent);
    text-align: center;
    font-size: 11px;
  }

  .m-daily__details {
    margin-top: 8px;
    padding: 6px 10px;
  }

  .m-daily__details summary {
    color: var(--ios-label-tertiary, var(--color-text-tertiary));
    font-size: 11.5px;
  }

  .m-daily__footnote {
    margin: 6px 0 0;
    color: var(--ios-label-tertiary, var(--color-text-tertiary));
    font-size: 11px;
    line-height: 1.45;
  }

  .m-daily__warning {
    margin: 0 0 8px;
    padding: 7px 10px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--ios-orange) 12%, transparent);
    color: var(--ios-orange, var(--color-warning));
    font-size: 12px;
    line-height: 1.4;
  }

  .m-daily__empty {
    margin: 8px 0 0;
    font-size: 12.5px;
    color: var(--ios-label-secondary);
  }
</style>

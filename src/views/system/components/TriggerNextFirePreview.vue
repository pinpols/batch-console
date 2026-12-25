<template>
  <el-popover
    v-if="canPreview"
    trigger="hover"
    placement="top"
    :width="352"
    :show-after="140"
    :hide-after="120"
    popper-class="next-fire-popover"
    @before-enter="loadPreview"
  >
    <template #reference>
      <button
        type="button"
        class="next-fire-trigger"
        :class="{ 'is-empty': !nextFireTime }"
        :aria-label="t('triggerList.nextFirePreviewTitle')"
        @focus="loadPreview"
      >
        <Clock :size="13" class="next-fire-trigger__icon" aria-hidden="true" />
        <span class="next-fire-trigger__text">
          <DatetimeText :value="nextFireTime" />
        </span>
      </button>
    </template>

    <div class="next-fire-card">
      <div class="next-fire-card__hd">
        <div class="next-fire-card__title-group">
          <span class="next-fire-card__icon" aria-hidden="true">
            <CalendarClock :size="14" />
          </span>
          <span class="next-fire-card__title">{{ t('triggerList.nextFirePreviewTitle') }}</span>
        </div>
        <span class="next-fire-card__tz">{{ resolvedTimezone }}</span>
      </div>

      <div v-if="humanRule || trimmedExpr" class="next-fire-card__rule">
        <span v-if="humanRule" class="next-fire-card__rule-desc">{{ humanRule }}</span>
        <code class="next-fire-card__rule-expr">{{ trimmedExpr }}</code>
      </div>

      <div v-if="!active" class="next-fire-card__paused" role="note">
        <CirclePause :size="13" class="next-fire-card__paused-icon" aria-hidden="true" />
        <span>{{ t('triggerList.nextFirePreviewPausedNote') }}</span>
      </div>

      <div
        v-if="loading"
        class="next-fire-skeleton"
        :aria-label="t('triggerList.nextFirePreviewLoading')"
      >
        <div v-for="idx in 3" :key="idx" class="next-fire-skeleton__row">
          <span class="next-fire-skeleton__dot" />
          <span class="next-fire-skeleton__bar" />
          <span class="next-fire-skeleton__pill" />
        </div>
      </div>

      <div v-else-if="errorMessage" class="next-fire-state is-error">
        <CircleAlert :size="14" aria-hidden="true" />
        <span>{{ errorMessage }}</span>
      </div>

      <div v-else-if="previewItems.length === 0" class="next-fire-state">
        <span>{{ t('triggerList.nextFirePreviewEmpty') }}</span>
      </div>

      <ol v-else class="next-fire-timeline">
        <li
          v-for="(item, index) in previewItems"
          :key="`${item.iso}-${index}`"
          class="next-fire-row"
          :class="{ 'is-next': index === 0 }"
        >
          <span class="next-fire-row__step" aria-hidden="true">{{ item.step }}</span>
          <div class="next-fire-row__main">
            <span class="next-fire-row__date">{{ item.date }}</span>
            <span v-if="item.clock" class="next-fire-row__clock">{{ item.clock }}</span>
          </div>
          <div class="next-fire-row__meta">
            <span v-if="item.weekday" class="next-fire-row__weekday">{{ item.weekday }}</span>
            <span v-if="item.countdown" class="next-fire-row__countdown">{{ item.countdown }}</span>
          </div>
        </li>
      </ol>
    </div>
  </el-popover>

  <span v-else class="next-fire-plain">
    <DatetimeText :value="nextFireTime" />
  </span>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CircleAlert, CalendarClock, Clock, CirclePause } from '@lucide/vue'
  import cronstrue from 'cronstrue/i18n'
  import 'cronstrue/locales/zh_CN'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import { readDisplayTimezone } from '@/constants/timezone'
  import {
    fetchNextThreeFires,
    formatFutureCountdown,
    formatWeekdayShort,
    splitFormattedDatetime,
    type FormattedFireItem,
  } from './triggerNextFireCache'

  const props = withDefaults(
    defineProps<{
      nextFireTime?: string | null
      scheduleType?: string | null
      scheduleExpression?: string | null
      active?: boolean
    }>(),
    {
      nextFireTime: null,
      scheduleType: null,
      scheduleExpression: null,
      active: true,
    },
  )

  const { t, locale } = useI18n({ useScope: 'global' })

  const trimmedExpr = computed(() => String(props.scheduleExpression ?? '').trim())
  const canPreview = computed(() => {
    if (!trimmedExpr.value) return false
    const scheduleType = String(props.scheduleType ?? '').toUpperCase()
    return !scheduleType || scheduleType === 'CRON'
  })

  const humanRule = computed(() => {
    const expr = trimmedExpr.value
    if (!expr) return ''
    try {
      return cronstrue.toString(expr, {
        locale: locale.value === 'zh-CN' ? 'zh_CN' : 'en',
        use24HourTimeFormat: true,
      })
    } catch {
      return ''
    }
  })

  const loading = ref(false)
  const errorMessage = ref('')
  const nextRuns = ref<string[]>([])
  const previewTimezone = ref<string | null>(null)
  const previewNowMs = ref(Date.now())
  let requestSeq = 0

  const resolvedTimezone = computed(() => previewTimezone.value || readDisplayTimezone())

  const previewItems = computed<FormattedFireItem[]>(() => {
    const tz = resolvedTimezone.value
    const currentLocale = locale.value === 'zh-CN' ? 'zh-CN' : 'en-US'
    return nextRuns.value.slice(0, 3).map((iso, index) => {
      const { date, clock } = splitFormattedDatetime(iso, tz)
      return {
        iso,
        step: String(index + 1).padStart(2, '0'),
        date,
        clock,
        weekday: formatWeekdayShort(iso, currentLocale, tz),
        countdown: formatFutureCountdown(
          iso,
          (key, params) => t(key, params ?? {}),
          previewNowMs.value,
        ),
      }
    })
  })

  watch(trimmedExpr, () => {
    nextRuns.value = []
    errorMessage.value = ''
    previewTimezone.value = null
  })

  async function loadPreview() {
    if (!canPreview.value) return
    const expr = trimmedExpr.value
    const seq = ++requestSeq
    previewNowMs.value = Date.now()
    loading.value = nextRuns.value.length === 0
    errorMessage.value = ''
    try {
      const result = await fetchNextThreeFires(expr)
      if (seq !== requestSeq) return
      if (!result.valid) {
        nextRuns.value = []
        errorMessage.value = result.error || t('triggerList.nextFirePreviewError')
        previewTimezone.value = null
        return
      }
      nextRuns.value = result.nextRuns ?? []
      previewTimezone.value = result.timezone
      previewNowMs.value = Date.now()
    } catch {
      if (seq !== requestSeq) return
      if (nextRuns.value.length === 0) {
        errorMessage.value = t('triggerList.nextFirePreviewError')
      }
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }
</script>

<style>
  .el-popover.el-popper.next-fire-popover {
    padding: 0;
    border-radius: var(--radius-content);
    border: 1px solid color-mix(in srgb, var(--color-border) 88%, var(--color-primary) 12%);
    background: var(--color-bg-elevated);
    box-shadow:
      0 14px 36px rgb(15 23 42 / 18%),
      0 2px 8px rgb(15 23 42 / 8%);
    overflow: hidden;
  }

  html.dark .el-popover.el-popper.next-fire-popover {
    border-color: color-mix(in srgb, var(--color-border) 82%, var(--color-primary) 18%);
    box-shadow:
      0 18px 42px rgb(0 0 0 / 56%),
      0 0 0 1px rgb(255 255 255 / 4%);
  }
</style>

<style scoped>
  .next-fire-plain {
    font-family: var(--font-mono);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    white-space: nowrap;
    color: var(--color-text-secondary);
  }

  .next-fire-trigger {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    padding: 3px 8px;
    margin-left: -8px;
    border: 1px solid transparent;
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color 0.16s ease,
      border-color 0.16s ease,
      color 0.16s ease;
  }

  .next-fire-trigger:hover,
  .next-fire-trigger:focus-visible {
    border-color: color-mix(in srgb, var(--color-primary) 30%, var(--color-border));
    background: color-mix(in srgb, var(--color-primary) 8%, transparent);
    color: var(--color-text-primary);
    outline: none;
  }

  .next-fire-trigger.is-empty {
    color: var(--color-text-tertiary);
  }

  .next-fire-trigger.is-empty .next-fire-trigger__icon {
    opacity: 0.4;
  }

  .next-fire-trigger.is-empty .next-fire-trigger__text {
    border-bottom-color: transparent;
  }

  .next-fire-trigger__icon {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
    transition:
      color 0.16s ease,
      opacity 0.16s ease;
  }

  .next-fire-trigger:hover .next-fire-trigger__icon,
  .next-fire-trigger:focus-visible .next-fire-trigger__icon {
    opacity: 1;
    color: var(--color-primary);
  }

  .next-fire-trigger__text {
    border-bottom: 1px dashed color-mix(in srgb, var(--color-text-tertiary) 45%, transparent);
    line-height: 1.35;
  }

  .next-fire-trigger:hover .next-fire-trigger__text,
  .next-fire-trigger:focus-visible .next-fire-trigger__text {
    border-bottom-color: color-mix(in srgb, var(--color-primary) 60%, transparent);
  }

  .next-fire-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 13px 14px 14px;
  }

  .next-fire-card__hd {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .next-fire-card__title-group {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .next-fire-card__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 7px;
    background: color-mix(in srgb, var(--color-primary) 13%, transparent);
    color: var(--color-primary);
    flex-shrink: 0;
  }

  .next-fire-card__title {
    font-size: 13px;
    font-weight: 650;
    color: var(--color-text-primary);
    letter-spacing: -0.01em;
  }

  .next-fire-card__tz {
    padding: 2px 7px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 11px;
    line-height: 1.4;
    flex-shrink: 0;
  }

  .next-fire-card__rule {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 9px;
    border-radius: 8px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
  }

  .next-fire-card__rule-desc {
    min-width: 0;
    font-size: 11.5px;
    color: var(--color-text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .next-fire-card__rule-expr {
    flex-shrink: 0;
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .next-fire-card__paused {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 9px;
    border-radius: 8px;
    border: 1px solid color-mix(in srgb, var(--color-warning) 30%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 9%, transparent);
    color: var(--color-warning);
    font-size: 11.5px;
    line-height: 1.4;
  }

  .next-fire-card__paused-icon {
    flex-shrink: 0;
  }

  .next-fire-timeline {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .next-fire-timeline::before {
    content: '';
    position: absolute;
    left: 18px;
    top: 18px;
    bottom: 18px;
    width: 1px;
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--color-primary) 45%, var(--color-border)),
      var(--color-border-light)
    );
    pointer-events: none;
  }

  .next-fire-row {
    position: relative;
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) auto;
    align-items: center;
    gap: 9px;
    padding: 7px 9px 7px 7px;
    border-radius: 9px;
    border: 1px solid transparent;
    transition: background-color 0.14s ease;
  }

  .next-fire-row:hover {
    background: color-mix(in srgb, var(--color-text-primary) 4%, transparent);
  }

  .next-fire-row.is-next {
    border-color: color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 8%, transparent);
  }

  .next-fire-row__step {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .next-fire-row.is-next .next-fire-row__step {
    border-color: color-mix(in srgb, var(--color-primary) 55%, transparent);
    /* solid-accent-ok: 22px 下次触发序号圆点 */
    background: var(--color-primary);
    color: var(--color-on-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 18%, transparent);
  }

  .next-fire-row__main {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    white-space: nowrap;
  }

  .next-fire-row__date {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .next-fire-row__clock {
    font-size: 12.5px;
    font-weight: 650;
    color: var(--color-text-primary);
  }

  .next-fire-row.is-next .next-fire-row__date {
    color: var(--color-text-primary);
  }

  .next-fire-row__meta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .next-fire-row__weekday {
    padding: 1px 6px;
    border-radius: 5px;
    background: var(--color-bg-subtle);
    color: var(--color-text-tertiary);
    font-size: 11px;
    line-height: 1.5;
  }

  .next-fire-row__countdown {
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .next-fire-row.is-next .next-fire-row__countdown {
    color: var(--color-primary-text);
    font-weight: 600;
  }

  @media (prefers-reduced-motion: reduce) {
    .next-fire-row {
      transition: none;
    }
  }

  .next-fire-skeleton {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 4px 2px;
  }

  .next-fire-skeleton__row {
    display: grid;
    grid-template-columns: 22px 1fr 64px;
    align-items: center;
    gap: 10px;
  }

  .next-fire-skeleton__dot,
  .next-fire-skeleton__bar,
  .next-fire-skeleton__pill {
    display: block;
    background: color-mix(in srgb, var(--color-text-tertiary) 18%, transparent);
    animation: next-fire-pulse 1.3s ease-in-out infinite;
  }

  .next-fire-skeleton__dot {
    width: 22px;
    height: 22px;
    border-radius: 50%;
  }

  .next-fire-skeleton__bar {
    height: 12px;
    border-radius: 6px;
  }

  .next-fire-skeleton__pill {
    height: 12px;
    border-radius: 999px;
  }

  @keyframes next-fire-pulse {
    0%,
    100% {
      opacity: 0.45;
    }
    50% {
      opacity: 0.9;
    }
  }

  .next-fire-state {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .next-fire-state.is-error {
    color: var(--color-warning);
    background: color-mix(in srgb, var(--color-warning) 9%, transparent);
  }
</style>

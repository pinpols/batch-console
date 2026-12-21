<template>
  <section class="timetable" :aria-label="t('opsToday.timetableTitle')">
    <header class="timetable__head">
      <div v-if="showDatePicker" class="timetable__title">
        <h2>{{ t('opsToday.timetableTitle') }}</h2>
        <div class="timetable__date-picker">
          <label class="sr-only" for="ops-timetable-biz-date">{{ t('dailyProgress.date') }}</label>
          <el-date-picker
            id="ops-timetable-biz-date"
            :model-value="effectiveBizDate"
            type="date"
            size="small"
            value-format="YYYY-MM-DD"
            :clearable="false"
            :aria-label="t('dailyProgress.date')"
            @update:model-value="onDateChange"
          />
          <el-button size="small" @click="onDateChange(todayBusinessDate())">
            {{ t('dailyProgress.today') }}
          </el-button>
        </div>
      </div>

      <div class="timetable__summary">
        <span class="timetable__kpi timetable__kpi--primary">
          {{ t('opsToday.totalRuns', { count: totalPlacedRuns }) }}
        </span>
        <span class="timetable__kpi">
          {{ t('opsToday.laneCount', { count: table.lanes.length }) }}
        </span>
        <span v-if="table.peakConcurrency > 0" class="timetable__kpi">
          {{ t('opsTimetableExtra.concurrencyPeak', { peak: table.peakConcurrency }) }}
        </span>
        <span v-if="table.slaMarkedCount > 0" class="timetable__sla-legend">
          <i class="timetable__sla-legend-tick" aria-hidden="true" />
          {{ t('opsTimetableExtra.slaLegendMarker') }}
        </span>
        <span class="timetable__hint">{{ t('opsToday.clickBarHint') }}</span>
      </div>

      <!-- 可交互状态筛选胶囊：点击高亮对应状态时间段，再次点击取消；跳转入口并入同行，省掉独立底栏 -->
      <div class="timetable__head-right">
        <ul class="timetable__legend">
          <li v-for="item in legend" :key="item.tone">
            <button
              type="button"
              class="timetable__legend-pill"
              :class="{
                'is-active': selectedTone === item.tone,
                'is-zero': item.count === 0,
              }"
              :disabled="item.count === 0"
              @click="toggleTone(item.tone)"
            >
              <i :class="`tone-${item.tone}`" aria-hidden="true" />
              <span>{{ item.label }}</span>
              <span v-if="item.count" class="timetable__legend-count">{{ item.count }}</span>
            </button>
          </li>
        </ul>
        <JumpLinkChip :to="instancesRoute">{{ t('opsToday.openInstances') }}</JumpLinkChip>
      </div>
    </header>

    <div v-if="loadError" class="timetable__state">
      {{ t('opsToday.loadFailed') }}
      <el-button size="small" @click="refresh">{{ t('opsToday.retry') }}</el-button>
    </div>
    <div
      v-else-if="!loading && table.lanes.length === 0"
      class="timetable__state timetable__state--empty"
    >
      <CalendarClock :size="28" class="timetable__state-icon" aria-hidden="true" />
      <span>{{ t('opsToday.empty') }}</span>
    </div>
    <div v-else class="timetable__stage" :class="{ 'is-loading': loading }">
      <div class="timetable__board">
        <!-- 贯穿轨道的垂直小时网格线，与底部时间刻度精准对齐 -->
        <div class="timetable__grid" aria-hidden="true">
          <span
            v-for="tick in table.ticks"
            :key="tick.label"
            class="timetable__grid-line"
            :style="{ left: `${tick.percent}%` }"
          />
        </div>

        <!-- A2: 24 小时并发密度迷你柱条，与下方泳道时间轴 1:1 像素对齐 -->
        <div v-if="table.peakConcurrency > 0" class="timetable__density">
          <div class="timetable__density-meta">
            <span class="timetable__density-label">{{
              t('opsTimetableExtra.concurrencyLabel')
            }}</span>
            <span class="timetable__density-peak">{{ table.peakConcurrency }}</span>
          </div>
          <div class="timetable__density-track">
            <el-tooltip
              v-for="bucket in table.hourlyConcurrency"
              :key="bucket.hour"
              placement="top"
              :show-after="80"
              :content="
                t('opsTimetableExtra.concurrencyTooltip', {
                  range: bucket.rangeLabel,
                  active: bucket.activeCount,
                  started: bucket.startedCount,
                  failed: bucket.failedCount,
                })
              "
            >
              <div
                class="timetable__density-col"
                :style="{ left: `${bucket.leftPercent}%`, width: `${bucket.widthPercent}%` }"
              >
                <span
                  v-if="bucket.activeCount > 0"
                  class="timetable__density-bar"
                  :class="{ 'has-danger': bucket.failedCount > 0 }"
                  :style="{ height: `${densityBarHeight(bucket.activeCount)}%` }"
                />
              </div>
            </el-tooltip>
          </div>
        </div>

        <div v-for="lane in table.lanes" :key="lane.key" class="timetable__lane">
          <div class="timetable__lane-meta">
            <span class="timetable__lane-badge" :title="laneLabel(lane.key)">
              <i
                v-if="laneHasFailure(lane.segments)"
                class="timetable__lane-alert"
                aria-hidden="true"
              />
              {{ laneLabel(lane.key) }}
            </span>
            <span class="timetable__lane-count">{{ lane.segments.length }}</span>
          </div>

          <div class="timetable__track">
            <span class="timetable__track-guide" aria-hidden="true" />
            <el-tooltip
              v-for="segment in lane.segments"
              :key="segment.id"
              placement="top"
              :show-after="120"
              :trigger-keys="[]"
            >
              <template #content>
                <div class="tt-tip">
                  <div class="tt-tip__head">
                    <strong>{{ segment.jobCode }}</strong>
                    <span class="tt-tip__status" :class="`tt-tip__status--${segment.tone}`">
                      {{ statusLabel(segment.status) }}
                    </span>
                  </div>
                  <div class="tt-tip__time">
                    {{ fmtClockTime(segment.startedAt) }} →
                    {{
                      segment.finishedAt
                        ? fmtClockTime(segment.finishedAt)
                        : t('opsToday.segmentRunning')
                    }}
                  </div>
                  <div v-if="segmentDurationText(segment)" class="tt-tip__dur">
                    {{ t('opsToday.duration', { duration: segmentDurationText(segment) }) }}
                  </div>
                  <div v-if="segment.deadlineAt" class="tt-tip__sla">
                    <span>
                      {{
                        t('opsTimetableExtra.slaDeadlineLabel', {
                          time: fmtClockTime(segment.deadlineAt),
                        })
                      }}
                    </span>
                    <span
                      class="tt-tip__sla-badge"
                      :class="segment.slaBreached ? 'is-breached' : 'is-ontime'"
                    >
                      {{
                        segment.slaBreached
                          ? t('opsTimetableExtra.slaBreachedTag')
                          : t('opsTimetableExtra.slaOnTimeTag')
                      }}
                    </span>
                  </div>
                </div>
              </template>
              <button
                type="button"
                class="timetable__segment"
                :class="[
                  `tone-${segment.tone}`,
                  {
                    'is-dimmed': selectedTone !== null && selectedTone !== segment.tone,
                    'is-live': segment.tone === 'running',
                  },
                ]"
                :style="{ left: `${segment.left}%`, width: `${segment.width}%` }"
                :aria-label="segmentLabel(segment)"
                @click="openInstance(segment.id)"
              >
                <span v-if="segment.width >= 5.5" class="timetable__segment-label">
                  {{ segment.jobCode }}
                </span>
              </button>
            </el-tooltip>
            <template v-for="segment in lane.segments" :key="`sla-${segment.id}`">
              <span
                v-if="segment.deadlinePercent != null"
                class="timetable__sla-marker"
                :class="{
                  'is-breached': segment.slaBreached,
                  'is-dimmed': selectedTone !== null && selectedTone !== segment.tone,
                }"
                :style="{ left: `${segment.deadlinePercent}%` }"
                :title="
                  t('opsTimetableExtra.slaDeadlineLabel', {
                    time: fmtClockTime(segment.deadlineAt),
                  })
                "
                aria-hidden="true"
              />
            </template>
          </div>
        </div>

        <div class="timetable__overlay" aria-hidden="true">
          <div
            v-if="table.nowPercent != null"
            class="timetable__now"
            :class="{ 'is-near-end': table.nowPercent > 86 }"
            :style="{ left: `${table.nowPercent}%` }"
          >
            <span class="timetable__now-badge">
              <i class="timetable__now-dot" />
              {{ t('opsToday.now', { time: nowLabel }) }}
            </span>
          </div>
        </div>

        <div class="timetable__axis" aria-hidden="true">
          <span
            v-for="tick in table.ticks"
            :key="tick.label"
            :style="{ left: `${tick.percent}%` }"
            >{{ tick.label }}</span
          >
        </div>
      </div>
    </div>

    <footer v-if="truncatedTotal || table.notStarted" class="timetable__foot">
      <span v-if="truncatedTotal" class="timetable__foot-note">
        {{ t('opsToday.truncated', { shown: instances.length, total: truncatedTotal }) }}
      </span>
      <span v-if="table.notStarted" class="timetable__foot-note">
        {{ t('opsToday.notStarted', { count: table.notStarted }) }}
      </span>
    </footer>
  </section>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import { computed, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { CalendarClock } from '@lucide/vue'
  import JumpLinkChip from '@/components/common/JumpLinkChip.vue'
  import { instanceApi } from '@/api/instance'
  import { resolveStatusMeta } from '@/components/common/statusTagResolve'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantStore } from '@/stores/tenant'
  import type { ConsoleJobInstanceResponse } from '@/types/console-api'
  import { businessDayStartMs, fmtClockTime, todayBusinessDate } from '@/utils/datetime'
  import { buildTimetable, type TimetableSegment, type TimetableTone } from '@/utils/timetable'

  const PAGE_LIMIT = 200

  const props = defineProps<{
    bizDate?: string
  }>()
  const emit = defineEmits<{
    'update:bizDate': [value: string]
  }>()

  const { t, te } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const tenant = useTenantStore()

  const showDatePicker = computed(() => props.bizDate === undefined)
  const internalBizDate = ref(todayBusinessDate())
  const effectiveBizDate = computed(() => props.bizDate ?? internalBizDate.value)
  const nowMs = ref(Date.now())
  const instances = ref<ConsoleJobInstanceResponse[]>([])
  const truncatedTotal = ref(0)
  const loading = ref(false)
  const loadError = ref(false)
  const selectedTone = ref<TimetableTone | null>(null)
  let requestSeq = 0

  function toggleTone(tone: TimetableTone) {
    selectedTone.value = selectedTone.value === tone ? null : tone
  }

  function onDateChange(next: string | null) {
    if (!next) return
    if (props.bizDate !== undefined) {
      emit('update:bizDate', next)
    } else {
      internalBizDate.value = next
      void refresh()
    }
  }

  async function refresh() {
    const tenantId = tenant.tenantId
    if (!tenantId) return
    const seq = ++requestSeq
    if (props.bizDate === undefined) {
      internalBizDate.value = todayBusinessDate()
    }
    const targetBizDate = effectiveBizDate.value
    loading.value = true
    loadError.value = false
    selectedTone.value = null
    try {
      const page = await instanceApi.list({
        tenantId,
        bizDate: targetBizDate,
        page: 1,
        pageSize: PAGE_LIMIT,
      })
      // 切租户或重复刷新时丢弃旧响应
      if (seq !== requestSeq) return
      instances.value = page.records
      truncatedTotal.value = page.total > page.records.length ? page.total : 0
      nowMs.value = Date.now()
    } catch {
      if (seq === requestSeq) loadError.value = true
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    () => props.bizDate,
    (next, prev) => {
      if (next && next !== prev) void refresh()
    },
  )

  useTenantReload(refresh)
  defineExpose({ refresh, loading })

  const table = computed(() =>
    buildTimetable(instances.value, {
      dayStartMs: businessDayStartMs(effectiveBizDate.value),
      nowMs: nowMs.value,
    }),
  )

  const totalPlacedRuns = computed(() =>
    table.value.lanes.reduce((sum, lane) => sum + lane.segments.length, 0),
  )

  const nowLabel = computed(() => fmtClockTime(nowMs.value, undefined, false))

  const legend = computed(() => {
    const counts = new Map<TimetableTone, number>()
    for (const lane of table.value.lanes) {
      for (const segment of lane.segments) {
        counts.set(segment.tone, (counts.get(segment.tone) ?? 0) + 1)
      }
    }
    const items: { tone: TimetableTone; key: string }[] = [
      { tone: 'success', key: 'legendSuccess' },
      { tone: 'danger', key: 'legendFailed' },
      { tone: 'running', key: 'legendRunning' },
      { tone: 'warning', key: 'legendWaiting' },
      { tone: 'idle', key: 'legendOther' },
    ]
    return items.map((item) => ({
      tone: item.tone,
      label: t(`opsToday.${item.key}`),
      count: counts.get(item.tone) ?? 0,
    }))
  })

  const instancesRoute = ROUTE_PATHS.jobInstances

  function laneLabel(key: string) {
    return key || t('opsToday.laneUngrouped')
  }

  function laneHasFailure(segments: readonly TimetableSegment[]) {
    return segments.some((segment) => segment.tone === 'danger')
  }

  function statusLabel(status: string) {
    return resolveStatusMeta(status, 'instance', null, '', {
      exists: (key) => te(key),
      translate: (key) => t(key),
    }).label
  }

  function segmentDurationText(segment: TimetableSegment): string {
    const startMs = Date.parse(segment.startedAt)
    const endMs = segment.finishedAt ? Date.parse(segment.finishedAt) : nowMs.value
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return ''
    const totalSec = Math.floor((endMs - startMs) / 1000)
    if (totalSec < 60) return `${totalSec}s`
    const mins = Math.floor(totalSec / 60)
    const secs = totalSec % 60
    if (mins < 60) return secs ? `${mins}m ${secs}s` : `${mins}m`
    const hrs = Math.floor(mins / 60)
    const remMins = mins % 60
    return remMins ? `${hrs}h ${remMins}m` : `${hrs}h`
  }

  function segmentLabel(segment: TimetableSegment) {
    return t('opsToday.segmentLabel', {
      job: segment.jobCode,
      status: statusLabel(segment.status),
      start: fmtClockTime(segment.startedAt),
      end: segment.finishedAt ? fmtClockTime(segment.finishedAt) : t('opsToday.segmentRunning'),
    })
  }

  function openInstance(id: number) {
    void router.push(`/monitor/job-instances/${id}`)
  }

  function densityBarHeight(activeCount: number) {
    const peak = table.value.peakConcurrency
    if (peak <= 0 || activeCount <= 0) return 0
    return Math.max(14, Math.round((activeCount / peak) * 100))
  }
</script>

<style scoped src="./BusinessDayTimetable.css"></style>

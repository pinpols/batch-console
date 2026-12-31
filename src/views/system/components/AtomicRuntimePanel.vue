<template>
  <section
    v-if="showPanel"
    class="atomic-runtime"
    :class="{ 'atomic-runtime--compact': cards.length === 0 && !loading }"
    data-testid="atomic-runtime-panel"
  >
    <div class="atomic-runtime__head">
      <div class="atomic-runtime__title-group">
        <h3 class="atomic-runtime__title">{{ t('atomicRuntime.title') }}</h3>
        <el-tooltip
          :content="t('atomicRuntime.scope')"
          placement="right"
          :show-after="120"
          :trigger-keys="[]"
        >
          <button
            type="button"
            class="atomic-runtime__info-btn"
            :aria-label="t('atomicRuntime.scope')"
          >
            <Info :size="14" aria-hidden="true" />
          </button>
        </el-tooltip>
        <span
          v-if="canRead && !loading && loadError"
          class="atomic-runtime__unavailable-pill atomic-runtime__unavailable-pill--error"
          role="alert"
        >
          <span class="atomic-runtime__status-dot is-error" aria-hidden="true" />
          <span>{{ t('atomicRuntime.loadError') }}</span>
        </span>
        <span
          v-else-if="canRead && !loading && runtime && !runtime.available"
          class="atomic-runtime__unavailable-pill"
          role="status"
        >
          <span class="atomic-runtime__status-dot" aria-hidden="true" />
          <span>{{ unavailableText }}</span>
        </span>
      </div>

      <div class="atomic-runtime__head-right">
        <span v-if="canRead && runtime?.available" class="atomic-runtime__meta-pill">
          {{
            t('atomicRuntime.worker', {
              code: runtime.workerCode || t('atomicRuntime.unknown'),
              type: runtime.workerType || t('atomicRuntime.unknown'),
            })
          }}
        </span>
        <span v-if="canRead && readAt" class="atomic-runtime__meta-time">
          {{ t('atomicRuntime.readAt') }} <DatetimeText :value="readAt" />
        </span>
        <el-tooltip :content="t('common.refresh')" placement="top" :trigger-keys="[]">
          <el-button
            size="small"
            class="query-icon-btn"
            :class="{ 'is-refresh-spinning': refreshSpinning }"
            :icon="RefreshCw"
            :aria-busy="refreshSpinning"
            :aria-label="t('common.refresh')"
            @click="onRefresh"
          />
        </el-tooltip>
      </div>
    </div>

    <div
      v-if="cards.length > 0"
      class="atomic-runtime__grid"
      role="tablist"
      :aria-label="t('atomicTaskTypeCenter.introTitle')"
    >
      <button
        v-for="card in cards"
        :key="card.taskType"
        type="button"
        role="tab"
        class="atomic-runtime__tile"
        :class="{
          'is-active': activeType === card.taskType,
          'is-on': card.enabled === true,
          'is-off': card.enabled === false,
          'atomic-runtime__tile--wide': card.taskType === 'http' || card.details.length >= 3,
        }"
        :aria-selected="activeType === card.taskType"
        :aria-label="card.label"
        @click="emit('select', card.taskType)"
      >
        <div class="atomic-runtime__tile-head">
          <span class="atomic-runtime__executor">{{ card.label }}</span>
          <div class="atomic-runtime__tile-badges">
            <span v-if="card.defaultDisabled" class="atomic-runtime__default-off">
              {{ t('atomicTaskTypeCenter.tagDefaultDisabled') }}
            </span>
            <span
              v-if="card.hasRuntime"
              class="atomic-runtime__status"
              :class="
                card.enabled === true ? 'is-on' : card.enabled === false ? 'is-off' : 'is-unknown'
              "
            >
              <span class="atomic-runtime__status-dot" aria-hidden="true" />
              {{
                t(
                  card.enabled === true
                    ? 'atomicRuntime.on'
                    : card.enabled === false
                      ? 'atomicRuntime.off'
                      : 'atomicRuntime.unknown',
                )
              }}
            </span>
          </div>
        </div>

        <ul v-if="card.details.length > 0" class="atomic-runtime__gates">
          <li v-for="detail in card.details" :key="detail.key" class="atomic-runtime__gate-item">
            <span class="atomic-runtime__gate-key">{{
              t(`atomicRuntime.fields.${detail.key}`)
            }}</span>
            <span class="atomic-runtime__gate-val">{{ detailText(detail) }}</span>
          </li>
        </ul>
        <div v-else class="atomic-runtime__fallback-meta">
          <span>{{ t('atomicTaskTypeCenter.sectionParameters') }} {{ card.paramCount }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ t('atomicTaskTypeCenter.sectionSecurity') }} {{ card.gateCount }}</span>
        </div>
      </button>
    </div>

    <div v-else-if="loading" class="atomic-runtime__grid" aria-hidden="true">
      <div
        v-for="n in 4"
        :key="n"
        class="atomic-runtime__tile atomic-runtime__tile--placeholder"
        :class="{ 'atomic-runtime__tile--wide': n === 4 }"
      >
        <el-skeleton :rows="1" animated />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { Info, RefreshCw } from '@lucide/vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { getAtomicRuntimeStatus, type AtomicRuntimeStatus } from '@/api/atomicRuntime'
  import type { AtomicTaskTypeSchema } from '@/api/atomicTaskTypes'
  import { usePermission } from '@/composables/usePermission'
  import { useRefreshSpin } from '@/composables/useRefreshSpin'
  import {
    atomicRuntimeRows,
    type RuntimeDetail,
    type RuntimeExecutorRow,
  } from '../atomicRuntimeModel'
  import DatetimeText from '@/components/common/DatetimeText.vue'

  const props = withDefaults(
    defineProps<{
      schemas?: AtomicTaskTypeSchema[]
      activeType?: string
    }>(),
    {
      schemas: () => [],
      activeType: '',
    },
  )

  const emit = defineEmits<{
    refresh: []
    select: [taskType: string]
  }>()

  const { t, te } = useI18n({ useScope: 'global' })
  const { hasPermission } = usePermission()
  const canRead = computed(
    () => hasPermission(AUTHORITY_ROLES.ADMIN) || hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )
  const showPanel = computed(() => canRead.value || props.schemas.length > 0)

  const loading = ref(false)
  const { spinning: refreshSpinning, triggerSpin: triggerRefreshSpin } = useRefreshSpin(
    () => loading.value,
  )
  const loadError = ref(false)
  const runtime = ref<AtomicRuntimeStatus | null>(null)
  const readAt = ref<string | null>(null)
  const runtimeRows = computed(() => atomicRuntimeRows(runtime.value))

  // 将后端 schema.taskType（snake_case）与 runtime executor key（camelCase）稳定映射
  const TASK_TYPE_TO_EXECUTOR: Record<string, string> = {
    sql: 'sql',
    stored_proc: 'storedProc',
    shell: 'shell',
    http: 'http',
  }
  const EXECUTOR_TO_TASK_TYPE: Record<string, string> = {
    sql: 'sql',
    storedProc: 'stored_proc',
    shell: 'shell',
    http: 'http',
  }

  interface UnifiedExecutorCard {
    taskType: string
    label: string
    defaultDisabled: boolean
    hasRuntime: boolean
    enabled: boolean | null
    details: RuntimeDetail[]
    paramCount: number
    gateCount: number
  }

  function tOr(key: string, fallback: string): string {
    return te(key) ? t(key) : fallback
  }

  const cards = computed<UnifiedExecutorCard[]>(() => {
    const rowByExecutor = new Map<string, RuntimeExecutorRow>()
    for (const row of runtimeRows.value) {
      rowByExecutor.set(row.executor, row)
    }

    if (props.schemas.length > 0) {
      return props.schemas.map((schema) => {
        const execKey = TASK_TYPE_TO_EXECUTOR[schema.taskType] ?? schema.taskType
        const runtimeRow = rowByExecutor.get(execKey)
        return {
          taskType: schema.taskType,
          label: tOr(`atomicTaskTypeCenter.typeLabel.${schema.taskType}`, schema.displayName),
          defaultDisabled: !schema.enabledByDefault,
          hasRuntime: Boolean(runtimeRow),
          enabled: runtimeRow?.enabled ?? null,
          details: runtimeRow?.details ?? [],
          paramCount: schema.parameters.length,
          gateCount: schema.securityGates.length,
        }
      })
    }

    return runtimeRows.value.map((row) => {
      const taskType = EXECUTOR_TO_TASK_TYPE[row.executor] ?? row.executor
      return {
        taskType,
        label: tOr(
          `atomicTaskTypeCenter.typeLabel.${taskType}`,
          t(`atomicRuntime.executors.${row.executor}`),
        ),
        defaultDisabled: false,
        hasRuntime: true,
        enabled: row.enabled,
        details: row.details,
        paramCount: 0,
        gateCount: 0,
      }
    })
  })

  const unavailableText = computed(() => {
    const key =
      runtime.value?.unavailableReason === 'batch.console.atomic-worker.enabled=false'
        ? 'disabled'
        : runtime.value?.unavailableReason === 'atomic worker unreachable'
          ? 'unreachable'
          : runtime.value?.unavailableReason === 'empty response from atomic worker'
            ? 'empty'
            : 'other'
    return t(`atomicRuntime.unavailable.${key}`)
  })

  function detailText(detail: RuntimeDetail) {
    if (detail.value == null || detail.value === 'unknown') return t('atomicRuntime.unknown')
    if (detail.value === 'n/a') return t('atomicRuntime.notApplicable')
    if (detail.source)
      return ['explicit', 'prod-default', 'dev-default', 'absent'].includes(String(detail.value))
        ? t(`atomicRuntime.sources.${detail.value}`)
        : t('atomicRuntime.unknown')
    if (typeof detail.value === 'boolean') return t(detail.value ? 'common.yes' : 'common.no')
    return detail.value
  }

  let sequence = 0
  async function load() {
    const version = ++sequence
    loadError.value = false
    if (!canRead.value) {
      runtime.value = null
      readAt.value = null
      loading.value = false
      return
    }
    loading.value = true
    try {
      const response = await getAtomicRuntimeStatus()
      if (version === sequence && canRead.value) {
        runtime.value = response
        readAt.value = new Date().toISOString()
      }
    } catch {
      if (version === sequence) {
        runtime.value = null
        loadError.value = true
      }
    } finally {
      if (version === sequence) loading.value = false
    }
  }

  function onRefresh() {
    triggerRefreshSpin()
    void load()
    emit('refresh')
  }

  watch(canRead, load, { immediate: true })
  onBeforeUnmount(() => {
    ++sequence
  })
</script>

<style scoped>
  .atomic-runtime {
    flex: 0 0 auto;
    padding: 7px 10px 8px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--surface-recessed);
  }

  .atomic-runtime--compact {
    padding: 5px 10px;
  }

  .atomic-runtime__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 10px;
    margin-bottom: 6px;
  }

  .atomic-runtime--compact .atomic-runtime__head {
    margin-bottom: 0;
  }

  .atomic-runtime__title-group {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .atomic-runtime__unavailable-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 22px;
    padding: 2px 9px;
    border-radius: var(--radius-pill);
    font-size: 12px;
    font-weight: 500;
    color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 12%, transparent);
    border: 1px solid color-mix(in srgb, var(--color-warning) 28%, transparent);
  }

  .atomic-runtime__unavailable-pill .atomic-runtime__status-dot {
    background: var(--color-warning);
  }

  .atomic-runtime__title {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .atomic-runtime__info-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color 0.15s ease,
      background-color 0.15s ease;
  }

  .atomic-runtime__info-btn:hover {
    color: var(--color-primary);
    background: var(--color-primary-soft);
  }

  .atomic-runtime__info-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--button-focus-ring);
  }

  .atomic-runtime__unavailable-pill--error {
    color: var(--color-danger-text);
    border-color: color-mix(in srgb, var(--color-danger) 28%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 7%, var(--color-bg-card));
  }

  .atomic-runtime__status-dot.is-error {
    background: var(--color-danger);
  }

  .atomic-runtime__head-right {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    flex: 1 1 auto;
    gap: 8px;
  }

  .atomic-runtime__meta-pill {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 9px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    background: var(--color-bg-card);
    font-family: var(--font-mono);
    font-size: 11.5px;
    color: var(--color-text-secondary);
  }

  .atomic-runtime__meta-time {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  /* 4 张执行器门控卡合二为一：点击即切换下方工作台，彻底消除下方重复 4-Tab 工具条 */
  .atomic-runtime__grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .atomic-runtime__tile {
    flex: 1 1 175px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 4px;
    min-height: 64px;
    padding: 6px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-md);
    background: var(--color-bg-card);
    min-width: 0;
    text-align: left;
    font: inherit;
    color: inherit;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .atomic-runtime__tile--placeholder {
    height: 64px;
    cursor: default;
    justify-content: center;
    pointer-events: none;
  }

  .atomic-runtime__tile:hover {
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 2.5%, var(--color-bg-card));
  }

  .atomic-runtime__tile:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--button-focus-ring);
  }

  .atomic-runtime__tile.is-active {
    border-color: color-mix(in srgb, var(--color-primary) 58%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-card));
    box-shadow:
      0 1px 2px color-mix(in srgb, var(--color-primary) 10%, transparent),
      inset 0 2px 0 var(--color-primary);
  }

  .atomic-runtime__tile--wide {
    flex: 1.65 1 280px;
  }

  .atomic-runtime__tile-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    min-width: 0;
  }

  .atomic-runtime__executor {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .atomic-runtime__tile.is-active .atomic-runtime__executor {
    color: var(--color-primary-text);
  }

  .atomic-runtime__tile-badges {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-shrink: 0;
  }

  .atomic-runtime__default-off {
    display: inline-flex;
    align-items: center;
    height: 19px;
    padding: 0 6px;
    border-radius: var(--radius-pill);
    font-size: 11px;
    font-weight: 500;
    color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 10%, transparent);
    border: 1px solid color-mix(in srgb, var(--color-warning) 24%, transparent);
    white-space: nowrap;
  }

  .atomic-runtime__status {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 20px;
    padding: 0 7px;
    border-radius: var(--radius-pill);
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }

  .atomic-runtime__status-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .atomic-runtime__status.is-on {
    color: var(--color-success);
    background: color-mix(in srgb, var(--color-success) 10%, transparent);
  }

  .atomic-runtime__status.is-on .atomic-runtime__status-dot {
    background: var(--color-success);
  }

  .atomic-runtime__status.is-off {
    color: var(--color-text-tertiary);
    background: var(--color-bg-subtle);
  }

  .atomic-runtime__status.is-off .atomic-runtime__status-dot {
    background: var(--color-text-tertiary);
  }

  .atomic-runtime__status.is-unknown {
    color: var(--color-warning);
    background: color-mix(in srgb, var(--color-warning) 10%, transparent);
  }

  .atomic-runtime__status.is-unknown .atomic-runtime__status-dot {
    background: var(--color-warning);
  }

  .atomic-runtime__gates,
  .atomic-runtime__fallback-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
    margin: 2px 0 0;
    padding: 5px 0 0;
    border-top: 1px solid color-mix(in srgb, var(--color-border-lighter) 75%, transparent);
    list-style: none;
    font-size: 11.5px;
    line-height: 1.3;
    color: var(--color-text-tertiary);
  }

  .atomic-runtime__gate-item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }

  .atomic-runtime__gate-key {
    font-size: 11px;
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }

  .atomic-runtime__gate-val {
    display: inline-flex;
    align-items: center;
    padding: 0 5px;
    height: 18px;
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, var(--surface-recessed) 85%, transparent);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .atomic-runtime__tile.is-active .atomic-runtime__gate-val {
    background: color-mix(in srgb, var(--color-primary) 9%, var(--color-bg-card));
    color: var(--color-primary-text);
  }

  @media (max-width: 1100px) {
    .atomic-runtime__tile,
    .atomic-runtime__tile--wide {
      flex: 1 1 calc(50% - 8px);
    }
  }

  @media (max-width: 640px) {
    .atomic-runtime__tile,
    .atomic-runtime__tile--wide {
      flex: 1 1 100%;
    }
  }
</style>

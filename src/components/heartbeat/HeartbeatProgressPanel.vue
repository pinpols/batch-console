<template>
  <div class="hb-panel">
    <div class="hb-panel__head">
      <div class="hb-panel__title">
        <StatusTag v-if="details?.taskStatus" :value="details.taskStatus" category="partition" />
        <el-tag v-if="details?.cancelRequested" size="small" type="warning" effect="plain">
          {{ t('heartbeatPanel.cancelRequested') }}
        </el-tag>
        <span v-if="details" class="hb-panel__heartbeat">
          {{ t('heartbeatPanel.heartbeatAt') }}
          <strong v-if="details.heartbeatAt">{{ fmtDatetime(details.heartbeatAt) }}</strong>
          <span v-else class="muted">{{ t('heartbeatPanel.noHeartbeat') }}</span>
        </span>
      </div>
      <div class="hb-panel__actions">
        <button
          v-if="details && readableDetails.length > 0"
          type="button"
          class="hb-panel__raw-toggle"
          @click="showRawDetails = !showRawDetails"
        >
          {{ showRawDetails ? t('monitor.payloadHideRaw') : t('monitor.payloadViewRaw') }}
        </button>
        <template v-if="!isTerminalTask">
          <span class="hb-panel__auto-refresh-label">{{ t('heartbeatPanel.autoRefresh') }}</span>
          <el-switch
            v-model="autoRefresh"
            inline-prompt
            size="small"
            :aria-label="t('heartbeatPanel.autoRefresh')"
          />
        </template>
        <el-tooltip :content="t('common.refresh')" placement="bottom" :trigger-keys="[]">
          <el-button
            :icon="Refresh"
            :loading="loading"
            size="small"
            class="hb-panel__refresh-btn"
            :aria-label="t('common.refresh')"
            @click="load"
          />
        </el-tooltip>
      </div>
    </div>

    <div v-if="loadError" class="hb-panel__notice hb-panel__notice--error" role="alert">
      <div class="hb-panel__notice-copy">
        <strong>{{ t('heartbeatPanel.loadError') }}</strong>
        <span>{{ t('heartbeatPanel.loadErrorBody') }}</span>
      </div>
      <el-button size="small" :loading="loading" @click="load">
        {{ t('common.retry') }}
      </el-button>
    </div>

    <div v-else-if="loading && !details" class="hb-panel__row">
      <el-skeleton :rows="2" animated />
    </div>

    <div v-else-if="notFound" class="hb-panel__row">
      <div class="hb-panel__notice" role="status">
        <div class="hb-panel__notice-copy">
          <strong>{{ t('heartbeatPanel.notFoundTitle') }}</strong>
          <span>{{ t('heartbeatPanel.notFoundBody') }}</span>
        </div>
      </div>
    </div>

    <template v-else-if="details">
      <div v-if="percent !== null" class="hb-panel__progress">
        <el-progress :percentage="percent" :stroke-width="10" />
      </div>

      <div v-if="showRawDetails && readableDetails.length > 0" class="hb-panel__details">
        <JsonPreview :data="details.details" />
      </div>
      <div v-else-if="readableDetails.length > 0" class="hb-panel__kv-grid">
        <div v-for="item in readableDetails" :key="item.key" class="hb-panel__kv-item">
          <span class="hb-panel__kv-label">{{ fieldLabel(item) }}</span>
          <span
            class="hb-panel__kv-val"
            :class="[item.mono ? 'hb-panel__kv-val--mono' : '', item.tone ? `is-${item.tone}` : '']"
          >
            {{ item.value }}
          </span>
        </div>
      </div>
      <div v-else class="hb-panel__empty">
        <EmptyState
          :description="
            details.heartbeatAt
              ? t('heartbeatPanel.noExtraMetricsTitle')
              : t('heartbeatPanel.noDetailsTitle')
          "
          :image-size="56"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { ref, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh } from '@lucide/vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { fmtDatetime } from '@/utils/datetime'
  import { extractHumanReadableFields, type ReadableFieldItem } from '@/utils/humanReadablePayload'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import {
    getTaskHeartbeatDetails,
    extractProgressPercent,
    type TaskHeartbeatDetails,
  } from '@/api/taskHeartbeat'
  import { useTenantStore } from '@/stores/tenant'

  const { t, te } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel()
  const tenant = useTenantStore()

  const props = defineProps<{ taskId: number; pollMs?: number }>()

  const details = ref<TaskHeartbeatDetails | null>(null)
  const loading = ref(false)
  const loadError = ref(false)
  const notFound = ref(false)
  const autoRefresh = ref(false)
  const showRawDetails = ref(false)

  const percent = computed(() => extractProgressPercent(details.value?.details))

  const TERMINAL_TASK_STATUSES = new Set([
    'SUCCESS',
    'SUCCEEDED',
    'COMPLETED',
    'FAILED',
    'CANCELLED',
    'TERMINATED',
    'SKIPPED',
  ])

  const isTerminalTask = computed(() =>
    TERMINAL_TASK_STATUSES.has((details.value?.taskStatus ?? '').toUpperCase()),
  )

  const readableDetails = computed(() =>
    extractHumanReadableFields(details.value?.details, {
      yesLabel: t('common.yes'),
      noLabel: t('common.no'),
      resolveEnum: resolveEnumLabel,
    }),
  )

  function fieldLabel(item: ReadableFieldItem): string {
    if (item.labelKey && te(item.labelKey)) return t(item.labelKey)
    return item.rawKey
  }

  async function load() {
    loading.value = true
    loadError.value = false
    try {
      const r = await getTaskHeartbeatDetails(props.taskId, tenant.tenantId)
      if (r === null) {
        notFound.value = true
        details.value = null
      } else {
        notFound.value = false
        details.value = r
      }
    } catch {
      loadError.value = true
    } finally {
      loading.value = false
    }
  }

  watch(
    () => props.taskId,
    (id) => {
      if (id) void load()
    },
    { immediate: true },
  )

  // useAutoRefresh:tab 不可见自动暂停 + 卸载自动清理。autoRefresh 关时不发请求。
  useAutoRefresh(() => {
    if (autoRefresh.value && props.taskId) void load()
  }, props.pollMs ?? 10_000)
</script>

<style scoped>
  .hb-panel {
    flex: 1 1 0%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 0;
    overflow: hidden;
  }

  .hb-panel__head {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px 12px;
    flex-wrap: wrap;
    padding: var(--table-header-py, 6px) 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: var(--table-header-bg);
  }

  .hb-panel__title {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    color: var(--color-text-primary);
  }

  .hb-panel__heartbeat {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .hb-panel__heartbeat strong {
    margin-left: 4px;
    font-family: var(--font-mono);
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .hb-panel__actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .hb-panel__refresh-btn {
    width: 28px;
    height: 28px;
    padding: 0;
  }

  .hb-panel__auto-refresh-label {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .hb-panel__progress {
    flex-shrink: 0;
    padding: 10px 14px 2px;
  }

  .hb-panel__empty {
    flex: 1 1 0%;
    min-height: 140px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }

  .hb-panel__raw-toggle {
    padding: 0 4px;
    border: 0;
    border-radius: var(--radius-xs);
    background: transparent;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    cursor: pointer;
  }

  .hb-panel__raw-toggle:hover {
    color: var(--color-primary-text);
  }

  .hb-panel__raw-toggle:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--color-primary) 55%, transparent);
    outline-offset: 2px;
  }

  .hb-panel__kv-grid {
    flex: 1 1 0%;
    min-height: 0;
    overflow-y: auto;
    align-content: start;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 8px;
    padding: 12px 14px;
  }

  .hb-panel__kv-item {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 8px 10px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    min-width: 0;
  }

  .hb-panel__kv-label {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .hb-panel__kv-val {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }

  .hb-panel__kv-val--mono {
    font-family: var(--font-mono);
  }

  .hb-panel__kv-val.is-success {
    color: var(--color-success-text);
  }

  .hb-panel__kv-val.is-danger {
    color: var(--color-danger-text);
  }

  .hb-panel__row {
    padding: 12px 14px;
  }

  .hb-panel__notice {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 64px;
    padding: 12px 16px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
  }

  .hb-panel__notice--error {
    margin: 12px 14px;
    justify-content: space-between;
    border-color: color-mix(in srgb, var(--color-danger) 35%, var(--color-border));
    background: color-mix(in srgb, var(--color-danger) 8%, var(--color-bg-subtle));
  }

  .hb-panel__notice-copy {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .hb-panel__notice-copy strong {
    color: var(--color-text-primary);
    font-size: 13px;
    font-weight: 600;
  }

  .hb-panel__notice-copy span {
    color: var(--color-text-secondary);
    font-size: 12px;
    line-height: 1.6;
  }

  .hb-panel__notice-mark {
    display: grid;
    flex: 0 0 24px;
    width: 24px;
    height: 24px;
    place-items: center;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-primary) 12%, var(--color-bg-subtle));
    color: var(--color-info);
  }

  .hb-panel__details {
    flex: 1 1 0%;
    min-height: 0;
    overflow-y: auto;
    padding: 12px 14px;
  }

  .hb-panel__details :deep(.json-preview) {
    max-height: 360px;
  }

  .muted {
    color: var(--color-text-tertiary);
  }

  @media (max-width: 600px) {
    .hb-panel__head {
      align-items: flex-start;
    }

    .hb-panel__actions {
      width: 100%;
      justify-content: space-between;
    }

    .hb-panel__notice--error {
      align-items: flex-start;
      flex-direction: column;
    }
  }
</style>

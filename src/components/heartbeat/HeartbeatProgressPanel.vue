<template>
  <div class="hb-panel">
    <div class="hb-panel__head">
      <div class="hb-panel__title">
        <span>{{ t('heartbeatPanel.title') }}</span>
        <el-tag v-if="details?.cancelRequested" size="small" type="warning" effect="plain">
          {{ t('heartbeatPanel.cancelRequested') }}
        </el-tag>
        <el-tag
          v-if="details?.taskStatus"
          size="small"
          :type="statusType(details.taskStatus)"
          effect="plain"
        >
          {{ details.taskStatus }}
        </el-tag>
      </div>
      <div class="hb-panel__actions">
        <span class="hb-panel__auto-refresh-label">{{ t('heartbeatPanel.autoRefresh') }}</span>
        <el-switch
          v-model="autoRefresh"
          inline-prompt
          size="small"
          :aria-label="t('heartbeatPanel.autoRefresh')"
        />
        <el-button :icon="Refresh" :loading="loading" size="small" @click="load">
          {{ t('common.refresh') }}
        </el-button>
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
        <el-progress :percentage="percent" :stroke-width="12" />
      </div>

      <div class="hb-panel__meta">
        <span>
          {{ t('heartbeatPanel.heartbeatAt') }}:
          <strong v-if="details.heartbeatAt">{{ fmtDatetime(details.heartbeatAt) }}</strong>
          <span v-else class="muted">{{ t('heartbeatPanel.noHeartbeat') }}</span>
        </span>
      </div>

      <div v-if="details.details" class="hb-panel__details">
        <JsonPreview :data="details.details" />
      </div>
      <div v-else class="hb-panel__notice" role="status">
        <span class="hb-panel__notice-mark" aria-hidden="true"><InfoIcon :size="16" /></span>
        <div class="hb-panel__notice-copy">
          <strong>{{ t('heartbeatPanel.noDetailsTitle') }}</strong>
          <span>{{ t('heartbeatPanel.noDetailsBody') }}</span>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { ref, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { StatusTagType } from '@/constants/status'
  import { Info as InfoIcon, RefreshCw as Refresh } from '@lucide/vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import {
    getTaskHeartbeatDetails,
    extractProgressPercent,
    type TaskHeartbeatDetails,
  } from '@/api/taskHeartbeat'
  import { useTenantStore } from '@/stores/tenant'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()

  const props = defineProps<{ taskId: number; pollMs?: number }>()

  const details = ref<TaskHeartbeatDetails | null>(null)
  const loading = ref(false)
  const loadError = ref(false)
  const notFound = ref(false)
  const autoRefresh = ref(false)

  const percent = computed(() => extractProgressPercent(details.value?.details))

  function statusType(s: string): StatusTagType {
    switch (s) {
      case 'SUCCESS':
        return 'success'
      case 'RUNNING':
        return 'primary'
      case 'READY':
        return 'info'
      case 'FAILED':
      case 'TERMINATED':
        return 'danger'
      default:
        return 'warning'
    }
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
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .hb-panel__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    min-height: 32px;
  }

  .hb-panel__title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .hb-panel__actions {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }

  .hb-panel__auto-refresh-label {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .hb-panel__progress {
    padding-block: 4px;
  }

  .hb-panel__meta {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .hb-panel__row {
    margin-block: 4px;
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

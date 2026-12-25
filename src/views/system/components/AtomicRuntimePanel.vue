<template>
  <section
    v-if="canRead"
    class="atomic-runtime"
    :class="{
      'atomic-runtime--compact':
        !loading && (Boolean(loadError) || Boolean(runtime && !runtime.available)),
    }"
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
          v-if="!loading && loadError"
          class="atomic-runtime__unavailable-pill atomic-runtime__unavailable-pill--error"
          role="alert"
        >
          <span class="atomic-runtime__status-dot is-error" aria-hidden="true" />
          <span>{{ t('atomicRuntime.loadError') }}</span>
        </span>
        <span
          v-else-if="!loading && runtime && !runtime.available"
          class="atomic-runtime__unavailable-pill"
          role="status"
        >
          <span class="atomic-runtime__status-dot" aria-hidden="true" />
          <span>{{ unavailableText }}</span>
        </span>
      </div>
      <div class="atomic-runtime__head-right">
        <span v-if="runtime?.available" class="atomic-runtime__meta-pill">
          {{
            t('atomicRuntime.worker', {
              code: runtime.workerCode || t('atomicRuntime.unknown'),
              type: runtime.workerType || t('atomicRuntime.unknown'),
            })
          }}
        </span>
        <span v-if="readAt" class="atomic-runtime__meta-time">
          {{ t('atomicRuntime.readAt') }} <DatetimeText :value="readAt" />
        </span>
        <el-tooltip :content="t('common.refresh')" placement="top" :trigger-keys="[]">
          <el-button
            size="small"
            class="query-icon-btn"
            :icon="RefreshCw"
            :loading="loading"
            :aria-label="t('common.refresh')"
            @click="onRefresh"
          />
        </el-tooltip>
      </div>
    </div>

    <DataState
      v-if="loading || (!loadError && (!runtime || runtime.available))"
      :loading="loading"
      :error="null"
      :error-text="t('atomicRuntime.loadError')"
      :has-data="Boolean(runtime)"
      :on-retry="load"
    >
      <template v-if="runtime && runtime.available">
        <div
          v-if="rows.length > 0"
          class="atomic-runtime__grid"
          :aria-label="t('atomicRuntime.title')"
        >
          <article
            v-for="row in rows"
            :key="row.executor"
            class="atomic-runtime__tile"
            :class="{
              'is-on': row.enabled === true,
              'is-off': row.enabled === false,
            }"
          >
            <div class="atomic-runtime__tile-head">
              <span class="atomic-runtime__executor">{{ executorLabel(row.executor) }}</span>
              <span
                class="atomic-runtime__status"
                :class="
                  row.enabled === true ? 'is-on' : row.enabled === false ? 'is-off' : 'is-unknown'
                "
              >
                <span class="atomic-runtime__status-dot" aria-hidden="true" />
                {{
                  t(
                    row.enabled === true
                      ? 'atomicRuntime.on'
                      : row.enabled === false
                        ? 'atomicRuntime.off'
                        : 'atomicRuntime.unknown',
                  )
                }}
              </span>
            </div>
            <ul class="atomic-runtime__gates">
              <li v-for="detail in row.details" :key="detail.key" class="atomic-runtime__gate-item">
                <span class="atomic-runtime__gate-key">{{
                  t(`atomicRuntime.fields.${detail.key}`)
                }}</span>
                <span class="atomic-runtime__gate-val">{{ detailText(detail) }}</span>
              </li>
            </ul>
          </article>
        </div>
        <EmptyState v-else :description="t('common.noData')" :image-size="56" />
      </template>
    </DataState>
  </section>
</template>
<script setup lang="ts">
  import { Info, RefreshCw } from '@lucide/vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { getAtomicRuntimeStatus, type AtomicRuntimeStatus } from '@/api/atomicRuntime'
  import { usePermission } from '@/composables/usePermission'
  import { atomicRuntimeRows, type RuntimeDetail } from '../atomicRuntimeModel'
  import EmptyState from '@/components/common/EmptyState.vue'
  import DataState from '@/components/common/DataState.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  const { t } = useI18n()
  function executorLabel(executor: unknown) {
    return typeof executor === 'string'
      ? t(`atomicRuntime.executors.${executor}`)
      : t('atomicRuntime.unknown')
  }
  const { hasPermission } = usePermission()
  const canRead = computed(
    () => hasPermission(AUTHORITY_ROLES.ADMIN) || hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )
  const loading = ref(false)
  const loadError = ref(false)
  const runtime = ref<AtomicRuntimeStatus | null>(null)
  const readAt = ref<string | null>(null)
  const rows = computed(() => atomicRuntimeRows(runtime.value))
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
  const emit = defineEmits<{ refresh: [] }>()

  function onRefresh() {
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
    padding: 7px 10px;
    margin-bottom: var(--page-block-gap, 8px);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-button);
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
    gap: 6px 10px;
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
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .atomic-runtime__info-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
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

  .atomic-runtime__grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
  }

  .atomic-runtime__tile {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 7px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-md);
    background: var(--color-bg-card);
    min-width: 0;
  }

  .atomic-runtime__tile-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .atomic-runtime__executor {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .atomic-runtime__status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 22px;
    padding: 0 8px;
    border-radius: var(--radius-pill);
    font-size: 11.5px;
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

  .atomic-runtime__gates {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 11.5px;
    line-height: 1.35;
  }

  .atomic-runtime__gate-item {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }

  .atomic-runtime__gate-key {
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }

  .atomic-runtime__gate-val {
    color: var(--color-text-secondary);
    font-weight: 500;
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 1100px) {
    .atomic-runtime__grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .atomic-runtime__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

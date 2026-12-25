<template>
  <div class="route-sim">
    <el-form inline label-position="left" class="route-sim__form" @submit.prevent="runPreview">
      <el-form-item class="route-sim__field route-sim__field--event" required>
        <template #label>
          <HelpLabel :tip="t('notificationRoutePreview.hint')">
            {{ t('notificationRoutePreview.eventType') }}
          </HelpLabel>
        </template>
        <el-select
          ref="eventSelectRef"
          v-model="eventType"
          filterable
          :placeholder="t('notificationRoutePreview.selectEvent')"
        >
          <el-option
            v-for="event in events"
            :key="event.eventType"
            :label="t(`notificationRoutePreview.eventNames.${event.eventType}`, event.description)"
            :value="event.eventType"
          />
        </el-select>
      </el-form-item>
      <el-form-item
        v-if="eventType === 'ALERT_ESCALATED'"
        class="route-sim__field"
        :label="t('notificationRoutePreview.severity')"
        required
      >
        <el-select v-model="severity" :placeholder="t('notificationRoutePreview.selectSeverity')">
          <el-option
            v-for="option in severityOptions"
            :key="option.value"
            :value="option.value"
            :label="t(`enum.severity.${option.value}`, option.label)"
          />
        </el-select>
      </el-form-item>
      <el-form-item
        v-if="isJobEvent"
        class="route-sim__field"
        :label="t('notificationRoutePreview.jobCode')"
        required
      >
        <el-input v-model="jobCode" maxlength="128" clearable />
      </el-form-item>
      <div class="route-sim__action">
        <el-button
          type="primary"
          :icon="Play"
          native-type="submit"
          :loading="loading"
          :disabled="
            !eventType ||
            !tenant.tenantId ||
            (isJobEvent && !jobCode.trim()) ||
            (isAlertEvent && !severity)
          "
        >
          {{ t('notificationRoutePreview.run') }}
        </el-button>
      </div>
    </el-form>
    <el-alert
      v-if="catalogError"
      :title="t('notificationRoutePreview.catalogError')"
      type="error"
      :closable="false"
    />
    <el-alert
      v-if="isAlertEvent && severityOptionsError"
      :title="t('notificationRoutePreview.severityError')"
      type="error"
      :closable="false"
    />
    <el-alert
      v-if="error"
      :title="t('notificationRoutePreview.error')"
      type="error"
      :closable="false"
    />
    <section v-if="result" class="route-sim__result" aria-live="polite">
      <p class="route-sim__summary">
        {{
          t('notificationRoutePreview.summary', {
            rules: result.rules.length,
            webhooks: result.webhooks.length,
          })
        }}
      </p>
      <div class="route-sim__panels">
        <div class="route-sim__panel">
          <header class="route-sim__panel-head">
            <h3>{{ t('notificationRoutePreview.rules') }}</h3>
            <span class="route-sim__count">{{ result.rules.length }}</span>
          </header>
          <el-table :data="result.rules" size="small" border class="console-table detail-table">
            <template #empty>
              <EmptyState :description="t('notificationRoutePreview.empty')" :image-size="48" />
            </template>
            <el-table-column prop="name" :label="t('notificationRoutePreview.ruleName')">
              <template #default="{ row }">
                <CopyableText v-if="row.name" :text="String(row.name)" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column prop="channelCode" :label="t('notificationRoutePreview.channelCode')">
              <template #default="{ row }">
                <CopyableText v-if="row.channelCode" :text="String(row.channelCode)" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              prop="channelType"
              :label="t('notificationRoutePreview.channelType')"
              width="120"
            />
          </el-table>
        </div>
        <div class="route-sim__panel">
          <header class="route-sim__panel-head">
            <h3>{{ t('notificationRoutePreview.webhooks') }}</h3>
            <span class="route-sim__count">{{ result.webhooks.length }}</span>
          </header>
          <el-table :data="result.webhooks" size="small" border class="console-table detail-table">
            <template #empty>
              <EmptyState :description="t('notificationRoutePreview.empty')" :image-size="48" />
            </template>
            <el-table-column prop="name" :label="t('notificationRoutePreview.subscriptionName')">
              <template #default="{ row }">
                <CopyableText v-if="row.name" :text="String(row.name)" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </div>
    </section>
    <div v-else-if="!loading && !error" class="route-sim__idle">
      <EmptyState
        variant="empty"
        :description="t('notificationRoutePreview.idle')"
        :image-size="72"
      >
        <template #action>
          <el-button
            v-if="canRunPreview"
            type="primary"
            :icon="Play"
            :loading="loading"
            @click="runPreview"
          >
            {{ t('notificationRoutePreview.run') }}
          </el-button>
          <el-button v-else type="primary" :icon="ListFilter" @click="focusEventSelect">
            {{ t('notificationRoutePreview.selectEvent') }}
          </el-button>
        </template>
      </EmptyState>
    </div>
  </div>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import { computed, ref, watch } from 'vue'
  import { ListFilter, Play } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import { listEventTypes, type EventCatalogTypeRow } from '@/api/eventCatalog'
  import { previewNotificationRoute } from '@/api/notifications'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const scope = useTenantRequestScope()
  const eventSelectRef = ref<{ focus?: () => void } | null>(null)
  const eventType = ref('')
  const severity = ref('')
  const jobCode = ref('')
  const isJobEvent = computed(
    () => eventType.value === 'JOB_SUCCESS' || eventType.value === 'JOB_FAILED',
  )
  const isAlertEvent = computed(() => eventType.value === 'ALERT_ESCALATED')
  const canRunPreview = computed(
    () =>
      Boolean(tenant.tenantId) &&
      Boolean(eventType.value) &&
      (!isJobEvent.value || Boolean(jobCode.value.trim())) &&
      (!isAlertEvent.value || Boolean(severity.value)),
  )

  function focusEventSelect() {
    eventSelectRef.value?.focus?.()
  }
  const { data: metaEnums, isError: severityOptionsError } = useConsoleMetaEnumsQuery()
  const severityOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'severity'))
  const events = ref<EventCatalogTypeRow[]>([])
  const result = ref<Awaited<ReturnType<typeof previewNotificationRoute>> | null>(null)
  const loading = ref(false)
  const error = ref(false)
  const catalogError = ref(false)
  // 与当前后端预览支持的实际事件载荷保持一致，目录扩展时不能展示暂不支持的模拟项。
  const supportedEvents = new Set([
    'JOB_SUCCESS',
    'JOB_FAILED',
    'WORKFLOW_SUCCESS',
    'WORKFLOW_FAILED',
    'ALERT_ESCALATED',
  ])

  listEventTypes()
    .then((rows) => {
      events.value = rows.filter((row) => supportedEvents.has(row.eventType))
      catalogError.value = events.value.length === 0
    })
    .catch(() => {
      catalogError.value = true
    })
  watch(
    eventType,
    () => {
      severity.value = ''
      jobCode.value = ''
    },
    { flush: 'sync' },
  )
  watch(
    [eventType, severity, jobCode, () => tenant.tenantId],
    () => {
      scope.begin()
      result.value = null
      error.value = false
      loading.value = false
    },
    { flush: 'sync' },
  )

  async function runPreview() {
    if (
      !tenant.tenantId ||
      !eventType.value ||
      (isJobEvent.value && !jobCode.value.trim()) ||
      (isAlertEvent.value && !severity.value)
    )
      return
    const request = scope.begin()
    loading.value = true
    result.value = null
    error.value = false
    try {
      const response = await previewNotificationRoute(
        request.tenantId,
        eventType.value,
        severity.value.trim(),
        jobCode.value.trim(),
      )
      if (scope.isCurrent(request)) result.value = response
    } catch {
      if (scope.isCurrent(request)) error.value = true
    } finally {
      if (scope.isCurrent(request)) loading.value = false
    }
  }
</script>

<style scoped>
  .route-sim {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    gap: var(--page-block-gap, 16px);
  }

  /* 与相邻页签的 ListPageQueryBar 使用完全相同的内边距、圆角与间距 token，切换页签零跳动 */
  .route-sim__form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--query-gap-y) var(--query-gap-x);
    padding: var(--query-pad-y) var(--query-pad-x);
    background: var(--surface-recessed);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-button);
  }

  .route-sim__form :deep(.el-form-item) {
    display: inline-flex;
    align-items: center;
    margin-bottom: 0;
    margin-right: 0;
  }

  .route-sim__form :deep(.el-form-item__label) {
    display: inline-flex;
    align-items: center;
    height: auto;
    line-height: 1.4;
    padding-right: 10px;
    white-space: nowrap;
  }

  .route-sim__form :deep(.el-form-item__content) {
    flex: 1 1 auto;
    min-width: 0;
  }

  .route-sim__field {
    flex: 0 1 260px;
    min-width: 210px;
  }

  .route-sim__field--event {
    flex: 0 1 360px;
    min-width: 260px;
  }

  .route-sim__field :deep(.el-select) {
    width: 100%;
  }

  .route-sim__action {
    margin-left: auto;
    flex-shrink: 0;
  }

  .route-sim__summary {
    margin: 0 0 12px;
    color: var(--color-text-primary);
    font-size: var(--font-size-md);
    font-weight: 600;
  }

  .route-sim__panels {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    gap: 16px;
  }

  .route-sim__panel {
    min-width: 0;
    padding: 14px 16px 16px;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
  }

  .route-sim__panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }

  .route-sim__panel-head h3 {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
  }

  .route-sim__count {
    min-width: 24px;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  .route-sim__panel :deep(.el-empty) {
    padding: 12px 0;
  }

  .route-sim__idle {
    flex: 1 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 240px;
    padding: 24px 20px;
  }

  @media (max-width: 960px) {
    .route-sim__panels {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 640px) {
    .route-sim__field,
    .route-sim__field--event {
      flex: 1 1 100%;
    }

    .route-sim__action,
    .route-sim__action :deep(.el-button) {
      width: 100%;
    }
  }
</style>

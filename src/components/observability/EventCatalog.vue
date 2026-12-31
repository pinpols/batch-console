<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded" />

    <ListPageQueryBar
      class="catalog-query-bar"
      :filter-busy="filterBusy"
      :refresh-busy="anyLoading"
      @search="runCatalogSearch"
      @reset="runCatalogReset"
      @refresh="refreshAll"
    >
      <el-form-item :label="t('notificationCommon.keywordLabel')">
        <el-input
          v-model="keyword"
          class="query-w-280"
          clearable
          :placeholder="t('observability.eventCatalogSearchPlaceholder')"
          @clear="runCatalogReset"
        />
      </el-form-item>
    </ListPageQueryBar>

    <div class="split-pane-container">
      <div class="split-pane-grid">
        <SplitPaneCard
          class="catalog-surface"
          :title="t('observability.eventCatalogTabEventTypes')"
          :count="filteredEventTypes.length"
          :highlighted="highlightedSection === 'eventTypes'"
          data-catalog-section="eventTypes"
        >
          <template #title-extra>
            <el-tooltip
              :content="t('notificationCommon.slaAlertHint')"
              placement="top"
              :show-after="120"
              :trigger-keys="[]"
            >
              <button
                type="button"
                class="split-pane-card__icon-btn"
                :aria-label="t('notificationCommon.slaAlertHint')"
              >
                <Info :size="14" aria-hidden="true" />
              </button>
            </el-tooltip>
          </template>

          <div v-if="loadingTypes && filteredEventTypes.length === 0" class="catalog-skeleton">
            <el-skeleton :rows="4" animated />
          </div>

          <EmptyState
            v-else-if="!loadingTypes && loadTypesError"
            variant="error"
            class="catalog-empty"
            :image-size="64"
          >
            <template #action>
              <el-button type="primary" size="small" :icon="RefreshCw" @click="retryEventTypes">
                {{ t('common.retry') }}
              </el-button>
            </template>
          </EmptyState>

          <EmptyState
            v-else-if="!loadingTypes && filteredEventTypes.length === 0"
            class="catalog-empty"
            :title="t('observability.eventCatalogEmptyTitle')"
            :description="t('observability.eventCatalogEmptyDescription')"
            :image-size="64"
          >
            <template v-if="keyword.trim()" #action>
              <el-button size="small" @click="runCatalogReset">{{ t('common.reset') }}</el-button>
            </template>
          </EmptyState>

          <div v-else class="catalog-table-wrap">
            <table class="catalog-table">
              <thead>
                <tr>
                  <th class="catalog-table__col-code">
                    {{ t('observability.eventCatalogColEventType') }}
                  </th>
                  <th v-if="hasAnyEventCategory" class="catalog-table__col-cat">
                    {{ t('observability.eventCatalogColCategory') }}
                  </th>
                  <th class="catalog-table__col-desc">
                    {{ t('observability.eventCatalogColDescription') }}
                  </th>
                  <th v-if="hasAnyEventSchema" class="catalog-table__col-action">
                    {{ t('observability.eventCatalogColActions') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in filteredEventTypes"
                  :key="row.eventType"
                  class="catalog-table__row"
                >
                  <td class="catalog-table__col-code">
                    <div class="catalog-code-cell">
                      <span
                        class="catalog-domain-dot"
                        :class="`is-${eventDomainTone(row.eventType)}`"
                        aria-hidden="true"
                      />
                      <CopyableText :text="row.eventType" class="catalog-code-text" />
                    </div>
                  </td>
                  <td v-if="hasAnyEventCategory" class="catalog-table__col-cat">
                    <el-tag
                      v-if="hasMeaningfulText(row.category)"
                      size="small"
                      effect="plain"
                      type="primary"
                    >
                      {{ row.category }}
                    </el-tag>
                    <span v-else class="catalog-muted">—</span>
                  </td>
                  <td class="catalog-table__col-desc">
                    <span class="catalog-desc-text">
                      {{ row.description || t('observability.eventCatalogDescriptionMissing') }}
                    </span>
                  </td>
                  <td v-if="hasAnyEventSchema" class="catalog-table__col-action">
                    <el-button
                      v-if="hasCatalogSchema(row.schema)"
                      size="small"
                      link
                      type="primary"
                      :icon="Eye"
                      @click="openDetail('eventType', row as Record<string, unknown>)"
                    >
                      {{ t('observability.eventCatalogActionDetail') }}
                    </el-button>
                    <span v-else class="catalog-muted">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </SplitPaneCard>

        <SplitPaneCard
          class="catalog-surface"
          :title="t('observability.eventCatalogTabTopics')"
          :count="filteredTopics.length"
          :highlighted="highlightedSection === 'topics'"
          data-catalog-section="topics"
        >
          <div v-if="loadingTopics && filteredTopics.length === 0" class="catalog-skeleton">
            <el-skeleton :rows="5" animated />
          </div>

          <EmptyState
            v-else-if="!loadingTopics && loadTopicsError"
            variant="error"
            class="catalog-empty"
            :image-size="64"
          >
            <template #action>
              <el-button type="primary" size="small" :icon="RefreshCw" @click="retryTopics">
                {{ t('common.retry') }}
              </el-button>
            </template>
          </EmptyState>

          <EmptyState
            v-else-if="!loadingTopics && filteredTopics.length === 0"
            class="catalog-empty"
            :title="t('observability.eventCatalogEmptyTitle')"
            :description="t('observability.eventCatalogEmptyDescription')"
            :image-size="64"
          >
            <template v-if="keyword.trim()" #action>
              <el-button size="small" @click="runCatalogReset">{{ t('common.reset') }}</el-button>
            </template>
          </EmptyState>

          <div v-else class="catalog-table-wrap">
            <table class="catalog-table">
              <thead>
                <tr>
                  <th class="catalog-table__col-topic">
                    {{ t('observability.eventCatalogColTopic') }}
                  </th>
                  <th class="catalog-table__col-desc">
                    {{ t('observability.eventCatalogColDescription') }}
                  </th>
                  <th v-if="hasAnyTopicTopology" class="catalog-table__col-num">
                    {{ t('observability.eventCatalogColPartitions') }}
                  </th>
                  <th v-if="hasAnyTopicTopology" class="catalog-table__col-num">
                    {{ t('observability.eventCatalogColReplicas') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in filteredTopics"
                  :key="row.topic || row.name"
                  class="catalog-table__row"
                >
                  <td class="catalog-table__col-topic">
                    <div class="catalog-code-cell">
                      <span class="catalog-domain-dot is-topic" aria-hidden="true" />
                      <CopyableText
                        :text="String(row.topic || row.name || '')"
                        class="catalog-code-text"
                      />
                    </div>
                  </td>
                  <td class="catalog-table__col-desc">
                    <span class="catalog-desc-text">
                      {{ row.description || t('observability.eventCatalogDescriptionMissing') }}
                    </span>
                  </td>
                  <td v-if="hasAnyTopicTopology" class="catalog-table__col-num">
                    {{ row.partitions || '—' }}
                  </td>
                  <td v-if="hasAnyTopicTopology" class="catalog-table__col-num">
                    {{ row.replicationFactor || '—' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </SplitPaneCard>
      </div>
    </div>

    <DetailDrawer
      v-model:visible="detailVisible"
      :title="detailTitle"
      :meta-rows="detailMetaRows"
      :raw="detailRow"
    />
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import { Eye, Info, RefreshCw } from '@lucide/vue'
  import { computed, inject, ref } from 'vue'
  import { routeLocationKey } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    listEventTypes,
    listKafkaTopics,
    type EventCatalogTopicRow,
    type EventCatalogTypeRow,
  } from '@/api/eventCatalog'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import SplitPaneCard from '@/components/common/SplitPaneCard.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import { filterCatalogRows, hasCatalogSchema } from './eventCatalogPresentation'

  const { t } = useI18n({ useScope: 'global' })
  const injectedRoute = inject(routeLocationKey, null)

  // 兼容命令面板直达 ?catalogTab=eventTypes|topics，合并视图下仅高亮对应区块
  const highlightedSection = computed<'eventTypes' | 'topics' | null>(() => {
    const raw = injectedRoute?.query.catalogTab
    if (raw === 'eventTypes' || raw === 'topics') return raw
    return null
  })

  const { loading: loadingTypes, error: loadTypesError, run: runLoadTypes } = useListLoadState()
  const { loading: loadingTopics, error: loadTopicsError, run: runLoadTopics } = useListLoadState()
  const anyLoading = computed(() => loadingTypes.value || loadingTopics.value)

  const {
    filterBusy,
    runSearch: runCombinedSearch,
    runReset: runCombinedReset,
    runRefresh: runCombinedRefresh,
  } = useListFilterFeedback(anyLoading)
  const { runRefresh: runTypesRefresh } = useListFilterFeedback(loadingTypes)
  const { runRefresh: runTopicsRefresh } = useListFilterFeedback(loadingTopics)

  const keyword = ref('')
  const eventTypes = ref<EventCatalogTypeRow[]>([])
  const topics = ref<EventCatalogTopicRow[]>([])

  const filteredEventTypes = computed(() => filterCatalogRows(eventTypes.value, keyword.value))
  const filteredTopics = computed(() => filterCatalogRows(topics.value, keyword.value))

  function hasMeaningfulText(val?: string | null): boolean {
    const text = String(val ?? '').trim()
    return text.length > 0 && text !== '—'
  }

  const hasAnyEventCategory = computed(() =>
    eventTypes.value.some((row) => hasMeaningfulText(row.category)),
  )
  const hasAnyEventSchema = computed(() =>
    eventTypes.value.some((row) => hasCatalogSchema(row.schema)),
  )
  const hasAnyTopicTopology = computed(() =>
    topics.value.some(
      (row) => hasMeaningfulText(row.partitions) || hasMeaningfulText(row.replicationFactor),
    ),
  )

  function eventDomainTone(eventType: string): 'job' | 'workflow' | 'alert' | 'default' {
    const upper = eventType.toUpperCase()
    if (upper.includes('FAILED') || upper.startsWith('ALERT_')) return 'alert'
    if (upper.startsWith('WORKFLOW_')) return 'workflow'
    if (upper.startsWith('JOB_')) return 'job'
    return 'default'
  }

  function runCatalogSearch() {
    return runCombinedSearch(() => {})
  }

  function runCatalogReset() {
    return runCombinedReset(() => {
      keyword.value = ''
    })
  }

  async function loadEventTypes() {
    await runLoadTypes(async () => {
      eventTypes.value = await listEventTypes()
    }).catch((error) => {
      eventTypes.value = []
      throw error
    })
  }

  async function loadTopics() {
    await runLoadTopics(async () => {
      topics.value = await listKafkaTopics()
    }).catch((error) => {
      topics.value = []
      throw error
    })
  }

  function retryEventTypes() {
    return runTypesRefresh(loadEventTypes).catch(() => {
      /* 失败状态由对应区块展示。 */
    })
  }

  function retryTopics() {
    return runTopicsRefresh(loadTopics).catch(() => {
      /* 失败状态由对应区块展示。 */
    })
  }

  function refreshAll() {
    return runCombinedRefresh(async () => {
      const results = await Promise.allSettled([loadEventTypes(), loadTopics()])
      const rejected = results.find(
        (item): item is PromiseRejectedResult => item.status === 'rejected',
      )
      if (rejected) throw rejected.reason
    }).catch(() => {
      /* 失败状态由各区块独立展示。 */
    })
  }

  const detailVisible = ref(false)
  const detailKind = ref<'eventType' | 'topic'>('eventType')
  const detailRow = ref<Record<string, unknown> | null>(null)
  const detailTitle = computed(() =>
    detailKind.value === 'eventType'
      ? t('observability.eventCatalogEventTypeDetailTitle')
      : t('observability.eventCatalogTopicDetailTitle'),
  )
  const detailMetaRows = computed(() => {
    if (!detailRow.value) return []
    return detailKind.value === 'eventType'
      ? [
          {
            label: t('observability.eventCatalogMetaEventType'),
            value: String(detailRow.value.eventType ?? ''),
          },
        ]
      : [
          {
            label: t('observability.eventCatalogMetaTopic'),
            value: String(detailRow.value.topic ?? detailRow.value.name ?? ''),
          },
        ]
  })

  function openDetail(kind: 'eventType' | 'topic', row: Record<string, unknown>) {
    detailKind.value = kind
    detailRow.value = row
    detailVisible.value = true
  }

  // setup 期同步发起首屏加载，确保首帧 loading 即为 true，不先闪「暂无数据」空态
  void loadEventTypes().catch(() => {})
  void loadTopics().catch(() => {})
</script>

<style scoped>
  .embedded-tab-pane {
    flex: 1 1 0%;
    min-height: 0;
  }

  .split-pane-container {
    flex: 1 1 0%;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .split-pane-grid {
    flex: 1 1 0%;
    grid-template-rows: minmax(0, 1fr);
    min-height: 0;
    overflow: hidden;
  }

  .catalog-surface {
    min-height: 0;
    overflow: hidden;
  }

  @media (max-width: 1120px) {
    .split-pane-grid {
      grid-template-rows: auto;
      overflow-y: auto;
    }

    .catalog-surface {
      overflow: visible;
    }
  }

  @media (max-width: 1080px) {
    .split-pane-grid {
      overflow: visible;
    }
  }

  .catalog-surface :deep(.split-pane-card__body) {
    flex: 1 1 0%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .catalog-query-bar {
    flex: 0 0 auto;
    margin-bottom: 0 !important;
  }

  .catalog-skeleton {
    padding: 16px;
  }

  .catalog-empty {
    flex: 1 0 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 28px 16px;
  }

  .catalog-table-wrap {
    flex: 1 1 0%;
    min-height: 0;
    width: 100%;
    overflow: auto;
  }

  .catalog-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }

  .catalog-table thead tr {
    background: var(--color-bg-subtle);
    border-bottom: 1px solid var(--color-border-light);
  }

  .catalog-table th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--color-bg-subtle);
    padding: 8px 14px;
    text-align: left;
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .catalog-table__row {
    border-bottom: 1px solid var(--color-border-light);
    transition: background-color 0.12s ease;
  }

  .catalog-table__row:hover {
    background: var(--color-bg-subtle);
  }

  .catalog-table td {
    padding: 9px 14px;
    vertical-align: middle;
  }

  .catalog-table__col-code {
    width: 44%;
    min-width: 180px;
  }

  .catalog-table__col-topic {
    width: 52%;
    min-width: 210px;
  }

  .catalog-table__col-cat {
    width: 120px;
  }

  .catalog-table__col-num {
    width: 88px;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .catalog-table th.catalog-table__col-num {
    text-align: right;
  }

  .catalog-table__col-action {
    width: 84px;
    text-align: center;
  }

  .catalog-table th.catalog-table__col-action {
    text-align: center;
  }

  .catalog-code-cell {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
  }

  .catalog-domain-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
    background: var(--color-text-tertiary);
  }

  .catalog-domain-dot.is-job {
    background: var(--color-success);
  }

  .catalog-domain-dot.is-workflow {
    background: var(--color-primary);
  }

  .catalog-domain-dot.is-alert {
    background: var(--color-warning);
  }

  .catalog-domain-dot.is-topic {
    background: var(--color-primary);
    opacity: 0.72;
  }

  .catalog-code-text {
    font-family: var(--font-mono);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .catalog-desc-text {
    color: var(--color-text-secondary);
    line-height: 1.5;
  }

  .catalog-muted {
    color: var(--color-text-tertiary);
  }

  @media (max-width: 640px) {
    .catalog-table__col-code,
    .catalog-table__col-topic {
      width: auto;
      min-width: 0;
    }
  }
</style>

<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded" />

    <div class="catalog-toolbar">
      <div class="catalog-toolbar__tabs-group">
        <el-tabs
          v-model="activeTab"
          class="catalog-subtabs sub-tabs-underline sub-tabs-underline--nav-only"
        >
          <el-tab-pane name="eventTypes">
            <template #label>
              <span class="catalog-tab-label">
                <span>{{ t('observability.eventCatalogTabEventTypes') }}</span>
                <span class="catalog-tab-count">{{ filteredEventTypes.length }}</span>
              </span>
            </template>
          </el-tab-pane>
          <el-tab-pane name="topics">
            <template #label>
              <span class="catalog-tab-label">
                <span>{{ t('observability.eventCatalogTabTopics') }}</span>
                <span class="catalog-tab-count">{{ filteredTopics.length }}</span>
              </span>
            </template>
          </el-tab-pane>
        </el-tabs>
        <el-tooltip
          v-if="activeTab === 'eventTypes'"
          :content="t('notificationCommon.slaAlertHint')"
          placement="right"
          :show-after="120"
          :trigger-keys="[]"
        >
          <button
            type="button"
            class="catalog-scope-info"
            :aria-label="t('notificationCommon.slaAlertHint')"
          >
            <Info :size="14" aria-hidden="true" />
          </button>
        </el-tooltip>
      </div>

      <div class="catalog-toolbar__controls">
        <el-input
          v-model="activeKeyword"
          size="small"
          class="catalog-search"
          clearable
          :prefix-icon="Search"
          :placeholder="activePlaceholder"
          @keyup.enter="runActiveSearch"
          @clear="runActiveReset"
        />
        <el-tooltip :content="t('common.refresh')" placement="top" :trigger-keys="[]">
          <el-button
            size="small"
            class="query-icon-btn"
            :icon="RefreshCw"
            :loading="activeLoading"
            :aria-label="t('common.refresh')"
            @click="refreshActive"
          />
        </el-tooltip>
      </div>
    </div>

    <section class="catalog-surface" :aria-label="activeTabLabel">
      <div v-if="activeLoading && activeRows.length === 0" class="catalog-skeleton">
        <el-skeleton :rows="5" animated />
      </div>

      <EmptyState
        v-else-if="!activeLoading && activeError"
        variant="error"
        class="catalog-empty"
        :image-size="64"
      >
        <template #action>
          <el-button type="primary" size="small" @click="refreshActive">
            {{ t('common.retry') }}
          </el-button>
        </template>
      </EmptyState>

      <EmptyState
        v-else-if="!activeLoading && activeRows.length === 0"
        class="catalog-empty"
        :title="t('observability.eventCatalogEmptyTitle')"
        :description="t('observability.eventCatalogEmptyDescription')"
        :image-size="64"
      >
        <template v-if="activeKeyword" #action>
          <el-button size="small" @click="runActiveReset">{{ t('common.reset') }}</el-button>
        </template>
      </EmptyState>

      <div v-else class="catalog-table-wrap">
        <table v-if="activeTab === 'eventTypes'" class="catalog-table">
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
            <tr v-for="row in filteredEventTypes" :key="row.eventType" class="catalog-table__row">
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
                  @click="openDetail('eventType', row as unknown as Record<string, unknown>)"
                >
                  {{ t('observability.eventCatalogActionDetail') }}
                </el-button>
                <span v-else class="catalog-muted">—</span>
              </td>
            </tr>
          </tbody>
        </table>

        <table v-else class="catalog-table">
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
    </section>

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
  import { Eye, Info, RefreshCw, Search } from '@lucide/vue'
  import { computed, inject, ref, watch } from 'vue'
  import { routeLocationKey, routerKey } from 'vue-router'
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
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import { filterCatalogRows, hasCatalogSchema } from './eventCatalogPresentation'

  type CatalogRow = EventCatalogTypeRow | EventCatalogTopicRow

  const { t } = useI18n({ useScope: 'global' })
  const injectedRoute = inject(routeLocationKey, null)
  const injectedRouter = inject(routerKey, null)
  function resolveCatalogTab(raw: unknown): 'eventTypes' | 'topics' {
    return raw === 'topics' ? 'topics' : 'eventTypes'
  }
  const activeTab = ref<'eventTypes' | 'topics'>(resolveCatalogTab(injectedRoute?.query.catalogTab))
  if (injectedRoute) {
    watch(
      () => injectedRoute.query.catalogTab,
      (raw) => {
        const next = resolveCatalogTab(raw)
        if (next !== activeTab.value) activeTab.value = next
      },
    )
    watch(activeTab, (tab) => {
      if (injectedRouter && injectedRoute.query.catalogTab !== tab) {
        void injectedRouter.replace({
          query: { ...injectedRoute.query, catalogTab: tab },
        })
      }
    })
  }

  const { loading: loadingTypes, error: loadTypesError, run: runLoadTypes } = useListLoadState()
  const { loading: loadingTopics, error: loadTopicsError, run: runLoadTopics } = useListLoadState()
  const {
    runSearch: runTypesSearch,
    runReset: runTypesReset,
    runRefresh: runTypesRefresh,
  } = useListFilterFeedback(loadingTypes)
  const {
    runSearch: runTopicsSearch,
    runReset: runTopicsReset,
    runRefresh: runTopicsRefresh,
  } = useListFilterFeedback(loadingTopics)

  const eventTypeKeyword = ref('')
  const topicKeyword = ref('')
  const eventTypes = ref<EventCatalogTypeRow[]>([])
  const topics = ref<EventCatalogTopicRow[]>([])

  const filteredEventTypes = computed(() =>
    filterCatalogRows(eventTypes.value, eventTypeKeyword.value),
  )
  const filteredTopics = computed(() => filterCatalogRows(topics.value, topicKeyword.value))
  const activeRows = computed<CatalogRow[]>(() =>
    activeTab.value === 'eventTypes' ? filteredEventTypes.value : filteredTopics.value,
  )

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

  const activeTabLabel = computed(() =>
    activeTab.value === 'eventTypes'
      ? t('observability.eventCatalogTabEventTypes')
      : t('observability.eventCatalogTabTopics'),
  )
  const activePlaceholder = computed(() =>
    activeTab.value === 'eventTypes'
      ? t('observability.eventCatalogEventTypesPlaceholder')
      : t('observability.eventCatalogTopicsPlaceholder'),
  )
  const activeLoading = computed(() =>
    activeTab.value === 'eventTypes' ? loadingTypes.value : loadingTopics.value,
  )
  const activeError = computed(() =>
    activeTab.value === 'eventTypes' ? loadTypesError.value : loadTopicsError.value,
  )
  const activeKeyword = computed({
    get: () => (activeTab.value === 'eventTypes' ? eventTypeKeyword.value : topicKeyword.value),
    set: (value: string) => {
      if (activeTab.value === 'eventTypes') eventTypeKeyword.value = value
      else topicKeyword.value = value
    },
  })

  function runActiveSearch() {
    const run = activeTab.value === 'eventTypes' ? runTypesSearch : runTopicsSearch
    return run(() => {})
  }

  function runActiveReset() {
    const run = activeTab.value === 'eventTypes' ? runTypesReset : runTopicsReset
    return run(() => {
      activeKeyword.value = ''
    })
  }

  function refreshActive() {
    const refresh =
      activeTab.value === 'eventTypes'
        ? runTypesRefresh(loadEventTypes)
        : runTopicsRefresh(loadTopics)
    return refresh.catch(() => {
      /* 失败状态由对应列表展示。 */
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

  // setup 期同步发起首屏加载，确保首帧 activeLoading 即为 true，不先闪「暂无数据」空态
  void loadEventTypes().catch(() => {})
  void loadTopics().catch(() => {})
</script>

<style scoped>
  .catalog-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    margin-bottom: 12px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .catalog-toolbar__tabs-group {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .catalog-scope-info {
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

  .catalog-scope-info:hover,
  .catalog-scope-info:focus-visible {
    color: var(--color-primary);
    background: var(--color-primary-soft);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 35%, transparent);
    outline: none;
  }

  .catalog-subtabs {
    min-width: 0;
  }

  .catalog-subtabs :deep(.el-tabs__header) {
    margin-bottom: -1px;
  }

  .catalog-subtabs :deep(.el-tabs__nav-wrap::after) {
    display: none;
  }

  .catalog-subtabs :deep(.el-tabs__item) {
    height: 36px;
    font-size: 13px;
  }

  .catalog-tab-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .catalog-tab-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 18px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-size: 11px;
    font-weight: 600;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .catalog-toolbar__controls {
    display: flex;
    align-items: center;
    gap: 8px;
    padding-bottom: 6px;
  }

  .catalog-search {
    width: 220px;
  }

  .catalog-surface {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow: hidden;
  }

  .catalog-skeleton {
    padding: 16px;
  }

  .catalog-empty {
    padding: 28px 16px;
  }

  .catalog-table-wrap {
    width: 100%;
    overflow-x: auto;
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
    padding: 9px 14px;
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
    padding: 10px 14px;
    vertical-align: middle;
  }

  .catalog-table__col-code {
    width: 260px;
  }

  .catalog-table__col-topic {
    width: 320px;
  }

  .catalog-table__col-cat {
    width: 140px;
  }

  .catalog-table__col-num {
    width: 100px;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .catalog-table th.catalog-table__col-num {
    text-align: right;
  }

  .catalog-table__col-action {
    width: 96px;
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
    .catalog-toolbar__controls {
      width: 100%;
    }

    .catalog-search {
      flex: 1;
      width: auto;
    }

    .catalog-table__col-code,
    .catalog-table__col-topic {
      width: auto;
    }
  }
</style>

<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded">
      <template #actions>
        <el-segmented v-model="viewMode" :options="viewModeOptions" />
      </template>
    </PageHeader>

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
          class="catalog-search"
          clearable
          :prefix-icon="Search"
          :placeholder="activePlaceholder"
          @keyup.enter="runActiveSearch"
          @clear="runActiveReset"
        />
        <el-tooltip :content="t('common.refresh')" placement="top">
          <el-button
            class="catalog-refresh-btn"
            :icon="RefreshCw"
            :loading="activeLoading"
            :aria-label="t('common.refresh')"
            @click="refreshActive"
          />
        </el-tooltip>
        <el-segmented v-if="embedded" v-model="viewMode" size="small" :options="viewModeOptions" />
      </div>
    </div>

    <section v-if="viewMode === 'explorer'" class="catalog-workbench">
      <aside class="catalog-list" :aria-label="activeTabLabel">
        <div v-loading="activeLoading" class="catalog-list__body">
          <button
            v-for="row in activeRows"
            :key="rowKey(row)"
            type="button"
            class="catalog-list__item"
            :class="{ 'catalog-list__item--active': rowKey(row) === selectedKey }"
            @click="selectRow(row)"
          >
            <span class="catalog-list__name">{{ rowTitle(row) }}</span>
            <span class="catalog-list__meta">{{ rowSubtitle(row) }}</span>
          </button>
          <EmptyState v-if="!activeLoading && activeError" variant="error" :image-size="64">
            <template #action>
              <el-button type="primary" @click="refreshActive">{{ t('common.retry') }}</el-button>
            </template>
          </EmptyState>
          <EmptyState
            v-else-if="!activeLoading && activeRows.length === 0"
            :title="t('observability.eventCatalogEmptyTitle')"
            :description="t('observability.eventCatalogEmptyDescription')"
            :image-size="64"
          />
        </div>
      </aside>

      <main class="catalog-detail">
        <template v-if="selectedRow">
          <div class="catalog-detail__header">
            <div class="catalog-detail__title-wrap">
              <h2 class="catalog-detail__title">
                <CopyableText :text="rowTitle(selectedRow)" />
              </h2>
              <p class="catalog-detail__description">
                {{ selectedRow.description || t('observability.eventCatalogDescriptionMissing') }}
              </p>
            </div>
            <el-tag v-if="activeTab === 'eventTypes'" size="small" effect="plain" type="primary">
              {{ selectedCategory }}
            </el-tag>
            <el-tag v-else size="small" effect="plain" type="info">
              {{ t('observability.eventCatalogTabTopics') }}
            </el-tag>
          </div>

          <template v-if="activeTab === 'eventTypes'">
            <div class="catalog-meta-grid catalog-meta-grid--2">
              <div class="catalog-meta-card">
                <span class="catalog-meta-card__label">
                  {{ t('observability.eventCatalogColCategory') }}
                </span>
                <span class="catalog-meta-card__value">{{ selectedCategory }}</span>
              </div>
              <div class="catalog-meta-card">
                <span class="catalog-meta-card__label">
                  {{ t('observability.eventCatalogColEventType') }}
                </span>
                <span class="catalog-meta-card__value catalog-meta-card__value--mono">
                  {{ selectedEventType?.eventType || '—' }}
                </span>
              </div>
            </div>
            <div class="catalog-detail__section-title">
              {{ t('observability.eventCatalogSchemaTitle') }}
            </div>
            <JsonPreview v-if="selectedHasSchema" :data="selectedSchema" />
            <EmptyState
              v-else
              class="catalog-detail__schema-empty"
              :title="t('observability.eventCatalogSchemaMissingTitle')"
              :description="t('observability.eventCatalogSchemaMissingDescription')"
              :image-size="56"
            />
          </template>

          <template v-else>
            <div class="catalog-meta-grid catalog-meta-grid--3">
              <div class="catalog-meta-card">
                <span class="catalog-meta-card__label">
                  {{ t('observability.eventCatalogColTopic') }}
                </span>
                <span class="catalog-meta-card__value catalog-meta-card__value--mono">
                  {{ selectedTopic?.topic || selectedTopic?.name || '—' }}
                </span>
              </div>
              <div class="catalog-meta-card">
                <span class="catalog-meta-card__label">
                  {{ t('observability.eventCatalogColPartitions') }}
                </span>
                <span class="catalog-meta-card__value">
                  {{ selectedTopic?.partitions || '—' }}
                </span>
              </div>
              <div class="catalog-meta-card">
                <span class="catalog-meta-card__label">
                  {{ t('observability.eventCatalogColReplicas') }}
                </span>
                <span class="catalog-meta-card__value">
                  {{ selectedTopic?.replicationFactor || '—' }}
                </span>
              </div>
            </div>
          </template>
        </template>
        <EmptyState
          v-else-if="!activeError"
          :title="t('observability.eventCatalogSelectTitle')"
          :description="t('observability.eventCatalogSelectDescription')"
          :image-size="72"
        />
      </main>
    </section>

    <template v-else>
      <ProTable
        v-if="activeTab === 'eventTypes'"
        :data="pagedEventTypes"
        :loading="loadingTypes"
        :error="loadTypesError"
        :on-retry="loadEventTypes"
        :total="filteredEventTypes.length"
        v-model:page="typePage"
        v-model:page-size="typePageSize"
        :has-active-filters="!!eventTypeKeyword"
        @reset="runActiveReset"
        @change="() => {}"
      >
        <el-table-column
          prop="eventType"
          :label="t('observability.eventCatalogColEventType')"
          min-width="220"
        >
          <template #default="{ row }">
            <CopyableText :text="String(row.eventType ?? '')" />
          </template>
        </el-table-column>
        <el-table-column
          prop="description"
          :label="t('observability.eventCatalogColDescription')"
          min-width="320"
          show-overflow-tooltip
        />
        <el-table-column
          prop="category"
          :label="t('observability.eventCatalogColCategory')"
          width="160"
        />
        <el-table-column :label="t('observability.eventCatalogColActions')" width="104">
          <template #default="{ row }">
            <el-button
              size="small"
              text
              type="primary"
              :icon="Eye"
              @click="openDetail('eventType', row)"
            >
              {{ t('observability.eventCatalogActionDetail') }}
            </el-button>
          </template>
        </el-table-column>
      </ProTable>

      <ProTable
        v-else
        :data="pagedTopics"
        :loading="loadingTopics"
        :error="loadTopicsError"
        :on-retry="loadTopics"
        :total="filteredTopics.length"
        v-model:page="topicPage"
        v-model:page-size="topicPageSize"
        :has-active-filters="!!topicKeyword"
        @reset="runActiveReset"
        @change="() => {}"
      >
        <el-table-column
          prop="topic"
          :label="t('observability.eventCatalogColTopic')"
          min-width="280"
        >
          <template #default="{ row }">
            <CopyableText :text="String(row.topic ?? row.name ?? '')" />
          </template>
        </el-table-column>
        <el-table-column
          prop="partitions"
          :label="t('observability.eventCatalogColPartitions')"
          width="120"
        />
        <el-table-column
          prop="replicationFactor"
          :label="t('observability.eventCatalogColReplicas')"
          width="120"
        />
        <el-table-column
          prop="description"
          :label="t('observability.eventCatalogColDescription')"
          min-width="320"
          show-overflow-tooltip
        />
        <el-table-column :label="t('observability.eventCatalogColActions')" width="104">
          <template #default="{ row }">
            <el-button
              size="small"
              text
              type="primary"
              :icon="Eye"
              @click="openDetail('topic', row)"
            >
              {{ t('observability.eventCatalogActionDetail') }}
            </el-button>
          </template>
        </el-table-column>
      </ProTable>
    </template>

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
  import { computed, inject, onMounted, ref, watch } from 'vue'
  import { routeLocationKey, routerKey } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    listEventTypes,
    listKafkaTopics,
    type EventCatalogTopicRow,
    type EventCatalogTypeRow,
  } from '@/api/eventCatalog'
  import { toPageResult } from '@/api/adapters'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import {
    filterCatalogRows,
    hasCatalogSchema,
    parseCatalogSchema,
  } from './eventCatalogPresentation'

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
  const viewMode = ref<'explorer' | 'dense'>('explorer')
  const viewModeOptions = computed(() => [
    { label: t('observability.eventCatalogViewExplorer'), value: 'explorer' },
    { label: t('observability.eventCatalogViewDense'), value: 'dense' },
  ])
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
  const typePage = ref(1)
  const typePageSize = ref(15)
  const topicPage = ref(1)
  const topicPageSize = ref(15)
  const selectedEventType = ref<EventCatalogTypeRow | null>(null)
  const selectedTopic = ref<EventCatalogTopicRow | null>(null)

  const filteredEventTypes = computed(() =>
    filterCatalogRows(eventTypes.value, eventTypeKeyword.value),
  )
  const filteredTopics = computed(() => filterCatalogRows(topics.value, topicKeyword.value))
  const pagedEventTypes = computed(
    () => toPageResult(filteredEventTypes.value, typePage.value, typePageSize.value).records,
  )
  const pagedTopics = computed(
    () => toPageResult(filteredTopics.value, topicPage.value, topicPageSize.value).records,
  )
  const activeRows = computed<CatalogRow[]>(() =>
    activeTab.value === 'eventTypes' ? filteredEventTypes.value : filteredTopics.value,
  )
  const selectedRow = computed<CatalogRow | null>(() =>
    activeTab.value === 'eventTypes' ? selectedEventType.value : selectedTopic.value,
  )
  const selectedKey = computed(() => (selectedRow.value ? rowKey(selectedRow.value) : ''))
  const selectedSchema = computed(() =>
    activeTab.value === 'eventTypes' && selectedEventType.value
      ? parseCatalogSchema(selectedEventType.value.schema)
      : {},
  )
  const selectedHasSchema = computed(
    () => activeTab.value === 'eventTypes' && hasCatalogSchema(selectedEventType.value?.schema),
  )
  const selectedCategory = computed(() => {
    const category = selectedEventType.value?.category?.trim()
    return category && category !== '—' ? category : t('observability.eventCatalogCategoryMissing')
  })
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

  function rowKey(row: CatalogRow): string {
    return 'eventType' in row ? row.eventType : row.topic || row.name || ''
  }

  function rowTitle(row: CatalogRow): string {
    return rowKey(row) || '—'
  }

  function rowSubtitle(row: CatalogRow): string {
    return 'eventType' in row
      ? row.category || row.description || '—'
      : row.description || `${row.partitions} / ${row.replicationFactor}`
  }

  function selectRow(row: CatalogRow) {
    if ('eventType' in row) selectedEventType.value = row
    else selectedTopic.value = row
  }

  function keepSelection() {
    if (activeTab.value === 'eventTypes') {
      if (
        !filteredEventTypes.value.some(
          (row) => row.eventType === selectedEventType.value?.eventType,
        )
      ) {
        selectedEventType.value = filteredEventTypes.value[0] ?? null
      }
    } else if (!filteredTopics.value.some((row) => row.topic === selectedTopic.value?.topic)) {
      selectedTopic.value = filteredTopics.value[0] ?? null
    }
  }

  function runActiveSearch() {
    const run = activeTab.value === 'eventTypes' ? runTypesSearch : runTopicsSearch
    return run(() => {
      if (activeTab.value === 'eventTypes') typePage.value = 1
      else topicPage.value = 1
      keepSelection()
    })
  }

  function runActiveReset() {
    const run = activeTab.value === 'eventTypes' ? runTypesReset : runTopicsReset
    return run(() => {
      activeKeyword.value = ''
      keepSelection()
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
      keepSelection()
    }).catch((error) => {
      eventTypes.value = []
      selectedEventType.value = null
      throw error
    })
  }

  async function loadTopics() {
    await runLoadTopics(async () => {
      topics.value = await listKafkaTopics()
      keepSelection()
    }).catch((error) => {
      topics.value = []
      selectedTopic.value = null
      throw error
    })
  }

  watch([activeTab, filteredEventTypes, filteredTopics], keepSelection)

  onMounted(() => {
    void loadEventTypes().catch(() => {})
    void loadTopics().catch(() => {})
  })
</script>

<style scoped>
  .catalog-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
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
    height: 38px;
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
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    font-size: 11px;
    font-weight: 600;
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .catalog-toolbar__controls {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .catalog-search {
    width: 220px;
  }

  .catalog-refresh-btn {
    width: 32px;
    height: 32px;
    padding: 0;
  }

  .catalog-scope-alert {
    margin-bottom: 12px;
  }

  .catalog-workbench {
    display: grid;
    min-height: 32rem;
    grid-template-columns: minmax(16rem, 21rem) minmax(0, 1fr);
    overflow: hidden;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .catalog-list {
    min-width: 0;
    border-right: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .catalog-list__body {
    max-height: clamp(18rem, calc(100dvh - 18rem), 38rem);
    padding: 8px;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .catalog-list__item {
    display: flex;
    width: 100%;
    flex-direction: column;
    gap: 2px;
    padding: 9px 12px;
    color: var(--color-text-primary);
    text-align: left;
    border: 1px solid transparent;
    border-radius: var(--radius-md);
    background: transparent;
    cursor: pointer;
    transition:
      background-color 0.14s ease,
      border-color 0.14s ease;
  }

  .catalog-list__item:hover {
    background: var(--color-bg-card);
    border-color: var(--color-border-light);
  }

  .catalog-list__item:focus-visible {
    background: var(--color-bg-card);
    border-color: var(--color-primary);
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .catalog-list__item--active {
    background: var(--color-bg-card);
    border-color: color-mix(in srgb, var(--color-primary) 38%, var(--color-border-light));
    box-shadow: inset 3px 0 0 var(--color-primary);
  }

  .catalog-list__name {
    overflow: hidden;
    font-family: var(--font-mono);
    font-size: 13px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .catalog-list__meta {
    overflow: hidden;
    color: var(--color-text-tertiary);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .catalog-detail {
    min-width: 0;
    padding: 20px 24px;
  }

  .catalog-detail__header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .catalog-detail__title-wrap {
    min-width: 0;
  }

  .catalog-detail__title {
    margin: 0;
    font-family: var(--font-mono);
    font-size: 17px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.4;
  }

  .catalog-detail__description {
    margin: 6px 0 0;
    color: var(--color-text-secondary);
    font-size: 13px;
    line-height: 1.55;
  }

  .catalog-meta-grid {
    display: grid;
    gap: 12px;
    margin-top: 16px;
  }

  .catalog-meta-grid--2 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .catalog-meta-grid--3 {
    grid-template-columns: minmax(0, 1.8fr) repeat(2, minmax(0, 1fr));
  }

  .catalog-meta-card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-md);
    background: var(--color-bg-subtle);
    min-width: 0;
  }

  .catalog-meta-card__label {
    font-size: 11.5px;
    font-weight: 500;
    color: var(--color-text-tertiary);
  }

  .catalog-meta-card__value {
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  .catalog-meta-card__value--mono {
    font-family: var(--font-mono);
    font-size: 13px;
  }

  .catalog-detail__section-title {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 20px 0 10px;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .catalog-detail__section-title::before {
    content: '';
    width: 3px;
    height: 13px;
    border-radius: 999px;
    background: var(--color-primary);
    flex-shrink: 0;
  }

  .catalog-detail__schema-empty {
    border: 1px dashed var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
  }

  @media (max-width: 960px) {
    .catalog-workbench {
      grid-template-columns: 1fr;
    }

    .catalog-list {
      border-right: 0;
      border-bottom: 1px solid var(--color-border-light);
    }

    .catalog-list__body {
      max-height: 18rem;
    }

    .catalog-meta-grid--3 {
      grid-template-columns: 1fr;
    }
  }

  @media (max-width: 640px) {
    .catalog-workbench {
      min-height: 0;
    }

    .catalog-list__body {
      max-height: 12rem;
    }

    .catalog-detail {
      padding: var(--space-md);
    }

    .catalog-detail__header {
      flex-direction: column;
      gap: var(--space-sm);
    }

    .catalog-meta-grid--2 {
      grid-template-columns: 1fr;
    }

    .catalog-search {
      width: 100%;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .catalog-list__item {
      transition: none;
    }
  }
</style>

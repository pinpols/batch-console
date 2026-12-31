<template>
  <PageContainer>
    <section class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <el-tabs v-model="activeTab" class="pill-tabs">
            <el-tab-pane :label="t('lineageEvidence.tabEvidence')" name="evidence">
              <ListPageQueryBar
                :filter-busy="loadingEvidence"
                :refresh-busy="loadingEvidence"
                :disabled="loadingEvidence"
                @search="loadEvidence"
                @reset="resetEvidence"
                @refresh="loadEvidence"
              >
                <el-form-item :label="t('lineageEvidence.queryMode')">
                  <el-segmented v-model="evidenceMode" :options="evidenceModeOptions" />
                </el-form-item>
                <el-form-item
                  v-if="evidenceMode === 'businessKey'"
                  :label="t('lineageEvidence.businessKeyLabel')"
                >
                  <el-input
                    ref="businessKeyInputRef"
                    v-model="businessKey"
                    class="query-w-320"
                    clearable
                    :placeholder="t('lineageEvidence.businessKeyPlaceholder')"
                  />
                </el-form-item>
                <el-form-item v-else :label="t('lineageEvidence.resultVersionIdLabel')">
                  <el-input-number
                    ref="resultVersionInputRef"
                    v-model="resultVersionId"
                    :min="1"
                    controls-position="right"
                  />
                </el-form-item>
              </ListPageQueryBar>

              <div v-if="!evidence && loadingEvidence" class="lineage-placeholder">
                <el-skeleton :rows="5" animated />
              </div>
              <div
                v-else-if="!evidence"
                class="workspace-stage workspace-stage--center lineage-placeholder--empty"
              >
                <EmptyState
                  variant="empty"
                  :description="t('lineageEvidence.emptyHint')"
                  :image-size="76"
                >
                  <template #action>
                    <el-button type="primary" :icon="Search" @click="focusEvidenceInput">
                      {{ t('common.search') }}
                    </el-button>
                  </template>
                </EmptyState>
              </div>

              <div v-if="evidence" class="evidence-grid">
                <MetricCard
                  class="evidence-scope"
                  :label="t('lineageEvidence.metricScope')"
                  :value="coverageScopeLabel(evidence.coverage?.scope)"
                  :description="t('lineageEvidence.metricScopeDesc')"
                />
                <MetricCard
                  :label="t('lineageEvidence.metricPipelines')"
                  :value="String(evidence.coverage?.pipelineInstanceCount ?? 0)"
                  :description="t('lineageEvidence.metricPipelinesDesc')"
                />
                <MetricCard
                  :label="t('lineageEvidence.metricFiles')"
                  :value="String(evidence.coverage?.fileRecordCount ?? 0)"
                  :description="t('lineageEvidence.metricFilesDesc')"
                />
                <MetricCard
                  :label="t('lineageEvidence.metricDispatches')"
                  :value="String(evidence.coverage?.dispatchRecordCount ?? 0)"
                  :description="t('lineageEvidence.metricDispatchesDesc')"
                />
              </div>

              <section
                v-if="evidence"
                class="lineage-section"
                aria-labelledby="lineage-summary-title"
              >
                <h2 id="lineage-summary-title" class="lineage-section__header">
                  {{ t('lineageEvidence.summaryTitle') }}
                </h2>
                <p class="lineage-summary__hint">{{ t('lineageEvidence.summaryHint') }}</p>
                <div class="lineage-summary">
                  <article class="lineage-summary__card">
                    <h3>{{ t('lineageEvidence.resultVersionTitle') }}</h3>
                    <p>
                      {{ t('lineageEvidence.recordId') }}: {{ evidence.resultVersion.id ?? '—' }}
                    </p>
                    <p>
                      {{ t('lineageEvidence.businessKeyLabel') }}:
                      {{ evidence.resultVersion.businessKey || '—' }}
                    </p>
                    <p>
                      {{ t('lineageEvidence.versionNo') }}:
                      {{ evidence.resultVersion.versionNo ?? '—' }}
                    </p>
                    <p>
                      {{ t('lineageEvidence.jobInstanceId') }}:
                      {{ evidence.resultVersion.jobInstanceId ?? '—' }}
                    </p>
                  </article>
                  <article class="lineage-summary__card">
                    <h3>{{ t('lineageEvidence.jobInstanceTitle') }}</h3>
                    <template v-if="evidence.jobInstance">
                      <p>
                        {{ t('lineageEvidence.recordId') }}: {{ evidence.jobInstance.id ?? '—' }}
                      </p>
                      <p>
                        {{ t('lineageEvidence.jobCodeLabel') }}:
                        {{ evidence.jobInstance.jobCode || '—' }}
                      </p>
                      <p>
                        {{ t('lineageEvidence.recordStatus') }}:
                        {{ evidence.jobInstance.instanceStatus || '—' }}
                      </p>
                      <p>
                        {{ t('lineageEvidence.relatedFileId') }}:
                        {{ evidence.jobInstance.relatedFileId ?? '—' }}
                      </p>
                    </template>
                    <p v-else>{{ t('lineageEvidence.recordUnavailable') }}</p>
                  </article>
                </div>
                <div class="lineage-summary__groups">
                  <section>
                    <h3>{{ t('lineageEvidence.pipelineInstances') }}</h3>
                    <p v-if="!evidence.pipelineInstances?.length">{{ t('common.noData') }}</p>
                    <ul v-else>
                      <li
                        v-for="(item, index) in evidence.pipelineInstances.slice(0, 3)"
                        :key="item.id ?? index"
                      >
                        <strong>#{{ item.id ?? '—' }}</strong>
                        <span
                          >{{ t('lineageEvidence.recordStatus') }}:
                          {{ item.runStatus || '—' }}</span
                        >
                        <span
                          >{{ t('lineageEvidence.jobInstanceId') }}:
                          {{ item.relatedJobInstanceId ?? '—' }}</span
                        >
                        <span
                          >{{ t('lineageEvidence.relatedFileId') }}: {{ item.fileId ?? '—' }}</span
                        >
                      </li>
                    </ul>
                    <p v-if="(evidence.pipelineInstances?.length ?? 0) > 3">
                      {{
                        t('lineageEvidence.moreRecords', {
                          count: (evidence.pipelineInstances?.length ?? 0) - 3,
                        })
                      }}
                    </p>
                  </section>
                  <section>
                    <h3>{{ t('lineageEvidence.fileRecords') }}</h3>
                    <p v-if="!evidence.fileRecords?.length">{{ t('common.noData') }}</p>
                    <ul v-else>
                      <li
                        v-for="(item, index) in evidence.fileRecords.slice(0, 3)"
                        :key="item.id ?? index"
                      >
                        <strong>#{{ item.id ?? '—' }}</strong>
                        <span>{{ t('lineageEvidence.fileName') }}: {{ item.fileName || '—' }}</span>
                        <span
                          >{{ t('lineageEvidence.recordStatus') }}:
                          {{ item.fileStatus || '—' }}</span
                        >
                      </li>
                    </ul>
                    <p v-if="(evidence.fileRecords?.length ?? 0) > 3">
                      {{
                        t('lineageEvidence.moreRecords', {
                          count: (evidence.fileRecords?.length ?? 0) - 3,
                        })
                      }}
                    </p>
                  </section>
                  <section>
                    <h3>{{ t('lineageEvidence.dispatchRecords') }}</h3>
                    <p v-if="!evidence.dispatchRecords?.length">{{ t('common.noData') }}</p>
                    <ul v-else>
                      <li
                        v-for="(item, index) in evidence.dispatchRecords.slice(0, 3)"
                        :key="item.id ?? index"
                      >
                        <strong>#{{ item.id ?? '—' }}</strong>
                        <span
                          >{{ t('lineageEvidence.recordStatus') }}:
                          {{ item.dispatchStatus || '—' }}</span
                        >
                        <span
                          >{{ t('lineageEvidence.relatedFileId') }}: {{ item.fileId ?? '—' }}</span
                        >
                        <span
                          >{{ t('lineageEvidence.pipelineId') }}:
                          {{ item.pipelineInstanceId ?? '—' }}</span
                        >
                      </li>
                    </ul>
                    <p v-if="(evidence.dispatchRecords?.length ?? 0) > 3">
                      {{
                        t('lineageEvidence.moreRecords', {
                          count: (evidence.dispatchRecords?.length ?? 0) - 3,
                        })
                      }}
                    </p>
                  </section>
                </div>
                <el-alert
                  v-if="evidence.coverage?.knownGaps?.length"
                  type="warning"
                  :closable="false"
                  show-icon
                >
                  <template #title>{{ t('lineageEvidence.coverageGaps') }}</template>
                  <ul>
                    <li v-for="gap in evidence.coverage.knownGaps" :key="gap">
                      {{ coverageGapLabel(gap) }}
                    </li>
                  </ul>
                </el-alert>
              </section>

              <LineageRelationExplorer v-if="evidence" :evidence="evidence" />

              <el-collapse v-if="evidence" class="lineage-section">
                <el-collapse-item :title="t('lineageEvidence.originalEvidence')" name="original">
                  <h3 class="lineage-section__header">
                    {{ t('lineageEvidence.resultVersionTitle') }}
                  </h3>
                  <JsonPreview :data="evidence.resultVersion" />
                  <h3 class="lineage-section__header">
                    {{ t('lineageEvidence.jobInstanceTitle') }}
                  </h3>
                  <JsonPreview :data="evidence.jobInstance" />
                  <h3 class="lineage-section__header">{{ t('lineageEvidence.coverageTitle') }}</h3>
                  <JsonPreview :data="evidence.coverage" />
                </el-collapse-item>
              </el-collapse>

              <section v-if="evidence" class="lineage-section">
                <div class="lineage-section__header">
                  {{ t('lineageEvidence.relatedRowsTitle') }}
                </div>
                <el-tabs v-model="relatedTab" class="sub-tabs-underline">
                  <el-tab-pane :label="t('lineageEvidence.pipelineInstances')" name="pipelines">
                    <GenericRowsTable :rows="evidence.pipelineInstances || []" />
                  </el-tab-pane>
                  <el-tab-pane :label="t('lineageEvidence.fileRecords')" name="files">
                    <GenericRowsTable :rows="evidence.fileRecords || []" />
                  </el-tab-pane>
                  <el-tab-pane :label="t('lineageEvidence.dispatchRecords')" name="dispatches">
                    <GenericRowsTable :rows="evidence.dispatchRecords || []" />
                  </el-tab-pane>
                </el-tabs>
              </section>
            </el-tab-pane>

            <el-tab-pane :label="t('lineageEvidence.tabReadiness')" name="readiness">
              <ListPageQueryBar
                :filter-busy="loadingReadiness"
                :refresh-busy="loadingReadiness"
                :disabled="loadingReadiness"
                @search="loadReadiness"
                @reset="resetReadiness"
                @refresh="loadReadiness"
              >
                <el-form-item :label="t('lineageEvidence.jobCodeLabel')">
                  <el-input
                    ref="readinessJobCodeInputRef"
                    v-model="readinessQuery.jobCode"
                    class="query-w-260"
                    clearable
                    :placeholder="t('lineageEvidence.jobCodePlaceholder')"
                  />
                </el-form-item>
                <el-form-item :label="t('lineageEvidence.bizDateLabel')">
                  <el-date-picker
                    v-model="readinessQuery.bizDate"
                    type="date"
                    value-format="YYYY-MM-DD"
                    :placeholder="t('lineageEvidence.bizDatePlaceholder')"
                  />
                </el-form-item>
              </ListPageQueryBar>

              <div v-if="!readiness && loadingReadiness" class="lineage-placeholder">
                <el-skeleton :rows="4" animated />
              </div>
              <div
                v-else-if="!readiness"
                class="workspace-stage workspace-stage--center lineage-placeholder--empty"
              >
                <EmptyState
                  variant="empty"
                  :description="t('lineageEvidence.readinessEmptyHint')"
                  :image-size="76"
                >
                  <template #action>
                    <el-button type="primary" :icon="Search" @click="focusReadinessInput">
                      {{ t('common.search') }}
                    </el-button>
                  </template>
                </EmptyState>
              </div>

              <section v-if="readiness" class="lineage-section">
                <div class="lineage-section__header readiness-header">
                  <span>{{ t('lineageEvidence.readinessTitle') }}</span>
                  <el-tag :type="readiness.ready ? 'success' : 'warning'" effect="plain">
                    {{ readiness.ready ? t('common.yes') : t('common.no') }}
                  </el-tag>
                </div>
                <el-descriptions :column="isMobile ? 1 : isCompact ? 2 : 3" border size="small">
                  <el-descriptions-item :label="t('lineageEvidence.reason')">
                    {{ readiness.reason || '—' }}
                  </el-descriptions-item>
                  <el-descriptions-item :label="t('lineageEvidence.assetCode')">
                    {{ readiness.assetCode || '—' }}
                  </el-descriptions-item>
                  <el-descriptions-item :label="t('lineageEvidence.partitionKey')">
                    {{ readiness.partitionKey || '—' }}
                  </el-descriptions-item>
                  <el-descriptions-item :label="t('lineageEvidence.businessKeyLabel')">
                    {{ readiness.businessKey || '—' }}
                  </el-descriptions-item>
                  <el-descriptions-item :label="t('lineageEvidence.freshnessStatus')">
                    {{ readiness.freshnessStatus || '—' }}
                  </el-descriptions-item>
                  <el-descriptions-item :label="t('lineageEvidence.versionNo')">
                    {{ readiness.versionNo ?? '—' }}
                  </el-descriptions-item>
                  <el-descriptions-item :label="t('lineageEvidence.jobInstanceId')">
                    <router-link
                      v-if="readiness.jobInstanceId"
                      class="cell-link"
                      :to="`/monitor/job-instances/${readiness.jobInstanceId}`"
                    >
                      #{{ readiness.jobInstanceId }}
                    </router-link>
                    <span v-else class="cell-empty">—</span>
                  </el-descriptions-item>
                  <el-descriptions-item :label="t('lineageEvidence.payloadRef')">
                    {{ readiness.payloadRef || '—' }}
                  </el-descriptions-item>
                </el-descriptions>
              </section>
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </section>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, defineComponent, h, onMounted, reactive, ref, watch, type PropType } from 'vue'
  import { Search } from '@lucide/vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElTable, ElTableColumn } from 'element-plus'
  import {
    getAssetPartitionReadiness,
    getLineageEvidenceByBusinessKey,
    getLineageEvidenceByResultVersion,
    type AssetPartitionReadiness,
    type LineageEvidence,
  } from '@/api/lineage'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useRouteTab } from '@/composables/useRouteTab'
  import { useResponsive } from '@/composables/useResponsive'
  import PageContainer from '@/components/common/PageContainer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import MetricCard from '@/components/common/MetricCard.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import LineageRelationExplorer from './LineageRelationExplorer.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { toPageResult } from '@/api/adapters'
  import { todayBusinessDate } from '@/utils/datetime'

  const { t } = useI18n({ useScope: 'global' })
  const { isMobile, isCompact } = useResponsive()
  const coverageScopes: Record<string, string> = {
    BFS_HOT_TABLES: 'lineageEvidence.scopeHot',
    BFS_HOT_AND_ARCHIVE: 'lineageEvidence.scopeHotAndArchive',
  }
  const coverageGaps: Record<string, string> = {
    'job_instance not found in hot or archive tables': 'lineageEvidence.gapJobMissing',
    'payload_ref file_record not found in hot or archive tables':
      'lineageEvidence.gapPayloadMissing',
    'no related file_record found in hot or archive tables': 'lineageEvidence.gapFileMissing',
    'no dispatch receipt found in hot or archive tables': 'lineageEvidence.gapDispatchMissing',
  }

  function coverageScopeLabel(scope?: string | null): string {
    if (!scope) return '—'
    const key = coverageScopes[scope]
    return key ? t(key) : scope
  }

  function coverageGapLabel(gap: string): string {
    const key = coverageGaps[gap]
    return key ? t(key) : gap
  }

  const tenant = useTenantStore()
  const route = useRoute()
  const evidenceScope = useTenantRequestScope()
  const readinessScope = useTenantRequestScope()
  const activeTab = useRouteTab<'evidence' | 'readiness'>({
    tabs: ['evidence', 'readiness'],
    defaultTab: 'evidence',
  })
  const relatedTab = ref<'pipelines' | 'files' | 'dispatches'>('pipelines')
  const businessKeyInputRef = ref<{ focus?: () => void } | null>(null)
  const resultVersionInputRef = ref<{ focus?: () => void } | null>(null)
  const readinessJobCodeInputRef = ref<{ focus?: () => void } | null>(null)

  function focusEvidenceInput() {
    if (evidenceMode.value === 'businessKey') {
      if (businessKey.value.trim()) {
        void loadEvidence()
      } else {
        businessKeyInputRef.value?.focus?.()
      }
      return
    }
    if (resultVersionId.value != null) {
      void loadEvidence()
    } else {
      resultVersionInputRef.value?.focus?.()
    }
  }

  function focusReadinessInput() {
    if (readinessQuery.jobCode.trim()) {
      void loadReadiness()
    } else {
      readinessJobCodeInputRef.value?.focus?.()
    }
  }
  const evidenceMode = ref<'businessKey' | 'resultVersion'>('businessKey')
  const businessKey = ref('')
  const resultVersionId = ref<number | undefined>(undefined)
  const evidence = ref<LineageEvidence | null>(null)
  const loadingEvidence = ref(false)

  const readinessQuery = reactive({
    jobCode: '',
    bizDate: todayBusinessDate(),
  })
  const readiness = ref<AssetPartitionReadiness | null>(null)
  const loadingReadiness = ref(false)

  const evidenceModeOptions = computed(() => [
    { label: t('lineageEvidence.modeBusinessKey'), value: 'businessKey' },
    { label: t('lineageEvidence.modeResultVersion'), value: 'resultVersion' },
  ])

  async function loadEvidence() {
    if (evidenceMode.value === 'businessKey' && !businessKey.value.trim()) {
      ElMessage.warning(t('lineageEvidence.businessKeyRequired'))
      return
    }
    if (evidenceMode.value === 'resultVersion' && !resultVersionId.value) {
      ElMessage.warning(t('lineageEvidence.resultVersionRequired'))
      return
    }
    const scope = evidenceScope.begin()
    if (!scope.tenantId) return
    loadingEvidence.value = true
    try {
      const response =
        evidenceMode.value === 'businessKey'
          ? await getLineageEvidenceByBusinessKey(businessKey.value.trim(), scope.tenantId)
          : await getLineageEvidenceByResultVersion(resultVersionId.value as number, scope.tenantId)
      if (!evidenceScope.isCurrent(scope)) return
      evidence.value = response
      ElMessage.success(t('lineageEvidence.loadOk'))
    } catch (error) {
      if (!evidenceScope.isCurrent(scope)) return
      throw error
    } finally {
      if (evidenceScope.isCurrent(scope)) loadingEvidence.value = false
    }
  }

  function resetEvidence() {
    evidenceScope.begin()
    loadingEvidence.value = false
    businessKey.value = ''
    resultVersionId.value = undefined
    evidence.value = null
  }

  async function loadReadiness() {
    if (!readinessQuery.jobCode.trim() || !readinessQuery.bizDate) {
      ElMessage.warning(t('lineageEvidence.readinessRequired'))
      return
    }
    const scope = readinessScope.begin()
    if (!scope.tenantId) return
    loadingReadiness.value = true
    try {
      const response = await getAssetPartitionReadiness({
        tenantId: scope.tenantId,
        jobCode: readinessQuery.jobCode.trim(),
        bizDate: readinessQuery.bizDate,
      })
      if (!readinessScope.isCurrent(scope)) return
      readiness.value = response
      ElMessage.success(t('lineageEvidence.loadOk'))
    } catch (error) {
      if (!readinessScope.isCurrent(scope)) return
      throw error
    } finally {
      if (readinessScope.isCurrent(scope)) loadingReadiness.value = false
    }
  }

  function resetReadiness() {
    readinessScope.begin()
    loadingReadiness.value = false
    readinessQuery.jobCode = ''
    readinessQuery.bizDate = todayBusinessDate()
    readiness.value = null
  }

  watch(
    [evidenceMode, businessKey, resultVersionId],
    () => {
      evidenceScope.begin()
      loadingEvidence.value = false
      evidence.value = null
    },
    { flush: 'sync' },
  )
  watch(
    [() => readinessQuery.jobCode, () => readinessQuery.bizDate],
    () => {
      readinessScope.begin()
      loadingReadiness.value = false
      readiness.value = null
    },
    { flush: 'sync' },
  )
  // 作业实例详情、链路诊断按 businessKey 或 resultVersionId 深链进入时直接查询
  function applyEvidenceDeepLink() {
    const { businessKey: linkedKey, resultVersionId: linkedVersion } = route.query
    if (typeof linkedKey === 'string' && linkedKey.trim()) {
      evidenceMode.value = 'businessKey'
      businessKey.value = linkedKey.trim()
    } else if (typeof linkedVersion === 'string' && Number(linkedVersion) > 0) {
      evidenceMode.value = 'resultVersion'
      resultVersionId.value = Number(linkedVersion)
    } else {
      return
    }
    activeTab.value = 'evidence'
    void loadEvidence()
  }
  onMounted(applyEvidenceDeepLink)

  useTenantReload(() => {
    evidenceScope.begin()
    readinessScope.begin()
    loadingEvidence.value = false
    loadingReadiness.value = false
    evidence.value = null
    readiness.value = null
  })

  function formatGenericCell(value: unknown): string {
    if (value == null || value === '') return '—'
    if (typeof value === 'object') return JSON.stringify(value)
    return String(value)
  }

  // 只为已确认的业务标识提供完整查看，动态元数据与存储字段保留原有展示边界。
  const inspectableEvidenceFields = new Set([
    'jobCode',
    'fileCode',
    'fileName',
    'bizType',
    'channelCode',
    'traceId',
  ])

  const GenericRowsTable = defineComponent({
    name: 'GenericRowsTable',
    props: {
      rows: {
        type: Array as PropType<Record<string, unknown>[]>,
        required: true,
      },
    },
    setup(props) {
      function evidenceColumnWidth(key: string): {
        width?: number
        minWidth?: number
        longText: boolean
      } {
        if (key === 'id' || /(Count|No|Seq|Version)$/.test(key))
          return { width: 88, longText: false }
        if (/Date$/.test(key)) return { width: 110, longText: false }
        if (/Status$|Type$/.test(key)) return { width: 118, longText: false }
        if (/At$|Time$/.test(key)) return { width: 168, longText: false }
        return { minWidth: 152, longText: true }
      }
      const page = ref(1)
      const pageSize = ref(15)
      watch(
        () => props.rows,
        () => {
          page.value = 1
        },
      )
      const pagedRows = computed(() => toPageResult(props.rows, page.value, pageSize.value).records)
      const columns = computed(() => {
        const keys = new Set<string>()
        for (const row of props.rows.slice(0, 10)) {
          for (const key of Object.keys(row)) keys.add(key)
        }
        return [...keys].slice(0, 6)
      })
      return () =>
        h('div', [
          h(
            ElTable,
            {
              data: pagedRows.value,
              border: true,
              stripe: true,
              size: 'small',
              class: 'console-table generic-el-table',
              emptyText: t('common.noData'),
            },
            () =>
              columns.value.map((key) => {
                const sizing = evidenceColumnWidth(key)
                return h(
                  ElTableColumn,
                  {
                    key,
                    label: key,
                    width: sizing.width,
                    minWidth: sizing.minWidth,
                    showOverflowTooltip: sizing.longText && !inspectableEvidenceFields.has(key),
                  },
                  {
                    default: ({ row }: { row: Record<string, unknown> }) => {
                      const value = row[key]
                      if (
                        inspectableEvidenceFields.has(key) &&
                        typeof value === 'string' &&
                        value !== ''
                      ) {
                        return h(CopyableText, { text: value, copyable: false })
                      }
                      return formatGenericCell(value)
                    },
                  },
                )
              }),
          ),
          h(TablePagerBar, {
            page: page.value,
            pageSize: pageSize.value,
            total: props.rows.length,
            'onUpdate:page': (next: number) => {
              page.value = next
            },
            'onUpdate:pageSize': (next: number) => {
              pageSize.value = next
              page.value = 1
            },
          }),
        ])
    },
  })
</script>

<style scoped>
  .evidence-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-md);
    margin-top: var(--page-block-gap);
  }

  .evidence-scope :deep(.metric-card__value) {
    font-family: inherit;
    font-size: var(--font-size-lg);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .lineage-section {
    margin-top: var(--page-block-gap);
  }

  .lineage-section__header {
    margin-bottom: var(--space-sm);
    color: var(--color-text-primary);
    font-size: 13px;
    font-weight: 650;
  }

  .lineage-summary__hint {
    color: var(--color-text-secondary);
  }
  .lineage-summary,
  .lineage-summary__groups {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
    gap: var(--space-md);
    margin: var(--space-md) 0;
  }
  .lineage-summary__card,
  .lineage-summary__groups section {
    padding: var(--space-md);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    overflow-wrap: anywhere;
  }
  .lineage-summary h3,
  .lineage-summary__groups h3 {
    margin: 0 0 var(--space-sm);
    font-size: 14px;
  }
  .lineage-summary p,
  .lineage-summary__groups p {
    margin: var(--space-xs) 0;
  }
  .lineage-summary__groups ul {
    padding: 0;
    margin: 0;
    list-style: none;
  }
  .lineage-summary__groups li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-sm);
    padding: var(--space-sm) 0;
    border-bottom: 1px solid var(--color-border-light);
  }
  .lineage-summary__groups li:last-child {
    border-bottom: 0;
  }

  .readiness-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
  }

  .generic-el-table {
    width: 100%;
  }

  .lineage-placeholder {
    margin-top: var(--space-md);
    padding: var(--space-lg);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
  }

  .lineage-placeholder--empty {
    min-height: 240px;
    margin-top: var(--page-block-gap);
  }

  @media (max-width: 1080px) {
    .evidence-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>

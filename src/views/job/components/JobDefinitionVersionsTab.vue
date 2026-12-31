<template>
  <div class="job-versions-tab">
    <div class="job-versions-tab__banner">
      <p class="job-versions-tab__hint">{{ t('jobDefinitionVersions.subtitle') }}</p>
      <div class="job-versions-tab__toolbar">
        <div
          v-if="versions.length >= 2"
          class="version-compare-bar"
          role="group"
          :aria-label="t('jobDefinitionVersions.compareBarLabel')"
        >
          <el-select
            v-model="compareFromVersion"
            class="version-compare-bar__select"
            :placeholder="t('jobDefinitionVersions.fromVersionPlaceholder')"
            :aria-label="t('jobDefinitionVersions.fromVersionPlaceholder')"
          >
            <el-option
              v-for="item in versions"
              :key="`from-${item.version}`"
              :label="versionOptionLabel(item)"
              :value="item.version"
            />
          </el-select>
          <span class="version-compare-bar__arrow" aria-hidden="true">→</span>
          <el-select
            v-model="compareToVersion"
            class="version-compare-bar__select"
            :placeholder="t('jobDefinitionVersions.toVersionPlaceholder')"
            :aria-label="t('jobDefinitionVersions.toVersionPlaceholder')"
          >
            <el-option
              v-for="item in versions"
              :key="`to-${item.version}`"
              :label="versionOptionLabel(item)"
              :value="item.version"
            />
          </el-select>
          <el-button
            type="primary"
            plain
            :disabled="!canCompareSelectedPair"
            @click="compareSelectedPair"
          >
            {{ t('jobDefinitionVersions.compareAction') }}
          </el-button>
        </div>
        <el-button :icon="Refresh" :loading="loading" @click="loadVersions">
          {{ t('common.refresh') }}
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="canRollback && writesFrozen"
      type="warning"
      :closable="false"
      show-icon
      :title="t('jobDefinitionVersions.writesFrozenHint')"
    />

    <el-alert
      v-if="rollbackError"
      type="error"
      closable
      show-icon
      class="job-versions-tab__err"
      :title="rollbackError"
      @close="rollbackError = ''"
    />

    <el-alert
      v-if="loadError"
      type="error"
      :closable="false"
      show-icon
      class="job-versions-tab__err"
    >
      <template #title>{{ loadError }}</template>
      <el-button link type="primary" @click="loadVersions">{{ t('common.retry') }}</el-button>
    </el-alert>

    <el-table
      v-loading="loading"
      :data="pagedVersions"
      row-key="version"
      size="small"
      stripe
      border
      class="console-table detail-table"
      :empty-text="t('jobDefinitionVersions.empty')"
    >
      <template #empty>
        <EmptyState :description="t('jobDefinitionVersions.empty')" :image-size="64" />
      </template>

      <el-table-column :label="t('jobDefinitionVersions.colVersion')" width="136">
        <template #default="{ row }">
          <span class="version-cell">
            <span class="mono version-cell__num">v{{ row.version }}</span>
            <el-tag v-if="row.current" size="small" type="primary" effect="light">
              {{ t('jobDefinitionVersions.currentBadge') }}
            </el-tag>
          </span>
        </template>
      </el-table-column>

      <el-table-column :label="t('jobDefinitionVersions.colChangeType')" width="168">
        <template #default="{ row }">
          <span class="change-type-cell">
            <span>{{ changeTypeLabel(row.changeType) }}</span>
            <span v-if="row.sourceVersion != null" class="mono change-type-cell__source">
              ← v{{ row.sourceVersion }}
            </span>
          </span>
        </template>
      </el-table-column>

      <el-table-column
        prop="changeReason"
        :label="t('jobDefinitionVersions.colReason')"
        min-width="200"
      >
        <template #default="{ row }">
          <TableTextCell :text="row.changeReason" :title="t('jobDefinitionVersions.colReason')" />
        </template>
      </el-table-column>

      <el-table-column prop="savedBy" :label="t('jobDefinitionVersions.colSavedBy')" width="136">
        <template #default="{ row }">
          <CopyableText v-if="row.savedBy" :text="row.savedBy" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>

      <DatetimeColumn prop="savedAt" :label="t('jobDefinitionVersions.colSavedAt')" width="168" />

      <el-table-column
        :label="t('jobDefinitionVersions.colActions')"
        :width="actionColumnWidth"
        align="center"
        fixed="right"
      >
        <template #default="{ row }">
          <div class="table-actions" @click.stop>
            <RowActions :actions="rowActions(row as JobDefinitionVersionSummary)" />
          </div>
        </template>
      </el-table-column>
    </el-table>

    <TablePagerBar
      v-if="versions.length > 0"
      v-model:page="page"
      v-model:page-size="pageSize"
      :total="versions.length"
      @update:page-size="page = 1"
    />

    <DetailDrawer
      v-model:visible="snapshotVisible"
      :title="t('jobDefinitionVersions.snapshotTitle', { version: snapshotTargetVersion ?? '' })"
      :size="isMobile ? '100%' : '760px'"
      destroy-on-close
    >
      <div v-loading="snapshotLoading" class="version-drawer-body">
        <el-alert
          v-if="rollbackError"
          type="error"
          closable
          show-icon
          :title="rollbackError"
          @close="rollbackError = ''"
        />
        <el-alert
          :title="t('jobDefinitionVersions.snapshotMaskedHint')"
          type="info"
          :closable="false"
          show-icon
        />
        <el-alert v-if="snapshotError" type="error" :closable="false" show-icon>
          <template #title>{{ snapshotError }}</template>
          <el-button
            v-if="snapshotTargetVersion != null"
            link
            type="primary"
            @click="openSnapshot(snapshotTargetVersion)"
          >
            {{ t('common.retry') }}
          </el-button>
        </el-alert>
        <template v-else-if="snapshotDetail">
          <section class="version-drawer-section">
            <h4>{{ t('jobDefinitionVersions.snapshotMetaSection') }}</h4>
            <el-descriptions :column="isMobile ? 1 : 2" border size="small">
              <el-descriptions-item :label="t('jobDefinitionVersions.colVersion')">
                <span class="version-cell">
                  <span class="mono version-cell__num">v{{ snapshotDetail.version }}</span>
                  <el-tag v-if="snapshotDetail.current" size="small" type="primary" effect="light">
                    {{ t('jobDefinitionVersions.currentBadge') }}
                  </el-tag>
                </span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobDefinitionVersions.colChangeType')">
                <span class="change-type-cell">
                  <span>{{ changeTypeLabel(snapshotDetail.changeType) }}</span>
                  <span
                    v-if="snapshotDetail.sourceVersion != null"
                    class="mono change-type-cell__source"
                  >
                    ← v{{ snapshotDetail.sourceVersion }}
                  </span>
                </span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobDefinitionVersions.colSavedBy')">
                <CopyableText v-if="snapshotDetail.savedBy" :text="snapshotDetail.savedBy" />
                <span v-else>—</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobDefinitionVersions.colSavedAt')">
                <span class="mono">{{ fmtDatetime(snapshotDetail.savedAt) }}</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobDefinitionVersions.fieldConfigHash')">
                <CopyableText v-if="snapshotDetail.configHash" :text="snapshotDetail.configHash" />
                <span v-else>—</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobDefinitionVersions.colReason')">
                <span>{{ snapshotDetail.changeReason || '—' }}</span>
              </el-descriptions-item>
            </el-descriptions>
          </section>

          <section class="version-drawer-section">
            <h4>{{ t('jobDefinitionVersions.snapshotConfigSection') }}</h4>
            <el-descriptions :column="isMobile ? 1 : 2" border size="small">
              <el-descriptions-item :label="t('jobConfigBasic.fieldJobType')">
                <StatusTag
                  v-if="snapshotDetail.jobType"
                  :value="snapshotDetail.jobType"
                  category="jobType"
                />
                <span v-else>—</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobDefinitionVersions.fieldBizType')">
                <span class="mono">{{ snapshotDetail.bizType || '—' }}</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldExecutionMode')">
                <StatusTag
                  :value="snapshotDetail.executionMode || 'FULL'"
                  category="executionMode"
                />
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobDefinitionVersions.fieldDagEnabled')">
                <StatusTag
                  v-if="snapshotDetail.dagEnabled != null"
                  :value="String(snapshotDetail.dagEnabled)"
                  category="yn"
                />
                <span v-else>—</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldQueueCode')">
                <span class="mono">{{ snapshotDetail.queueCode || '—' }}</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldWorkerGroup')">
                <span class="mono">{{ snapshotDetail.workerGroup || '—' }}</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobDefinitionVersions.fieldWindowCode')">
                <span class="mono">{{ snapshotDetail.windowCode || '—' }}</span>
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldPriority')">
                {{ snapshotDetail.priority ?? '—' }}
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldShardStrategy')">
                {{ snapshotDetail.shardStrategy || '—' }}
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldTimeoutSeconds')">
                {{ snapshotDetail.timeoutSeconds ?? '—' }}
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldRetryPolicy')">
                {{ snapshotDetail.retryPolicy || '—' }}
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldRetryMaxCount')">
                {{ snapshotDetail.retryMaxCount ?? '—' }}
              </el-descriptions-item>
              <el-descriptions-item :label="t('jobConfigBasic.fieldWatermark')">
                <span class="mono">{{ snapshotDetail.watermarkField || '—' }}</span>
              </el-descriptions-item>
              <el-descriptions-item
                :label="t('jobConfigBasic.fieldExecutionHandler')"
                :span="isMobile ? 1 : 2"
              >
                <span class="mono">{{ snapshotDetail.executionHandler || '—' }}</span>
              </el-descriptions-item>
            </el-descriptions>
          </section>

          <section class="version-drawer-section">
            <h4>{{ t('jobConfigBasic.fieldDefaultParams') }}</h4>
            <JsonPreview :data="snapshotDetail.defaultParams" />
          </section>
          <section class="version-drawer-section">
            <h4>{{ t('jobConfigBasic.fieldParamSchema') }}</h4>
            <JsonPreview :data="snapshotDetail.paramSchema" />
          </section>
          <section class="version-drawer-section">
            <h4>{{ t('jobDefinitionVersions.fieldDependencyRules') }}</h4>
            <template v-if="snapshotDependencySummaries.length > 0">
              <ul class="version-dep-list">
                <li
                  v-for="(item, idx) in snapshotDependencySummaries"
                  :key="`${item.upstreamJobCode}-${idx}`"
                  class="version-dep-list__item"
                >
                  <code class="version-dep-list__code">{{ item.upstreamJobCode }}</code>
                  <span v-if="item.metaText" class="version-dep-list__meta">
                    {{ item.metaText }}
                  </span>
                </li>
              </ul>
              <JsonPreview :data="snapshotDetail.dependencyRules" />
            </template>
            <p v-else class="version-drawer-empty">
              {{ t('jobDefinitionVersions.dependencyRulesEmpty') }}
            </p>
          </section>
        </template>
      </div>
      <template v-if="snapshotDetail && !snapshotDetail.current" #footer>
        <div class="version-drawer-footer">
          <el-button @click="openDiffFromSnapshot(snapshotDetail.version)">
            {{ t('jobDefinitionVersions.actionDiffCurrent') }}
          </el-button>
          <el-button
            v-if="canRollback"
            type="danger"
            :loading="rollingBackVersion === snapshotDetail.version"
            :disabled="writesFrozen || rollingBackVersion !== null"
            @click="confirmRollback(snapshotDetail)"
          >
            {{ t('jobDefinitionVersions.actionRollback') }}
          </el-button>
        </div>
      </template>
    </DetailDrawer>

    <DetailDrawer
      v-model:visible="diffVisible"
      :title="
        t('jobDefinitionVersions.diffTitle', {
          from: diffPair?.from ?? '',
          to: diffPair?.to ?? '',
        })
      "
      :size="isMobile ? '100%' : '860px'"
      destroy-on-close
    >
      <div v-loading="diffLoading" class="version-drawer-body">
        <div v-if="versions.length >= 2" class="version-diff-picker">
          <el-select
            v-model="diffFromDraft"
            class="version-diff-picker__select"
            :aria-label="t('jobDefinitionVersions.fromVersionPlaceholder')"
          >
            <el-option
              v-for="item in versions"
              :key="`drawer-from-${item.version}`"
              :label="versionOptionLabel(item)"
              :value="item.version"
            />
          </el-select>
          <el-tooltip
            :content="t('jobDefinitionVersions.swapVersions')"
            placement="top"
            :trigger-keys="[]"
          >
            <el-button
              :icon="ArrowLeftRight"
              :aria-label="t('jobDefinitionVersions.swapVersions')"
              @click="swapDiffDraft"
            />
          </el-tooltip>
          <el-select
            v-model="diffToDraft"
            class="version-diff-picker__select"
            :aria-label="t('jobDefinitionVersions.toVersionPlaceholder')"
          >
            <el-option
              v-for="item in versions"
              :key="`drawer-to-${item.version}`"
              :label="versionOptionLabel(item)"
              :value="item.version"
            />
          </el-select>
          <el-button
            type="primary"
            plain
            :disabled="!canApplyDrawerDiff"
            @click="applyDrawerDiffPair"
          >
            {{ t('jobDefinitionVersions.compareAction') }}
          </el-button>
        </div>

        <el-alert v-if="diffError" type="error" :closable="false" show-icon>
          <template #title>{{ diffError }}</template>
          <el-button
            v-if="diffPair"
            link
            type="primary"
            @click="openDiff(diffPair.from, diffPair.to)"
          >
            {{ t('common.retry') }}
          </el-button>
        </el-alert>

        <EmptyState
          v-else-if="diffResult && (diffResult.identical || diffResult.differences.length === 0)"
          :description="t('jobDefinitionVersions.diffIdentical')"
          :image-size="64"
        />

        <template v-else-if="diffResult">
          <div class="version-diff-meta">
            <p class="version-diff-summary">
              {{ t('jobDefinitionVersions.diffSummary', { count: diffBreakdown.total }) }}
            </p>
            <span class="version-diff-breakdown">
              {{
                t('jobDefinitionVersions.diffBreakdown', {
                  added: diffBreakdown.added,
                  changed: diffBreakdown.changed,
                  removed: diffBreakdown.removed,
                })
              }}
            </span>
          </div>

          <div v-if="isMobile" class="version-diff-cards">
            <article v-for="row in annotatedDifferences" :key="row.field" class="version-diff-card">
              <header class="version-diff-card__head">
                <span class="diff-field-label">{{ fieldLabel(row.field) }}</span>
                <el-tag size="small" :type="diffKindTagType(row.kind)" effect="light">
                  {{ diffKindLabel(row.kind) }}
                </el-tag>
              </header>
              <div class="version-diff-card__block">
                <span class="version-diff-card__label">
                  {{ t('jobDefinitionVersions.diffColFrom', { version: diffResult.fromVersion }) }}
                </span>
                <pre class="version-diff-val version-diff-val--from">{{
                  formatDiffValue(row.fromValue)
                }}</pre>
              </div>
              <div class="version-diff-card__block">
                <span class="version-diff-card__label">
                  {{ t('jobDefinitionVersions.diffColTo', { version: diffResult.toVersion }) }}
                </span>
                <pre class="version-diff-val version-diff-val--to">{{
                  formatDiffValue(row.toValue)
                }}</pre>
              </div>
            </article>
          </div>

          <el-table
            v-else
            :data="annotatedDifferences"
            row-key="field"
            size="small"
            stripe
            border
            class="console-table"
          >
            <el-table-column :label="t('jobDefinitionVersions.diffColField')" width="164">
              <template #default="{ row }">
                <span class="diff-field-label">{{ fieldLabel(row.field) }}</span>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('jobDefinitionVersions.diffColKind')"
              width="84"
              align="center"
            >
              <template #default="{ row }">
                <el-tag size="small" :type="diffKindTagType(row.kind)" effect="light">
                  {{ diffKindLabel(row.kind) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('jobDefinitionVersions.diffColFrom', { version: diffResult.fromVersion })"
              min-width="210"
            >
              <template #default="{ row }">
                <pre
                  class="version-diff-val"
                  :class="
                    row.kind === 'added' ? 'version-diff-val--empty' : 'version-diff-val--from'
                  "
                  >{{ formatDiffValue(row.fromValue) }}</pre>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('jobDefinitionVersions.diffColTo', { version: diffResult.toVersion })"
              min-width="210"
            >
              <template #default="{ row }">
                <pre
                  class="version-diff-val"
                  :class="
                    row.kind === 'removed' ? 'version-diff-val--empty' : 'version-diff-val--to'
                  "
                  >{{ formatDiffValue(row.toValue) }}</pre>
              </template>
            </el-table-column>
          </el-table>
        </template>
      </div>
    </DetailDrawer>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { ArrowLeftRight, RefreshCw as Refresh } from '@lucide/vue'
  import {
    jobApi,
    type JobDefinitionVersionDetail,
    type JobDefinitionVersionDiff,
    type JobDefinitionVersionSummary,
  } from '@/api/job'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useResponsive } from '@/composables/useResponsive'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'
  import { fmtDatetime } from '@/utils/datetime'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import CopyableText from '@/components/common/CopyableText.vue'
  import TableTextCell from '@/components/common/TableTextCell.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import StatusTag from '@/components/common/StatusTag.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import {
    classifyRollbackError,
    classifyVersionFieldDiff,
    formatVersionDiffValue,
    resolveVersionChangeTypeKey,
    summarizeDependencyRules,
    summarizeVersionDiffKinds,
    type VersionDiffKind,
  } from './jobDefinitionVersionDiff'

  const props = defineProps<{
    jobId: number
    tenantId: string
    jobCode: string
    currentVersion?: number | null
    canRollback: boolean
    active: boolean
    reloadSeq?: number
  }>()

  const emit = defineEmits<{
    loaded: [count: number]
    rolledBack: [detail: JobDefinitionVersionDetail]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const { isMobile } = useResponsive()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const requestScope = useTenantRequestScope()

  const versions = ref<JobDefinitionVersionSummary[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const loadError = ref('')
  const rollbackError = ref('')
  const rollingBackVersion = ref<number | null>(null)
  const page = ref(1)
  const pageSize = ref(DEFAULT_PAGE_SIZE)

  const compareFromVersion = ref<number | null>(null)
  const compareToVersion = ref<number | null>(null)

  const snapshotVisible = ref(false)
  const snapshotLoading = ref(false)
  const snapshotTargetVersion = ref<number | null>(null)
  const snapshotDetail = ref<JobDefinitionVersionDetail | null>(null)
  const snapshotError = ref('')

  const diffVisible = ref(false)
  const diffLoading = ref(false)
  const diffPair = ref<{ from: number; to: number } | null>(null)
  const diffFromDraft = ref<number | null>(null)
  const diffToDraft = ref<number | null>(null)
  const diffResult = ref<JobDefinitionVersionDiff | null>(null)
  const diffError = ref('')

  let listRevision = 0
  let snapshotRevision = 0
  let diffRevision = 0

  const currentVersionNumber = computed(() => {
    const activeRow = versions.value.find((item) => item.current)
    if (activeRow) return activeRow.version
    if (typeof props.currentVersion === 'number' && props.currentVersion > 0) {
      return props.currentVersion
    }
    return versions.value[0]?.version ?? 1
  })

  const pagedVersions = computed(() => {
    const start = (page.value - 1) * pageSize.value
    return versions.value.slice(start, start + pageSize.value)
  })

  const canCompareSelectedPair = computed(
    () =>
      compareFromVersion.value != null &&
      compareToVersion.value != null &&
      compareFromVersion.value !== compareToVersion.value,
  )

  const canApplyDrawerDiff = computed(
    () =>
      diffFromDraft.value != null &&
      diffToDraft.value != null &&
      diffFromDraft.value !== diffToDraft.value,
  )

  const snapshotDependencySummaries = computed(() =>
    summarizeDependencyRules(snapshotDetail.value?.dependencyRules),
  )

  const annotatedDifferences = computed(() =>
    (diffResult.value?.differences ?? []).map((item) => ({
      ...item,
      kind: classifyVersionFieldDiff(item),
    })),
  )

  const diffBreakdown = computed(() =>
    summarizeVersionDiffKinds(diffResult.value?.differences ?? []),
  )

  const actionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [
        t('jobDefinitionVersions.actionSnapshot'),
        t('jobDefinitionVersions.actionDiffCurrent'),
        t('jobDefinitionVersions.actionRollback'),
      ],
      {
        minWidth: 236,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  const FIELD_LABEL_KEYS: Record<string, string> = {
    jobType: 'jobConfigBasic.fieldJobType',
    bizType: 'jobDefinitionVersions.fieldBizType',
    queueCode: 'jobConfigBasic.fieldQueueCode',
    workerGroup: 'jobConfigBasic.fieldWorkerGroup',
    windowCode: 'jobDefinitionVersions.fieldWindowCode',
    dagEnabled: 'jobDefinitionVersions.fieldDagEnabled',
    retryPolicy: 'jobConfigBasic.fieldRetryPolicy',
    retryMaxCount: 'jobConfigBasic.fieldRetryMaxCount',
    timeoutSeconds: 'jobConfigBasic.fieldTimeoutSeconds',
    shardStrategy: 'jobConfigBasic.fieldShardStrategy',
    executionMode: 'jobConfigBasic.fieldExecutionMode',
    watermarkField: 'jobConfigBasic.fieldWatermark',
    executionHandler: 'jobConfigBasic.fieldExecutionHandler',
    paramSchema: 'jobConfigBasic.fieldParamSchema',
    defaultParams: 'jobConfigBasic.fieldDefaultParams',
    priority: 'jobConfigBasic.fieldPriority',
    dependencyRules: 'jobDefinitionVersions.fieldDependencyRules',
  }

  function fieldLabel(field: string): string {
    const key = FIELD_LABEL_KEYS[field]
    return key ? t(key) : field
  }

  function changeTypeLabel(changeType: string): string {
    const key = resolveVersionChangeTypeKey(changeType)
    return key ? t(key) : changeType
  }

  function versionOptionLabel(item: JobDefinitionVersionSummary): string {
    return item.current
      ? `v${item.version} (${t('jobDefinitionVersions.currentBadge')})`
      : `v${item.version}`
  }

  function diffKindLabel(kind: VersionDiffKind): string {
    if (kind === 'added') return t('jobDefinitionVersions.diffKindAdded')
    if (kind === 'removed') return t('jobDefinitionVersions.diffKindRemoved')
    return t('jobDefinitionVersions.diffKindChanged')
  }

  function diffKindTagType(kind: VersionDiffKind): 'success' | 'warning' | 'danger' {
    if (kind === 'added') return 'success'
    if (kind === 'removed') return 'danger'
    return 'warning'
  }

  function formatDiffValue(val: unknown): string {
    return formatVersionDiffValue(val, t('jobDefinitionVersions.emptyValue'))
  }

  function previousVersionOf(version: number): number | null {
    const older = versions.value.find((item) => item.version < version)
    return older ? older.version : null
  }

  function syncDefaultComparePair(rows: JobDefinitionVersionSummary[]) {
    if (rows.length < 2) {
      compareFromVersion.value = null
      compareToVersion.value = null
      return
    }
    const available = new Set(rows.map((item) => item.version))
    const current = rows.find((item) => item.current)?.version ?? rows[0].version
    const prev = rows.find((item) => item.version < current)?.version ?? rows[1].version
    if (compareToVersion.value == null || !available.has(compareToVersion.value)) {
      compareToVersion.value = current
    }
    if (
      compareFromVersion.value == null ||
      !available.has(compareFromVersion.value) ||
      compareFromVersion.value === compareToVersion.value
    ) {
      compareFromVersion.value = prev
    }
  }

  function compareSelectedPair() {
    const from = compareFromVersion.value
    const to = compareToVersion.value
    if (from == null || to == null || from === to) return
    void openDiff(from, to)
  }

  function swapDiffDraft() {
    const nextFrom = diffToDraft.value
    const nextTo = diffFromDraft.value
    diffFromDraft.value = nextFrom
    diffToDraft.value = nextTo
  }

  function applyDrawerDiffPair() {
    const from = diffFromDraft.value
    const to = diffToDraft.value
    if (from == null || to == null || from === to) return
    void openDiff(from, to)
  }

  function openDiffFromSnapshot(version: number) {
    snapshotVisible.value = false
    void openDiff(version, currentVersionNumber.value)
  }

  function rowActions(row: JobDefinitionVersionSummary): RowAction[] {
    const actions: RowAction[] = [
      {
        key: 'snapshot',
        label: t('jobDefinitionVersions.actionSnapshot'),
        primary: true,
        onClick: () => void openSnapshot(row.version),
      },
    ]

    if (row.current) {
      const prev = previousVersionOf(row.version)
      if (prev != null) {
        actions.push({
          key: 'diff-prev',
          label: t('jobDefinitionVersions.actionDiffPrev'),
          onClick: () => void openDiff(prev, row.version),
        })
      }
      return actions
    }

    actions.push({
      key: 'diff-current',
      label: t('jobDefinitionVersions.actionDiffCurrent'),
      onClick: () => void openDiff(row.version, currentVersionNumber.value),
    })

    if (props.canRollback) {
      actions.push({
        key: 'rollback',
        label: t('jobDefinitionVersions.actionRollback'),
        danger: true,
        loading: rollingBackVersion.value === row.version,
        disabled: writesFrozen.value || rollingBackVersion.value !== null,
        onClick: () => void confirmRollback(row),
      })
    }

    return actions
  }

  async function loadVersions() {
    if (!props.jobId || !props.tenantId) return
    const targetId = props.jobId
    const targetTenant = props.tenantId
    const rev = ++listRevision
    loading.value = true
    loadError.value = ''
    try {
      const rows = await jobApi.listVersions(targetId, targetTenant)
      if (rev !== listRevision || targetId !== props.jobId || targetTenant !== props.tenantId)
        return
      versions.value = rows ?? []
      const maxPage = Math.max(1, Math.ceil(versions.value.length / pageSize.value))
      if (page.value > maxPage) page.value = maxPage
      syncDefaultComparePair(versions.value)
      loaded.value = true
      emit('loaded', versions.value.length)
    } catch (error) {
      if (rev !== listRevision || targetId !== props.jobId || targetTenant !== props.tenantId)
        return
      loadError.value = userErrorMessage(error, t('jobDefinitionVersions.loadFailed'))
    } finally {
      if (rev === listRevision) loading.value = false
    }
  }

  async function openSnapshot(version: number) {
    const targetId = props.jobId
    const targetTenant = props.tenantId
    const rev = ++snapshotRevision
    snapshotTargetVersion.value = version
    snapshotDetail.value = null
    snapshotError.value = ''
    snapshotVisible.value = true
    snapshotLoading.value = true
    try {
      const detail = await jobApi.getVersion(targetId, version, targetTenant)
      if (rev !== snapshotRevision || targetId !== props.jobId || targetTenant !== props.tenantId) {
        return
      }
      snapshotDetail.value = detail
    } catch (error) {
      if (rev !== snapshotRevision) return
      snapshotError.value = userErrorMessage(error, t('jobDefinitionVersions.snapshotLoadFailed'))
    } finally {
      if (rev === snapshotRevision) snapshotLoading.value = false
    }
  }

  async function openDiff(fromVersion: number, toVersion: number) {
    const targetId = props.jobId
    const targetTenant = props.tenantId
    const rev = ++diffRevision
    diffPair.value = { from: fromVersion, to: toVersion }
    diffFromDraft.value = fromVersion
    diffToDraft.value = toVersion
    diffResult.value = null
    diffError.value = ''
    diffVisible.value = true
    diffLoading.value = true
    try {
      const diff = await jobApi.diffVersions(targetId, targetTenant, fromVersion, toVersion)
      if (rev !== diffRevision || targetId !== props.jobId || targetTenant !== props.tenantId) {
        return
      }
      diffResult.value = diff
    } catch (error) {
      if (rev !== diffRevision) return
      diffError.value = userErrorMessage(error, t('jobDefinitionVersions.diffLoadFailed'))
    } finally {
      if (rev === diffRevision) diffLoading.value = false
    }
  }

  async function confirmRollback(row: JobDefinitionVersionSummary) {
    if (!props.canRollback || !ensureWriteAvailable() || rollingBackVersion.value !== null) return
    const current = currentVersionNumber.value
    const nextVersion = current + 1
    const targetId = props.jobId
    const targetTenant = props.tenantId
    const scope = requestScope.begin()
    const isCurrentContext = () =>
      requestScope.isCurrent(scope) &&
      props.canRollback &&
      !writesFrozen.value &&
      props.jobId === targetId &&
      props.tenantId === targetTenant

    let reason: string | undefined
    try {
      reason = await confirmDanger({
        verb: t('jobDefinitionVersions.rollbackVerb'),
        target: t('jobDefinitionVersions.rollbackTarget', {
          code: props.jobCode,
          target: row.version,
          next: nextVersion,
        }),
        consequence: t('jobDefinitionVersions.rollbackConsequence', {
          current,
          target: row.version,
          next: nextVersion,
        }),
        confirmButtonText: t('jobDefinitionVersions.rollbackConfirmButton', { next: nextVersion }),
        note: {
          placeholder: t('jobDefinitionVersions.rollbackReasonPlaceholder', { current }),
        },
      })
    } catch {
      return
    }
    if (!isCurrentContext()) return
    rollbackError.value = ''
    rollingBackVersion.value = row.version
    const trimmedReason = reason?.trim().slice(0, 512)
    try {
      const created = await jobApi.rollbackVersion(targetId, row.version, {
        tenantId: targetTenant,
        expectedVersion: current,
        ...(trimmedReason ? { reason: trimmedReason } : {}),
      })
      if (!isCurrentContext()) return
      snapshotVisible.value = false
      ElMessage.success(
        t('jobDefinitionVersions.rollbackSuccess', {
          target: row.version,
          next: created.version,
        }),
      )
      page.value = 1
      await loadVersions()
      emit('rolledBack', created)
    } catch (error) {
      if (!isCurrentContext()) return
      const category = classifyRollbackError(error)
      const detail = userErrorMessage(error, t('jobDefinitionVersions.loadFailed'))
      if (category === 'conflict') {
        rollbackError.value = t('jobDefinitionVersions.rollbackConflict')
        ElMessage.warning(t('jobDefinitionVersions.rollbackConflict'))
        await loadVersions()
      } else if (category === 'validation') {
        rollbackError.value = t('jobDefinitionVersions.rollbackValidationFailed', {
          reason: detail,
        })
      } else if (category === 'forbidden') {
        rollbackError.value = t('jobDefinitionVersions.rollbackForbiddenFailed', {
          reason: detail,
        })
      } else if (category === 'notFound') {
        rollbackError.value = t('jobDefinitionVersions.rollbackNotFoundFailed', {
          reason: detail,
        })
        await loadVersions()
      }
      // 非 409 错误已由全局 Axios 拦截器统一提示（含 traceId 与建议），避免重复 toast 弹窗
    } finally {
      if (rollingBackVersion.value === row.version) {
        rollingBackVersion.value = null
      }
    }
  }

  watch(
    [() => props.jobId, () => props.tenantId],
    () => {
      ++listRevision
      ++snapshotRevision
      ++diffRevision
      requestScope.begin()
      versions.value = []
      loaded.value = false
      loadError.value = ''
      rollbackError.value = ''
      page.value = 1
      compareFromVersion.value = null
      compareToVersion.value = null
      snapshotVisible.value = false
      diffVisible.value = false
      rollingBackVersion.value = null
      if (props.active) void loadVersions()
    },
    { flush: 'sync' },
  )

  watch(
    () => props.active,
    (active) => {
      if (active && !loaded.value) void loadVersions()
    },
    { immediate: true },
  )

  watch(
    () => props.reloadSeq,
    (seq, prev) => {
      if (seq != null && seq !== prev && (props.active || loaded.value)) {
        void loadVersions()
      }
    },
  )
</script>

<style scoped src="./JobDefinitionVersionsTab.css"></style>

<template>
  <div class="job-versions-tab">
    <div class="job-versions-tab__banner">
      <p class="job-versions-tab__hint">{{ t('jobDefinitionVersions.subtitle') }}</p>
      <el-button :icon="Refresh" :loading="loading" @click="loadVersions">
        {{ t('common.refresh') }}
      </el-button>
    </div>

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
      :data="versions"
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
        show-overflow-tooltip
      >
        <template #default="{ row }">
          <span v-if="row.changeReason">{{ row.changeReason }}</span>
          <span v-else class="cell-empty">—</span>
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

    <DetailDrawer
      v-model:visible="snapshotVisible"
      :title="t('jobDefinitionVersions.snapshotTitle', { version: snapshotTargetVersion ?? '' })"
      size="760px"
      destroy-on-close
    >
      <div v-loading="snapshotLoading" class="version-drawer-body">
        <el-alert
          :title="t('jobDefinitionVersions.snapshotMaskedHint')"
          type="info"
          :closable="false"
          show-icon
        />
        <el-alert
          v-if="snapshotError"
          :title="snapshotError"
          type="error"
          :closable="false"
          show-icon
        />
        <template v-else-if="snapshotDetail">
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
              <StatusTag :value="snapshotDetail.executionMode || 'FULL'" category="executionMode" />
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

          <section class="version-drawer-section">
            <h4>{{ t('jobConfigBasic.fieldDefaultParams') }}</h4>
            <JsonPreview :data="snapshotDetail.defaultParams" />
          </section>
          <section class="version-drawer-section">
            <h4>{{ t('jobConfigBasic.fieldParamSchema') }}</h4>
            <JsonPreview :data="snapshotDetail.paramSchema" />
          </section>
          <section v-if="snapshotDetail.dependencyRules?.length" class="version-drawer-section">
            <h4>{{ t('jobDefinitionVersions.fieldDependencyRules') }}</h4>
            <JsonPreview :data="snapshotDetail.dependencyRules" />
          </section>
        </template>
      </div>
    </DetailDrawer>

    <DetailDrawer
      v-model:visible="diffVisible"
      :title="
        t('jobDefinitionVersions.diffTitle', {
          from: diffPair?.from ?? '',
          to: diffPair?.to ?? '',
        })
      "
      size="820px"
      destroy-on-close
    >
      <div v-loading="diffLoading" class="version-drawer-body">
        <el-alert v-if="diffError" :title="diffError" type="error" :closable="false" show-icon />
        <EmptyState
          v-else-if="diffResult && (diffResult.identical || diffResult.differences.length === 0)"
          :description="t('jobDefinitionVersions.diffIdentical')"
          :image-size="64"
        />
        <template v-else-if="diffResult">
          <p class="version-diff-summary">
            {{ t('jobDefinitionVersions.diffSummary', { count: diffResult.differences.length }) }}
          </p>
          <el-table
            :data="diffResult.differences"
            row-key="field"
            size="small"
            stripe
            border
            class="console-table"
          >
            <el-table-column :label="t('jobDefinitionVersions.diffColField')" width="180">
              <template #default="{ row }">
                <span class="diff-field-label">{{ fieldLabel(row.field) }}</span>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('jobDefinitionVersions.diffColFrom', { version: diffResult.fromVersion })"
              min-width="220"
            >
              <template #default="{ row }">
                <pre class="version-diff-val version-diff-val--from">{{
                  formatDiffValue(row.fromValue)
                }}</pre>
              </template>
            </el-table-column>
            <el-table-column
              :label="t('jobDefinitionVersions.diffColTo', { version: diffResult.toVersion })"
              min-width="220"
            >
              <template #default="{ row }">
                <pre class="version-diff-val version-diff-val--to">{{
                  formatDiffValue(row.toValue)
                }}</pre>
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
  import { RefreshCw as Refresh } from '@lucide/vue'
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
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import StatusTag from '@/components/common/StatusTag.vue'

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
  const rollingBackVersion = ref<number | null>(null)

  const snapshotVisible = ref(false)
  const snapshotLoading = ref(false)
  const snapshotTargetVersion = ref<number | null>(null)
  const snapshotDetail = ref<JobDefinitionVersionDetail | null>(null)
  const snapshotError = ref('')

  const diffVisible = ref(false)
  const diffLoading = ref(false)
  const diffPair = ref<{ from: number; to: number } | null>(null)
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
    const upper = changeType.toUpperCase()
    if (upper === 'CREATE') return t('jobDefinitionVersions.changeTypeCreate')
    if (upper === 'UPDATE') return t('jobDefinitionVersions.changeTypeUpdate')
    if (upper === 'ROLLBACK') return t('jobDefinitionVersions.changeTypeRollback')
    if (upper === 'IMPORT') return t('jobDefinitionVersions.changeTypeImport')
    if (upper === 'MIGRATION') return t('jobDefinitionVersions.changeTypeMigration')
    return changeType
  }

  function formatDiffValue(val: unknown): string {
    if (val === null || val === undefined || val === '') {
      return t('jobDefinitionVersions.emptyValue')
    }
    if (typeof val === 'string') return val
    if (typeof val === 'number' || typeof val === 'boolean') return String(val)
    try {
      return JSON.stringify(val, null, 2)
    } catch {
      return String(val)
    }
  }

  function previousVersionOf(version: number): number | null {
    const older = versions.value.find((item) => item.version < version)
    return older ? older.version : null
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

  function isConflictError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false
    const record = error as { status?: unknown; code?: unknown; response?: { status?: unknown } }
    return record.status === 409 || record.response?.status === 409 || record.code === 'CONFLICT'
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
    rollingBackVersion.value = row.version
    try {
      const created = await jobApi.rollbackVersion(targetId, row.version, {
        tenantId: targetTenant,
        expectedVersion: current,
        ...(reason ? { reason } : {}),
      })
      if (!isCurrentContext()) return
      ElMessage.success(
        t('jobDefinitionVersions.rollbackSuccess', {
          target: row.version,
          next: created.version,
        }),
      )
      await loadVersions()
      emit('rolledBack', created)
    } catch (error) {
      if (!isCurrentContext()) return
      if (isConflictError(error)) {
        ElMessage.warning(t('jobDefinitionVersions.rollbackConflict'))
        await loadVersions()
      }
      // 非 409 错误已由全局 Axios 拦截器统一提示（含 traceId 与建议），避免重复弹窗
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

<style scoped>
  .job-versions-tab {
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
    flex: 1 1 auto;
    min-height: 0;
  }

  .job-versions-tab__banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    flex-wrap: wrap;
  }

  .job-versions-tab__hint {
    margin: 0;
    font-size: 13px;
    color: var(--color-text-secondary);
  }

  .version-cell {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
  }

  .version-cell__num {
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .change-type-cell {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .change-type-cell__source {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .version-drawer-body {
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
  }

  .version-drawer-section {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
  }

  .version-drawer-section h4 {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .version-diff-summary {
    margin: 0;
    font-size: 13px;
    color: var(--color-text-secondary);
  }

  .diff-field-label {
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .version-diff-val {
    margin: 0;
    padding: 6px 8px;
    border-radius: var(--radius-control);
    font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
    font-size: 12px;
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .version-diff-val--from {
    background: color-mix(in srgb, var(--color-danger) 7%, var(--color-bg-card));
    color: var(--color-text-primary);
  }

  .version-diff-val--to {
    background: color-mix(in srgb, var(--color-success) 7%, var(--color-bg-card));
    color: var(--color-text-primary);
  }
</style>

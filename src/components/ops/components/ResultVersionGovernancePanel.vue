<template>
  <component
    :is="embedded ? 'div' : SectionCard"
    class="result-version-governance"
    :class="{ 'result-version-governance--embedded': embedded }"
  >
    <template v-if="!embedded" #header>
      <div class="result-version-governance__header">
        <span>{{ t('batchDayReplay.resultGovernanceTitle') }}</span>
        <el-button :icon="RefreshCw" :loading="loading" @click="refresh">
          {{ t('common.refresh') }}
        </el-button>
      </div>
    </template>

    <el-alert
      v-if="!tenant.tenantId"
      :title="t('batchDayReplay.resultGovernanceSelectTenant')"
      type="info"
      :closable="false"
    />
    <template v-else>
      <ListPageQueryBar
        :cols="2"
        :filter-busy="loading"
        :refresh-busy="loading"
        :disabled="Boolean(actionVersionId)"
        @search="search"
        @reset="resetSearch"
        @refresh="refresh"
      >
        <template v-if="$slots.leading" #leading>
          <slot name="leading" />
        </template>
        <el-form-item class="result-version-governance__key-item">
          <template #label>
            <HelpLabel :tip="t('batchDayReplay.resultGovernanceHint')">
              {{ t('batchDayReplay.resultGovernanceBusinessKey') }}
            </HelpLabel>
          </template>
          <el-input
            v-model="businessKey"
            class="result-version-governance__business-key"
            maxlength="512"
            clearable
            :disabled="Boolean(actionVersionId)"
            :placeholder="t('batchDayReplay.resultGovernanceBusinessKeyPlaceholder')"
          />
        </el-form-item>
      </ListPageQueryBar>

      <el-alert
        v-if="loadError"
        :title="t('batchDayReplay.resultGovernanceLoadError')"
        type="error"
        :closable="false"
        show-icon
      />

      <el-alert
        v-else-if="businessKey.trim() && effectiveError"
        :title="t('batchDayReplay.resultGovernanceLoadError')"
        type="warning"
        :closable="false"
        show-icon
      />
      <el-alert
        v-else-if="businessKey.trim() && effectiveVersion"
        type="success"
        :closable="false"
        class="result-version-governance__effective"
      >
        {{
          t('batchDayReplay.resultGovernanceEffective', {
            version: effectiveVersion.versionNo,
            id: effectiveVersion.id,
          })
        }}
      </el-alert>
      <el-alert
        v-else-if="businessKey.trim() && queried && versions.length > 0 && !effectiveError"
        :title="t('batchDayReplay.resultGovernanceNoEffective')"
        type="info"
        :closable="false"
      />

      <p v-if="!canMutateConfig && versions.length" class="result-version-governance__hint">
        {{ t('batchDayReplay.resultGovernanceReadOnly') }}
      </p>

      <el-table
        v-loading="loading"
        :data="pagedVersions.records"
        row-key="id"
        stripe
        border
        size="small"
        class="console-table"
        :empty-text="emptyText"
        :aria-label="t('batchDayReplay.resultGovernanceTitle')"
      >
        <template #empty>
          <EmptyState
            :variant="queried ? 'filter-empty' : 'empty'"
            :description="emptyText"
            :image-size="72"
          />
        </template>
        <el-table-column
          prop="versionNo"
          :label="t('batchDayReplay.resultGovernanceColumns.version')"
          width="76"
        >
          <template #default="{ row }">v{{ row.versionNo }}</template>
        </el-table-column>
        <el-table-column :label="t('batchDayReplay.resultGovernanceStatus')" width="120">
          <template #default="{ row }">
            <el-tag :type="statusTone(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column
          prop="jobInstanceId"
          :label="t('batchDayReplay.resultGovernanceColumns.jobInstance')"
          min-width="116"
        />
        <el-table-column
          prop="generatedAt"
          :label="t('batchDayReplay.resultGovernanceColumns.generatedAt')"
          width="168"
        >
          <template #default="{ row }">{{ fmtDatetime(row.generatedAt) }}</template>
        </el-table-column>
        <el-table-column
          prop="dqGateStatus"
          :label="t('batchDayReplay.resultGovernanceColumns.dqGate')"
          min-width="124"
        />
        <el-table-column
          :label="t('batchDayReplay.resultGovernanceColumns.actions')"
          width="176"
          :fixed="isMobile ? false : 'right'"
        >
          <template #default="{ row }">
            <div class="table-actions">
              <el-button link type="primary" @click.stop="openDetail(row as ResultVersion)">
                {{ t('common.detail') }}
              </el-button>
              <el-button
                v-if="canMutateConfig && row.status === 'PENDING'"
                link
                type="success"
                :disabled="Boolean(actionVersionId)"
                :loading="actionVersionId === `${row.id}:promote`"
                @click.stop="actOnVersion(row as ResultVersion, 'promote')"
              >
                {{ t('batchDayReplay.resultGovernancePromote') }}
              </el-button>
              <el-button
                v-if="canMutateConfig && row.status === 'PENDING'"
                link
                type="danger"
                :disabled="Boolean(actionVersionId)"
                :loading="actionVersionId === `${row.id}:reject`"
                @click.stop="actOnVersion(row as ResultVersion, 'reject')"
              >
                {{ t('batchDayReplay.resultGovernanceReject') }}
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <TablePagerBar
        v-model:page="versionPage"
        v-model:page-size="versionPageSize"
        :total="pagedVersions.total"
        @update:page-size="versionPage = 1"
      />
    </template>
  </component>

  <DetailDrawer
    v-model:visible="detailOpen"
    :title="t('batchDayReplay.resultGovernanceDetail')"
    size="min(520px, 92vw)"
  >
    <el-skeleton v-if="detailLoading" animated :rows="5" />
    <el-alert
      v-else-if="detailError"
      :title="t('batchDayReplay.resultGovernanceLoadError')"
      type="error"
      :closable="false"
    />
    <template v-else-if="detail">
      <el-descriptions :column="1" border>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceId')">
          {{ detail.id }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceNumber')">
          v{{ detail.versionNo }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceStatus')">
          {{ statusLabel(detail.status) }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceJobInstance')">
          {{ detail.jobInstanceId ?? '—' }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceGeneratedAt')">
          {{ fmtDatetime(detail.generatedAt) }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceGeneratedBy')">
          {{ detail.generatedBy || '—' }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernancePolicy')">
          {{ detail.promotionPolicy || '—' }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceDqGate')">
          {{ detail.dqGateStatus || '—' }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceEffectiveAt')">
          {{ fmtDatetime(detail.effectiveAt) }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceDeactivatedAt')">
          {{ fmtDatetime(detail.deactivatedAt) }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.resultGovernanceApprovalId')">
          {{ detail.approvalId ?? '—' }}
        </el-descriptions-item>
      </el-descriptions>
      <el-alert
        :title="t('batchDayReplay.resultGovernancePayloadOmitted')"
        type="info"
        :closable="false"
        class="result-version-governance__payload-note"
      />
    </template>
  </DetailDrawer>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'

  defineProps<{ embedded?: boolean }>()
  import { computed, ref, watch } from 'vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw } from '@lucide/vue'
  import { toPageResult } from '@/api/adapters'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { batchDayReplayApi, type ResultVersion } from '@/api/batchDayReplay'
  import { usePermission } from '@/composables/usePermission'
  import { useResponsive } from '@/composables/useResponsive'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantStore } from '@/stores/tenant'
  import { fmtDatetime } from '@/utils/datetime'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const { canMutateConfig } = usePermission()
  const { isMobile } = useResponsive()
  const businessKey = ref('')
  const versions = ref<ResultVersion[]>([])
  const versionPage = ref(1)
  const versionPageSize = ref(15)
  const pagedVersions = computed(() =>
    toPageResult(versions.value, versionPage.value, versionPageSize.value),
  )
  const effectiveVersion = ref<ResultVersion | null>(null)
  const loading = ref(false)
  const loadError = ref(false)
  const effectiveError = ref(false)
  const queried = ref(false)
  const actionVersionId = ref('')
  const detailOpen = ref(false)
  const detailLoading = ref(false)
  const detailError = ref(false)
  const detail = ref<ResultVersion | null>(null)
  const emptyText = computed(() =>
    queried.value
      ? t('batchDayReplay.resultGovernanceNoVersions')
      : t('batchDayReplay.resultGovernanceEmpty'),
  )
  let requestId = 0
  let detailRequestId = 0

  function refresh() {
    void load()
  }

  function resetSearch() {
    ++requestId
    businessKey.value = ''
    versions.value = []
    versionPage.value = 1
    effectiveVersion.value = null
    queried.value = false
    loadError.value = false
    effectiveError.value = false
    loading.value = false
  }

  watch(
    () => tenant.tenantId,
    () => {
      ++requestId
      ++detailRequestId
      businessKey.value = ''
      versions.value = []
      effectiveVersion.value = null
      queried.value = false
      loadError.value = false
      effectiveError.value = false
      detailOpen.value = false
      detail.value = null
      loading.value = false
      detailLoading.value = false
      actionVersionId.value = ''
    },
  )

  watch(businessKey, () => {
    ++requestId
    versions.value = []
    versionPage.value = 1
    effectiveVersion.value = null
    queried.value = false
    loadError.value = false
    effectiveError.value = false
    loading.value = false
  })

  async function search() {
    versionPage.value = 1
    const key = businessKey.value.trim()
    if (!key || !tenant.tenantId) {
      if (!key) ElMessage.warning(t('batchDayReplay.resultGovernanceEmpty'))
      return
    }
    await load(key)
  }

  async function load(key = businessKey.value.trim()) {
    const currentRequest = ++requestId
    const tenantId = tenant.tenantId
    if (!key || !tenantId) {
      versions.value = []
      effectiveVersion.value = null
      queried.value = false
      return
    }
    loading.value = true
    loadError.value = false
    effectiveError.value = false
    queried.value = false
    try {
      const [listResult, effectiveResult] = await Promise.allSettled([
        batchDayReplayApi.resultVersions(tenantId, key),
        batchDayReplayApi.effectiveResultVersion(tenantId, key),
      ])
      if (currentRequest !== requestId || tenantId !== tenant.tenantId) return
      if (listResult.status === 'rejected') {
        loadError.value = true
        versions.value = []
        effectiveVersion.value = null
        return
      }
      versions.value = listResult.value
      if (effectiveResult.status === 'fulfilled') {
        effectiveVersion.value = effectiveResult.value
      } else if (isNotFound(effectiveResult.reason)) {
        effectiveVersion.value = null
      } else {
        effectiveError.value = true
        effectiveVersion.value = null
      }
      queried.value = true
    } catch {
      if (currentRequest === requestId && tenantId === tenant.tenantId) loadError.value = true
    } finally {
      if (currentRequest === requestId) loading.value = false
    }
  }

  async function openDetail(row: ResultVersion) {
    const tenantId = tenant.tenantId
    if (!tenantId) return
    const currentRequest = ++detailRequestId
    detailOpen.value = true
    detailLoading.value = true
    detailError.value = false
    detail.value = null
    try {
      const response = await batchDayReplayApi.resultVersionDetail(row.id, tenantId)
      if (currentRequest === detailRequestId && tenantId === tenant.tenantId)
        detail.value = response
    } catch {
      if (currentRequest === detailRequestId && tenantId === tenant.tenantId)
        detailError.value = true
    } finally {
      if (currentRequest === detailRequestId) detailLoading.value = false
    }
  }

  async function actOnVersion(row: ResultVersion, action: 'promote' | 'reject') {
    if (!canMutateConfig.value || row.status !== 'PENDING' || actionVersionId.value) return
    const tenantId = tenant.tenantId
    if (!tenantId) return
    const confirmationKey =
      action === 'promote'
        ? 'batchDayReplay.resultGovernancePromoteConfirm'
        : 'batchDayReplay.resultGovernanceRejectConfirm'
    try {
      await ElMessageBox.confirm(
        t(confirmationKey, { version: row.versionNo }),
        t(`batchDayReplay.resultGovernance${action === 'promote' ? 'Promote' : 'Reject'}`),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
    } catch {
      return
    }
    if (!canMutateConfig.value || tenantId !== tenant.tenantId) return
    actionVersionId.value = `${row.id}:${action}`
    try {
      if (action === 'promote') await batchDayReplayApi.promoteResultVersion(row.id, tenantId)
      else await batchDayReplayApi.rejectResultVersion(row.id, tenantId)
      if (tenantId !== tenant.tenantId) return
      await load()
      if (loadError.value) {
        ElMessage.warning(t('batchDayReplay.resultGovernanceActionError'))
        return
      }
      ElMessage.success(t('batchDayReplay.resultGovernanceActionRecorded'))
    } catch {
      if (tenantId === tenant.tenantId) {
        await load()
        ElMessage.error(t('batchDayReplay.resultGovernanceActionError'))
      }
    } finally {
      if (tenantId === tenant.tenantId) actionVersionId.value = ''
    }
  }

  function statusLabel(status: string) {
    if (status === 'PENDING') return t('batchDayReplay.resultGovernancePending')
    if (status === 'EFFECTIVE') return t('batchDayReplay.resultGovernanceEffectiveState')
    if (status === 'REJECTED') return t('batchDayReplay.resultGovernanceRejected')
    if (status === 'SUPERSEDED') return t('batchDayReplay.resultGovernanceSuperseded')
    if (status === 'ARCHIVED') return t('batchDayReplay.resultGovernanceArchived')
    if (status === 'DRY_RUN') return t('batchDayReplay.resultGovernanceDryRun')
    return status || t('batchDayReplay.resultGovernanceOtherStatus')
  }

  function statusTone(status: string) {
    if (status === 'PENDING') return 'warning'
    if (status === 'EFFECTIVE') return 'success'
    if (status === 'REJECTED') return 'info'
    return 'info'
  }

  function isNotFound(error: unknown): boolean {
    if (!error || typeof error !== 'object' || !('response' in error)) return false
    const response = error.response
    return Boolean(
      response && typeof response === 'object' && 'status' in response && response.status === 404,
    )
  }

  useTenantReload(() => {
    void load()
  })
</script>

<style scoped>
  .result-version-governance--embedded {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    max-width: 100%;
  }

  .result-version-governance--embedded > .el-table {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
  }

  .result-version-governance__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }

  .result-version-governance__hint {
    margin: 0 0 8px;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
  }

  .result-version-governance__business-key {
    width: clamp(260px, 32vw, 440px);
    max-width: 100%;
  }

  .result-version-governance__effective,
  .result-version-governance__payload-note {
    margin-bottom: 12px;
  }
</style>

<template>
  <div>
    <ListPageQueryBar
      :filter-busy="filterBusy"
      :refresh-busy="loadingSecrets"
      :disabled="loadingSecrets"
      @refresh="() => runRefresh(loadSecrets)"
      @search="onSearchSecrets"
      @reset="onResetSecrets"
    >
      <el-form-item :label="t('configSecretsTab.colSecret')">
        <el-input
          v-model="keywordDraft"
          class="query-w-220"
          clearable
          :placeholder="t('configSecretsTab.keywordPlaceholder')"
        />
      </el-form-item>
      <el-form-item :label="t('configSecretsTab.colStatus')">
        <el-select
          v-model="statusDraft"
          class="query-w-140"
          clearable
          :placeholder="t('configSecretsTab.statusPlaceholder')"
        >
          <el-option :label="t('configSecretsTab.tagCurrent')" value="current" />
          <el-option :label="t('configSecretsTab.optActive')" value="active" />
          <el-option :label="t('configSecretsTab.tagRevoked')" value="revoked" />
        </el-select>
      </el-form-item>
    </ListPageQueryBar>
    <DataState
      inline
      :loading="loadingSecrets"
      :error="loadSecretsError"
      :has-data="pagedSecrets.records.length > 0"
      :on-retry="loadSecrets"
    >
      <el-table
        v-loading="loadingSecrets"
        :data="pagedSecrets.records"
        stripe
        border
        size="small"
        class="console-table"
      >
        <template #empty>
          <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
        </template>
        <el-table-column prop="id" :label="t('configSecretsTab.fieldId')" width="48" />
        <el-table-column :label="t('configSecretsTab.colSecret')" min-width="154">
          <template #default="{ row }">
            <div class="cell-stack">
              <CopyableText :text="String(row.secretRef ?? '')" />
              <span v-if="row.secretName" class="cell-sub" :title="String(row.secretName)">
                {{ row.secretName }}
              </span>
            </div>
          </template>
        </el-table-column>
        <el-table-column
          prop="versionNo"
          :label="t('configSecretsTab.colVersion')"
          width="50"
          align="right"
        />
        <el-table-column :label="t('configSecretsTab.colCurrent')" width="54" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.currentVersion" type="success" size="small" effect="plain">
              {{ t('configSecretsTab.tagCurrent') }}
            </el-tag>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('configSecretsTab.colStatus')" width="70">
          <template #default="{ row }">
            <el-tag v-if="row.revokedAt" type="danger" size="small" effect="plain">
              {{ t('configSecretsTab.tagRevoked') }}
            </el-tag>
            <span v-else>{{ t(`enum.configStatus.${row.secretStatus}`, row.secretStatus) }}</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('configSecretsTab.colEffectiveWindow')" width="136">
          <template #default="{ row }">
            <div v-if="row.effectiveFromAt || row.effectiveToAt" class="cell-range">
              <span><DatetimeText :value="row.effectiveFromAt" /></span>
              <span class="cell-range__sub"><DatetimeText :value="row.effectiveToAt" /></span>
            </div>
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('configSecretsTab.colRotationWindow')" width="136">
          <template #default="{ row }">
            <div v-if="row.rotationWindowStartAt || row.rotationWindowEndAt" class="cell-range">
              <span><DatetimeText :value="row.rotationWindowStartAt" /></span>
              <span class="cell-range__sub"><DatetimeText :value="row.rotationWindowEndAt" /></span>
            </div>
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="rotationReason"
          :label="t('configSecretsTab.colRotationReason')"
          min-width="90"
        >
          <template #default="{ row }">
            <CopyableText
              v-if="row.rotationReason"
              :text="String(row.rotationReason)"
              :copyable="false"
            />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="createdBy" :label="t('configSecretsTab.colCreatedBy')" width="74">
          <template #default="{ row }">
            <CopyableText v-if="row.createdBy" :text="String(row.createdBy)" :copyable="false" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('configSecretsTab.colActions')" width="184" fixed="right">
          <template #default="{ row }">
            <div class="table-actions">
              <RowActions :actions="secretRowActions(row as ConsoleSecretVersionResponse)" />
            </div>
          </template>
        </el-table-column>
      </el-table>
    </DataState>
    <TablePagerBar
      :page="secretPage"
      :page-size="secretPageSize"
      :total="pagedSecrets.total"
      @update:page="(p: number) => (secretPage = p)"
      @update:page-size="
        (s: number) => {
          secretPageSize = s
          secretPage = 1
        }
      "
    />

    <DetailDrawer
      v-model:visible="secretDetailVisible"
      :title="t('configSecretsTab.drawerTitle')"
      size="640px"
    >
      <el-descriptions v-if="secretDetail" :column="1" border size="small">
        <el-descriptions-item :label="t('configSecretsTab.fieldId')">
          {{ secretDetail.id }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('configSecretsTab.fieldSecretKey')">
          {{ secretDetail.secretRef }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('configSecretsTab.fieldVersion')">
          {{ secretDetail.versionNo }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('configSecretsTab.fieldStatus')">
          <el-tag v-if="secretDetail.revokedAt" type="danger" size="small" effect="plain">
            {{ t('configSecretsTab.tagRevoked') }}
          </el-tag>
          <span v-else>{{
            t(`enum.configStatus.${secretDetail.secretStatus}`, secretDetail.secretStatus)
          }}</span>
        </el-descriptions-item>
        <el-descriptions-item
          v-if="secretDetail.revokedAt"
          :label="t('configSecretsTab.fieldRevokedAt')"
        >
          {{ secretDetail.revokedAt }}
        </el-descriptions-item>
        <el-descriptions-item
          v-if="secretDetail.revokedAt"
          :label="t('configSecretsTab.fieldRevokeReason')"
        >
          {{ secretDetail.revokeReason || '—' }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('configSecretsTab.fieldRaw')">
          <JsonPreview :data="secretDetail" />
        </el-descriptions-item>
      </el-descriptions>
    </DetailDrawer>
  </div>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { ref, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import {
    listSecrets,
    getSecretVersion,
    rotateSecret,
    revokeSecretVersion,
  } from '@/api/configReleases'
  import { toPageResult } from '@/api/adapters'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import DataState from '@/components/common/DataState.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import type { ConsoleSecretVersionResponse } from '@/types/console-api'

  const tenant = useTenantStore()
  const auth = useAuthStore()
  const {
    loading: loadingSecrets,
    error: loadSecretsError,
    run: runLoadSecrets,
  } = useListLoadState()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingSecrets)
  const secretDetailVisible = ref(false)
  const secretRows = ref<ConsoleSecretVersionResponse[]>([])
  const keywordDraft = ref('')
  const statusDraft = ref('')
  const keywordApplied = ref('')
  const statusApplied = ref('')
  const secretPage = ref(1)
  const secretPageSize = ref(15)
  const filteredSecrets = computed(() => {
    const kw = keywordApplied.value.trim().toLowerCase()
    const st = statusApplied.value
    return secretRows.value.filter((row) => {
      if (st === 'current' && !row.currentVersion) return false
      if (st === 'revoked' && !row.revokedAt) return false
      if (st === 'active' && Boolean(row.revokedAt)) return false
      if (!kw) return true
      return [row.secretRef, row.secretName, row.createdBy]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(kw))
    })
  })
  const pagedSecrets = computed(() =>
    toPageResult(filteredSecrets.value, secretPage.value, secretPageSize.value),
  )

  function onSearchSecrets() {
    keywordApplied.value = keywordDraft.value
    statusApplied.value = statusDraft.value
    secretPage.value = 1
    void runSearch(async () => {})
  }

  function onResetSecrets() {
    keywordDraft.value = ''
    statusDraft.value = ''
    keywordApplied.value = ''
    statusApplied.value = ''
    secretPage.value = 1
    void runReset(loadSecrets)
  }
  const secretDetail = ref<ConsoleSecretVersionResponse | null>(null)

  const listScope = useTenantRequestScope()
  const detailScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  async function loadSecrets() {
    const request = listScope.begin()
    if (!request.tenantId) return
    await runLoadSecrets(
      async () => {
        const data = await listSecrets(request.tenantId)
        if (listScope.isCurrent(request)) secretRows.value = data
      },
      () => listScope.isCurrent(request),
    ).catch(() => {
      if (!listScope.isCurrent(request)) return
      secretRows.value = []
    })
  }

  async function viewSecret(row: ConsoleSecretVersionResponse) {
    const request = detailScope.begin()
    if (!request.tenantId || (row.tenantId && row.tenantId !== request.tenantId)) return
    const data = await getSecretVersion(row.id, request.tenantId)
    if (!detailScope.isCurrent(request)) return
    secretDetail.value = data as ConsoleSecretVersionResponse
    secretDetailVisible.value = true
  }

  function secretRowActions(row: ConsoleSecretVersionResponse): RowAction[] {
    const actions: RowAction[] = [
      {
        key: 'detail',
        label: t('configSecretsTab.btnDetail'),
        primary: true,
        onClick: () => viewSecret(row),
      },
    ]
    if (auth.hasPermission(AUTHORITY_ROLES.ADMIN)) {
      actions.push({
        key: 'rotate',
        label: t('configSecretsTab.btnRotate'),
        warning: true,
        divided: true,
        track: { action: t('configSecretsTab.trackRotate'), secretKey: row.secretRef },
        onClick: () => confirmRotate(row),
      })
      if (row.secretStatus !== 'DRAFT' && !row.revokedAt) {
        actions.push({
          key: 'revoke',
          label: t('configSecretsTab.btnRevoke'),
          danger: true,
          divided: true,
          track: { action: t('configSecretsTab.trackRevoke'), secretKey: row.secretRef },
          onClick: () => confirmRevoke(row),
        })
      }
    }
    return actions
  }

  async function confirmRevoke(row: ConsoleSecretVersionResponse) {
    const request = actionScope.begin()
    if (!request.tenantId || (row.tenantId && row.tenantId !== request.tenantId)) return
    try {
      await confirmDanger({
        verb: t('configSecretsTab.revokeConfirmTitle'),
        target: t('configSecretsTab.revokeTarget', {
          name: row.secretRef,
          version: row.versionNo,
        }),
        consequence: t('configSecretsTab.revokeConfirmText'),
        irreversible: true,
      })
      if (!actionScope.isCurrent(request)) return
      const { value: reason } = await ElMessageBox.prompt(
        t('configSecretsTab.revokeReasonPrompt'),
        t('configSecretsTab.revokeReasonTitle'),
        {
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
          inputType: 'textarea',
          inputValidator: (value) => {
            const normalized = value?.trim() ?? ''
            if (!normalized) return t('configSecretsTab.revokeReasonRequired')
            if (normalized.length > 512) return t('configSecretsTab.revokeReasonTooLong')
            return true
          },
        },
      )
      if (!actionScope.isCurrent(request)) return
      await revokeSecretVersion(row.id, { tenantId: request.tenantId, reason: reason.trim() })
      if (!actionScope.isCurrent(request)) return
      ElMessage.success(t('configSecretsTab.revokeDoneToast'))
      await loadSecrets()
    } catch {
      /* cancel */
    }
  }

  async function confirmRotate(row: ConsoleSecretVersionResponse) {
    const request = actionScope.begin()
    if (!request.tenantId || (row.tenantId && row.tenantId !== request.tenantId)) return
    try {
      await confirmDanger({
        verb: t('configSecretsTab.rotateConfirmTitle'),
        target: '',
        consequence: t('configSecretsTab.rotateConfirmText', { name: row.secretRef }),
      })
      if (!actionScope.isCurrent(request)) return
      const { value: secretPayloadJson } = await ElMessageBox.prompt(
        t('configSecretsTab.rotatePayloadPrompt'),
        t('configSecretsTab.rotatePayloadTitle'),
        {
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
          inputType: 'textarea',
          inputValidator: (value) => {
            if (!value?.trim()) return t('configSecretsTab.rotatePayloadRequired')
            if (value.length > 65535) return t('form.maxLength', { max: 65535 })
            try {
              JSON.parse(value)
              return true
            } catch {
              return t('configSecretsTab.rotatePayloadInvalid')
            }
          },
        },
      )
      if (!actionScope.isCurrent(request)) return
      await rotateSecret({
        tenantId: request.tenantId,
        secretRef: row.secretRef,
        secretName: row.secretName,
        secretPayloadJson,
      })
      if (!actionScope.isCurrent(request)) return
      ElMessage.success(t('configSecretsTab.rotateDoneToast'))
      await loadSecrets()
    } catch {
      /* cancel */
    }
  }

  watch(
    () => tenant.tenantId,
    () => {
      secretRows.value = []
      secretDetail.value = null
      secretDetailVisible.value = false
      loadingSecrets.value = false
      loadSecretsError.value = null
    },
    { flush: 'sync' },
  )
  useTenantReload(() => {
    secretPage.value = 1
    void loadSecrets()
  })
</script>

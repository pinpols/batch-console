<template>
  <PageContainer>
    <SectionCard class="workspace-card">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="statusFilter"
            :items="statusSegmentItems"
            :aria-label="t('common.status')"
            @update:model-value="onStatusFilterChange"
          />
        </div>
        <div class="workspace-card__bar-right">
          <el-button
            type="primary"
            :icon="Plus"
            v-track-click="'create API key'"
            :disabled="writesFrozen"
            @click="openCreate"
          >
            {{ t('apiKeyList.headerCreate') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <ProTable
          auto-fill-height
          :data="pagedRows"
          :loading="tableBlocking"
          :error="loadError"
          :on-retry="load"
          :total="filteredTotal"
          v-model:page="page"
          v-model:page-size="pageSize"
          :has-active-filters="!!keyword || statusFilter !== 'ALL'"
          @reset="onReset"
          @change="() => {}"
        >
          <template #query>
            <ListPageQueryBar
              :filter-busy="filterBusy"
              :refresh-busy="loading"
              @search="onSearch"
              @reset="onReset"
              @refresh="() => runRefresh(load)"
            >
              <el-form-item :label="t('apiKeyList.keywordLabel')">
                <el-input
                  class="query-w-200"
                  v-model="kwDraft"
                  clearable
                  :placeholder="t('apiKeyList.keywordPlaceholder')"
                />
              </el-form-item>
            </ListPageQueryBar>
          </template>
          <template #empty>
            <EmptyState :description="t('apiKeyList.emptyDescription')" :image-size="80">
              <template #action>
                <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
                  {{ t('apiKeyList.headerCreate') }}
                </el-button>
              </template>
            </EmptyState>
          </template>
          <el-table-column prop="keyName" :label="t('apiKeyList.colName')" min-width="156">
            <template #default="{ row }">
              <CopyableText v-if="row.keyName" :text="String(row.keyName)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column prop="scopes" :label="t('apiKeyList.colScopes')" min-width="156">
            <template #default="{ row }">
              <CopyableText v-if="row.scopes" :text="String(row.scopes)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('apiKeyList.colStatus')" width="168">
            <template #default="{ row }">
              <span class="cell-inline-pair">
                <StatusTag :value="apiKeyStatus(row)" category="apiKey" />
                <DatetimeText
                  v-if="row.revokedAt"
                  class="cell-inline-pair__sub"
                  :value="row.revokedAt"
                />
              </span>
            </template>
          </el-table-column>
          <el-table-column :label="t('apiKeyList.colExpiresAt')" width="170">
            <template #default="{ row }">
              <div class="apikey-expiry-cell">
                <DatetimeText :value="row.expiresAt" />
                <el-tag
                  v-if="expiryBadge(row)"
                  size="small"
                  :type="expiryBadge(row)!.type"
                  effect="plain"
                >
                  {{ expiryBadge(row)!.label }}
                </el-tag>
              </div>
            </template>
          </el-table-column>
          <DatetimeColumn prop="createdAt" :label="t('apiKeyList.colCreatedAt')" />
          <el-table-column
            :label="t('apiKeyList.colActions')"
            :width="apiKeyActionColumnWidth"
            fixed="right"
          >
            <template #default="{ row }">
              <RowActions :actions="apiKeyRowActions(row)" />
            </template>
          </el-table-column>
        </ProTable>
      </div>
    </SectionCard>

    <FormDialog
      v-model:visible="createVisible"
      :title="t('apiKeyList.dialogCreateTitle')"
      :description="t('apiKeyList.formDescription')"
      size="sm"
      :saving="saveAction.loading.value"
      :submit-disabled="writesFrozen"
      :submit-text="t('apiKeyList.dialogCreate')"
      @submit="save"
    >
      <el-form
        ref="apiKeyFormRef"
        :model="form"
        :rules="apiKeyFormRules"
        label-position="top"
        @submit.prevent
      >
        <el-form-item :label="t('apiKeyList.fieldName')" prop="keyName">
          <el-input
            v-model="form.keyName"
            :placeholder="t('apiKeyList.fieldNamePlaceholder')"
            maxlength="128"
          />
        </el-form-item>
        <el-form-item :label="t('apiKeyList.fieldScopes')" prop="scopes">
          <el-select
            v-model="form.scopes"
            multiple
            collapse-tags
            collapse-tags-tooltip
            :placeholder="t('apiKeyList.fieldScopesPlaceholder')"
            class="query-w-full"
          >
            <el-option
              v-for="opt in scopeOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
          <div class="field-hint">{{ t('apiKeyList.scopeEmptyHint') }}</div>
        </el-form-item>
        <el-form-item :label="t('apiKeyList.fieldExpiresAt')" prop="expiresAt">
          <InstantPicker
            v-model="form.expiresAt"
            :placeholder="t('apiKeyList.fieldExpiresAtPlaceholder')"
            class="query-w-full"
          />
        </el-form-item>
      </el-form>
    </FormDialog>

    <el-dialog
      v-model="rawKeyVisible"
      :title="t('apiKeyList.rawKeyTitle')"
      width="var(--dialog-w-md)"
      :close-on-click-modal="false"
      :close-on-press-escape="false"
      :show-close="false"
      align-center
    >
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        :title="t('apiKeyList.rawKeyAlertTitle')"
        :description="t('apiKeyList.rawKeyAlertDescription')"
        class="raw-key-alert"
      />
      <div class="raw-key-block">
        <div class="raw-key-block__label">
          {{ t('apiKeyList.rawKeyLabel', { name: createdKey?.keyName ?? '' }) }}
        </div>
        <div class="raw-key-block__value">
          <code>{{ createdKey?.rawKey }}</code>
        </div>
        <el-button
          type="primary"
          :icon="copied ? Check : DocumentCopy"
          class="raw-key-block__copy"
          @click="copyRawKey"
        >
          {{ copied ? t('apiKeyList.rawKeyCopied') : t('apiKeyList.rawKeyCopy') }}
        </el-button>
      </div>
      <template #footer>
        <el-button :disabled="!copied" type="primary" @click="closeRawKey">
          {{ copied ? t('apiKeyList.rawKeyClose') : t('apiKeyList.rawKeyCloseDisabled') }}
        </el-button>
      </template>
    </el-dialog>

    <DetailDrawer v-model:visible="detailVisible" :title="t('apiKeyList.detailTitle')" size="640px">
      <el-descriptions v-if="detail" :column="1" border size="small">
        <el-descriptions-item :label="t('common.id')">{{ detail.id }}</el-descriptions-item>
        <el-descriptions-item :label="t('apiKeyList.colName')">
          {{ detail.keyName }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('apiKeyList.detailScopes')">
          {{ detail.scopes }}
        </el-descriptions-item>
        <el-descriptions-item :label="t('common.status')">
          <StatusTag :value="apiKeyStatus(detail)" category="apiKey" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('apiKeyList.detailExpiresAt')">
          <DatetimeText :value="detail.expiresAt" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('apiKeyList.detailRevokedAt')">
          <DatetimeText :value="detail.revokedAt" />
        </el-descriptions-item>
        <el-descriptions-item :label="t('apiKeyList.detailRevokedBy')">{{
          detail.revokedBy ?? '—'
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('apiKeyList.detailRawResponse')">
          <JsonPreview :data="detail" />
        </el-descriptions-item>
      </el-descriptions>
    </DetailDrawer>
  </PageContainer>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { ref, reactive, computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import type { FormRules } from 'element-plus'
  import { Check, Copy as DocumentCopy, Plus } from '@lucide/vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { useAsyncAction } from '@/composables/useAsyncAction'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    listApiKeys,
    createApiKey,
    getApiKey,
    revokeApiKey,
    type CreateApiKeyResponse,
  } from '@/api/apiKeys'
  import { copyText } from '@/utils/clipboard'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useLocalList } from '@/composables/useLocalList'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import PageContainer from '@/components/common/PageContainer.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import InstantPicker from '@/components/common/InstantPicker.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { classifyApiKeyExpiry, summarizeApiKeyExpiry } from './apiKeyExpiry'

  const tenant = useTenantStore()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const { loading, error: loadError, load: loadLatest } = useLatestListLoad()
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  const createVisible = ref(false)
  const detailVisible = ref(false)
  // 创建成功后弹明文密钥的强制 modal
  const rawKeyVisible = ref(false)
  const createdKey = ref<CreateApiKeyResponse | null>(null)
  const copied = ref(false)

  async function copyRawKey() {
    if (!createdKey.value?.rawKey) return
    const ok = await copyText(createdKey.value.rawKey)
    if (ok) {
      copied.value = true
      ElMessage.success(t('apiKeyList.copySuccess'))
    } else {
      ElMessage.error(t('apiKeyList.copyFail'))
    }
  }

  function closeRawKey() {
    rawKeyVisible.value = false
    createdKey.value = null
    copied.value = false
  }
  const allRows = ref<Record<string, unknown>[]>([])
  const kwDraft = ref('')
  const keyword = ref('')
  type ApiKeySegment = 'ALL' | 'ENABLED' | 'EXPIRING' | 'REVOKED'
  const statusFilter = ref<ApiKeySegment>('ALL')

  function isEnabled(row: Record<string, unknown>): boolean {
    const v = row.enabled
    if (typeof v === 'boolean') return v
    if (typeof v === 'string') return v.toLowerCase() === 'true'
    if (typeof v === 'number') return v === 1
    return true
  }

  function isRevoked(row: Record<string, unknown>): boolean {
    const v = row.revokedAt
    if (v == null) return false
    const valueText = String(v)
    const trimmedValue = valueText.trim()
    return trimmedValue.length > 0 && trimmedValue !== '0'
  }

  function apiKeyStatus(row: Record<string, unknown>): 'REVOKED' | 'ENABLED' | 'DISABLED' {
    if (isRevoked(row)) return 'REVOKED'
    return isEnabled(row) ? 'ENABLED' : 'DISABLED'
  }

  const expirySummary = computed(() => summarizeApiKeyExpiry(allRows.value, isRevoked))

  function expiryBadge(
    row: Record<string, unknown>,
  ): { type: 'danger' | 'warning'; label: string } | null {
    const info = classifyApiKeyExpiry(row.expiresAt, isRevoked(row))
    if (info.state === 'expired') {
      return { type: 'danger', label: t('apiKeyList.expiryBadgeExpired') }
    }
    if (info.state === 'expiringToday') {
      return { type: 'warning', label: t('apiKeyList.expiryBadgeToday') }
    }
    if (info.state === 'expiringSoon') {
      return { type: 'warning', label: t('apiKeyList.expiryBadgeDays', { days: info.daysLeft }) }
    }
    return null
  }

  const statusSegmentItems = computed<StatusSegmentItem[]>(() => {
    const enabledCount = allRows.value.filter((row) => apiKeyStatus(row) === 'ENABLED').length
    const revokedCount = allRows.value.filter((row) => apiKeyStatus(row) === 'REVOKED').length
    const expiringCount = expirySummary.value.expiredCount + expirySummary.value.expiringSoonCount
    const items: StatusSegmentItem[] = [
      { value: 'ALL', label: t('common.all'), count: allRows.value.length, tone: 'neutral' },
      { value: 'ENABLED', label: t('enum.apiKey.ENABLED'), count: enabledCount, tone: 'success' },
      {
        value: 'EXPIRING',
        label: t('apiKeyList.expiryFilterOnly'),
        count: expiringCount,
        tone: expirySummary.value.expiredCount > 0 ? 'danger' : 'warning',
      },
      { value: 'REVOKED', label: t('enum.apiKey.REVOKED'), count: revokedCount, tone: 'muted' },
    ]
    return items
  })

  function onStatusFilterChange(next: string) {
    statusFilter.value = next as ApiKeySegment
    resetPage()
  }

  const filtered = computed(() => {
    const trimmedKeyword = keyword.value.trim()
    const k = trimmedKeyword.toLowerCase()
    return allRows.value.filter((row) => {
      if (statusFilter.value === 'ENABLED' && apiKeyStatus(row) !== 'ENABLED') return false
      if (statusFilter.value === 'REVOKED' && apiKeyStatus(row) !== 'REVOKED') return false
      if (statusFilter.value === 'EXPIRING') {
        const state = classifyApiKeyExpiry(row.expiresAt, isRevoked(row)).state
        if (state !== 'expired' && state !== 'expiringToday' && state !== 'expiringSoon') {
          return false
        }
      }
      if (!k) return true
      const keyNameText = String(row.keyName ?? '')
      const normalizedKeyName = keyNameText.toLowerCase()
      return normalizedKeyName.includes(k)
    })
  })

  const {
    page,
    pageSize,
    rows: pagedRows,
    total: filteredTotal,
    resetPage,
  } = useLocalList(filtered)

  function onSearch() {
    return runSearch(() => {
      keyword.value = kwDraft.value
      resetPage()
    })
  }
  function onReset() {
    return runReset(() => {
      kwDraft.value = ''
      keyword.value = ''
      statusFilter.value = 'ALL'
      resetPage()
    })
  }
  const detail = ref<Record<string, unknown> | null>(null)
  const form = reactive({ keyName: '', scopes: [] as string[], expiresAt: '' })

  // Worker 范围按服务端协议码提交；保留原有选项以兼容既有使用方式。
  const scopeOptions = computed(() => [
    { value: 'worker.read', label: `${t('apiKeyList.scopeWorkerRead')} (worker.read)` },
    { value: 'worker.execute', label: `${t('apiKeyList.scopeWorkerExecute')} (worker.execute)` },
    { value: 'READ', label: 'READ' },
    { value: 'WRITE', label: 'WRITE' },
    { value: 'ADMIN', label: 'ADMIN' },
    { value: '*', label: t('apiKeyList.scopeAll') },
  ])

  const { formRef: apiKeyFormRef, validate: validateApiKeyForm } = useFormValidate()
  const apiKeyFormRules: FormRules = {
    keyName: [rules.required(t('apiKeyList.nameRequired')), rules.maxLength(128)],
  }

  async function load(): Promise<boolean> {
    return loadLatest(
      (ctx) => listApiKeys(ctx.tenantId) as Promise<Record<string, unknown>[]>,
      (rows) => {
        allRows.value = rows
      },
      {
        // 沿用失败清空列表且由页面错误态呈现的行为
        onError: () => {
          allRows.value = []
        },
        rethrow: false,
      },
    )
  }

  function openCreate() {
    if (!ensureWriteAvailable()) return
    form.keyName = ''
    form.scopes = []
    form.expiresAt = ''
    createVisible.value = true
  }

  // useAsyncAction:执行期间 + 完成后 300ms 内按钮自动 :loading=true(EP 同步 disabled),
  // 防止用户在网络回包前 / 关闭弹窗动画期间二次点击触发重复创建。
  const saveAction = useAsyncAction(
    async () => {
      const body: { keyName: string; scopes?: string; expiresAt?: string } = {
        keyName: form.keyName,
      }
      if (form.scopes.length) body.scopes = form.scopes.join(',')
      if (form.expiresAt) body.expiresAt = form.expiresAt
      // BE 仅在 POST 响应里返回 rawKey 明文,之后任何 GET 都查不到 → 必须立即弹出引导用户保存
      const created = await createApiKey(tenant.tenantId, body)
      createVisible.value = false
      createdKey.value = created
      copied.value = false
      rawKeyVisible.value = true
      await load()
    },
    { cooldownMs: 300 },
  )

  async function save() {
    if (!ensureWriteAvailable()) return
    if (!(await validateApiKeyForm())) return
    await saveAction.run()
  }

  async function viewDetail(row: Record<string, unknown>) {
    detail.value = (await getApiKey(row.id as number, tenant.tenantId)) as Record<string, unknown>
    detailVisible.value = true
  }

  const apiKeyActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [t('apiKeyList.actionDetail'), t('apiKeyList.actionRevoke'), t('apiKeyList.actionRevoked')],
      {
        minWidth: 176,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function apiKeyRowActions(row: Record<string, unknown>): RowAction[] {
    return [
      {
        key: 'detail',
        label: t('apiKeyList.actionDetail'),
        primary: true,
        onClick: () => viewDetail(row),
      },
      {
        key: 'revoke',
        label: isRevoked(row) ? t('apiKeyList.actionRevoked') : t('apiKeyList.actionRevoke'),
        danger: true,
        divided: true,
        disabled: isRevoked(row) || writesFrozen.value,
        track: { action: 'revoke API key', id: row.id },
        onClick: () => confirmRevoke(row),
      },
    ]
  }

  async function confirmRevoke(row: Record<string, unknown>) {
    if (!ensureWriteAvailable()) return
    if (isRevoked(row)) return
    try {
      const confirmVerb = t('apiKeyList.revokeVerb')
      const keyName = String(row.keyName ?? '')
      const confirmTarget = t('apiKeyList.revokeTarget', { name: keyName })
      const confirmConsequence = t('apiKeyList.revokeConsequence')
      await confirmDanger({
        verb: confirmVerb,
        target: confirmTarget,
        consequence: confirmConsequence,
        irreversible: true,
      })
      await revokeApiKey(row.id as number, tenant.tenantId)
      ElMessage.success(t('apiKeyList.revokedToast'))
      // 乐观更新：立即更新当前行，使按钮和文案及时变化。
      const revokedAt = new Date()
      row.revokedAt = revokedAt.toISOString()
      row.enabled = false
      await load()
    } catch {
      /* cancel */
    }
  }

  useTenantReload(load)
</script>

<style scoped>
  .raw-key-alert {
    margin-bottom: 16px;
  }

  .raw-key-block {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
  }

  .raw-key-block__label {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .raw-key-block__value {
    background: var(--color-bg-card);
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-content);
    padding: 12px 14px;
    font-family: var(--font-mono);
    font-size: 13px;
    word-break: break-all;
    user-select: all;
    color: var(--color-text-primary);
  }

  .raw-key-block__copy {
    align-self: flex-start;
  }

  .apikey-expiry-bar {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }

  .apikey-expiry-cell {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-xs);
  }
</style>

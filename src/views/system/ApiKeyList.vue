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
          <el-table-column prop="keyName" :label="t('apiKeyList.colName')" min-width="172">
            <template #default="{ row }">
              <div class="apikey-name-cell">
                <div v-if="editingKeyId === Number(row.id)" class="apikey-name-edit">
                  <el-input
                    ref="renameInputRef"
                    v-model="renameDraft"
                    size="small"
                    maxlength="128"
                    :disabled="isRenaming(row)"
                    :placeholder="t('apiKeyList.fieldNamePlaceholder')"
                    @keydown.enter.prevent="submitRename(row)"
                    @keydown.esc.prevent="cancelRename"
                  />
                  <el-tooltip :content="t('apiKeyList.renameSave')" :trigger-keys="[]">
                    <el-button
                      text
                      type="primary"
                      size="small"
                      :icon="Check"
                      :loading="isRenaming(row)"
                      :aria-label="t('apiKeyList.renameSave')"
                      @click="submitRename(row)"
                    />
                  </el-tooltip>
                  <el-tooltip :content="t('apiKeyList.renameCancel')" :trigger-keys="[]">
                    <el-button
                      text
                      size="small"
                      :icon="X"
                      :disabled="isRenaming(row)"
                      :aria-label="t('apiKeyList.renameCancel')"
                      @click="cancelRename"
                    />
                  </el-tooltip>
                </div>
                <div v-else class="apikey-name-main">
                  <CopyableText v-if="row.keyName" :text="String(row.keyName)" />
                  <span v-else class="cell-empty">—</span>
                  <el-tooltip
                    v-if="!isRevoked(row) && !writesFrozen"
                    :content="t('apiKeyList.actionRename')"
                    :trigger-keys="[]"
                  >
                    <button
                      type="button"
                      class="apikey-rename-trigger"
                      :aria-label="t('apiKeyList.actionRename')"
                      @click="startRename(row)"
                    >
                      <Pencil :size="12" aria-hidden="true" />
                    </button>
                  </el-tooltip>
                </div>
                <span v-if="row.keyPrefix" class="apikey-prefix">
                  {{ `${String(row.keyPrefix)}…` }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="scopes" :label="t('apiKeyList.colScopes')" min-width="136">
            <template #default="{ row }">
              <CopyableText v-if="row.scopes" :text="String(row.scopes)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('apiKeyList.colCreatedBy')" width="96" show-overflow-tooltip>
            <template #default="{ row }">
              <span v-if="row.createdBy" class="apikey-owner">{{ String(row.createdBy) }}</span>
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('apiKeyList.colLastUsedAt')" width="104">
            <template #default="{ row }">
              <span
                v-if="row.lastUsedAt"
                class="apikey-last-used"
                :title="fmtDatetime(row.lastUsedAt)"
              >
                <DatetimeText :value="row.lastUsedAt" mode="relative" />
              </span>
              <span v-else class="cell-empty">{{ t('apiKeyList.neverUsed') }}</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('apiKeyList.colStatus')" width="116">
            <template #default="{ row }">
              <span
                class="apikey-status-cell"
                :title="
                  row.revokedBy
                    ? `${t('apiKeyList.detailRevokedBy')}: ${String(row.revokedBy)}`
                    : undefined
                "
              >
                <StatusTag :value="apiKeyStatus(row)" category="apiKey" />
                <DatetimeText
                  v-if="row.revokedAt"
                  class="apikey-status-cell__sub"
                  :value="row.revokedAt"
                  mode="compact"
                />
              </span>
            </template>
          </el-table-column>
          <el-table-column :label="t('apiKeyList.colExpiresAt')" width="158">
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
      <div class="raw-key-notice" role="status">
        <span class="raw-key-notice__icon" aria-hidden="true">
          <ShieldAlert :size="16" />
        </span>
        <div class="raw-key-notice__body">
          <div class="raw-key-notice__title">{{ t('apiKeyList.rawKeyAlertTitle') }}</div>
          <p class="raw-key-notice__desc">{{ t('apiKeyList.rawKeyAlertDescription') }}</p>
        </div>
      </div>

      <div class="raw-key-field-wrap">
        <div class="raw-key-field-wrap__label">
          {{ t('apiKeyList.rawKeyLabel', { name: createdKey?.keyName ?? '' }) }}
        </div>
        <div class="raw-key-field" :class="{ 'is-revealed': rawKeyRevealed }">
          <code
            class="raw-key-field__code"
            :class="{ 'is-masked': !rawKeyRevealed }"
            @copy="onManualCopyRawKey"
            >{{ rawKeyRevealed ? createdKey?.rawKey : maskedRawKey }}</code
          >
          <div class="raw-key-field__actions">
            <el-tooltip
              :content="rawKeyRevealed ? t('apiKeyList.rawKeyHide') : t('apiKeyList.rawKeyReveal')"
              :trigger-keys="[]"
            >
              <el-button
                text
                :icon="rawKeyRevealed ? EyeOff : Eye"
                :aria-label="
                  rawKeyRevealed ? t('apiKeyList.rawKeyHide') : t('apiKeyList.rawKeyReveal')
                "
                :aria-pressed="rawKeyRevealed"
                @click="rawKeyRevealed = !rawKeyRevealed"
              />
            </el-tooltip>
            <el-button
              :type="copied ? 'success' : 'primary'"
              :icon="copied ? Check : DocumentCopy"
              @click="copyRawKey"
            >
              {{ copied ? t('apiKeyList.rawKeyCopied') : t('apiKeyList.rawKeyCopy') }}
            </el-button>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="raw-key-footer">
          <span class="raw-key-footer__hint" :class="{ 'is-ready': copied }">
            <Check v-if="copied" :size="14" aria-hidden="true" />
            <span>{{
              copied ? t('apiKeyList.copySuccess') : t('apiKeyList.rawKeyCloseDisabled')
            }}</span>
          </span>
          <el-button :disabled="!copied" type="primary" @click="closeRawKey">
            {{ t('apiKeyList.rawKeyClose') }}
          </el-button>
        </div>
      </template>
    </el-dialog>
  </PageContainer>
</template>

<script setup lang="ts">
  import FormDialog from '@/components/common/FormDialog.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { ref, reactive, computed, nextTick } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import type { FormRules } from 'element-plus'
  import {
    Check,
    Copy as DocumentCopy,
    Eye,
    EyeOff,
    Pencil,
    Plus,
    ShieldAlert,
    X,
  } from '@lucide/vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { useAsyncAction } from '@/composables/useAsyncAction'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    listApiKeys,
    createApiKey,
    renameApiKey,
    revokeApiKey,
    type CreateApiKeyResponse,
  } from '@/api/apiKeys'
  import { copyText } from '@/utils/clipboard'
  import { fmtDatetime } from '@/utils/datetime'
  import { userErrorMessage } from '@/utils/userErrorMessage'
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
  // 创建成功后弹明文密钥的强制 modal（默认遮罩防肩窥/录屏，支持按需显隐）
  const rawKeyVisible = ref(false)
  const createdKey = ref<CreateApiKeyResponse | null>(null)
  const copied = ref(false)
  const rawKeyRevealed = ref(false)

  const maskedRawKey = computed(() => {
    const raw = createdKey.value?.rawKey ?? ''
    if (!raw) return ''
    const visiblePrefix = raw.slice(0, Math.min(7, raw.length))
    return `${visiblePrefix}••••••••••••••••••••`
  })

  function onManualCopyRawKey() {
    const raw = createdKey.value?.rawKey
    if (!rawKeyRevealed.value || !raw) return
    const selected = window.getSelection?.()?.toString().trim() ?? ''
    if (selected === raw) {
      copied.value = true
    }
  }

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
    rawKeyRevealed.value = false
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
  const apiKeyFormRules = computed<FormRules>(() => ({
    keyName: [rules.required(t('apiKeyList.nameRequired')), rules.maxLength(128)],
  }))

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
      rawKeyRevealed.value = false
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

  const editingKeyId = ref<number | null>(null)
  const renameDraft = ref('')
  const renameInputRef = ref<{ focus?: () => void } | null>(null)
  const renamingLocks = reactive(new Set<string>())
  let renameSessionSeq = 0

  function renameLockKey(row: Record<string, unknown>, tenantId = tenant.tenantId): string {
    return `${tenantId}::${String(row.id ?? '')}`
  }

  function isRenaming(row: Record<string, unknown>): boolean {
    return renamingLocks.has(renameLockKey(row))
  }

  function startRename(row: Record<string, unknown>) {
    if (!ensureWriteAvailable() || isRevoked(row)) return
    renameSessionSeq += 1
    editingKeyId.value = Number(row.id)
    renameDraft.value = String(row.keyName ?? '')
    void nextTick(() => renameInputRef.value?.focus?.())
  }

  function cancelRename() {
    renameSessionSeq += 1
    editingKeyId.value = null
    renameDraft.value = ''
  }

  async function submitRename(row: Record<string, unknown>) {
    if (!ensureWriteAvailable() || isRevoked(row)) return
    const nextName = renameDraft.value.trim()
    if (!nextName) {
      ElMessage.warning(t('apiKeyList.nameRequired'))
      return
    }
    if (nextName === String(row.keyName ?? '')) {
      cancelRename()
      return
    }
    const targetTenantId = tenant.tenantId
    const keyId = Number(row.id)
    const sessionId = renameSessionSeq
    const lockKey = renameLockKey(row, targetTenantId)
    if (renamingLocks.has(lockKey)) return
    renamingLocks.add(lockKey)
    try {
      await renameApiKey(keyId, targetTenantId, nextName)
      if (tenant.tenantId !== targetTenantId) return
      // 按 id 定位当前列表行，避免在途期间列表刷新后写入脱离闭包对象
      const targetRow = allRows.value.find((item) => Number(item.id) === keyId)
      if (targetRow) {
        targetRow.keyName = nextName
      }
      if (editingKeyId.value === keyId && renameSessionSeq === sessionId) {
        cancelRename()
      }
      ElMessage.success(t('apiKeyList.renameSuccess'))
    } catch (error) {
      if (tenant.tenantId === targetTenantId) {
        ElMessage.error(userErrorMessage(error, t('apiKeyList.renameFailed')))
      }
    } finally {
      renamingLocks.delete(lockKey)
    }
  }

  const apiKeyActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [t('apiKeyList.actionRevoke'), t('apiKeyList.actionRevoked')],
      {
        minWidth: 84,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function apiKeyRowActions(row: Record<string, unknown>): RowAction[] {
    return [
      {
        key: 'revoke',
        label: isRevoked(row) ? t('apiKeyList.actionRevoked') : t('apiKeyList.actionRevoke'),
        danger: true,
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

  useTenantReload(() => {
    cancelRename()
    return load()
  })
</script>

<style scoped>
  .raw-key-notice {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 12px;
    margin-bottom: 16px;
    border-radius: var(--radius-content);
    background: color-mix(in srgb, var(--color-warning) 8%, var(--color-bg-card) 92%);
    border: 1px solid color-mix(in srgb, var(--color-warning) 24%, var(--color-border-light) 76%);
  }

  .raw-key-notice__icon {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: var(--radius-md);
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }

  .raw-key-notice__body {
    flex: 1 1 auto;
    min-width: 0;
  }

  .raw-key-notice__title {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--color-text-primary);
  }

  .raw-key-notice__desc {
    margin: 2px 0 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  .raw-key-field-wrap {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .raw-key-field-wrap__label {
    font-size: 12px;
    font-weight: 500;
    color: var(--color-text-secondary);
  }

  .raw-key-field {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 6px 6px 12px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-content);
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .raw-key-field:hover,
  .raw-key-field.is-revealed {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border) 58%);
    background: var(--color-bg-card);
  }

  .raw-key-field__code {
    flex: 1 1 auto;
    min-width: 0;
    font-family: var(--font-mono);
    font-size: 13px;
    line-height: 1.45;
    color: var(--color-text-primary);
    word-break: break-all;
    user-select: all;
  }

  .raw-key-field__code.is-masked {
    letter-spacing: 0.04em;
    color: var(--color-text-secondary);
    user-select: none;
  }

  .raw-key-field__actions {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .raw-key-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }

  .raw-key-footer__hint {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .raw-key-footer__hint.is-ready {
    color: var(--color-success-text);
    font-weight: 500;
  }

  .apikey-name-cell {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .apikey-name-main {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .apikey-rename-trigger {
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    opacity: 0;
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .apikey-name-cell:hover .apikey-rename-trigger,
  .apikey-name-cell:focus-within .apikey-rename-trigger,
  .apikey-rename-trigger:focus-visible {
    opacity: 1;
  }

  .apikey-rename-trigger:hover {
    background: var(--color-bg-subtle);
    color: var(--color-primary-text);
  }

  .apikey-rename-trigger:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .apikey-name-edit {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }

  .apikey-name-edit :deep(.el-input) {
    flex: 1 1 auto;
    min-width: 0;
  }

  .apikey-prefix {
    font-family: var(--font-mono);
    font-size: 11.5px;
    line-height: 1.3;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .apikey-owner {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .apikey-last-used {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    white-space: nowrap;
  }

  .apikey-status-cell {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
  }

  .apikey-status-cell__sub {
    font-size: 11px;
    line-height: 1.3;
    color: var(--color-text-tertiary);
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

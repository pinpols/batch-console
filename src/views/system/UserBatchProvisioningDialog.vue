<template>
  <el-dialog
    :model-value="modelValue"
    :title="t('userBatch.title')"
    :width="preview || result ? 'var(--dialog-w-xl)' : 'var(--dialog-w-md)'"
    :close-on-click-modal="false"
    :close-on-press-escape="!busy && !result"
    :before-close="beforeClose"
    @closed="clearSensitiveResult"
  >
    <input
      ref="fileInput"
      class="batch-file-input"
      type="file"
      accept=".xlsx"
      @change="onFileChange"
    />

    <template v-if="result">
      <el-alert
        type="success"
        :closable="false"
        :title="t('userBatch.created', { count: result.accountCount })"
      />
      <div class="batch-warning-box">
        <p class="batch-note">{{ t('userBatch.oneTimeWarning') }}</p>
        <p class="batch-note batch-note--strong">{{ t('userBatch.closeWarning') }}</p>
      </div>
      <div class="batch-operation">
        <span>{{ t('userBatch.operationId') }}</span>
        <code>{{ result.operationId }}</code>
      </div>
      <el-table
        class="batch-desktop-table"
        :data="result.credentials"
        size="small"
        border
        stripe
        max-height="420"
      >
        <el-table-column prop="tenantId" :label="t('userBatch.tenant')" min-width="130">
          <template #default="{ row }">
            <CopyableText v-if="row.tenantId" :text="String(row.tenantId)" :copyable="false" />
            <span v-else>{{ row.tenantId }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="username" :label="t('userBatch.username')" min-width="150">
          <template #default="{ row }">
            <CopyableText v-if="row.username" :text="String(row.username)" :copyable="false" />
            <span v-else>{{ row.username }}</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('userBatch.password')" min-width="260">
          <template #default="{ row }">
            <div class="batch-password">
              <code>{{ row.initialPassword }}</code>
              <el-tooltip :content="t('userBatch.copy')" placement="top" :trigger-keys="[]">
                <el-button
                  link
                  :icon="Copy"
                  :aria-label="t('userBatch.copy')"
                  @click="copyPassword(row.initialPassword)"
                />
              </el-tooltip>
            </div>
          </template>
        </el-table-column>
      </el-table>
      <div class="batch-mobile-rows">
        <div
          v-for="credential in result.credentials"
          :key="credential.accountId"
          class="batch-mobile-row"
        >
          <strong>{{ credential.username }}</strong>
          <span class="batch-mobile-secondary">{{ credential.tenantId }}</span>
          <div class="batch-password">
            <code>{{ credential.initialPassword }}</code>
            <el-tooltip :content="t('userBatch.copy')" placement="top" :trigger-keys="[]">
              <el-button
                link
                :icon="Copy"
                :aria-label="t('userBatch.copy')"
                @click="copyPassword(credential.initialPassword)"
              />
            </el-tooltip>
          </div>
        </div>
      </div>
    </template>

    <template v-else-if="recoveredOperation">
      <el-alert type="warning" :closable="false" :title="t('userBatch.recovered')" />
      <p class="batch-note">{{ t('userBatch.recoveredHint') }}</p>
      <div class="batch-operation">
        <span>{{ t('userBatch.operationId') }}</span>
        <code>{{ recoveredOperation.operationId }}</code>
      </div>
    </template>

    <template v-else-if="preview">
      <div class="batch-preview-head">
        <div class="batch-stats">
          <div class="batch-stat-pill">
            <strong>{{ preview.totalRows }}</strong>
            <span>{{ t('userBatch.total') }}</span>
          </div>
          <div class="batch-stat-pill batch-stat-pill--ok">
            <strong>{{ preview.validRows }}</strong>
            <span>{{ t('userBatch.valid') }}</span>
          </div>
          <div
            class="batch-stat-pill"
            :class="{ 'batch-stat-pill--error': preview.issues.length > 0 }"
          >
            <strong>{{ preview.issues.length }}</strong>
            <span>{{ t('userBatch.invalid') }}</span>
          </div>
        </div>
        <div class="batch-toolbar">
          <el-button size="small" :icon="Download" :disabled="busy" @click="downloadTemplate">
            {{ t('userBatch.template') }}
          </el-button>
          <el-button size="small" :icon="Upload" :loading="busy" @click="fileInput?.click()">
            {{ t('userBatch.reupload') }}
          </el-button>
        </div>
      </div>
      <el-table
        class="batch-desktop-table"
        :data="preview.rows"
        size="small"
        border
        stripe
        max-height="440"
        row-key="rowNo"
      >
        <el-table-column prop="rowNo" :label="t('userBatch.row')" width="60" align="right" />
        <el-table-column prop="tenantId" :label="t('userBatch.tenant')" width="116">
          <template #default="{ row }">
            <CopyableText v-if="row.tenantId" :text="String(row.tenantId)" :copyable="false" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="username" :label="t('userBatch.username')" min-width="130">
          <template #default="{ row }">
            <CopyableText v-if="row.username" :text="String(row.username)" :copyable="false" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="displayName" :label="t('userBatch.displayName')" min-width="110">
          <template #default="{ row }">
            <CopyableText
              v-if="row.displayName"
              :text="String(row.displayName)"
              :copyable="false"
            />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('userBatch.role')" width="116">
          <template #default="{ row }">{{ roleLabel(row.role) }}</template>
        </el-table-column>
        <el-table-column
          :label="t('userBatch.issue')"
          min-width="150"
          class-name="batch-issue-column"
        >
          <template #default="{ row }">
            <span class="batch-issue">{{ issueFor(row.rowNo) }}</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('userBatch.action')" width="104">
          <template #default="{ row }">
            <el-button
              size="small"
              plain
              type="primary"
              :icon="Pencil"
              @click="editRow(row as UserBatchAccountRow)"
            >
              {{ t('userBatch.edit') }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="batch-mobile-rows">
        <div v-for="row in preview.rows" :key="row.rowNo" class="batch-mobile-row">
          <div class="batch-mobile-heading">
            <strong>{{ row.username || t('userBatch.username') }}</strong>
            <span class="batch-mobile-secondary batch-mobile-row-number"
              >{{ t('userBatch.row') }} {{ row.rowNo }}</span
            >
          </div>
          <span class="batch-mobile-secondary">{{ row.tenantId }} · {{ roleLabel(row.role) }}</span>
          <div class="batch-mobile-heading">
            <span class="batch-issue">{{ issueFor(row.rowNo) }}</span>
            <el-button link type="primary" @click="editRow(row)">{{
              t('userBatch.edit')
            }}</el-button>
          </div>
        </div>
      </div>
      <div class="batch-summary">
        <span class="batch-summary-chip">{{ t('userBatch.tenants', { count: tenantCount }) }}</span>
        <span class="batch-summary-chip">{{
          t('userBatch.privileged', { count: privilegedCount })
        }}</span>
      </div>
    </template>

    <div v-else class="batch-empty-flow">
      <div class="batch-template-bar">
        <div class="batch-template-info">
          <span class="batch-template-icon" aria-hidden="true">
            <FileSpreadsheet :size="17" />
          </span>
          <div class="batch-template-text">
            <span class="batch-template-title">{{ t('userBatch.templateTitle') }}</span>
            <span class="batch-template-hint">{{ t('userBatch.templateHint') }}</span>
          </div>
        </div>
        <el-button size="small" :icon="Download" :disabled="busy" @click="downloadTemplate">
          {{ t('userBatch.template') }}
        </el-button>
      </div>

      <button
        type="button"
        class="batch-dropzone"
        :class="{ 'is-dragging': isDragging, 'is-busy': busy }"
        :disabled="busy"
        @click="fileInput?.click()"
        @dragenter.prevent="isDragging = true"
        @dragover.prevent="isDragging = true"
        @dragleave.prevent="isDragging = false"
        @drop.prevent="onDropFile"
      >
        <span class="batch-dropzone__icon" aria-hidden="true">
          <Upload :size="20" />
        </span>
        <span class="batch-dropzone__title">
          {{ busy ? t('userBatch.dropzoneParsing') : t('userBatch.dropzoneTitle') }}
        </span>
        <span class="batch-dropzone__hint">{{ t('userBatch.fileLimit') }}</span>
      </button>
    </div>

    <template #footer>
      <el-button :disabled="busy" @click="close">{{ t('common.close') }}</el-button>
      <el-button
        v-if="preview && !result && !recoveredOperation"
        type="primary"
        :loading="busy"
        :disabled="preview.issues.length > 0"
        @click="apply"
      >
        {{ t('userBatch.apply') }}
      </el-button>
    </template>
  </el-dialog>

  <FormDialog
    v-model:visible="editVisible"
    :title="t('userBatch.editRow')"
    size="sm"
    :saving="busy"
    :submit-text="t('common.save')"
    @submit="saveRow"
  >
    <el-form v-if="draft" label-position="top">
      <el-form-item :label="t('userBatch.tenant')">
        <el-input v-model="draft.tenantId" :disabled="!isPlatformAdmin" maxlength="64" />
      </el-form-item>
      <el-form-item :label="t('userBatch.username')">
        <el-input v-model="draft.username" maxlength="128" />
      </el-form-item>
      <el-form-item :label="t('userBatch.displayName')">
        <el-input v-model="draft.displayName" maxlength="256" />
      </el-form-item>
      <el-form-item :label="t('userBatch.role')">
        <el-select v-model="draft.role" class="batch-role-select" @change="onRoleChange">
          <el-option
            v-for="option in roleOptions"
            :key="option.value"
            :value="option.value"
            :label="option.label"
          />
        </el-select>
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import CopyableText from '@/components/common/CopyableText.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { Copy, Download, FileSpreadsheet, Pencil, Upload } from '@lucide/vue'
  import {
    applyUserBatch,
    downloadUserBatchTemplate,
    findUserBatchOperation,
    patchUserBatch,
    previewUserBatch,
    type UserBatchAccountRow,
    type UserBatchApplyResult,
    type UserBatchOperation,
    type UserBatchPreview,
  } from '@/api/userAccounts'
  import { filterRoleOptionsFor } from '@/utils/roleOptions'
  import { downloadBlob } from '@/utils/download'
  import { copyText } from '@/utils/clipboard'
  import { useAuthStore } from '@/stores/auth'

  defineProps<{ modelValue: boolean }>()
  const emit = defineEmits<{ 'update:modelValue': [value: boolean]; applied: [] }>()
  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const isPlatformAdmin = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))
  const roleOptions = computed(() => filterRoleOptionsFor(isPlatformAdmin.value))
  const fileInput = ref<HTMLInputElement | null>(null)
  const busy = ref(false)
  const isDragging = ref(false)
  const preview = ref<UserBatchPreview | null>(null)
  const result = ref<UserBatchApplyResult | null>(null)
  const recoveredOperation = ref<UserBatchOperation | null>(null)
  const editVisible = ref(false)
  const draft = ref<UserBatchAccountRow | null>(null)
  const tenantCount = computed(() => new Set(preview.value?.rows.map((r) => r.tenantId)).size)
  const privilegedCount = computed(
    () =>
      preview.value?.rows.filter(
        (r) => r.role === AUTHORITY_ROLES.ADMIN || r.role === AUTHORITY_ROLES.TENANT_ADMIN,
      ).length ?? 0,
  )

  function clearSensitiveResult() {
    result.value = null
    preview.value = null
    recoveredOperation.value = null
    draft.value = null
    if (fileInput.value) fileInput.value.value = ''
  }

  async function confirmSensitiveClose() {
    if (!result.value) return true
    try {
      await ElMessageBox.confirm(
        t('userBatch.closeConfirmBody'),
        t('userBatch.closeConfirmTitle'),
        {
          type: 'warning',
          confirmButtonText: t('userBatch.closeConfirmAction'),
          cancelButtonText: t('common.cancel'),
        },
      )
      return true
    } catch {
      return false
    }
  }

  async function close() {
    if (busy.value) return
    if (!(await confirmSensitiveClose())) return
    emit('update:modelValue', false)
  }

  async function beforeClose(done: () => void) {
    if (busy.value) return
    if (await confirmSensitiveClose()) {
      emit('update:modelValue', false)
      done()
    }
  }

  async function downloadTemplate() {
    if (busy.value) return
    busy.value = true
    try {
      const blob = await downloadUserBatchTemplate()
      downloadBlob(blob, 'accounts-template.xlsx')
    } finally {
      busy.value = false
    }
  }

  async function processFile(file: File | undefined) {
    if (!file || busy.value) return
    const fileHasUnsupportedExtension = !file.name.toLowerCase().endsWith('.xlsx')
    if (fileHasUnsupportedExtension || file.size > 2 * 1024 * 1024) {
      ElMessage.error(t('userBatch.fileLimit'))
      if (fileInput.value) fileInput.value.value = ''
      return
    }
    busy.value = true
    try {
      preview.value = await previewUserBatch(file)
      result.value = null
      recoveredOperation.value = null
    } finally {
      busy.value = false
      if (fileInput.value) fileInput.value.value = ''
    }
  }

  async function onFileChange(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0]
    await processFile(file)
  }

  async function onDropFile(event: DragEvent) {
    isDragging.value = false
    const file = event.dataTransfer?.files?.[0]
    await processFile(file)
  }

  function issueFor(rowNo: number) {
    const code = preview.value?.issues.find((issue) => issue.rowNo === rowNo)?.errorCode
    return code ? t(`userBatch.issueCodes.${code}`) : ''
  }

  function roleLabel(role: string) {
    const keys: Record<string, string> = {
      ROLE_ADMIN: 'roleOptions.admin',
      ROLE_AUDITOR: 'roleOptions.auditor',
      ROLE_TENANT_ADMIN: 'roleOptions.tenantAdmin',
      ROLE_TENANT_USER: 'roleOptions.tenantUser',
    }
    const key = keys[role]
    return key ? t(key) : role
  }

  function editRow(row: UserBatchAccountRow) {
    draft.value = { ...row }
    editVisible.value = true
  }

  function onRoleChange(role: UserBatchAccountRow['role']) {
    if (!draft.value || !isPlatformAdmin.value) return
    if (role === AUTHORITY_ROLES.ADMIN || role === AUTHORITY_ROLES.AUDITOR) {
      draft.value.tenantId = 'system'
    } else if (draft.value.tenantId === 'system') {
      draft.value.tenantId = ''
    }
  }

  async function saveRow() {
    if (!preview.value || !draft.value) return
    busy.value = true
    try {
      preview.value = await patchUserBatch(
        preview.value.previewToken,
        preview.value.version,
        draft.value,
      )
      editVisible.value = false
    } finally {
      busy.value = false
    }
  }

  async function apply() {
    if (!preview.value || preview.value.issues.length) return
    try {
      await ElMessageBox.confirm(
        t('userBatch.confirmBody', {
          count: preview.value.totalRows,
          tenants: tenantCount.value,
          privileged: privilegedCount.value,
        }),
        t('userBatch.confirmTitle'),
        { type: 'warning' },
      )
    } catch {
      return
    }
    const requestId = crypto.randomUUID()
    busy.value = true
    try {
      result.value = await applyUserBatch(
        preview.value.previewToken,
        preview.value.version,
        requestId,
      )
      emit('applied')
    } catch {
      // 响应丢失后只能查询无敏感摘要，不能重放 Apply 取回明文凭据。
      try {
        recoveredOperation.value = await findUserBatchOperation(requestId)
        if (recoveredOperation.value) emit('applied')
      } catch {
        // 原始请求错误由 API 拦截器反馈；保留预览以便修正或重试。
      }
    } finally {
      busy.value = false
    }
  }

  async function copyPassword(password: string) {
    const ok = await copyText(password)
    if (ok) ElMessage.success(t('userBatch.copied'))
    else ElMessage.error(t('userBatch.copyFailed'))
  }
</script>

<style scoped>
  .batch-empty-flow {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .batch-template-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 11px 14px;
    border-radius: var(--radius-card);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .batch-template-info {
    display: flex;
    align-items: center;
    gap: 11px;
    min-width: 0;
  }

  .batch-template-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    border-radius: var(--radius-control);
    background: color-mix(in srgb, var(--color-primary) 12%, var(--color-bg-card));
    color: var(--color-primary-text);
    flex-shrink: 0;
  }

  .batch-template-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .batch-template-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.35;
  }

  .batch-template-hint {
    font-size: 12px;
    color: var(--color-text-tertiary);
    line-height: 1.4;
  }

  .batch-dropzone {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    width: 100%;
    padding: 28px 20px;
    border-radius: var(--radius-card);
    border: 1.5px dashed var(--color-border);
    background: color-mix(in srgb, var(--color-bg-subtle) 65%, var(--color-bg-card));
    color: var(--color-text-primary);
    font: inherit;
    text-align: center;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .batch-dropzone:hover:not(:disabled),
  .batch-dropzone.is-dragging {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 7%, var(--color-bg-card));
  }

  .batch-dropzone:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .batch-dropzone:disabled {
    opacity: 0.65;
    cursor: wait;
  }

  .batch-dropzone__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 42px;
    margin-bottom: 2px;
    border-radius: var(--radius-card);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-primary-text);
  }

  .batch-dropzone__title {
    font-size: 13.5px;
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .batch-dropzone__hint {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .batch-preview-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 14px;
    margin-bottom: 12px;
  }

  .batch-toolbar,
  .batch-summary,
  .batch-password {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .batch-summary {
    flex-wrap: wrap;
    padding: 10px 0 2px;
  }

  .batch-summary-chip {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .batch-stats {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .batch-stat-pill {
    display: inline-flex;
    align-items: baseline;
    gap: 6px;
    padding: 4px 11px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .batch-stat-pill strong {
    font-size: 14px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-primary);
  }

  .batch-stat-pill span {
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .batch-stat-pill--ok {
    border-color: color-mix(in srgb, var(--color-success) 28%, transparent);
    background: color-mix(in srgb, var(--color-success) 9%, var(--color-bg-card));
  }

  .batch-stat-pill--ok strong {
    color: var(--color-success-text);
  }

  .batch-stat-pill--error {
    border-color: color-mix(in srgb, var(--color-danger) 32%, transparent);
    background: color-mix(in srgb, var(--color-danger) 9%, var(--color-bg-card));
  }

  .batch-stat-pill--error strong {
    color: var(--color-danger-text);
  }

  .batch-warning-box {
    margin: 12px 0;
    padding: 10px 12px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-warning) 30%, transparent);
    background: color-mix(in srgb, var(--color-warning) 8%, var(--color-bg-card));
  }

  .batch-note {
    margin: 0 0 4px;
    font-size: 12.5px;
    line-height: 1.5;
    color: var(--color-warning-text);
  }

  .batch-note:last-child {
    margin-bottom: 0;
  }

  .batch-note--strong {
    font-weight: 600;
  }

  .batch-operation {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 12px;
    font-size: 12px;
    color: var(--color-text-secondary);
    overflow-wrap: anywhere;
  }

  .batch-operation code {
    padding: 2px 7px;
    border-radius: var(--radius-xs);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
    font-size: 11.5px;
  }

  .batch-issue {
    color: var(--color-danger-text);
  }

  :deep(.batch-issue-column .cell) {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .batch-password code {
    overflow-wrap: anywhere;
  }

  .batch-file-input {
    display: none;
  }

  .batch-role-select {
    width: 100%;
  }

  .batch-mobile-rows {
    display: none;
  }

  @media (max-width: 600px) {
    .batch-template-bar {
      flex-direction: column;
      align-items: stretch;
    }

    .batch-toolbar {
      width: 100%;
    }

    .batch-toolbar .el-button {
      flex: 1 1 auto;
      margin-left: 0;
    }

    .batch-desktop-table {
      display: none;
    }

    .batch-mobile-rows {
      display: block;
      max-height: 440px;
      overflow-y: auto;
      border-top: 1px solid var(--el-border-color-light);
    }

    .batch-mobile-row {
      display: grid;
      gap: 7px;
      padding: 12px 0;
      border-bottom: 1px solid var(--el-border-color-light);
    }

    .batch-mobile-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .batch-mobile-heading strong {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .batch-mobile-row-number {
      flex-shrink: 0;
      white-space: nowrap;
    }

    .batch-mobile-secondary {
      overflow-wrap: anywhere;
      color: var(--color-text-secondary);
      font-size: 12px;
    }

    .batch-mobile-row .batch-password {
      justify-content: space-between;
      min-width: 0;
    }

    .batch-mobile-row .batch-password code {
      min-width: 0;
    }
  }
</style>

<template>
  <FormDrawer
    :visible="modelValue"
    :title="t('oidcIdentityBindings.title')"
    size="lg"
    hide-footer
    :saving="saving"
    @update:visible="emit('update:modelValue', $event)"
  >
    <div class="oidc-bindings">
      <div class="oidc-bindings__scope-bar">
        <div class="oidc-bindings__scope-info">
          <span class="oidc-bindings__scope-title">{{ t('oidcIdentityBindings.scopeHint') }}</span>
          <span class="oidc-bindings__scope-detail">
            {{ t('oidcIdentityBindings.scopeDetail') }}
            <code>{{ effectiveTenantId || t('oidcIdentityBindings.noTenant') }}</code>
          </span>
        </div>
        <div v-if="propsTenantId && propsTenantId !== 'system'" class="oidc-seg" role="group">
          <button
            type="button"
            class="oidc-seg__btn"
            :class="{ 'is-active': scopeMode === 'tenant' }"
            @click="setScopeMode('tenant')"
          >
            {{ propsTenantId }}
          </button>
          <button
            type="button"
            class="oidc-seg__btn"
            :class="{ 'is-active': scopeMode === 'system' }"
            @click="setScopeMode('system')"
          >
            system
          </button>
        </div>
      </div>

      <el-alert
        v-if="!effectiveTenantId"
        type="warning"
        show-icon
        :closable="false"
        :title="t('oidcIdentityBindings.tenantRequired')"
      />
      <el-alert
        v-else-if="providerEnabled === false"
        type="warning"
        show-icon
        :closable="false"
        :title="t('oidcIdentityBindings.providerDisabled')"
      />
      <el-alert
        v-else-if="loadError"
        type="warning"
        show-icon
        :closable="false"
        :title="t('oidcIdentityBindings.loadError')"
      >
        <template #default>
          <div class="oidc-bindings__error-actions">
            <el-button type="primary" link @click="load">
              {{ t('common.retry') }}
            </el-button>
            <el-button
              v-if="effectiveTenantId !== 'system'"
              type="primary"
              link
              @click="switchToSystemScope"
            >
              system
            </el-button>
          </div>
        </template>
      </el-alert>

      <template v-if="effectiveTenantId && providerEnabled !== false && !loadError">
        <div class="oidc-bindings__head-row">
          <h3 class="oidc-bindings__heading">{{ t('oidcIdentityBindings.bindTitle') }}</h3>
          <div class="oidc-seg" role="group">
            <button
              type="button"
              class="oidc-seg__btn"
              :class="{ 'is-active': bindMode === 'single' }"
              @click="bindMode = 'single'"
            >
              {{ t('oidcIdentityBindings.modeSingle') }}
            </button>
            <button
              type="button"
              class="oidc-seg__btn"
              :class="{ 'is-active': bindMode === 'batch' }"
              @click="bindMode = 'batch'"
            >
              {{ t('oidcIdentityBindings.modeBatch') }}
            </button>
          </div>
        </div>

        <template v-if="bindMode === 'single'">
          <p class="oidc-bindings__hint">{{ t('oidcIdentityBindings.bindHint') }}</p>
          <el-form label-position="top" class="oidc-bindings__form">
            <el-form-item :label="t('oidcIdentityBindings.username')">
              <el-input
                v-model="form.username"
                maxlength="128"
                autocomplete="off"
                :placeholder="t('oidcIdentityBindings.usernamePlaceholder')"
              />
            </el-form-item>
            <el-form-item :label="t('oidcIdentityBindings.subject')">
              <el-input
                v-model="form.subject"
                maxlength="255"
                autocomplete="off"
                :placeholder="t('oidcIdentityBindings.subjectPlaceholder')"
              />
            </el-form-item>
            <el-alert
              v-if="hasExistingBinding"
              type="warning"
              :closable="false"
              :title="t('oidcIdentityBindings.duplicateHint')"
            />
            <div class="oidc-bindings__form-actions">
              <el-button
                type="primary"
                :loading="saving"
                :disabled="!canBind || writesFrozen"
                @click="bindIdentity"
              >
                {{ t('oidcIdentityBindings.bind') }}
              </el-button>
              <el-button :icon="Refresh" :loading="loading" @click="load">
                {{ t('common.refresh') }}
              </el-button>
            </div>
          </el-form>
        </template>

        <div v-else class="oidc-bindings__batch">
          <p class="oidc-bindings__hint">{{ t('oidcIdentityBindings.batchHint') }}</p>
          <el-input
            :model-value="batchText"
            type="textarea"
            :rows="5"
            :placeholder="t('oidcIdentityBindings.batchPlaceholder')"
            @update:model-value="onBatchTextInput"
          />
          <div class="oidc-bindings__batch-meta">
            <span>{{
              t('oidcIdentityBindings.batchParsedCount', { count: parsedBatch.items.length })
            }}</span>
            <span v-if="parsedBatch.items.length > 200" class="oidc-bindings__batch-warn">
              {{ t('oidcIdentityBindings.batchTooMany') }}
            </span>
            <span v-else-if="parsedBatch.errors.length > 0" class="oidc-bindings__batch-warn">
              {{
                t('oidcIdentityBindings.batchInvalidLines', {
                  count: parsedBatch.errors.length,
                  lines: invalidLineSummary,
                })
              }}
            </span>
          </div>
          <div v-if="parsedBatch.items.length > 0" class="oidc-bindings__batch-preview">
            <div class="oidc-bindings__batch-preview-title">
              {{
                t('oidcIdentityBindings.batchPreviewTitle', {
                  shown: previewItems.length,
                  total: parsedBatch.items.length,
                })
              }}
            </div>
            <div class="oidc-bindings__batch-preview-list">
              <div
                v-for="item in previewItems"
                :key="`${item.lineNumber}-${item.username}-${item.subject}`"
                class="oidc-bindings__batch-preview-row"
              >
                <span class="oidc-bindings__batch-preview-line">#{{ item.lineNumber }}</span>
                <code class="oidc-bindings__batch-preview-user">{{ item.username }}</code>
                <span class="oidc-bindings__batch-preview-arrow">→</span>
                <code class="oidc-bindings__batch-preview-sub">{{ item.subject }}</code>
              </div>
            </div>
          </div>
          <div class="oidc-bindings__form-actions">
            <el-button
              type="primary"
              :loading="saving"
              :disabled="!canSubmitBatch"
              @click="submitBatchBind"
            >
              {{ t('oidcIdentityBindings.batchSubmit') }}
            </el-button>
            <el-button
              :icon="Upload"
              :disabled="saving"
              :loading="readingCsv"
              @click="triggerCsvPicker"
            >
              {{ t('oidcIdentityBindings.batchImportFile') }}
            </el-button>
            <input
              ref="csvInputRef"
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              class="oidc-bindings__file-input"
              @change="onCsvFileSelected"
            />
          </div>
          <el-alert
            v-if="batchResult"
            :type="batchResult.failed > 0 ? 'warning' : 'success'"
            show-icon
            :closable="false"
            :title="
              t('oidcIdentityBindings.batchResultSummary', {
                total: batchResult.total,
                succeeded: batchResult.succeeded,
                skipped: batchResult.skipped,
                failed: batchResult.failed,
              })
            "
          />
        </div>

        <el-table
          v-if="!loadError"
          v-loading="loading"
          :data="identities"
          size="small"
          stripe
          border
          class="oidc-bindings__table"
          :empty-text="t('oidcIdentityBindings.empty')"
        >
          <template #empty>
            <EmptyState :description="t('oidcIdentityBindings.empty')" :image-size="64" />
          </template>
          <el-table-column
            prop="username"
            :label="t('oidcIdentityBindings.username')"
            min-width="140"
          >
            <template #default="{ row }">
              <div class="cell-stack">
                <CopyableText v-if="row.username" :text="String(row.username)" :copyable="false" />
                <span v-else>{{ row.username }}</span>
                <span v-if="row.linkedBy" class="cell-sub">{{ row.linkedBy }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column
            prop="subject"
            :label="`${t('oidcIdentityBindings.subject')} / ${t('oidcIdentityBindings.issuer')}`"
            min-width="220"
          >
            <template #default="{ row }">
              <div class="cell-stack">
                <CopyableText v-if="row.subject" :text="String(row.subject)" :copyable="false" />
                <span v-else class="cell-empty">—</span>
                <span v-if="row.issuer" class="cell-sub">{{ row.issuer }}</span>
              </div>
            </template>
          </el-table-column>
          <DatetimeColumn prop="linkedAt" :label="t('oidcIdentityBindings.linkedAt')" width="164" />
          <el-table-column :label="t('oidcIdentityBindings.actions')" width="100" fixed="right">
            <template #default="{ row }">
              <el-button
                size="small"
                plain
                type="danger"
                :icon="Unlink"
                :disabled="writesFrozen"
                :loading="unbindingId === String(row.id)"
                @click="unbindIdentity(row as ConsoleOidcIdentity)"
              >
                {{ t('oidcIdentityBindings.unbind') }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </div>
  </FormDrawer>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { computed, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { RefreshCw as Refresh, Unlink, Upload } from '@lucide/vue'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { parseOidcBatchCsv } from './oidcBatchCsv'
  import {
    batchBindConsoleOidcIdentities,
    bindConsoleOidcIdentity,
    getConsoleOidcProvider,
    listConsoleOidcIdentities,
    unbindConsoleOidcIdentity,
    type ConsoleOidcIdentity,
    type ConsoleOidcIdentityBatchBindResult,
  } from '@/api/oidc'

  const props = defineProps<{
    modelValue: boolean
    tenantId: string
    writesFrozen: boolean
  }>()
  const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
  const { t } = useI18n({ useScope: 'global' })
  const identities = ref<ConsoleOidcIdentity[]>([])
  const providerEnabled = ref<boolean | null>(null)
  const loading = ref(false)
  const loadError = ref(false)
  const saving = ref(false)
  const unbindingId = ref('')
  const form = reactive({ username: '', subject: '' })
  let requestSequence = 0
  let contextSequence = 0
  let writeSequence = 0
  let draftSequence = 0

  const scopeMode = ref<'tenant' | 'system'>('tenant')
  const bindMode = ref<'single' | 'batch'>('single')
  const batchText = ref('')
  const readingCsv = ref(false)
  const batchResult = ref<ConsoleOidcIdentityBatchBindResult | null>(null)
  const csvInputRef = ref<HTMLInputElement | null>(null)
  const propsTenantId = computed(() => props.tenantId.trim())
  const effectiveTenantId = computed(() =>
    scopeMode.value === 'system' ? 'system' : propsTenantId.value,
  )
  const tenantId = effectiveTenantId

  const parsedBatch = computed(() => parseOidcBatchCsv(batchText.value))
  const previewItems = computed(() => parsedBatch.value.items.slice(0, 8))
  const invalidLineSummary = computed(() => {
    const lineNumbers = parsedBatch.value.errors.map((err) => `#${err.lineNumber}`)
    if (lineNumbers.length <= 5) return lineNumbers.join(', ')
    return `${lineNumbers.slice(0, 5).join(', ')}...`
  })
  const canSubmitBatch = computed(
    () =>
      Boolean(tenantId.value) &&
      !props.writesFrozen &&
      !readingCsv.value &&
      parsedBatch.value.items.length > 0 &&
      parsedBatch.value.items.length <= 200 &&
      parsedBatch.value.errors.length === 0,
  )

  function isCurrentContext(tenantSnapshot: string, contextSnapshot: number) {
    return (
      contextSnapshot === contextSequence && tenantId.value === tenantSnapshot && props.modelValue
    )
  }

  function resetDrafts() {
    draftSequence += 1
    readingCsv.value = false
    form.username = ''
    form.subject = ''
    batchText.value = ''
    batchResult.value = null
  }

  function onBatchTextInput(value: string) {
    draftSequence += 1
    readingCsv.value = false
    batchText.value = value
    batchResult.value = null
  }

  function triggerCsvPicker() {
    csvInputRef.value?.click()
  }

  async function onCsvFileSelected(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    const tenantSnapshot = tenantId.value
    const contextSnapshot = contextSequence
    const draftSnapshot = ++draftSequence
    readingCsv.value = true
    try {
      const text = await file.text()
      if (!isCurrentContext(tenantSnapshot, contextSnapshot) || draftSnapshot !== draftSequence) {
        return
      }
      batchText.value = text
      batchResult.value = null
    } catch {
      if (isCurrentContext(tenantSnapshot, contextSnapshot) && draftSnapshot === draftSequence) {
        ElMessage.error(t('oidcIdentityBindings.batchImportReadError'))
      }
    } finally {
      if (draftSnapshot === draftSequence) {
        readingCsv.value = false
      }
    }
  }

  async function submitBatchBind() {
    if (saving.value || !canSubmitBatch.value) {
      return
    }
    const tenantSnapshot = tenantId.value
    const contextSnapshot = contextSequence
    const writeSnapshot = ++writeSequence
    const requestItems = parsedBatch.value.items.map(({ username, subject }) => ({
      username,
      subject,
    }))
    saving.value = true
    batchResult.value = null
    try {
      const res = await batchBindConsoleOidcIdentities(tenantSnapshot, requestItems)
      if (!isCurrentContext(tenantSnapshot, contextSnapshot)) return
      batchResult.value = res
      if (res.succeeded > 0) {
        await load()
        if (!isCurrentContext(tenantSnapshot, contextSnapshot)) return
        ElMessage.success(
          t('oidcIdentityBindings.batchResultSummary', {
            total: res.total,
            succeeded: res.succeeded,
            skipped: res.skipped,
            failed: res.failed,
          }),
        )
      }
    } catch {
      if (!isCurrentContext(tenantSnapshot, contextSnapshot)) return
      await load()
      if (!isCurrentContext(tenantSnapshot, contextSnapshot)) return
      ElMessage.error(t('oidcIdentityBindings.batchSubmitUnknown'))
    } finally {
      if (writeSnapshot === writeSequence) {
        saving.value = false
      }
    }
  }

  function onScopeChange() {
    contextSequence += 1
    writeSequence += 1
    saving.value = false
    resetDrafts()
    void load()
  }

  function setScopeMode(next: 'tenant' | 'system') {
    if (scopeMode.value === next) return
    scopeMode.value = next
    onScopeChange()
  }

  function switchToSystemScope() {
    setScopeMode('system')
  }
  const hasExistingBinding = computed(() => {
    const username = form.username.trim().toLowerCase()
    const subject = form.subject
    return identities.value.some(
      (identity) =>
        (username.length > 0 && identity.username.toLowerCase() === username) ||
        (subject.trim().length > 0 && identity.subject === subject),
    )
  })
  const canBind = computed(() => {
    const username = form.username.trim()
    const subject = form.subject
    return (
      Boolean(tenantId.value) &&
      username.length > 0 &&
      username.length <= 128 &&
      subject.trim().length > 0 &&
      subject.length <= 255 &&
      /^[\x00-\x7F]+$/.test(subject) &&
      !hasExistingBinding.value
    )
  })

  function isCurrentRequest(sequence: number, tenantSnapshot: string, contextSnapshot: number) {
    return (
      sequence === requestSequence &&
      contextSnapshot === contextSequence &&
      tenantId.value === tenantSnapshot &&
      props.modelValue
    )
  }

  async function load() {
    const sequence = ++requestSequence
    const contextSnapshot = contextSequence
    const tenantSnapshot = tenantId.value
    identities.value = []
    loadError.value = false
    providerEnabled.value = null
    if (!tenantSnapshot) {
      loading.value = false
      return
    }
    loading.value = true
    try {
      const provider = await getConsoleOidcProvider()
      if (!isCurrentRequest(sequence, tenantSnapshot, contextSnapshot)) return
      providerEnabled.value = provider.enabled
      if (!provider.enabled) return
      const result = await listConsoleOidcIdentities(tenantSnapshot)
      if (!isCurrentRequest(sequence, tenantSnapshot, contextSnapshot)) return
      identities.value = result ?? []
    } catch {
      if (isCurrentRequest(sequence, tenantSnapshot, contextSnapshot)) loadError.value = true
    } finally {
      if (sequence === requestSequence) loading.value = false
    }
  }

  async function bindIdentity() {
    if (!canBind.value || props.writesFrozen) return
    const tenantSnapshot = tenantId.value
    const contextSnapshot = contextSequence
    const request = { username: form.username.trim(), subject: form.subject }
    saving.value = true
    try {
      await bindConsoleOidcIdentity(tenantSnapshot, request)
      if (tenantId.value !== tenantSnapshot || contextSequence !== contextSnapshot) return
      form.username = ''
      form.subject = ''
      await load()
      if (tenantId.value !== tenantSnapshot || contextSequence !== contextSnapshot) return
      ElMessage.success(
        t(
          loadError.value || providerEnabled.value !== true
            ? 'oidcIdentityBindings.bindAccepted'
            : 'oidcIdentityBindings.bindSuccess',
        ),
      )
    } catch {
      if (tenantId.value !== tenantSnapshot || contextSequence !== contextSnapshot) return
      await load()
      if (tenantId.value !== tenantSnapshot || contextSequence !== contextSnapshot) return
      if (loadError.value || providerEnabled.value !== true) {
        ElMessage.error(t('oidcIdentityBindings.bindUnknown'))
        return
      }
      const reconciled = identities.value.some(
        (identity) =>
          identity.username.toLowerCase() === request.username.toLowerCase() &&
          identity.subject === request.subject,
      )
      ElMessage[reconciled ? 'success' : 'error'](
        t(reconciled ? 'oidcIdentityBindings.bindReconciled' : 'oidcIdentityBindings.bindError'),
      )
    } finally {
      saving.value = false
    }
  }

  async function unbindIdentity(identity: ConsoleOidcIdentity) {
    if (props.writesFrozen || identity.tenantId !== tenantId.value) return
    const tenantSnapshot = tenantId.value
    const contextSnapshot = contextSequence
    try {
      await confirmDanger({
        verb: t('oidcIdentityBindings.unbind'),
        target: t('oidcIdentityBindings.unbindTarget', { username: identity.username }),
        consequence: t('oidcIdentityBindings.unbindConsequence'),
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return
    }
    if (
      props.writesFrozen ||
      tenantId.value !== tenantSnapshot ||
      contextSequence !== contextSnapshot
    ) {
      return
    }
    const identityId = String(identity.id)
    unbindingId.value = identityId
    try {
      await unbindConsoleOidcIdentity(tenantSnapshot, identity.id)
      if (tenantId.value !== tenantSnapshot || contextSequence !== contextSnapshot) return
      await load()
      if (tenantId.value !== tenantSnapshot || contextSequence !== contextSnapshot) return
      ElMessage.success(
        t(
          loadError.value || providerEnabled.value !== true
            ? 'oidcIdentityBindings.unbindAccepted'
            : 'oidcIdentityBindings.unbindSuccess',
        ),
      )
    } catch {
      if (tenantId.value !== tenantSnapshot || contextSequence !== contextSnapshot) return
      await load()
      if (tenantId.value !== tenantSnapshot || contextSequence !== contextSnapshot) return
      if (loadError.value || providerEnabled.value !== true) {
        ElMessage.error(t('oidcIdentityBindings.unbindUnknown'))
        return
      }
      const stillBound = identities.value.some((item) => String(item.id) === identityId)
      ElMessage[stillBound ? 'error' : 'success'](
        t(
          stillBound ? 'oidcIdentityBindings.unbindError' : 'oidcIdentityBindings.unbindReconciled',
        ),
      )
    } finally {
      unbindingId.value = ''
    }
  }

  watch(
    () => [props.modelValue, props.tenantId] as const,
    ([visible]) => {
      contextSequence += 1
      requestSequence += 1
      writeSequence += 1
      saving.value = false
      resetDrafts()
      identities.value = []
      providerEnabled.value = null
      loadError.value = false
      if (visible) void load()
      else loading.value = false
    },
    { immediate: true },
  )
</script>

<style scoped>
  .oidc-bindings {
    display: flex;
    flex-direction: column;
    gap: var(--space-md, 16px);
  }

  .oidc-bindings__scope-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding: 10px 12px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .oidc-bindings__scope-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .oidc-bindings__scope-title {
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .oidc-bindings__scope-detail {
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .oidc-bindings__error-actions {
    display: inline-flex;
    align-items: center;
    gap: 12px;
  }

  .oidc-bindings__head-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }

  .oidc-bindings__batch {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .oidc-bindings__batch-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    color: var(--color-text-secondary);
  }

  .oidc-bindings__batch-warn {
    color: var(--color-warning-text);
  }

  .oidc-bindings__batch-preview {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .oidc-bindings__batch-preview-title {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .oidc-bindings__batch-preview-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 140px;
    overflow-y: auto;
  }

  .oidc-bindings__batch-preview-row {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    min-width: 0;
  }

  .oidc-bindings__batch-preview-line {
    flex-shrink: 0;
    color: var(--color-text-secondary);
  }

  .oidc-bindings__batch-preview-user,
  .oidc-bindings__batch-preview-sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .oidc-bindings__batch-preview-arrow {
    flex-shrink: 0;
    color: var(--color-text-secondary);
  }

  .oidc-bindings__file-input {
    display: none;
  }

  .oidc-seg {
    display: inline-flex;
    align-items: center;
    padding: 2px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .oidc-seg__btn {
    padding: 3px 10px;
    border: none;
    border-radius: calc(var(--radius-control) - 2px);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12px;
    cursor: pointer;
  }

  .oidc-seg__btn.is-active {
    background: var(--color-bg-card);
    color: var(--color-primary-text);
    font-weight: 600;
    box-shadow: var(--shadow-sm);
  }

  .oidc-bindings__heading {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }

  .oidc-bindings__hint {
    margin: -8px 0 0;
    color: var(--color-text-secondary);
    font-size: 13px;
  }

  .oidc-bindings__form {
    max-width: 680px;
  }

  .oidc-bindings__form-actions {
    display: flex;
    gap: var(--space-sm, 12px);
  }

  .oidc-bindings__table {
    width: 100%;
  }

  .oidc-bindings__table :deep(.el-table__empty-text) {
    width: 100%;
    padding: 12px;
    line-height: 1.5;
  }
</style>

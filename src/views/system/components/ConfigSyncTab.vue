<template>
  <div class="sync">
    <div class="sync__top-bar">
      <p class="sync__hint">{{ t('configSyncTab.hint') }}</p>
      <div class="sync__route-pill" aria-hidden="true">
        <span class="sync__route-node">
          <strong>{{ tenant.tenantId || '—' }}</strong>
          <small>{{ sourceEnv || 'default' }}</small>
        </span>
        <ArrowRight :size="13" class="sync__route-arrow" />
        <span class="sync__route-node">
          <strong>{{ targetTenantsSubtitle }}</strong>
          <small>{{ targetEnv || 'default' }}</small>
        </span>
      </div>
    </div>

    <el-alert
      v-if="recoveryBlocked || pendingCommand"
      :closable="false"
      :type="recoveryBlocked ? 'error' : 'warning'"
      :title="
        t(recoveryBlocked ? 'configSyncTab.recoveryUnavailable' : 'configSyncTab.unknownOutcome')
      "
    />
    <div v-if="pendingCommand && canManageSystem" class="sync__recovery-actions">
      <el-button :loading="checkingOutcome" :disabled="importing" @click="checkOriginalOutcome">
        {{ t('configSyncTab.checkOriginal') }}
      </el-button>
      <el-button
        :loading="importing"
        :disabled="!canWriteSystem || checkingOutcome || recoveryBlocked || !importPayload.trim()"
        @click="doImport(true)"
      >
        {{ t('configSyncTab.retryOriginal') }}
      </el-button>
    </div>

    <div class="sync__pipeline">
      <!-- ─── 01 源配置（紧凑导出卡） ────────────────────── -->
      <section class="sync__pane sync__pane--source" :aria-label="t('configSyncTab.sourceTitle')">
        <header class="sync__head">
          <div class="sync__head-left">
            <span class="sync__step sync__step--source">01</span>
            <div class="sync__head-text">
              <span class="sync__title">{{ t('configSyncTab.sourceTitle') }}</span>
              <span class="sync__subtitle">{{ tenant.tenantId }}</span>
            </div>
          </div>
          <div class="sync__head-actions">
            <el-button v-if="exportResult" :icon="Right" plain size="default" @click="copyToTarget">
              {{ t('configSyncTab.btnCopyToTarget') }}
            </el-button>
            <el-button
              type="primary"
              :loading="exporting"
              :icon="Download"
              v-track-click="t('configSyncTab.trackExport')"
              @click="doExport"
            >
              {{ t('configSyncTab.btnExport') }}
            </el-button>
          </div>
        </header>

        <div class="sync__body sync__body--source">
          <el-form label-position="top" class="sync__form sync__form--source" size="default">
            <div class="sync__source-grid">
              <el-form-item :label="t('configSyncTab.sourceEnvLabel')" class="sync__env-field">
                <el-select
                  v-model="sourceEnv"
                  filterable
                  allow-create
                  default-first-option
                  :placeholder="t('configSyncTab.sourceEnvPlaceholder')"
                >
                  <el-option v-for="e in ENV_PRESETS" :key="e" :label="e" :value="e" />
                </el-select>
              </el-form-item>

              <div class="sync__section sync__section--grow">
                <div class="sync__section-head">
                  <span class="sync__section-title">{{ t('configSyncTab.typesTitle') }}</span>
                  <span class="sync__types-hint">{{ t('configSyncTab.typesDescAll') }}</span>
                </div>
                <el-checkbox-group v-model="selectedExportTypes" class="sync__types">
                  <div
                    v-for="opt in exportTypeOptions"
                    :key="opt.value"
                    class="sync__type-chip"
                    :class="{ 'is-checked': selectedExportTypes.includes(opt.value) }"
                  >
                    <el-checkbox :value="opt.value">
                      {{ opt.label }}
                    </el-checkbox>
                  </div>
                </el-checkbox-group>
              </div>
            </div>
          </el-form>
        </div>
      </section>

      <!-- 流向连接桥接 -->
      <div class="sync__bridge" aria-hidden="true">
        <span class="sync__bridge-line" />
        <span
          class="sync__bridge-badge"
          :class="{ 'is-ready': !!exportResult }"
          @click="exportResult && copyToTarget()"
        >
          <ArrowDown :size="15" :stroke-width="2.2" />
        </span>
        <span class="sync__bridge-line" />
      </div>

      <!-- ─── 02 目标应用（全宽编辑与校验卡） ───────────────── -->
      <section class="sync__pane sync__pane--target" :aria-label="t('configSyncTab.targetTitle')">
        <header class="sync__head">
          <div class="sync__head-left">
            <span class="sync__step sync__step--target">02</span>
            <div class="sync__head-text">
              <span class="sync__title">{{ t('configSyncTab.targetTitle') }}</span>
              <span class="sync__subtitle">{{ targetTenantsSubtitle }}</span>
            </div>
          </div>
        </header>

        <div class="sync__body sync__body--target">
          <el-form label-position="top" class="sync__form sync__form--target" size="default">
            <div class="sync__target-grid">
              <el-form-item :label="t('configSyncTab.targetEnvLabel')">
                <el-select
                  v-model="targetEnv"
                  filterable
                  allow-create
                  default-first-option
                  :placeholder="t('configSyncTab.targetEnvPlaceholder')"
                >
                  <el-option v-for="e in ENV_PRESETS" :key="e" :label="e" :value="e" />
                </el-select>
              </el-form-item>
              <el-form-item :label="t('configSyncTab.targetTenantsLabel')">
                <el-select
                  v-model="targetTenantIds"
                  multiple
                  filterable
                  collapse-tags
                  collapse-tags-tooltip
                  :loading="tenantsLoading"
                  :placeholder="t('configSyncTab.targetTenantsPlaceholder')"
                >
                  <el-option
                    v-for="ten in tenantOptions"
                    :key="ten.tenantId"
                    :label="`${ten.tenantId} — ${ten.tenantName}`"
                    :value="ten.tenantId"
                  />
                </el-select>
              </el-form-item>
            </div>
            <el-form-item :label="t('configSyncTab.payloadLabel')" class="sync__payload">
              <JsonTextareaInput
                v-model="importPayload"
                :rows="8"
                :initialize-default="false"
                expect="object"
                :placeholder="t('configSyncTab.payloadPlaceholder')"
              >
                <template #actions>
                  <el-button
                    :loading="previewing"
                    :disabled="!importPayload.trim()"
                    :icon="View"
                    v-track-click="t('configSyncTab.trackPreview')"
                    @click="doPreview"
                  >
                    {{ t('configSyncTab.btnPreview') }}
                  </el-button>
                  <el-button
                    type="primary"
                    :loading="importing"
                    :disabled="
                      !canWriteSystem ||
                      !!pendingCommand ||
                      recoveryBlocked ||
                      checkingOutcome ||
                      !importPayload.trim()
                    "
                    :icon="Upload"
                    class="sync__apply"
                    v-track-click="t('configSyncTab.trackImport')"
                    @click="doImport(false)"
                  >
                    {{ t('configSyncTab.btnImport') }}
                  </el-button>
                </template>
              </JsonTextareaInput>
            </el-form-item>
          </el-form>
        </div>
      </section>
    </div>

    <!-- ─── 结果区(导出/差异共享) ─────────────────────── -->
    <section v-if="displayResult" class="sync__result">
      <header class="sync__result-head">
        <span class="sync__result-title">{{ displayResultTitle }}</span>
      </header>
      <JsonPreview :data="displayResult" />
    </section>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import {
    ArrowDown,
    ArrowRight,
    Download,
    ChevronRight as Right,
    Eye as View,
    Upload,
  } from '@lucide/vue'
  import {
    exportConfigSync,
    importConfigSync,
    getConfigSyncRequestStatus,
    reconcileConfigSyncLog,
    type ConfigSyncImportBody,
  } from '@/api/configReleases'
  import { assessBatchInitOutcome } from '@/utils/batchInitOutcome'
  import {
    createConfigSyncRecovery,
    restoreConfigSyncRecovery,
    saveConfigSyncRecovery,
    clearConfigSyncRecovery,
    canRetryConfigSync,
    type ConfigSyncRecovery,
  } from './configSyncRecovery'
  import { listTenants } from '@/api/tenants'
  import { isReservedTenant } from './tenantConfigTypes'
  import { downloadJson } from '@/utils/download'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { usePermission } from '@/composables/usePermission'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import type { ConfigSyncExportResponse } from '@/types/console-api'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import JsonTextareaInput from '@/components/common/JsonTextareaInput.vue'
  import { localizeConfigSyncTypeOptions, type ConfigSyncType } from './configSyncTypeOptions'

  const ENV_PRESETS = ['default', 'dev', 'staging', 'prod']

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const tenantOptionsScope = useTenantRequestScope()
  const exportScope = useTenantRequestScope()
  const previewScope = useTenantRequestScope()
  const importScope = useTenantRequestScope()
  const outcomeScope = useTenantRequestScope()
  const actor = computed(() => String(auth.userInfo?.userId ?? auth.userInfo?.username ?? ''))
  const recoveryScope = computed(() =>
    actor.value && tenant.tenantId ? `${actor.value}\0${tenant.tenantId}` : '',
  )
  const pendingCommand = ref<ConfigSyncRecovery | null>(null)
  const recoveryBlocked = ref(false)
  const checkingOutcome = ref(false)
  let inputRevision = 0
  let committedRevision: number | null = null
  const { canManageSystem, canWriteSystem } = usePermission()

  // BE NotBlank,默认 'default' 兼容单环境场景
  const sourceEnv = ref('default')
  const targetEnv = ref('default')
  const targetTenantIds = ref<string[]>([])

  // 目标租户候选(排掉系统/内置租户和当前源租户)
  const tenantsLoading = ref(false)
  const tenantOptions = ref<{ tenantId: string; tenantName: string }[]>([])

  async function loadTenants() {
    const scope = tenantOptionsScope.begin()
    if (!scope.tenantId || !canManageSystem.value) return
    tenantsLoading.value = true
    try {
      const res = await listTenants({ pageNo: 1, pageSize: 500 })
      if (!tenantOptionsScope.isCurrent(scope)) return
      tenantOptions.value = (res.items ?? []).filter(
        (x) => !isReservedTenant(x.tenantId) && x.tenantId !== scope.tenantId,
      )
    } finally {
      if (tenantOptionsScope.isCurrent(scope)) tenantsLoading.value = false
    }
  }

  // 文案必须由 computed 生成,否则切换 locale 后初始化时的翻译会残留。
  const exportTypeOptions = computed(() => localizeConfigSyncTypeOptions(t))
  const selectedExportTypes = ref<ConfigSyncType[]>([])

  const exporting = ref(false)
  const previewing = ref(false)
  const importing = ref(false)
  const exportResult = ref<ConfigSyncExportResponse | null>(null)
  const previewResult = ref<unknown>(null)
  const importPayload = ref('')
  useTenantChangeGuard(
    () =>
      Boolean(
        exporting.value ||
        previewing.value ||
        importing.value ||
        selectedExportTypes.value.length ||
        (inputRevision !== committedRevision &&
          (importPayload.value.trim() || targetTenantIds.value.length)),
      ),
    () => [
      sourceEnv.value,
      targetEnv.value,
      targetTenantIds.value,
      selectedExportTypes.value,
      importPayload.value,
      exporting.value,
      previewing.value,
      importing.value,
    ],
  )

  // 差异预览结果优先于导出结果(用户最近的动作)
  const displayResult = computed(() => previewResult.value ?? exportResult.value?.bundle ?? null)
  const displayResultTitle = computed(() =>
    previewResult.value ? t('configSyncTab.resultPreview') : t('configSyncTab.resultExport'),
  )

  // 目标侧 header 副标题:显示当前目标租户列表的摘要
  const targetTenantsSubtitle = computed(() => {
    const list = targetTenantIds.value
    if (!list.length) return t('configSyncTab.targetCurrentTenant')
    if (list.length === 1) return list[0]
    return t('configSyncTab.targetMultiTenants', { first: list[0], n: list.length })
  })

  // 预览和确认均绑定完整输入代次；即使输入改回原值，旧确认也不能继续提交。
  watch(
    [importPayload, sourceEnv, targetEnv, targetTenantIds],
    () => {
      inputRevision += 1
      previewScope.begin()
      previewResult.value = null
      previewing.value = false
    },
    { deep: true, flush: 'sync' },
  )
  watch(
    [sourceEnv, targetEnv, selectedExportTypes],
    () => {
      exportScope.begin()
      exportResult.value = null
      exporting.value = false
    },
    { deep: true, flush: 'sync' },
  )

  function resolvedTargetTenants(): string[] {
    return targetTenantIds.value.length ? [...targetTenantIds.value] : [tenant.tenantId]
  }

  async function doExport() {
    if (!canManageSystem.value || !tenant.tenantId || exporting.value) return
    const scope = exportScope.begin()
    previewScope.begin()
    previewResult.value = null
    previewing.value = false
    const types = [...selectedExportTypes.value]
    const body = {
      sourceTenantId: scope.tenantId,
      sourceEnv: sourceEnv.value.trim() || 'default',
      targetEnv: targetEnv.value.trim() || 'default',
      ...(types.length ? { configTypes: types } : {}),
    }
    exporting.value = true
    try {
      const result = await exportConfigSync(body)
      if (!exportScope.isCurrent(scope)) return
      exportResult.value = result
      downloadConfigBundle(result)
      ElMessage.success(t('configSyncTab.toastExportDone'))
    } finally {
      if (exportScope.isCurrent(scope)) exporting.value = false
    }
  }

  function copyToTarget() {
    if (!exportResult.value) return
    importPayload.value = JSON.stringify(exportResult.value.bundle, null, 2)
    ElMessage.success(t('configSyncTab.toastCopiedToTarget'))
  }

  function downloadConfigBundle(result: ConfigSyncExportResponse) {
    const filenamePart = (value: string) => value.replace(/[^a-zA-Z0-9_-]+/g, '-')
    const filename =
      [
        'config-sync',
        filenamePart(result.sourceTenantId),
        filenamePart(result.sourceEnv),
        filenamePart(result.targetEnv),
      ].join('-') + '.json'
    downloadJson(result.bundle, filename)
  }

  function parseImportBundle(): Record<string, unknown> | null {
    try {
      const bundle: unknown = JSON.parse(importPayload.value)
      if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
        ElMessage.error(t('jsonTextareaInput.expectObject'))
        return null
      }
      return bundle as Record<string, unknown>
    } catch {
      ElMessage.error(t('configSyncTab.errInvalidJson'))
      return null
    }
  }

  async function doPreview() {
    if (!canManageSystem.value || !tenant.tenantId || previewing.value) return
    if (!importPayload.value.trim()) {
      ElMessage.warning(t('configSyncTab.toastNeedPayload'))
      return
    }
    const bundle = parseImportBundle()
    if (!bundle) return
    const scope = previewScope.begin()
    previewing.value = true
    try {
      // 用 import + dryRun 做真正的"按粘贴 JSON 预览差异",
      // 旧的 previewConfigSync 不接受 bundle,会按"从源租户重新算"做预览,
      // 用户粘贴/编辑过的 JSON 不会被实际预览到。
      const result = await importConfigSync({
        tenantId: scope.tenantId,
        sourceEnv: sourceEnv.value.trim() || 'default',
        targetEnv: targetEnv.value.trim() || 'default',
        targetTenantIds: resolvedTargetTenants(),
        bundle,
        dryRun: true,
      })
      if (!previewScope.isCurrent(scope)) return
      previewResult.value = result
    } catch {
      if (previewScope.isCurrent(scope)) ElMessage.error(t('configSyncTab.errPreviewFailed'))
    } finally {
      if (previewScope.isCurrent(scope)) previewing.value = false
    }
  }

  function reloadRecovery() {
    const restored = recoveryScope.value
      ? restoreConfigSyncRecovery(recoveryScope.value)
      : { command: null, blocked: false }
    pendingCommand.value = restored.command
    recoveryBlocked.value = restored.blocked
  }

  async function doImport(retryOriginal = false) {
    if (
      !canWriteSystem.value ||
      !recoveryScope.value ||
      importing.value ||
      checkingOutcome.value ||
      recoveryBlocked.value
    )
      return
    if (retryOriginal ? !pendingCommand.value : !!pendingCommand.value) return
    if (!importPayload.value.trim()) {
      ElMessage.warning(t('configSyncTab.toastNeedPayload'))
      return
    }
    const bundle = parseImportBundle()
    if (!bundle) return
    const scope = importScope.begin()
    const revision = inputRevision
    const commandScope = recoveryScope.value
    const body: ConfigSyncImportBody = {
      tenantId: scope.tenantId,
      sourceEnv: sourceEnv.value.trim() || 'default',
      targetEnv: targetEnv.value.trim() || 'default',
      targetTenantIds: resolvedTargetTenants(),
      bundle,
    }
    const isCurrent = () =>
      importScope.isCurrent(scope) && revision === inputRevision && canWriteSystem.value
    let command: ConfigSyncRecovery | null = null
    let sent = false
    importing.value = true
    try {
      command = retryOriginal
        ? pendingCommand.value
        : await createConfigSyncRecovery(commandScope, body)
      if (!isCurrent() || !command) return
      if (retryOriginal && !(await canRetryConfigSync(command, body))) {
        if (isCurrent()) ElMessage.warning(t('configSyncTab.restoreOriginalInput'))
        return
      }
      if (!isCurrent()) return
      const tenants = body.targetTenantIds
      const sample = `${tenants.slice(0, 3).join(', ')}${tenants.length > 3 ? '…' : ''}`
      try {
        await confirmDanger({
          verb: t('configSyncTab.importConfirmVerb'),
          target: t('configSyncTab.importConfirmTarget', { count: tenants.length, sample }),
          consequence: t('configSyncTab.importConsequence'),
          irreversible: true,
          confirmButtonText: t('configSyncTab.importConfirmButton'),
        })
      } catch {
        return
      }
      if (!isCurrent()) return
      if (!saveConfigSyncRecovery(command)) {
        recoveryBlocked.value = true
        return
      }
      pendingCommand.value = command
      sent = true
      const response = await importConfigSync(body, command.key)
      const outcome = assessBatchInitOutcome(response.result)
      const cleared = clearConfigSyncRecovery(command)
      if (command.scope === recoveryScope.value && pendingCommand.value?.key === command.key) {
        reloadRecovery()
        if (!cleared) recoveryBlocked.value = true
      }
      if (!isCurrent()) return
      if (!outcome.fullySuccessful) {
        const failedTenants = outcome.failedTenantIds.length
          ? outcome.failedTenantIds.join(', ')
          : tenants.join(', ')
        ElMessage.error(t('configSyncTab.errImportBusinessFailed', { tenants: failedTenants }))
        return
      }
      ElMessage.success(t('configSyncTab.toastImportDone'))
      committedRevision = inputRevision
    } catch (error) {
      // 只有首次请求在业务执行前被明确拒绝才解除记录；重试的拒绝不能证明原请求未执行。
      const status = (error as { response?: { status?: number } }).response?.status
      let definitiveRejection = false
      if (
        sent &&
        command &&
        !retryOriginal &&
        status &&
        [400, 401, 403, 404, 405, 413, 415, 422, 429].includes(status)
      ) {
        const cleared = clearConfigSyncRecovery(command)
        definitiveRejection = cleared
        if (command.scope === recoveryScope.value && pendingCommand.value?.key === command.key) {
          reloadRecovery()
          if (!cleared) recoveryBlocked.value = true
        }
      }
      if (!sent && isCurrent()) recoveryBlocked.value = true
      if (isCurrent())
        ElMessage.error(
          t(
            sent
              ? definitiveRejection
                ? 'configSyncTab.errImportFailed'
                : 'configSyncTab.unknownOutcome'
              : 'configSyncTab.recoveryUnavailable',
          ),
        )
    } finally {
      if (importScope.isCurrent(scope)) importing.value = false
    }
  }

  async function checkOriginalOutcome() {
    const command = pendingCommand.value
    if (
      !command ||
      command.scope !== recoveryScope.value ||
      !canManageSystem.value ||
      checkingOutcome.value ||
      importing.value
    )
      return
    const scope = outcomeScope.begin()
    const isCurrent = () =>
      outcomeScope.isCurrent(scope) &&
      pendingCommand.value?.key === command.key &&
      command.scope === recoveryScope.value
    checkingOutcome.value = true
    try {
      const observed = await getConfigSyncRequestStatus(scope.tenantId, command.key)
      if (!isCurrent()) return
      let audit = observed.audit
      if (!observed.found || !audit) {
        ElMessage.warning(t('configSyncTab.unknownOutcome'))
        return
      }
      if (
        audit.tenantId !== scope.tenantId ||
        audit.syncDirection !== 'IMPORT' ||
        typeof audit.id !== 'number' ||
        !Number.isSafeInteger(audit.id) ||
        audit.id <= 0
      )
        throw new Error('Config sync audit identity mismatch')
      if (audit.syncStatus === 'RUNNING' && canWriteSystem.value) {
        const result = await reconcileConfigSyncLog(scope.tenantId, audit.id)
        if (!isCurrent()) return
        if (result.id !== audit.id || result.tenantId !== scope.tenantId)
          throw new Error('Config sync reconciliation identity mismatch')
        audit = result
      }
      if (!['SUCCESS', 'PARTIAL_FAILED', 'FAILED'].includes(String(audit.syncStatus))) {
        ElMessage.warning(t('configSyncTab.unknownOutcome'))
        return
      }
      if (!clearConfigSyncRecovery(command)) {
        recoveryBlocked.value = true
        return
      }
      reloadRecovery()
      importPayload.value = ''
      if (audit.syncStatus === 'SUCCESS') ElMessage.success(t('configSyncTab.originalConfirmed'))
      else ElMessage.warning(t('configSyncTab.originalReviewRequired'))
    } catch {
      if (isCurrent()) ElMessage.error(t('configSyncTab.checkOriginalFailed'))
    } finally {
      if (outcomeScope.isCurrent(scope)) checkingOutcome.value = false
    }
  }

  function resetSyncState() {
    outcomeScope.begin()
    checkingOutcome.value = false
    tenantOptionsScope.begin()
    exportScope.begin()
    previewScope.begin()
    importScope.begin()
    exportResult.value = null
    previewResult.value = null
    importPayload.value = ''
    targetTenantIds.value = []
    selectedExportTypes.value = []
    tenantOptions.value = []
    tenantsLoading.value = false
    exporting.value = false
    previewing.value = false
    importing.value = false
    reloadRecovery()
  }
  watch([() => tenant.tenantId, () => actor.value, canManageSystem], resetSyncState, {
    flush: 'sync',
  })
  watch(
    canWriteSystem,
    () => {
      importScope.begin()
      importing.value = false
    },
    { flush: 'sync' },
  )
  reloadRecovery()
  useTenantReload(loadTenants)
</script>

<style scoped>
  .sync {
    display: grid;
    gap: 14px;
    min-width: 0;
  }

  .sync__top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 16px;
    padding: 0 2px;
  }

  .sync__hint {
    margin: 0;
    color: var(--color-text-tertiary);
    font-size: 13px;
    line-height: 1.6;
  }

  .sync__route-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 12px;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    font-size: 12px;
    box-shadow: var(--shadow-card);
  }

  .sync__route-node {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
    color: var(--color-text-primary);
  }

  .sync__route-node small {
    font-family: var(--font-family-mono, ui-monospace, Menlo, Monaco, Consolas, monospace);
    font-size: 11px;
    color: var(--color-text-tertiary);
  }

  .sync__route-arrow {
    color: var(--color-primary);
    flex-shrink: 0;
  }

  .sync__recovery-actions {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  /* 纵向两步流水线：100% 适配任意桌面视口，彻底消除横向溢出截断与空白留白 */
  .sync__pipeline {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .sync__pane {
    display: flex;
    flex-direction: column;
    min-width: 0;
    border-radius: 12px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-card);
    overflow: hidden;
    transition: border-color 0.16s ease;
  }

  .sync__pane:hover {
    border-color: color-mix(in srgb, var(--color-border) 84%, var(--color-primary) 16%);
  }

  .sync__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px 14px;
    padding: 13px 18px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 86%, var(--color-bg-canvas) 14%);
  }

  .sync__head-left {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .sync__head-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .sync__step {
    flex: 0 0 auto;
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  .sync__step--source {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary-text);
  }

  .sync__step--target {
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
    color: var(--color-success);
  }

  .sync__head-text {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .sync__title {
    font-size: 14px;
    font-weight: 650;
    color: var(--color-text-primary);
    line-height: 1.35;
  }

  .sync__subtitle {
    font-family: var(--font-family-mono, ui-monospace, Menlo, Monaco, Consolas, monospace);
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.4;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sync__body {
    padding: 16px 18px;
    min-width: 0;
  }

  .sync__form {
    width: 100%;
    --el-form-label-color: var(--color-text-secondary);
  }

  .sync__form :deep(.el-form-item) {
    margin-bottom: 0;
  }

  .sync__form :deep(.el-form-item__label) {
    padding-bottom: 6px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  /* Step 01：左侧源环境 + 右侧胶囊多选芯片流 */
  .sync__source-grid {
    display: grid;
    grid-template-columns: minmax(180px, 240px) minmax(0, 1fr);
    gap: 16px 24px;
    align-items: start;
  }

  .sync__section {
    min-width: 0;
  }

  .sync__section-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin-bottom: 8px;
  }

  .sync__section-title {
    color: var(--color-text-secondary);
    font-size: 13px;
    font-weight: 600;
  }

  .sync__types-hint {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  /* 导出范围：流式胶囊芯片，彻底告别 4+4+1 落单 */
  .sync__types {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    width: 100%;
  }

  .sync__type-chip {
    display: inline-flex;
    align-items: center;
    border-radius: 999px;
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-canvas) 55%, var(--color-bg-card) 45%);
    padding: 0 12px 0 10px;
    min-height: 30px;
    transition:
      border-color 0.15s ease,
      background-color 0.15s ease;
  }

  .sync__type-chip:hover {
    border-color: color-mix(in srgb, var(--color-primary) 40%, var(--color-border) 60%);
  }

  .sync__type-chip.is-checked {
    border-color: color-mix(in srgb, var(--color-primary) 48%, transparent);
    background: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card) 90%);
  }

  .sync__type-chip.is-checked :deep(.el-checkbox__label) {
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .sync__types :deep(.el-checkbox) {
    margin-right: 0;
    height: auto;
    line-height: 1.4;
  }

  .sync__types :deep(.el-checkbox__label) {
    padding-left: 6px;
    font-size: 13px;
  }

  /* 紧凑流向连接桥接 */
  .sync__bridge {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px 0;
  }

  .sync__bridge-line {
    flex: 1;
    height: 1px;
    background: var(--color-border-light);
  }

  .sync__bridge-badge {
    width: 30px;
    height: 30px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    margin: 0 12px;
    border-radius: 50%;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-tertiary);
    transition:
      border-color 0.16s ease,
      color 0.16s ease,
      transform 0.14s ease;
  }

  .sync__bridge-badge.is-ready {
    border-color: color-mix(in srgb, var(--color-primary) 45%, transparent);
    background: color-mix(in srgb, var(--color-primary) 10%, var(--color-bg-card) 90%);
    color: var(--color-primary);
    cursor: pointer;
  }

  .sync__bridge-badge.is-ready:hover {
    transform: translateY(1px);
  }

  /* Step 02：目标环境 & 目标租户并行 + 载荷编辑器 */
  .sync__form--target {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .sync__target-grid {
    display: grid;
    grid-template-columns: minmax(160px, 240px) minmax(0, 1fr);
    gap: 14px;
  }

  .sync__payload :deep(.el-textarea__inner) {
    font-family: var(--font-family-mono, ui-monospace, Menlo, Monaco, Consolas, monospace);
    font-size: 12px;
    line-height: 1.55;
    background: var(--color-bg-card);
    min-height: 180px;
  }

  .sync__payload :deep(.json-textarea-input__bar) {
    justify-content: space-between;
    gap: 10px 16px;
  }

  .sync__payload :deep(.json-textarea-input__actions) {
    gap: 8px;
  }

  /* 应用按钮:走 danger 色,disabled 时回灰 */
  .sync__apply:not(.is-disabled) {
    background: var(--color-danger);
    border-color: var(--color-danger);
  }

  .sync__apply:not(.is-disabled):hover,
  .sync__apply:not(.is-disabled):focus {
    background: color-mix(in srgb, var(--color-danger) 88%, #000 12%);
    border-color: color-mix(in srgb, var(--color-danger) 88%, #000 12%);
  }

  /* 结果区 */
  .sync__result {
    border-radius: 12px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-card);
    overflow: hidden;
  }

  .sync__result-head {
    padding: 12px 18px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-canvas) 40%, var(--color-bg-card) 60%);
  }

  .sync__result-title {
    font-size: 13px;
    font-weight: 650;
    color: var(--color-text-primary);
  }

  .sync__result :deep(.json-preview) {
    margin: 0;
    border-radius: 0;
  }

  @media (max-width: 820px) {
    .sync__source-grid,
    .sync__target-grid {
      grid-template-columns: 1fr;
    }
  }
</style>

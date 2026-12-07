<template>
  <div class="sync">
    <!-- 顶部流向概览条 + 4 步极简连接线进度条 -->
    <section class="sync__hero">
      <div class="sync__hero-left">
        <div class="sync__route-pill">
          <span class="sync__route-node sync__route-node--source">
            <strong>{{ tenant.tenantId || '—' }}</strong>
            <span class="sync__route-env">{{ sourceEnv || 'default' }}</span>
          </span>
          <span class="sync__route-arrow-wrap" aria-hidden="true">
            <ArrowRight :size="14" />
          </span>
          <span class="sync__route-node sync__route-node--target">
            <strong>{{ targetTenantsSubtitle }}</strong>
            <span class="sync__route-env">{{ targetEnv || 'default' }}</span>
          </span>
        </div>
        <p class="sync__hint">{{ t('configSyncTab.hint') }}</p>
      </div>
      <div class="sync__stepper" role="list">
        <span
          v-for="step in workflowSteps"
          :key="step.key"
          role="listitem"
          class="sync__step-item"
          :class="{ 'is-done': step.done, 'is-active': step.active }"
        >
          <span class="sync__step-dot">
            <Check v-if="step.done" :size="12" aria-hidden="true" />
            <template v-else>{{ step.num }}</template>
          </span>
          <span>{{ step.label }}</span>
        </span>
      </div>
    </section>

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

    <!-- 等高左右双栏工作台 -->
    <div class="sync__workbench">
      <!-- 01 源配置导出 -->
      <section class="sync__pane sync__pane--source" :aria-label="t('configSyncTab.sourceTitle')">
        <header class="sync__head">
          <div class="sync__head-left">
            <span class="sync__step sync__step--source">01</span>
            <div class="sync__head-text">
              <span class="sync__title">{{ t('configSyncTab.sourceTitle') }}</span>
              <span class="sync__subtitle">{{ tenant.tenantId || '—' }}</span>
            </div>
          </div>
          <el-tag v-if="exportResult" size="small" type="success" effect="plain">
            {{ t('configSyncTab.toastExportDone') }}
          </el-tag>
        </header>

        <div class="sync__body">
          <el-form label-position="top" size="default" @submit.prevent>
            <el-form-item :label="t('configSyncTab.sourceEnvLabel')">
              <div class="sync__env-bar">
                <div class="sync__env-pills">
                  <button
                    v-for="env in ENV_PRESETS"
                    :key="env"
                    type="button"
                    class="sync__env-pill"
                    :class="{ 'is-active': sourceEnv === env }"
                    @click="sourceEnv = env"
                  >
                    {{ env }}
                  </button>
                </div>
                <el-select
                  v-model="sourceEnv"
                  filterable
                  allow-create
                  default-first-option
                  size="small"
                  class="query-w-full"
                  :placeholder="t('configSyncTab.sourceEnvPlaceholder')"
                >
                  <el-option v-for="e in ENV_PRESETS" :key="e" :label="e" :value="e" />
                </el-select>
              </div>
            </el-form-item>

            <div class="sync__section">
              <div class="sync__section-head">
                <span class="sync__section-title">{{ t('configSyncTab.typesTitle') }}</span>
                <div class="sync__section-ops">
                  <span class="sync__types-hint">{{ t('configSyncTab.typesDescAll') }}</span>
                  <el-button link size="small" type="primary" @click="selectAllExportTypes">
                    {{ t('configSyncTab.selectAllTypes') }}
                  </el-button>
                  <el-button
                    v-if="selectedExportTypes.length > 0"
                    link
                    size="small"
                    @click="clearExportTypes"
                  >
                    {{ t('configSyncTab.clearTypes') }}
                  </el-button>
                </div>
              </div>
              <el-checkbox-group v-model="selectedExportTypes" class="sync__types">
                <div
                  v-for="opt in exportTypeOptions"
                  :key="opt.value"
                  class="sync__type-chip"
                  :class="{ 'is-checked': selectedExportTypes.includes(opt.value) }"
                >
                  <el-checkbox :value="opt.value">{{ opt.label }}</el-checkbox>
                </div>
              </el-checkbox-group>
            </div>
          </el-form>
        </div>

        <footer class="sync__foot">
          <span class="sync__foot-note">
            {{
              selectedExportTypes.length > 0
                ? t('configSyncTab.bundleSummaryItems', { n: selectedExportTypes.length })
                : t('configSyncTab.typesDescAll')
            }}
          </span>
          <div class="sync__foot-actions">
            <el-button
              plain
              :loading="exporting"
              :icon="Download"
              v-track-click="t('configSyncTab.trackExport')"
              @click="doExport"
            >
              {{ t('configSyncTab.btnExport') }}
            </el-button>
            <el-button v-if="exportResult" :icon="Right" plain @click="copyToTarget">
              {{ t('configSyncTab.btnCopyToTarget') }}
            </el-button>
            <el-button
              type="primary"
              :loading="exporting || previewing"
              :icon="ArrowRight"
              @click="loadSourceAndPreview"
            >
              {{ t('configSyncTab.btnLoadToTarget') }}
            </el-button>
          </div>
        </footer>
      </section>

      <!-- 02 目标应用与预检 -->
      <section class="sync__pane sync__pane--target" :aria-label="t('configSyncTab.targetTitle')">
        <header class="sync__head">
          <div class="sync__head-left">
            <span class="sync__step sync__step--target">02</span>
            <div class="sync__head-text">
              <span class="sync__title">{{ t('configSyncTab.targetTitle') }}</span>
              <span class="sync__subtitle">{{ targetTenantsSubtitle }}</span>
            </div>
          </div>
          <el-tag v-if="previewResult" size="small" type="warning" effect="plain">
            {{ t('configSyncTab.resultPreview') }}
          </el-tag>
        </header>

        <div class="sync__body">
          <el-form label-position="top" size="default" @submit.prevent>
            <div class="sync__target-grid">
              <el-form-item :label="t('configSyncTab.targetEnvLabel')">
                <el-select
                  v-model="targetEnv"
                  filterable
                  allow-create
                  default-first-option
                  class="query-w-full"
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
                  class="query-w-full"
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

            <!-- 一体化代码载荷壳（支持拖拽上传 .json + 结构化摘要） -->
            <div
              class="sync__code-shell"
              :class="{ 'is-dragging': draggingFile }"
              @dragover.prevent="draggingFile = true"
              @dragleave.prevent="draggingFile = false"
              @drop.prevent="onJsonFileDrop"
            >
              <div class="sync__code-bar">
                <span class="sync__code-title">
                  <FileJson :size="14" class="sync__code-icon" aria-hidden="true" />
                  <span>{{ t('configSyncTab.payloadLabel') }}</span>
                  <el-tag v-if="payloadBundleStats.length > 0" size="small" effect="plain">
                    {{ t('configSyncTab.bundleSummaryItems', { n: payloadBundleStats.length }) }}
                  </el-tag>
                </span>
                <el-tag v-if="alreadyApplied" size="small" type="success" effect="plain">
                  {{ t('configSyncTab.btnApplied') }}
                </el-tag>
              </div>

              <div v-if="payloadBundleStats.length > 0" class="sync__bundle-summary">
                <span>{{ t('configSyncTab.bundleSummaryLabel') }}</span>
                <el-tag
                  v-for="stat in payloadBundleStats"
                  :key="stat.key"
                  size="small"
                  type="info"
                  effect="plain"
                >
                  {{ stat.key }} · {{ t('configSyncTab.bundleSummaryItems', { n: stat.count }) }}
                </el-tag>
              </div>

              <div class="sync__code-body">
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
                        alreadyApplied ||
                        !importPayload.trim()
                      "
                      :icon="alreadyApplied ? Check : Upload"
                      v-track-click="t('configSyncTab.trackImport')"
                      @click="doImport(false)"
                    >
                      {{
                        alreadyApplied
                          ? t('configSyncTab.btnApplied')
                          : t('configSyncTab.btnImport')
                      }}
                    </el-button>
                  </template>
                </JsonTextareaInput>
              </div>
            </div>
          </el-form>
        </div>
      </section>
    </div>

    <!-- 结果区（导出 / 差异预检共享） -->
    <section
      v-if="displayResult"
      class="sync__result"
      :class="{ 'sync__result--preview': !!previewResult }"
    >
      <header class="sync__result-head">
        <span class="sync__result-title">{{ displayResultTitle }}</span>
        <el-tag size="small" :type="previewResult ? 'warning' : 'info'" effect="plain">
          {{ previewResult ? t('configSyncTab.resultPreview') : t('configSyncTab.resultExport') }}
        </el-tag>
      </header>
      <div class="sync__result-body">
        <JsonPreview :data="displayResult" />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import {
    ArrowRight,
    Check,
    Download,
    FileJson,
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
  import { summarizeConfigBundle } from './configSyncSummary'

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
  const inputRevision = ref(0)
  const committedRevision = ref<number | null>(null)
  const alreadyApplied = computed(
    () => committedRevision.value !== null && committedRevision.value === inputRevision.value,
  )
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
  const draggingFile = ref(false)

  const payloadBundleStats = computed(() => summarizeConfigBundle(importPayload.value))
  const workflowSteps = computed(() => {
    const hasExport = Boolean(exportResult.value)
    const hasPayload = Boolean(importPayload.value.trim())
    const hasPreview = Boolean(previewResult.value)
    return [
      {
        key: 'export',
        num: '01',
        label: t('configSyncTab.stepExport'),
        done: hasExport,
        active: !hasExport && !hasPayload,
      },
      {
        key: 'load',
        num: '02',
        label: t('configSyncTab.stepLoad'),
        done: hasPayload,
        active: hasExport && !hasPayload,
      },
      {
        key: 'preview',
        num: '03',
        label: t('configSyncTab.stepPreview'),
        done: hasPreview || alreadyApplied.value,
        active: hasPayload && !hasPreview && !alreadyApplied.value,
      },
      {
        key: 'apply',
        num: '04',
        label: t('configSyncTab.stepApply'),
        done: alreadyApplied.value,
        active: hasPreview && !alreadyApplied.value,
      },
    ]
  })

  function selectAllExportTypes() {
    selectedExportTypes.value = exportTypeOptions.value.map((opt) => opt.value)
  }

  function clearExportTypes() {
    selectedExportTypes.value = []
  }

  async function readJsonFile(file: File) {
    try {
      const content = await file.text()
      importPayload.value = content
      ElMessage.success(t('configSyncTab.toastFileLoaded', { name: file.name }))
    } catch {
      ElMessage.error(t('configSyncTab.errFileReadFailed'))
    }
  }

  async function onJsonFileDrop(event: DragEvent) {
    draggingFile.value = false
    const file = event.dataTransfer?.files?.[0]
    if (!file) return
    await readJsonFile(file)
  }

  /** 同环境跨租户一键路径：拉取源配置 → 自动载入目标侧 → 自动预检差异（无需手动下载再粘贴）。 */
  async function loadSourceAndPreview() {
    if (!canManageSystem.value || !tenant.tenantId || exporting.value || previewing.value) return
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
      importPayload.value = JSON.stringify(result.bundle, null, 2)
    } finally {
      if (exportScope.isCurrent(scope)) exporting.value = false
    }
    if (!exportScope.isCurrent(scope)) return
    await doPreview()
    if (previewResult.value) {
      ElMessage.success(t('configSyncTab.toastLoadedAndPreviewed'))
    }
  }
  useTenantChangeGuard(
    () =>
      Boolean(
        exporting.value ||
        previewing.value ||
        importing.value ||
        selectedExportTypes.value.length ||
        (inputRevision.value !== committedRevision.value &&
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
      inputRevision.value += 1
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
    if (retryOriginal ? !pendingCommand.value : !!pendingCommand.value || alreadyApplied.value)
      return
    if (!importPayload.value.trim()) {
      ElMessage.warning(t('configSyncTab.toastNeedPayload'))
      return
    }
    const bundle = parseImportBundle()
    if (!bundle) return
    const scope = importScope.begin()
    const revision = inputRevision.value
    const commandScope = recoveryScope.value
    const body: ConfigSyncImportBody = {
      tenantId: scope.tenantId,
      sourceEnv: sourceEnv.value.trim() || 'default',
      targetEnv: targetEnv.value.trim() || 'default',
      targetTenantIds: resolvedTargetTenants(),
      bundle,
    }
    const isCurrent = () =>
      importScope.isCurrent(scope) && revision === inputRevision.value && canWriteSystem.value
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
      committedRevision.value = inputRevision.value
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

<style scoped src="./ConfigSyncTab.css"></style>

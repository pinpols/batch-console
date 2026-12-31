<template>
  <FormDrawer
    :visible="modelValue"
    :title="t('tenantCopyConfigDialog.title')"
    size="lg"
    :saving="busy"
    @update:visible="(v: boolean) => emit('update:modelValue', v)"
  >
    <p class="copy-intro">{{ t('tenantCopyConfigDialog.infoAlert') }}</p>
    <el-form
      ref="copyFormRef"
      :model="form"
      :rules="copyFormRules"
      label-position="top"
      class="copy-form"
    >
      <section class="copy-section" :aria-label="t('tenantCopyConfigDialog.sectionTenants')">
        <h3>{{ t('tenantCopyConfigDialog.sectionTenants') }}</h3>
        <div class="tenant-fields">
          <el-form-item :label="t('tenantCopyConfigDialog.fieldSource')" prop="sourceTenantId">
            <el-select
              class="query-w-full"
              v-model="form.sourceTenantId"
              filterable
              :placeholder="t('tenantCopyConfigDialog.sourcePlaceholder')"
            >
              <el-option
                v-for="ten in sourceableItems"
                :key="ten.tenantId"
                :label="`${ten.tenantId} — ${ten.tenantName}`"
                :value="ten.tenantId"
              >
                <span>{{ ten.tenantId }} — {{ ten.tenantName }}</span>
                <el-tag
                  v-if="isTemplateTenant(ten.tenantId)"
                  size="small"
                  type="primary"
                  effect="plain"
                  class="u-ml-8"
                >
                  {{ t('tenantConfigShared.templateTag') }}
                </el-tag>
              </el-option>
            </el-select>
            <div class="field-hint">{{ t('tenantCopyConfigDialog.sourceHint') }}</div>
          </el-form-item>
          <el-form-item
            :label="t('tenantCopyConfigDialog.fieldTargets')"
            prop="targetTenantIds"
            required
          >
            <el-select
              v-model="form.targetTenantIds"
              multiple
              filterable
              :placeholder="t('tenantCopyConfigDialog.targetsPlaceholder')"
              class="query-w-full"
            >
              <el-option
                v-for="ten in targetableItems"
                :key="ten.tenantId"
                :label="`${ten.tenantId} — ${ten.tenantName}`"
                :value="ten.tenantId"
              />
            </el-select>
          </el-form-item>
        </div>
      </section>
      <section class="copy-section" :aria-label="t('tenantCopyConfigDialog.sectionScope')">
        <h3>{{ t('tenantCopyConfigDialog.sectionScope') }}</h3>
        <el-form-item :label="t('tenantConfigShared.configTypeLabel')">
          <el-checkbox-group v-model="form.configTypes" class="config-type-grid">
            <el-checkbox v-for="ct in ALL_CONFIG_TYPES" :key="ct" :value="ct">
              {{ t(`tenantConfigShared.configTypes.${ct}`) }}
            </el-checkbox>
          </el-checkbox-group>
          <div class="field-hint">{{ t('tenantConfigShared.configTypeHintAll') }}</div>
        </el-form-item>
        <el-form-item :label="t('tenantCopyConfigDialog.fieldJobCodes')">
          <el-input-tag
            v-model="form.jobCodes"
            class="query-w-full"
            :placeholder="t('tenantCopyConfigDialog.jobCodesPlaceholder')"
          />
          <div class="field-hint">{{ t('tenantCopyConfigDialog.jobCodesHint') }}</div>
        </el-form-item>
      </section>
      <section class="copy-section" :aria-label="t('tenantCopyConfigDialog.sectionOptions')">
        <h3>{{ t('tenantCopyConfigDialog.sectionOptions') }}</h3>
        <div class="tenant-fields">
          <el-form-item :label="t('tenantConfigShared.writeModeLabel')">
            <el-radio-group v-model="form.mode">
              <el-radio value="SKIP_EXISTING">{{
                t('tenantConfigShared.modeSkipExisting')
              }}</el-radio>
              <el-radio value="UPSERT">{{ t('tenantConfigShared.modeUpsert') }}</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item :label="t('tenantCopyConfigDialog.previewOptions')">
            <div class="preview-options-row">
              <el-checkbox v-model="form.includeUnchanged">
                {{ t('tenantCopyConfigDialog.includeUnchanged') }}
              </el-checkbox>
              <el-checkbox v-model="form.includeDeleteCandidates">
                {{ t('tenantCopyConfigDialog.includeDeleteCandidates') }}
              </el-checkbox>
            </div>
          </el-form-item>
        </div>
        <div
          class="comparison-tools"
          role="group"
          :aria-label="t('tenantCopyConfigDialog.comparisonTools')"
        >
          <span class="comparison-tools__label">{{
            t('tenantCopyConfigDialog.comparisonTools')
          }}</span>
          <div class="comparison-tools__actions button-row--gap">
            <el-button
              plain
              :loading="previewing === 'copy'"
              :disabled="busy || writesFrozen || !canWriteSystem"
              @click="runCopyPreview"
            >
              {{ t('tenantCopyConfigDialog.btnCopyPreview') }}
            </el-button>
            <el-button
              plain
              :loading="previewing === 'overlay'"
              :disabled="busy || writesFrozen || !canWriteSystem"
              @click="runOverlayPreview"
            >
              {{ t('tenantCopyConfigDialog.btnOverlayPreview') }}
            </el-button>
            <el-button
              plain
              :loading="previewing === 'matrix'"
              :disabled="busy || writesFrozen || !canWriteSystem"
              @click="runMatrix"
            >
              {{ t('tenantCopyConfigDialog.btnMatrix') }}
            </el-button>
          </div>
        </div>
      </section>
    </el-form>

    <section v-if="recoveries.length || recoveryStorageBlocked" class="recovery-panel">
      <h3>{{ t('tenantCopyConfigDialog.recoveryTitle') }}</h3>
      <el-alert v-if="recoveryStorageBlocked" type="warning" :closable="false" show-icon>
        <template #title>
          {{
            t(
              recoveryScopeMismatch
                ? 'tenantCopyConfigDialog.recoveryTenantMismatch'
                : 'tenantCopyConfigDialog.recoveryStorageUnavailable',
            )
          }}
        </template>
      </el-alert>
      <div v-for="command in recoveries" :key="command.key" class="recovery-entry">
        <span>{{ command.auditTenantId }} · {{ fmtDatetime(command.createdAt) }}</span>
        <el-button size="small" :disabled="recoveryLoading" @click="queryRecovery(command)">
          {{ t('tenantCopyConfigDialog.recoveryQuery') }}
        </el-button>
        <el-button
          v-if="selectedRecovery?.key === command.key && recoveryResult?.status === 'COMPLETE'"
          size="small"
          @click="clearRecovery(command)"
        >
          {{ t('tenantCopyConfigDialog.recoveryClear') }}
        </el-button>
        <el-button
          v-if="selectedRecovery?.key === command.key && recoveryUnknown"
          size="small"
          @click="stopTrackingRecovery(command)"
        >
          {{ t('tenantCopyConfigDialog.recoveryStopTracking') }}
        </el-button>
      </div>
      <div v-if="selectedRecovery" aria-live="polite">
        <el-alert v-if="recoveryUnknown" type="warning" :closable="false" show-icon>
          <template #title>{{ t('tenantCopyConfigDialog.recoveryUnknown') }}</template>
        </el-alert>
        <template v-if="recoveryResult">
          <p>
            {{ t('tenantCopyConfigDialog.recoveryOperation') }}: {{ recoveryResult.operationId }}
          </p>
          <p>
            {{ t('tenantCopyConfigDialog.recoveryReceiptStatus') }}:
            {{
              recoveryResult.status === 'COMPLETE'
                ? t('tenantCopyConfigDialog.recoveryComplete')
                : t('tenantCopyConfigDialog.recoveryUnknown')
            }}
          </p>
          <div
            v-for="target in recoveryResult.targets"
            :key="target.ordinal"
            class="recovery-target"
          >
            <strong>{{ target.ordinal + 1 }}. {{ target.tenantId }}</strong>
            <el-tag v-if="target.result" :type="target.result.success ? 'success' : 'danger'">
              {{
                target.result.success
                  ? t('tenantCopyConfigDialog.recoverySucceeded')
                  : t('tenantCopyConfigDialog.recoveryFailed')
              }}
            </el-tag>
            <el-tag v-else type="warning">{{ t('tenantCopyConfigDialog.recoveryUnknown') }}</el-tag>
            <template v-if="target.result">
              <StructuredSummaryList :data="target.result" layout="list" />
              <RawJsonDisclosure :data="target.result" compact />
            </template>
          </div>
        </template>
      </div>
    </section>

    <el-tabs v-if="hasPreviewData" v-model="activeResultTab" class="preview-tabs">
      <el-tab-pane :label="t('tenantCopyConfigDialog.tabDiff')" name="diff">
        <div v-if="diffPreview" class="preview-panel">
          <div class="metric-row">
            <div v-for="metric in diffMetrics" :key="metric.label" class="metric-item">
              <span class="metric-label">{{ metric.label }}</span>
              <strong>{{ metric.value }}</strong>
            </div>
          </div>
          <el-table
            :data="diffPreview.tenants ?? []"
            size="small"
            border
            class="preview-table"
            max-height="220"
          >
            <el-table-column
              prop="tenantId"
              :label="t('tenantCopyConfigDialog.colTenant')"
              width="130"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.tenantId" :text="String(row.tenantId)" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              prop="addCount"
              :label="t('tenantCopyConfigDialog.colAdd')"
              width="80"
              align="right"
            />
            <el-table-column
              prop="updateCount"
              :label="t('tenantCopyConfigDialog.colUpdate')"
              width="80"
              align="right"
            />
            <el-table-column
              prop="unchangedCount"
              :label="t('tenantCopyConfigDialog.colUnchanged')"
              width="90"
              align="right"
            />
            <el-table-column
              prop="deleteCandidateCount"
              :label="t('tenantCopyConfigDialog.colDeleteCandidate')"
              width="110"
              align="right"
            />
            <el-table-column :label="t('tenantCopyConfigDialog.colImpacts')" min-width="180">
              <template #default="{ row }">
                <el-tag
                  v-for="impact in row.impacts ?? []"
                  :key="`${impact.impactType}:${impact.ref}`"
                  size="small"
                  effect="plain"
                  class="u-mr-6"
                >
                  {{ impact.ref || impact.impactType }}
                </el-tag>
                <span v-if="!row.impacts?.length" class="text-muted">—</span>
              </template>
            </el-table-column>
          </el-table>
          <el-collapse v-if="diffItems.length" class="preview-collapse">
            <el-collapse-item :title="t('tenantCopyConfigDialog.diffItemsTitle')" name="items">
              <el-table :data="diffItems" size="small" border max-height="260">
                <el-table-column
                  prop="tenantId"
                  :label="t('tenantCopyConfigDialog.colTenant')"
                  width="110"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.tenantId" :text="String(row.tenantId)" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="configType"
                  :label="t('tenantCopyConfigDialog.colConfigType')"
                  width="130"
                >
                  <template #default="{ row }">
                    <TableTextCell
                      :text="
                        te(`tenantConfigShared.configTypes.${row.configType}`)
                          ? t(`tenantConfigShared.configTypes.${row.configType}`)
                          : row.configType
                      "
                      :title="t('tenantCopyConfigDialog.colConfigType')"
                      :copyable="false"
                    />
                  </template>
                </el-table-column>
                <el-table-column
                  prop="configKey"
                  :label="t('tenantCopyConfigDialog.colConfigKey')"
                  min-width="150"
                >
                  <template #default="{ row }">
                    <CopyableText
                      v-if="row.configKey"
                      :text="String(row.configKey)"
                      :copyable="false"
                    />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="action"
                  :label="t('tenantCopyConfigDialog.colAction')"
                  width="116"
                >
                  <template #default="{ row }">
                    <el-tag :type="actionTagType(row.action)" size="small" effect="plain">
                      {{
                        te(`tenantCopyConfigDialog.actions.${row.action}`)
                          ? t(`tenantCopyConfigDialog.actions.${row.action}`)
                          : row.action || '—'
                      }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="reason"
                  :label="t('tenantCopyConfigDialog.colReason')"
                  min-width="150"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.reason" :text="String(row.reason)" :copyable="false" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
              </el-table>
            </el-collapse-item>
          </el-collapse>
        </div>
      </el-tab-pane>
      <el-tab-pane :label="t('tenantCopyConfigDialog.tabMatrix')" name="matrix">
        <el-table
          v-if="matrixPreview"
          :data="matrixPreview.rows ?? []"
          size="small"
          border
          class="preview-table"
          max-height="320"
        >
          <el-table-column
            prop="tenantId"
            :label="t('tenantCopyConfigDialog.colTenant')"
            width="120"
          >
            <template #default="{ row }">
              <CopyableText v-if="row.tenantId" :text="String(row.tenantId)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column
            prop="jobCode"
            :label="t('tenantCopyConfigDialog.colJobCode')"
            min-width="180"
          >
            <template #default="{ row }">
              <CopyableText v-if="row.jobCode" :text="String(row.jobCode)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column
            prop="exists"
            :label="t('tenantCopyConfigDialog.colExists')"
            width="90"
            align="center"
          >
            <template #default="{ row }">
              <el-tag :type="row.exists ? 'success' : 'danger'" size="small" effect="plain">
                {{ row.exists ? t('common.yes') : t('common.no') }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column
            prop="enabled"
            :label="t('tenantCopyConfigDialog.colEnabled')"
            width="90"
            align="center"
          >
            <template #default="{ row }">
              <span v-if="row.enabled == null" class="text-muted">—</span>
              <el-tag v-else :type="row.enabled ? 'success' : 'info'" size="small" effect="plain">
                {{ row.enabled ? t('common.yes') : t('common.no') }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column
            prop="scheduleType"
            :label="t('tenantCopyConfigDialog.colSchedule')"
            width="120"
          />
          <el-table-column
            prop="queueCode"
            :label="t('tenantCopyConfigDialog.colQueue')"
            width="130"
          >
            <template #default="{ row }">
              <CopyableText v-if="row.queueCode" :text="String(row.queueCode)" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>
    <template #footer>
      <StepActionFooter
        :cancel-text="t('tenantConfigShared.cancel')"
        :preview-text="t('tenantConfigShared.dryRunPreviewDiff')"
        :submit-text="t('tenantCopyConfigDialog.btnRunFormal')"
        submit-tone="danger"
        :preview-loading="saving && lastDryRun"
        :preview-disabled="busy || !canWriteSystem"
        :submit-loading="saving && !lastDryRun"
        :submit-disabled="busy || !canWriteSystem"
        :hint="dryRunVerified ? '' : t('tenantConfigShared.hintDryRunFirst')"
        @cancel="emit('update:modelValue', false)"
        @preview="submit(true)"
        @submit="submit(false)"
      />
    </template>
  </FormDrawer>
</template>

<script setup lang="ts">
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import TableTextCell from '@/components/common/TableTextCell.vue'
  import RawJsonDisclosure from '@/components/common/RawJsonDisclosure.vue'
  import StructuredSummaryList from '@/components/common/StructuredSummaryList.vue'
  import StepActionFooter from '@/components/common/StepActionFooter.vue'
  import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { fmtDatetime } from '@/utils/datetime'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import type { FormRules, TagProps } from 'element-plus'
  import {
    compareTenantJobConfigMatrix,
    copyTenantConfig,
    previewTenantConfigCopy,
    previewTenantConfigOverlay,
    type ConfigType,
    type TenantConfigDiffPreviewResponse,
    type TenantConfigMatrixResponse,
  } from '@/api/ops'
  import { assessBatchInitOutcome } from '@/utils/batchInitOutcome'
  import {
    getConfigBatchOperation,
    type ConfigBatchRecoveryResponse,
  } from '@/api/configBatchRecovery'
  import {
    canReadConfigBatchRecovery,
    clearConfigBatchRecovery,
    createConfigBatchRecovery,
    listConfigBatchRecoveries,
    saveConfigBatchRecovery,
    type ConfigBatchRecovery,
  } from '@/utils/configBatchRecovery'
  import { isConsoleServiceUnavailable } from '@/utils/serviceAvailability'
  import type { Tenant } from '@/api/tenants'
  import { ALL_CONFIG_TYPES, isReservedTenant, isTemplateTenant } from './tenantConfigTypes'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { readActiveTenantIdOrNull } from '@/utils/tenantContext'

  const { t, te } = useI18n({ useScope: 'global' })

  const props = defineProps<{
    modelValue: boolean
    items: Tenant[]
  }>()

  const emit = defineEmits<{
    (e: 'update:modelValue', v: boolean): void
    (e: 'result', data: unknown): void
  }>()

  const saving = ref(false)
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const { canManageSystem, canWriteSystem } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const actor = computed(() => String(auth.userInfo?.userId ?? auth.userInfo?.username ?? ''))
  let revision = 0
  let writeRevision = 0
  let previewAttempt = 0
  let disposed = false
  const previewing = ref<'' | 'copy' | 'overlay' | 'matrix'>('')
  const lastDryRun = ref(true)
  // 必须声明在 immediate watch（会调用 invalidatePreview）之前，否则初始化时访问报错
  /** 当前表单是否已成功试运行；表单或上下文变化后失效，用于底部“建议先试运行”提示 */
  const dryRunVerified = ref(false)
  const activeResultTab = ref<'diff' | 'matrix'>('diff')
  const diffPreview = ref<TenantConfigDiffPreviewResponse | null>(null)
  const matrixPreview = ref<TenantConfigMatrixResponse | null>(null)
  const recoveries = ref<ConfigBatchRecovery[]>([])
  const recoveryStorageBlocked = ref(false)
  const recoveryScopeMismatch = ref(false)
  const selectedRecovery = ref<ConfigBatchRecovery | null>(null)
  const recoveryResult = ref<ConfigBatchRecoveryResponse | null>(null)
  const recoveryUnknown = ref(false)
  const recoveryLoading = ref(false)
  let recoveryAttempt = 0
  const form = reactive({
    sourceTenantId: '',
    targetTenantIds: [] as string[],
    configTypes: [] as ConfigType[],
    jobCodes: [] as string[],
    mode: 'SKIP_EXISTING' as 'SKIP_EXISTING' | 'UPSERT',
    includeUnchanged: false,
    includeDeleteCandidates: false,
  })

  const { formRef: copyFormRef, validate: validateCopyForm } = useFormValidate()
  const copyFormRules: FormRules = {
    sourceTenantId: [rules.required(t('tenantCopyConfigDialog.ruleSource'), 'change')],
    targetTenantIds: [
      {
        validator: (_r, v: unknown[], cb) => {
          if (Array.isArray(v) && v.length > 0) return cb()
          const errorMessage = t('tenantCopyConfigDialog.ruleTargets')
          const validationError = new Error(errorMessage)
          return cb(validationError)
        },
        trigger: 'change',
      },
    ],
  }

  // 源租户:排除系统/内置租户(参考 tenantConfigTypes.RESERVED_TENANT_IDS)
  const sourceableItems = computed(() => props.items.filter((x) => !isReservedTenant(x.tenantId)))
  // 目标租户:同样排掉系统租户(系统配置不该被业务租户配置覆盖),且不能选当前源
  const targetableItems = computed(() =>
    props.items.filter((x) => !isReservedTenant(x.tenantId) && x.tenantId !== form.sourceTenantId),
  )
  const busy = computed(() => saving.value || previewing.value !== '')
  const hasPreviewData = computed(() => Boolean(diffPreview.value || matrixPreview.value))
  const normalizedJobCodes = computed(() => {
    const trimmedJobCodes = form.jobCodes.map((jobCode) => jobCode.trim())
    return trimmedJobCodes.filter(
      (jobCode, index, candidates) => jobCode && candidates.indexOf(jobCode) === index,
    )
  })
  const diffMetrics = computed(() => {
    const s = diffPreview.value?.summary
    return [
      { label: t('tenantCopyConfigDialog.metricTargets'), value: s?.targetTenantCount ?? 0 },
      { label: t('tenantCopyConfigDialog.metricAdd'), value: s?.addCount ?? 0 },
      { label: t('tenantCopyConfigDialog.metricUpdate'), value: s?.updateCount ?? 0 },
      { label: t('tenantCopyConfigDialog.metricUnchanged'), value: s?.unchangedCount ?? 0 },
      {
        label: t('tenantCopyConfigDialog.metricDeleteCandidate'),
        value: s?.deleteCandidateCount ?? 0,
      },
    ]
  })
  const diffReasonKeys = new Map([
    ['missing in target tenant', 'tenantCopyConfigDialog.reasons.missing'],
    ['same as source tenant', 'tenantCopyConfigDialog.reasons.unchanged'],
    ['target tenant value differs from source tenant', 'tenantCopyConfigDialog.reasons.different'],
    [
      'exists only in target tenant; preview never deletes automatically',
      'tenantCopyConfigDialog.reasons.deleteCandidate',
    ],
  ])
  const diffItems = computed(() =>
    (diffPreview.value?.tenants ?? []).flatMap((tenant) =>
      (tenant.items ?? []).map((item) => {
        const reasonKey = item.reason ? diffReasonKeys.get(item.reason) : undefined
        return {
          tenantId: tenant.tenantId,
          configType: item.configType,
          configKey: item.configKey,
          action: item.action,
          reason: reasonKey ? t(reasonKey) : item.reason,
        }
      }),
    ),
  )

  watch(
    () => props.modelValue,
    (open) => {
      invalidatePreview()
      if (!open) return
      form.sourceTenantId = ''
      form.targetTenantIds = []
      form.configTypes = []
      form.jobCodes = []
      form.mode = 'SKIP_EXISTING'
      form.includeUnchanged = false
      form.includeDeleteCandidates = false
      lastDryRun.value = true
      previewing.value = ''
      activeResultTab.value = 'diff'
      diffPreview.value = null
      matrixPreview.value = null
    },
    { immediate: true, flush: 'sync' },
  )
  function invalidatePreview() {
    dryRunVerified.value = false
    revision += 1
    previewAttempt += 1
    previewing.value = ''
    diffPreview.value = null
    matrixPreview.value = null
  }
  watch(form, invalidatePreview, { flush: 'sync' })
  watch(
    () => form.sourceTenantId,
    (sourceTenantId) => {
      if (form.targetTenantIds.includes(sourceTenantId)) {
        form.targetTenantIds = form.targetTenantIds.filter(
          (tenantId) => tenantId !== sourceTenantId,
        )
      }
    },
    { flush: 'sync' },
  )
  watch([actor, () => tenant.tenantId, canManageSystem], invalidatePreview, { flush: 'sync' })
  watch(
    [() => props.modelValue, actor, () => tenant.tenantId, canManageSystem],
    () => {
      recoveryAttempt += 1
      recoveryLoading.value = false
      selectedRecovery.value = null
      recoveryResult.value = null
      recoveryUnknown.value = false
      recoveries.value = []
      recoveryStorageBlocked.value = false
      recoveryScopeMismatch.value = false
    },
    { immediate: true, flush: 'sync' },
  )
  // 同步代次先撤销旧结果，刷新回查记录交由下一个响应式批次执行。
  watch(
    [() => props.modelValue, actor, () => tenant.tenantId, canManageSystem],
    refreshRecoveries,
    { immediate: true },
  )
  watch(
    canWriteSystem,
    () => {
      writeRevision += 1
      invalidatePreview()
    },
    { flush: 'sync' },
  )
  onScopeDispose(() => {
    disposed = true
    recoveryAttempt += 1
    invalidatePreview()
  })

  function refreshRecoveries() {
    if (!props.modelValue || !canManageSystem.value || !actor.value) {
      recoveries.value = []
      recoveryStorageBlocked.value = false
      recoveryScopeMismatch.value = false
      return
    }
    const header = readActiveTenantIdOrNull()
    if (header === null || header !== tenant.tenantId) {
      recoveries.value = []
      recoveryStorageBlocked.value = true
      recoveryScopeMismatch.value = true
      return
    }
    const stored = listConfigBatchRecoveries(actor.value, header)
    recoveries.value = stored.commands.filter((command) => command.operationKind === 'TENANT_COPY')
    recoveryStorageBlocked.value = stored.blocked
    recoveryScopeMismatch.value = false
  }

  function currentRecovery(command: ConfigBatchRecovery, attempt: number) {
    return (
      !disposed &&
      props.modelValue &&
      canManageSystem.value &&
      recoveryAttempt === attempt &&
      readActiveTenantIdOrNull() === command.headerTenant &&
      canReadConfigBatchRecovery(command, actor.value, tenant.tenantId)
    )
  }

  async function queryRecovery(command: ConfigBatchRecovery) {
    if (
      !props.modelValue ||
      !canManageSystem.value ||
      readActiveTenantIdOrNull() !== command.headerTenant ||
      !canReadConfigBatchRecovery(command, actor.value, tenant.tenantId)
    )
      return
    const attempt = ++recoveryAttempt
    selectedRecovery.value = command
    recoveryResult.value = null
    recoveryUnknown.value = false
    recoveryLoading.value = true
    try {
      const result = await getConfigBatchOperation(command, actor.value, tenant.tenantId)
      if (!currentRecovery(command, attempt)) return
      recoveryResult.value = result
      recoveryUnknown.value = result.status !== 'COMPLETE'
    } catch {
      if (currentRecovery(command, attempt)) recoveryUnknown.value = true
    } finally {
      if (recoveryAttempt === attempt) recoveryLoading.value = false
    }
  }

  function clearRecovery(command: ConfigBatchRecovery) {
    if (
      !selectedRecovery.value ||
      selectedRecovery.value.key !== command.key ||
      recoveryResult.value?.status !== 'COMPLETE' ||
      readActiveTenantIdOrNull() !== command.headerTenant ||
      !canReadConfigBatchRecovery(command, actor.value, tenant.tenantId)
    )
      return
    if (!clearConfigBatchRecovery(command)) {
      ElMessage.warning(t('tenantCopyConfigDialog.recoveryStorageUnavailable'))
      return
    }
    selectedRecovery.value = null
    recoveryResult.value = null
    recoveryUnknown.value = false
    refreshRecoveries()
  }

  async function stopTrackingRecovery(command: ConfigBatchRecovery) {
    const attempt = recoveryAttempt
    if (
      !currentRecovery(command, attempt) ||
      selectedRecovery.value?.key !== command.key ||
      !recoveryUnknown.value
    )
      return
    try {
      await ElMessageBox.confirm(
        t('tenantCopyConfigDialog.recoveryStopConfirm'),
        t('tenantCopyConfigDialog.recoveryStopTitle'),
        { type: 'warning' },
      )
    } catch {
      return
    }
    if (
      !currentRecovery(command, attempt) ||
      selectedRecovery.value?.key !== command.key ||
      !recoveryUnknown.value
    )
      return
    if (!clearConfigBatchRecovery(command)) {
      ElMessage.warning(t('tenantCopyConfigDialog.recoveryStorageUnavailable'))
      return
    }
    selectedRecovery.value = null
    recoveryResult.value = null
    recoveryUnknown.value = false
    refreshRecoveries()
  }

  function canPreview() {
    // 服务端维护策略按HTTP方法冻结POST，业务只读的预览同样受此边界约束。
    return !disposed && props.modelValue && canWriteSystem.value && !!actor.value
  }

  function currentPreview(inputRevision: number, attempt: number) {
    return canPreview() && revision === inputRevision && previewAttempt === attempt
  }

  function previewPayload() {
    return {
      sourceTenantId: form.sourceTenantId,
      targetTenantIds: [...form.targetTenantIds],
      configTypes: form.configTypes.length ? [...form.configTypes] : undefined,
      jobCodes: normalizedJobCodes.value.length ? [...normalizedJobCodes.value] : undefined,
      includeUnchanged: form.includeUnchanged,
      includeDeleteCandidates: form.includeDeleteCandidates,
    }
  }

  async function runCopyPreview() {
    if (busy.value || !canPreview()) return
    const inputRevision = revision
    const attempt = ++previewAttempt
    previewing.value = 'copy'
    try {
      if (!(await validateCopyForm()) || !currentPreview(inputRevision, attempt)) return
      const payload = previewPayload()
      const response = await previewTenantConfigCopy(payload)
      if (!currentPreview(inputRevision, attempt)) return
      diffPreview.value = response
      activeResultTab.value = 'diff'
    } finally {
      if (previewAttempt === attempt) previewing.value = ''
    }
  }

  async function runOverlayPreview() {
    if (busy.value || !canPreview()) return
    const inputRevision = revision
    const attempt = ++previewAttempt
    previewing.value = 'overlay'
    try {
      if (!(await validateCopyForm()) || !currentPreview(inputRevision, attempt)) return
      const payload = previewPayload()
      const response = await previewTenantConfigOverlay(payload)
      if (!currentPreview(inputRevision, attempt)) return
      diffPreview.value = response
      activeResultTab.value = 'diff'
    } finally {
      if (previewAttempt === attempt) previewing.value = ''
    }
  }

  async function runMatrix() {
    if (busy.value || !canPreview()) return
    const inputRevision = revision
    const attempt = ++previewAttempt
    previewing.value = 'matrix'
    try {
      if (!(await validateCopyForm()) || !currentPreview(inputRevision, attempt)) return
      if (!normalizedJobCodes.value.length) {
        ElMessage.warning(t('tenantCopyConfigDialog.jobCodesRequiredForMatrix'))
        return
      }
      const response = await compareTenantJobConfigMatrix({
        baselineTenantId: form.sourceTenantId,
        tenantIds: [form.sourceTenantId, ...form.targetTenantIds],
        jobCodes: [...normalizedJobCodes.value],
      })
      if (!currentPreview(inputRevision, attempt)) return
      matrixPreview.value = response
      activeResultTab.value = 'matrix'
    } finally {
      if (previewAttempt === attempt) previewing.value = ''
    }
  }

  function actionTagType(action: string | undefined): TagProps['type'] {
    if (action === 'ADD') return 'success'
    if (action === 'UPDATE') return 'warning'
    if (action === 'DELETE_CANDIDATE') return 'danger'
    return 'info'
  }

  async function submit(dryRun: boolean) {
    if (busy.value || !canPreview() || !canWriteSystem.value) return
    const inputRevision = revision
    const permissionRevision = writeRevision
    const isCurrent = () =>
      canPreview() &&
      canWriteSystem.value &&
      revision === inputRevision &&
      writeRevision === permissionRevision
    saving.value = true
    lastDryRun.value = dryRun
    let sent = false
    try {
      if (!(await validateCopyForm()) || !isCurrent()) return
      if (form.targetTenantIds.includes(form.sourceTenantId)) {
        ElMessage.warning(t('tenantCopyConfigDialog.sourceTargetOverlap'))
        return
      }
      const payload = {
        sourceTenantId: form.sourceTenantId,
        targetTenantIds: [...form.targetTenantIds],
        configTypes: form.configTypes.length ? [...form.configTypes] : undefined,
        jobCodes: normalizedJobCodes.value.length ? [...normalizedJobCodes.value] : undefined,
        mode: form.mode,
        dryRun,
      }
      let command: ConfigBatchRecovery | null = null
      if (!dryRun) {
        const header = readActiveTenantIdOrNull()
        if (header === null || header !== tenant.tenantId) {
          ElMessage.warning(t('tenantCopyConfigDialog.recoveryTenantMismatch'))
          refreshRecoveries()
          return
        }
        try {
          command = createConfigBatchRecovery({
            actor: actor.value,
            headerTenant: header,
            auditTenantId: form.sourceTenantId,
            operationKind: 'TENANT_COPY',
          })
          if (!saveConfigBatchRecovery(command)) throw new Error('storage unavailable')
        } catch {
          ElMessage.warning(t('tenantCopyConfigDialog.recoveryStorageUnavailable'))
          refreshRecoveries()
          return
        }
        refreshRecoveries()
      }
      sent = true
      const res = command
        ? await copyTenantConfig(payload, command.key)
        : await copyTenantConfig(payload)
      if (!isCurrent() || (command && readActiveTenantIdOrNull() !== command.headerTenant)) return
      emit('result', res)
      if (dryRun) dryRunVerified.value = true
      if (!dryRun) {
        const outcome = res ? assessBatchInitOutcome(res) : null
        if (!outcome?.fullySuccessful) {
          const failedTenants = outcome?.failedTenantIds.length
            ? outcome.failedTenantIds.join(', ')
            : form.targetTenantIds.join(', ')
          ElMessage.warning(t('tenantCopyConfigDialog.toastFailed', { tenants: failedTenants }))
          return
        }
        ElMessage.success(t('tenantCopyConfigDialog.toastDone'))
        if (command && !clearConfigBatchRecovery(command)) {
          ElMessage.warning(t('tenantCopyConfigDialog.recoveryStorageUnavailable'))
          return
        }
        refreshRecoveries()
        emit('update:modelValue', false)
      }
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status
      if (
        !dryRun &&
        sent &&
        isCurrent() &&
        (isConsoleServiceUnavailable(error) || status === 409)
      ) {
        ElMessage.warning(t('tenantCopyConfigDialog.unknownOutcome'))
      }
      throw error
    } finally {
      saving.value = false
    }
  }
</script>

<style scoped>
  .copy-intro {
    margin: 0 0 var(--space-lg);
    color: var(--el-text-color-secondary);
    line-height: 1.6;
  }

  .copy-form {
    display: grid;
    gap: var(--space-lg);
  }

  .copy-section {
    min-width: 0;
  }

  .copy-section + .copy-section {
    padding-top: var(--space-lg);
    border-top: 1px solid var(--el-border-color-lighter);
  }

  .copy-section h3 {
    margin: 0 0 var(--space-md);
    color: var(--el-text-color-primary);
    font-size: var(--el-font-size-base);
    font-weight: 600;
  }

  .tenant-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: var(--space-lg);
  }

  .tenant-fields :deep(.el-form-item) {
    margin-bottom: 0;
  }

  .config-type-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 4px 12px;
    width: 100%;
  }

  .config-type-grid :deep(.el-checkbox) {
    margin-right: 0;
  }

  .preview-options-row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
  }

  .preview-options-row :deep(.el-checkbox) {
    margin-right: 0;
  }

  .copy-section :deep(.el-form-item:last-child) {
    margin-bottom: 0;
  }

  .comparison-tools {
    display: grid;
    gap: var(--space-sm);
    margin-top: var(--space-lg);
  }

  .comparison-tools__label {
    color: var(--el-text-color-secondary);
    font-size: var(--el-font-size-base);
  }

  .comparison-tools__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-sm);
  }

  @media (max-width: 600px) {
    .tenant-fields {
      grid-template-columns: minmax(0, 1fr);
    }

    .config-type-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .config-type-grid :deep(.el-checkbox) {
    height: auto;
    min-height: 32px;
    margin-right: 0;
  }

  .config-type-grid :deep(.el-checkbox__label) {
    white-space: normal;
    line-height: 1.4;
  }

  .recovery-panel {
    margin: 12px 0;
    padding: 12px;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
  }

  .recovery-entry {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 8px 0;
  }

  .recovery-target pre {
    max-height: 220px;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .mb-12 {
    margin-bottom: 12px;
  }

  .preview-tabs {
    margin-top: 12px;
  }

  .preview-panel {
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    padding: 12px;
  }

  .metric-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 8px;
    margin-bottom: 12px;
  }

  .metric-item {
    min-width: 0;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 4px;
    padding: 8px 10px;
    background: var(--el-fill-color-blank);
  }

  .metric-item strong {
    display: block;
    margin-top: 2px;
    font-size: 18px;
    line-height: 1.2;
  }

  .metric-label,
  .text-muted {
    color: var(--el-text-color-secondary);
  }

  .preview-table,
  .preview-collapse {
    margin-top: 8px;
  }

  .u-mr-6 {
    margin-right: 6px;
  }

  @media (max-width: 900px) {
    .metric-row {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>

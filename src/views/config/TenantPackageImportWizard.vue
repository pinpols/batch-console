<template>
  <PageContainer class="tenant-pkg-page">
    <PageHeader compact />
    <SectionCard>
      <div class="excel-wizard">
        <div class="excel-wizard__steps-shell">
          <el-steps :active="step" finish-status="success" align-center class="excel-wizard__steps">
            <el-step
              :title="t('excelMaintenanceWizard.stepUpload')"
              :description="t('excelMaintenanceWizard.stepUploadDesc')"
            />
            <el-step
              :title="t('excelMaintenanceWizard.stepPreview')"
              :description="t('excelMaintenanceWizard.stepPreviewDesc')"
            />
            <el-step
              :title="t('excelMaintenanceWizard.stepApply')"
              :description="t('excelMaintenanceWizard.stepApplyDesc')"
            />
          </el-steps>
        </div>

        <div class="excel-wizard__body">
          <div v-show="step === 0" class="excel-wizard__panel">
            <div
              class="upload-zone"
              :class="{ 'upload-zone--dragover': zoneDragover }"
              @dragenter.prevent="onZoneDragEnter"
              @dragover.prevent="onZoneDragEnter"
              @dragleave.prevent="onZoneDragLeave"
              @drop.prevent="onZoneDrop"
            >
              <div class="upload-zone__toolbar">
                <div class="upload-zone__prepare-col">
                  <div class="upload-zone__step-head">
                    <p class="upload-zone__title">
                      {{ t('tenantPackageImportWizard.prepareStepTitle') }}
                    </p>
                  </div>
                  <div class="upload-zone__export-card">
                    <div class="upload-zone__export-head">
                      <span class="upload-zone__export-title">
                        {{ t('tenantPackageImportWizard.exportCurrentTitle') }}
                      </span>
                      <el-tag v-if="tenant.tenantId" size="small" type="info" effect="plain">
                        {{
                          t('tenantPackageImportWizard.exportCurrentTenantBadge', {
                            tenantId: tenant.tenantId,
                          })
                        }}
                      </el-tag>
                    </div>
                    <p class="upload-zone__baseline-hint">
                      {{ t('tenantPackageImportWizard.exportCurrentHint') }}
                    </p>
                    <div class="upload-zone__secondary-actions">
                      <el-button
                        plain
                        size="small"
                        type="primary"
                        :icon="Download"
                        :loading="exportLoading"
                        @click="doExport"
                      >
                        {{ t('tenantPackageImportWizard.btnExportCurrent') }}
                      </el-button>
                      <el-button plain size="small" :icon="BookOpen" @click="openGuideDrawer">
                        {{ t('tenantPackageImportWizard.btnFieldGuide') }}
                      </el-button>
                    </div>
                  </div>
                  <div class="upload-zone__template-box">
                    <TenantPackageScenarioSelector
                      v-model="selectedScenarios"
                      :loading="tplLoading"
                      @download="doDownloadTemplate"
                    />
                  </div>
                </div>

                <div class="upload-zone__upload-col">
                  <div class="upload-zone__intro">
                    <p class="upload-zone__title">
                      {{ t('tenantPackageImportWizard.uploadStepTitle') }}
                    </p>
                    <p class="upload-zone__desc">
                      {{ t('tenantPackageImportWizard.uploadDesc') }}
                    </p>
                  </div>

                  <div class="upload-zone__surface">
                    <el-upload
                      ref="uploadRef"
                      drag
                      :auto-upload="false"
                      :limit="1"
                      accept=".xlsx"
                      :on-change="onWorkbookFile"
                      :on-exceed="onWorkbookExceed"
                      :show-file-list="false"
                      class="upload-zone__dropzone"
                    >
                      <span class="upload-zone__icon-badge" aria-hidden="true">
                        <el-icon class="upload-zone__icon"><UploadFilled /></el-icon>
                      </span>
                      <div class="upload-zone__hint">
                        <strong>{{ t('tenantPackageImportWizard.dropHintDrop') }}</strong>
                        {{ t('tenantPackageImportWizard.dropHintOr') }}
                        <el-link type="primary" underline="never">
                          {{ t('excelMaintenanceWizard.btnPickFile') }}
                        </el-link>
                        <div class="upload-zone__sub">
                          {{ t('tenantPackageImportWizard.uploadLimitHint') }}
                        </div>
                      </div>
                    </el-upload>
                    <div v-if="file" class="upload-zone__file">
                      <el-icon class="upload-zone__file-icon"><Document /></el-icon>
                      <span class="upload-zone__file-name">{{ file.name }}</span>
                      <span class="upload-zone__file-size">{{
                        formatWorkbookFileSize(file.size)
                      }}</span>
                      <button
                        type="button"
                        class="upload-zone__file-clear"
                        :disabled="upLoading || applyLoading"
                        :aria-label="t('tenantPackageImportWizard.btnClearFile')"
                        @click="clearSelectedFile"
                      >
                        <X :size="14" aria-hidden="true" />
                      </button>
                    </div>
                    <el-button
                      class="upload-zone__primary-btn"
                      type="primary"
                      :icon="Upload"
                      :disabled="!file || writesFrozen || !canApplyPackage"
                      :loading="upLoading"
                      size="large"
                      @click="doUpload"
                    >
                      {{ t('excelMaintenanceWizard.btnStartUpload') }}
                    </el-button>
                  </div>

                  <TenantPackageUploadChecklist />
                </div>
              </div>
            </div>

            <el-alert
              v-if="uploadToken"
              class="excel-wizard__token-alert"
              type="success"
              :closable="false"
              show-icon
            >
              <template #title>{{ t('excelMaintenanceWizard.uploadSuccess') }}</template>
            </el-alert>
          </div>

          <div
            v-show="step === 1"
            class="excel-wizard__panel excel-wizard__panel--wide"
            v-loading="pvLoading"
            :element-loading-text="t('excelMaintenanceWizard.fetchingPreview')"
          >
            <p v-if="!uploadToken" class="excel-wizard__mute-hint">
              {{ t('excelMaintenanceWizard.needUploadFirst') }}
            </p>
            <template v-else>
              <div class="excel-wizard__panel-head">
                <h3 class="excel-wizard__panel-title">
                  {{ t('excelMaintenanceWizard.panelTitlePreview') }}
                </h3>
                <div class="excel-wizard__panel-actions">
                  <el-button
                    type="primary"
                    :disabled="!uploadToken"
                    :loading="pvLoading"
                    @click="doPreview"
                  >
                    {{ t('excelMaintenanceWizard.btnFetchPreview') }}
                  </el-button>
                  <el-tooltip
                    :content="t('excelMaintenanceWizard.annotatedTooltip')"
                    placement="top"
                    :trigger-keys="[]"
                  >
                    <el-button
                      :icon="Download"
                      :disabled="!uploadToken"
                      :loading="wbLoading"
                      @click="doDownloadWorkbook"
                    >
                      {{ t('excelMaintenanceWizard.btnDownloadAnnotated') }}
                    </el-button>
                  </el-tooltip>
                  <el-button :icon="BookOpen" @click="openGuideDrawer">
                    {{ t('tenantPackageImportWizard.btnFieldGuide') }}
                  </el-button>
                </div>
              </div>
              <el-descriptions
                v-if="previewStats"
                class="excel-wizard__desc"
                :column="3"
                border
                :title="t('excelMaintenanceWizard.descTitleSummary')"
              >
                <el-descriptions-item :label="t('excelMaintenanceWizard.descLabelTotal')">
                  {{ previewStats.total }}
                </el-descriptions-item>
                <el-descriptions-item :label="t('excelMaintenanceWizard.descLabelValid')">
                  {{ previewStats.valid }}
                </el-descriptions-item>
                <el-descriptions-item :label="t('excelMaintenanceWizard.descLabelInvalid')">
                  <span :class="{ 'count-danger': Number(previewStats.invalid) > 0 }">
                    {{ previewStats.invalid }}
                  </span>
                </el-descriptions-item>
              </el-descriptions>

              <!-- 每张 sheet 的拆分 — 后端 sheets[] 之前被前端丢弃,现在显式展开 -->
              <div v-if="sheetStats.length" class="excel-wizard__table-block">
                <div class="excel-wizard__table-caption sheet-stats-caption">
                  <span>{{ t('tenantPackageImportWizard.sheetStatsCaption') }}</span>
                  <el-switch
                    v-model="showOnlyInvalidSheets"
                    size="small"
                    :disabled="!hasInvalidSheets"
                    :active-text="t('tenantPackageImportWizard.onlyInvalidSheets')"
                  />
                </div>
                <el-table
                  class="wizard-stretch console-table"
                  :data="displaySheetStats"
                  size="small"
                  stripe
                  border
                  :empty-text="t('common.noData')"
                >
                  <el-table-column
                    prop="sheetName"
                    :label="t('tenantPackageImportWizard.colSheet')"
                    min-width="180"
                  >
                    <template #default="{ row }">
                      <div class="sheet-name-cell">
                        <CopyableText v-if="row.sheetName" :text="String(row.sheetName)" />
                        <span v-else>—</span>
                        <el-tag
                          v-if="isDownstreamAtRisk(row.sheetName)"
                          size="small"
                          type="warning"
                          effect="plain"
                          class="sheet-risk-tag"
                        >
                          {{ t('tenantPackageImportWizard.sheetRiskDownstream') }}
                        </el-tag>
                      </div>
                    </template>
                  </el-table-column>
                  <el-table-column
                    prop="total"
                    :label="t('tenantPackageImportWizard.colSheetTotal')"
                    width="80"
                  />
                  <el-table-column
                    prop="valid"
                    :label="t('tenantPackageImportWizard.colSheetValid')"
                    width="80"
                  >
                    <template #default="{ row }">
                      <span class="count-success">{{ row.valid }}</span>
                    </template>
                  </el-table-column>
                  <el-table-column
                    prop="invalid"
                    :label="t('tenantPackageImportWizard.colSheetInvalid')"
                    width="100"
                  >
                    <template #default="{ row }">
                      <span :class="{ 'count-danger': row.invalid > 0 }">{{ row.invalid }}</span>
                    </template>
                  </el-table-column>
                </el-table>
              </div>

              <!-- 依赖图谱:当有 sheet 出错时,提示哪些下游会受影响 -->
              <el-alert
                v-if="downstreamAtRisk.length"
                type="warning"
                :closable="false"
                show-icon
                class="excel-wizard__desc"
              >
                <template #title>
                  {{ t('tenantPackageImportWizard.depsAlertTitle') }}
                </template>
                <template #default>
                  <div class="deps-alert-body">
                    <span>{{ t('tenantPackageImportWizard.depsAlertBody') }}</span>
                    <el-tag
                      v-for="s in downstreamAtRisk"
                      :key="s"
                      size="small"
                      type="warning"
                      effect="plain"
                    >
                      {{ s }}
                    </el-tag>
                    <AiTroubleshootButton
                      size="small"
                      variant="link"
                      :label="t('aiPanel.importErrorLabel')"
                      :prompt="
                        t('aiPanel.promptImportErrors', { sheets: downstreamAtRisk.join(', ') })
                      "
                    />
                  </div>
                </template>
              </el-alert>
              <el-alert
                v-if="previewWorkbookUrl"
                type="info"
                :closable="false"
                show-icon
                class="excel-wizard__desc"
              >
                <template #title>
                  {{ t('excelMaintenanceWizard.annotatedReadyTitle') }}
                  <a
                    :href="previewWorkbookUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="cell-link"
                  >
                    {{ t('excelMaintenanceWizard.annotatedReadyLink') }}
                  </a>
                </template>
              </el-alert>
              <el-alert
                v-if="previewStats && !hasBlockingIssues"
                type="success"
                :closable="false"
                show-icon
                class="excel-wizard__desc"
              >
                <template #title>
                  {{ t('tenantPackageImportWizard.previewReadyTitle', { n: previewStats.valid }) }}
                </template>
                <template #default>
                  <div class="preview-ready-body">
                    <span>{{ t('tenantPackageImportWizard.previewReadyBody') }}</span>
                    <el-button
                      type="primary"
                      size="small"
                      :disabled="nextDisabled"
                      @click="step = 2"
                    >
                      {{ t('tenantPackageImportWizard.btnGoToApply') }}
                    </el-button>
                  </div>
                </template>
              </el-alert>
              <div v-if="errorRows.length" class="excel-wizard__table-block error-rows-block">
                <div class="excel-wizard__table-caption issues-caption">
                  <span>
                    {{ t('tenantPackageImportWizard.errorRowsCaption') }}
                    <el-tag size="small" type="danger" effect="plain" class="issue-count-tag">
                      {{ errorRows.length }}
                    </el-tag>
                  </span>
                  <!-- 内联编辑改不动的(如跨行去重)仍可重传 -->
                  <el-button text type="primary" :icon="ArrowLeft" size="small" @click="step = 0">
                    {{ t('tenantPackageImportWizard.btnReuploadFixed') }}
                  </el-button>
                </div>
                <p class="excel-wizard__mute-hint error-rows-hint">
                  {{ t('tenantPackageImportWizard.errorRowsHint') }}
                </p>
                <el-table
                  class="wizard-stretch console-table"
                  :data="errorRows"
                  :row-key="rowKeyOf"
                  :max-height="issueTableMaxHeight"
                  stripe
                  border
                  :empty-text="t('common.noData')"
                >
                  <el-table-column type="expand">
                    <template #default="{ row }">
                      <TenantPackageErrorRowEditor
                        :row="row as PreviewErrorRow"
                        :draft="draftFor(row as PreviewErrorRow)"
                        :sheet-guides="guideColumnIndex.get((row as PreviewErrorRow).sheetName)"
                        :saving="patchSaving === rowKeyOf(row as PreviewErrorRow)"
                        :disabled="
                          patchSaving !== null ||
                          pvLoading ||
                          applyLoading ||
                          writesFrozen ||
                          !canApplyPackage
                        "
                        @reset="resetDraft(row as PreviewErrorRow)"
                        @save="saveRow(row as PreviewErrorRow)"
                      />
                    </template>
                  </el-table-column>
                  <el-table-column
                    prop="sheetName"
                    :label="t('excelMaintenanceWizard.colSheet')"
                    width="180"
                  >
                    <template #default="{ row }">
                      <CopyableText v-if="row.sheetName" :text="String(row.sheetName)" />
                      <span v-else>—</span>
                    </template>
                  </el-table-column>
                  <el-table-column
                    prop="rowNo"
                    :label="t('excelMaintenanceWizard.colRowNo')"
                    width="80"
                  />
                  <el-table-column :label="t('excelMaintenanceWizard.colMessages')" min-width="240">
                    <template #default="{ row }">
                      <CopyableText :text="row.messages.join('; ')" :copyable="false" />
                    </template>
                  </el-table-column>
                </el-table>
              </div>
            </template>
          </div>

          <div
            v-show="step === 2"
            class="excel-wizard__panel"
            v-loading="applyLoading"
            :element-loading-text="t('tenantPackageImportWizard.applyingLoading')"
          >
            <div class="apply-zone">
              <el-icon class="apply-zone__icon" :size="32"><WarningFilled /></el-icon>
              <h3 class="apply-zone__title">{{ t('excelMaintenanceWizard.applyTitle') }}</h3>
              <p class="apply-zone__desc">
                {{ t('tenantPackageImportWizard.applyDesc') }}
              </p>
              <!-- 闸门:有 invalid 行直接拦 apply,避免半坏数据落库 -->
              <el-alert
                v-if="hasBlockingIssues && !applyResult"
                type="error"
                :closable="false"
                show-icon
                class="apply-zone__block"
              >
                <template #title>
                  {{ t('tenantPackageImportWizard.applyBlockedTitle') }}
                </template>
                <template #default>
                  {{
                    t('tenantPackageImportWizard.applyBlockedBody', {
                      n: previewStats?.invalid ?? errorRows.length,
                    })
                  }}
                </template>
              </el-alert>

              <!-- I11: Apply 失败 → 错误 alert + 一键 Retry -->
              <el-alert
                v-if="applyError"
                type="error"
                :closable="false"
                show-icon
                class="apply-zone__block"
              >
                <template #title>{{ t('tenantPackageImportWizard.applyFailedTitle') }}</template>
                <template #default>
                  <div class="apply-fail-body">
                    <pre class="apply-fail-err">{{ applyError }}</pre>
                    <el-button
                      size="small"
                      type="primary"
                      :icon="Refresh"
                      :disabled="writesFrozen || !canApplyPackage"
                      @click="doApply"
                    >
                      {{ t('tenantPackageImportWizard.btnRetryApply') }}
                    </el-button>
                  </div>
                </template>
              </el-alert>

              <!-- I10: Apply 成功 → 完整 entity-level breakdown -->
              <el-alert
                v-if="applyResult"
                type="success"
                :closable="false"
                show-icon
                class="apply-zone__block"
              >
                <template #title>{{ t('tenantPackageImportWizard.applySucceededTitle') }}</template>
                <template #default>
                  <div v-if="showApplyNoChanges" class="apply-no-change">
                    {{ t('tenantPackageImportWizard.applyNoChanges') }}
                  </div>
                  <div v-if="monitoringCountsUnavailable" class="apply-monitoring-summary">
                    {{ t('tenantPackageImportWizard.monitoringCountsUnavailable') }}
                  </div>
                  <div v-if="jobMonitoringPoliciesApplied > 0" class="apply-monitoring-summary">
                    {{
                      t('tenantPackageImportWizard.jobMonitoringPoliciesApplied', {
                        count: jobMonitoringPoliciesApplied,
                      })
                    }}
                  </div>
                  <div
                    v-if="workflowMonitoringPoliciesApplied > 0"
                    class="apply-monitoring-summary"
                  >
                    {{
                      t('tenantPackageImportWizard.workflowMonitoringPoliciesApplied', {
                        count: workflowMonitoringPoliciesApplied,
                      })
                    }}
                  </div>
                  <el-table
                    v-if="applyBreakdownRows.length > 0"
                    class="apply-result-table"
                    :data="applyBreakdownRows"
                    size="small"
                    border
                    :empty-text="t('common.noData')"
                  >
                    <el-table-column
                      prop="entity"
                      :label="t('tenantPackageImportWizard.colEntity')"
                      min-width="140"
                    >
                      <template #default="{ row }">
                        <CopyableText v-if="row.entity" :text="String(row.entity)" />
                        <span v-else>—</span>
                      </template>
                    </el-table-column>
                    <el-table-column
                      prop="inserted"
                      :label="t('tenantPackageImportWizard.colInserted')"
                      width="90"
                    >
                      <template #default="{ row }">
                        <span :class="{ 'count-success': row.inserted > 0 }">{{
                          row.inserted
                        }}</span>
                      </template>
                    </el-table-column>
                    <el-table-column
                      prop="updated"
                      :label="t('tenantPackageImportWizard.colUpdated')"
                      width="90"
                    >
                      <template #default="{ row }">
                        <span :class="{ 'count-success': row.updated > 0 }">{{ row.updated }}</span>
                      </template>
                    </el-table-column>
                  </el-table>
                </template>
              </el-alert>

              <div class="apply-zone__actions">
                <el-button
                  v-if="!applyResult && canApplyPackage"
                  type="danger"
                  size="large"
                  :disabled="
                    writesFrozen ||
                    !uploadToken ||
                    !previewToken ||
                    hasBlockingIssues ||
                    applyLoading
                  "
                  :loading="applyLoading"
                  @click="doApply"
                >
                  {{
                    applyLoading
                      ? t('tenantPackageImportWizard.applyingBtn')
                      : t('excelMaintenanceWizard.btnApply')
                  }}
                </el-button>
                <!-- I12: 成功 / 失败后,显式"重置向导"回 step 0,避免 state 漂移 -->
                <el-button v-if="applyResult || applyError" size="large" @click="resetWizard">
                  {{ t('tenantPackageImportWizard.btnResetWizard') }}
                </el-button>
              </div>
            </div>
          </div>
        </div>

        <div class="excel-wizard__footer">
          <el-button
            class="wizard-nav-btn wizard-nav--prev"
            :icon="ArrowLeft"
            :disabled="step <= 0 || applyLoading"
            @click="step--"
          >
            {{ t('excelMaintenanceWizard.btnPrev') }}
          </el-button>
          <span class="wizard-nav__progress">{{ step + 1 }} / 3</span>
          <el-button
            class="wizard-nav-btn wizard-nav--next"
            :type="nextDisabled ? 'default' : 'primary'"
            :disabled="nextDisabled"
            @click="step++"
          >
            <span>
              {{
                step === 1
                  ? t('tenantPackageImportWizard.btnGoToApply')
                  : t('excelMaintenanceWizard.btnNext')
              }}
            </span>
            <el-icon class="wizard-nav-btn__icon-right"><ArrowRight /></el-icon>
          </el-button>
        </div>
      </div>
    </SectionCard>

    <TenantPackageGuideDrawer v-model="guideDrawerVisible" />
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, reactive, ref, shallowRef, watch, onScopeDispose } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    ArrowLeft,
    ArrowRight,
    BookOpen,
    Download,
    FileText as Document,
    RefreshCw as Refresh,
    Upload,
    Upload as UploadFilled,
    TriangleAlert as WarningFilled,
    X,
  } from '@lucide/vue'
  import { ElMessage, type UploadFile, type UploadInstance, type UploadRawFile } from 'element-plus'
  import TenantPackageUploadChecklist from './TenantPackageUploadChecklist.vue'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import {
    tenantPackageDownloadTemplate,
    tenantPackageDownloadSampleTemplate,
    tenantPackageExport,
    tenantPackageGuide,
    tenantPackageUpload,
    tenantPackagePreview,
    tenantPackageDownloadPreviewWorkbook,
    tenantPackagePatchRow,
    tenantPackageApply,
    refreshTenantPackagePreviewOnConflict,
    resolveDownloadedFilename,
    type TenantPackageApplyResponse,
    type TenantPackageColumnGuide,
    type TenantPackageSampleScenario,
  } from '@/api/tenantPackageExcel'
  import {
    useImportWizard,
    validateImportWorkbookFile,
    type SheetStats,
    type PreviewErrorRow,
  } from '@/composables/useImportWizard'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import AiTroubleshootButton from '@/components/common/AiTroubleshootButton.vue'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import TenantPackageGuideDrawer from './TenantPackageGuideDrawer.vue'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantChangeGuard } from '@/composables/useTenantChangeGuard'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import TenantPackageScenarioSelector from './TenantPackageScenarioSelector.vue'
  import TenantPackageErrorRowEditor from './TenantPackageErrorRowEditor.vue'
  import {
    buildApplyBreakdownRows,
    collectFailingSheets,
    computeAffectedSheets,
    computeDownstreamAtRisk,
    normalizeSheetName,
  } from './tenantPackageSheetImpact'
  import { formatWorkbookFileSize, indexColumnGuides } from './tenantPackageErrorEditor'

  const auth = useAuthStore()
  const tenant = useTenantStore()
  const exportScope = useTenantRequestScope()
  const { writesFrozen } = useWriteAvailability()
  const canApplyPackage = computed(
    () =>
      auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )
  const previewToken = computed(() => {
    const value = previewRaw.value?.previewToken
    return typeof value === 'string' ? value : ''
  })

  const {
    step,
    file,
    uploadToken,
    upLoading,
    pvLoading,
    wbLoading,
    tplLoading,
    exportLoading,
    previewRaw,
    previewStats,
    previewWorkbookUrl,
    sheetStats,
    errorRows,
    hasBlockingIssues,
    setRawFile,
    triggerBlobDownload,
  } = useImportWizard()
  const uploadRef = ref<UploadInstance>()
  let workbookGeneration = 0
  let previewGeneration = 0
  onScopeDispose(() => {
    workbookGeneration += 1
    previewGeneration += 1
  })

  function selectWorkbookFile(selectedFile: File): boolean {
    if (applyLoading.value) return false
    const validationError = validateImportWorkbookFile(selectedFile)
    if (validationError === 'unsupported-type') {
      ElMessage.warning(
        t('tenantPackageImportWizard.unsupportedFileType', { name: selectedFile.name }),
      )
      return false
    }
    if (validationError === 'too-large') {
      ElMessage.warning(t('tenantPackageImportWizard.fileTooLarge', { name: selectedFile.name }))
      return false
    }
    setRawFile(selectedFile)
    return true
  }

  function onWorkbookFile(uploadFile: UploadFile) {
    if (!uploadFile.raw) return
    if (selectWorkbookFile(uploadFile.raw)) return
    uploadRef.value?.clearFiles()
    setRawFile(null)
  }

  function onWorkbookExceed(files: File[]) {
    const selectedFile = files[0] as UploadRawFile | undefined
    if (!selectedFile) return
    uploadRef.value?.clearFiles()
    if (!selectWorkbookFile(selectedFile)) setRawFile(null)
  }

  function clearSelectedFile() {
    if (upLoading.value || applyLoading.value) return
    uploadRef.value?.clearFiles()
    setRawFile(null)
  }

  // 出错行内联编辑:每行一份草稿(按 sheet#rowNo 键),保存调 patch 端点回写 + 重校验
  const rowDrafts = reactive<Record<string, Record<string, string>>>({})
  const guideColumnIndex = shallowRef<Map<string, Map<string, TenantPackageColumnGuide>>>(new Map())
  let guideLoaded = false
  const patchSaving = ref<string | null>(null)
  const showOnlyInvalidSheets = ref(false)
  const guideDrawerVisible = ref(false)
  const selectedScenarios = ref<TenantPackageSampleScenario[]>([])
  function openGuideDrawer() {
    guideDrawerVisible.value = true
  }

  function ensureGuideIndexLoaded() {
    if (guideLoaded) return
    guideLoaded = true
    const req = tenantPackageGuide()
    if (!req || typeof req.then !== 'function') return
    req
      .then((res) => {
        guideColumnIndex.value = indexColumnGuides(res?.sheets ?? [])
      })
      .catch(() => {
        guideLoaded = false
      })
  }

  function rowKeyOf(row: PreviewErrorRow): string {
    return `${row.sheetName}#${row.rowNo}`
  }

  /** 懒初始化该行草稿(从后端 values 拷贝);返回可双向绑定的对象 */
  function draftFor(row: PreviewErrorRow): Record<string, string> {
    const key = rowKeyOf(row)
    if (!rowDrafts[key]) rowDrafts[key] = { ...row.values }
    return rowDrafts[key]
  }

  function resetDraft(row: PreviewErrorRow) {
    rowDrafts[rowKeyOf(row)] = { ...row.values }
  }

  async function saveRow(row: PreviewErrorRow) {
    if (
      !uploadToken.value ||
      applyLoading.value ||
      pvLoading.value ||
      patchSaving.value ||
      writesFrozen.value ||
      !canApplyPackage.value
    )
      return
    const key = rowKeyOf(row)
    const generation = workbookGeneration
    const sequence = ++previewGeneration
    patchSaving.value = key
    try {
      const currentUploadToken = uploadToken.value
      const patchRequest = {
        previewToken: previewToken.value,
        sheetName: row.sheetName,
        rowNo: row.rowNo,
        // 构造修复请求时，draftFor 才按需建立可编辑行副本。
        values: draftFor(row),
      }
      const resp = await tenantPackagePatchRow(currentUploadToken, patchRequest)
      if (generation !== workbookGeneration || sequence !== previewGeneration) return
      // 用重校验后的新预览覆盖,errorRows 随之重算;修好的行会消失
      previewRaw.value = resp as Record<string, unknown>
      delete rowDrafts[key]
      ElMessage.success(t('tenantPackageImportWizard.rowSavedToast'))
    } catch (err: unknown) {
      if (generation !== workbookGeneration || sequence !== previewGeneration) return
      const recovery = await refreshTenantPackagePreviewOnConflict(err, async () => {
        patchSaving.value = null
        await doPreview()
      })
      if (generation !== workbookGeneration) return
      if (recovery === 'refreshed' || recovery === 'refresh-failed') {
        const previewWasRefreshed = recovery === 'refreshed'
        if (previewWasRefreshed) delete rowDrafts[key]
        const recoveryMessageType = previewWasRefreshed ? 'warning' : 'error'
        const recoveryMessageKey = `tenantPackageImportWizard.conflictPreview${previewWasRefreshed ? 'Refreshed' : 'Failed'}`
        ElMessage[recoveryMessageType](t(recoveryMessageKey))
        return
      }
      const fallbackMessage = t('tenantPackageImportWizard.rowSaveFailedToast')
      const displayMessage = userErrorMessage(err, fallbackMessage)
      ElMessage.error(displayMessage)
    } finally {
      if (generation === workbookGeneration) patchSaving.value = null
    }
  }

  const zoneDragover = ref(false)
  function onZoneDragEnter(ev: DragEvent) {
    if (ev.dataTransfer?.types?.includes('Files')) zoneDragover.value = true
  }
  function onZoneDragLeave(ev: DragEvent) {
    // 仅当真正离开 zone(而非进入子元素)时取消高亮
    const related = ev.relatedTarget as Node | null
    if (!related || !(ev.currentTarget as Node).contains(related)) {
      zoneDragover.value = false
    }
  }
  function onZoneDrop(ev: DragEvent) {
    zoneDragover.value = false
    const f = ev.dataTransfer?.files?.[0]
    if (!f) return
    uploadRef.value?.clearFiles()
    if (!selectWorkbookFile(f)) setRawFile(null)
  }

  /** 哪些 sheet 有错。 */
  const failingSheets = computed<Set<string>>(() =>
    collectFailingSheets(sheetStats.value, errorRows.value),
  )

  /** 受影响 = 自己出错 ∪ 任意上游出错(BFS 沿 from→to)。 */
  const affectedSheets = computed<Set<string>>(() => computeAffectedSheets(failingSheets.value))

  /** 仅"被上游影响"(自身没出错,但上游出错了)。 */
  const downstreamAtRisk = computed<string[]>(() =>
    computeDownstreamAtRisk(failingSheets.value, affectedSheets.value),
  )

  function isDownstreamAtRisk(sheetName: string): boolean {
    const normalizedSheetName = normalizeSheetName(sheetName)
    return downstreamAtRisk.value.includes(normalizedSheetName)
  }

  const hasInvalidSheets = computed<boolean>(() =>
    sheetStats.value.some((sheet) => sheet.invalid > 0),
  )

  const displaySheetStats = computed<SheetStats[]>(() => {
    if (!showOnlyInvalidSheets.value) return sheetStats.value
    return sheetStats.value.filter((sheet) => sheet.invalid > 0)
  })

  const nextDisabled = computed<boolean>(
    () =>
      applyLoading.value ||
      step.value >= 2 ||
      (step.value === 0 && !uploadToken.value) ||
      (step.value === 1 && (!previewStats.value || hasBlockingIssues.value)),
  )

  /**
   * I8: issue 表高度自适应:每行 ~36px,base 帧 64;少于 8 条紧凑,多于 8 条限到 480 给出滚动条。
   * 比固定 320 体验更好:少 issue 不空旷,多 issue 滚动条也更长好操作。
   */
  const issueTableMaxHeight = computed<number>(() => {
    const n = errorRows.value.length
    const rowH = 36
    const base = 64
    const estimatedHeight = base + n * rowH
    const heightWithMinimum = Math.max(320, estimatedHeight)
    return Math.min(480, heightWithMinimum)
  })

  /**
   * I9-I12 Apply 阶段状态机:
   *   - applyLoading:进行中(disable button + 全 panel mask)
   *   - applyError:失败的可读错误(alert + retry)
   *   - applyResult:成功的 entity-level breakdown(insert/update 拆分)
   * 三态互斥,resetWizard 一并清。
   */
  const applyLoading = ref(false)
  const applyError = ref<string | null>(null)
  const applyResult = shallowRef<TenantPackageApplyResponse | null>(null)

  useTenantChangeGuard(
    () => {
      const changedRow = Object.entries(rowDrafts).some(([key, draft]) => {
        const original = errorRows.value.find((row) => rowKeyOf(row) === key)
        return !original || JSON.stringify(draft) !== JSON.stringify(original.values)
      })
      return (
        changedRow ||
        (!applyResult.value &&
          !!(file.value || uploadToken.value || previewRaw.value || selectedScenarios.value.length))
      )
    },
    () => [
      file.value,
      uploadToken.value,
      previewRaw.value,
      rowDrafts,
      selectedScenarios.value,
      applyResult.value,
    ],
  )

  /** 把后端 apply 返回的 7 实体 insert/update 拆分,展平成表行 */
  const applyBreakdownRows = computed(() => buildApplyBreakdownRows(applyResult.value))

  const monitoringCountsUnavailable = computed(
    () =>
      applyResult.value !== null &&
      (typeof applyResult.value.jobMonitoringPoliciesApplied !== 'number' ||
        typeof applyResult.value.workflowMonitoringPoliciesApplied !== 'number'),
  )
  const jobMonitoringPoliciesApplied = computed(
    () => applyResult.value?.jobMonitoringPoliciesApplied ?? 0,
  )
  const workflowMonitoringPoliciesApplied = computed(
    () => applyResult.value?.workflowMonitoringPoliciesApplied ?? 0,
  )
  const showApplyNoChanges = computed(
    () =>
      !monitoringCountsUnavailable.value &&
      applyBreakdownRows.value.length === 0 &&
      jobMonitoringPoliciesApplied.value === 0 &&
      workflowMonitoringPoliciesApplied.value === 0,
  )

  function resetWorkbookSession() {
    workbookGeneration += 1
    previewGeneration += 1
    uploadToken.value = ''
    previewRaw.value = null
    applyError.value = null
    applyResult.value = null
    step.value = 0
    upLoading.value = false
    pvLoading.value = false
    wbLoading.value = false
    patchSaving.value = null
    for (const key of Object.keys(rowDrafts)) delete rowDrafts[key]
  }
  watch(file, resetWorkbookSession, { flush: 'sync' })
  watch(
    () => tenant.tenantId,
    () => {
      if (file.value) file.value = null
      else resetWorkbookSession()
      applyLoading.value = false
      exportLoading.value = false
      selectedScenarios.value = []
      uploadRef.value?.clearFiles()
    },
    { flush: 'sync' },
  )

  /** I12 重置向导:回 step 0 + 清掉所有阶段状态,让用户重新走完整流程 */
  function resetWizard() {
    applyLoading.value = false
    if (file.value) file.value = null
    else resetWorkbookSession()
    selectedScenarios.value = []
    uploadRef.value?.clearFiles()
  }

  async function doDownloadTemplate(kind: 'blank' | 'sample') {
    if (tplLoading.value || selectedScenarios.value.length === 0) return
    tplLoading.value = true
    try {
      const scenarios = selectedScenarios.value
      const sample = kind === 'sample'
      const download = sample ? tenantPackageDownloadSampleTemplate : tenantPackageDownloadTemplate
      const blob = await download(scenarios)
      const scenarioName = scenarios.join('-').toLowerCase()
      const fallback = `tenant-package-${sample ? 'sample-' : ''}${scenarioName}.xlsx`
      triggerBlobDownload(blob, resolveDownloadedFilename(blob, fallback))
      ElMessage.success(t('tenantPackageImportWizard.templateDownloadedToast'))
    } finally {
      tplLoading.value = false
    }
  }

  async function doExport() {
    if (exportLoading.value) return
    const scope = exportScope.begin()
    exportLoading.value = true
    try {
      const blob = await tenantPackageExport()
      if (!exportScope.isCurrent(scope)) return
      triggerBlobDownload(blob, resolveDownloadedFilename(blob, 'tenant-package-export.xlsx'))
      ElMessage.success(t('tenantPackageImportWizard.exportedToast'))
    } catch (error) {
      if (exportScope.isCurrent(scope)) throw error
    } finally {
      if (exportScope.isCurrent(scope)) exportLoading.value = false
    }
  }

  async function doUpload() {
    if (!file.value || upLoading.value || applyLoading.value) return
    resetWorkbookSession()
    const generation = workbookGeneration
    const selectedFile = file.value
    upLoading.value = true
    try {
      const res = await tenantPackageUpload(selectedFile)
      if (generation !== workbookGeneration) return
      uploadToken.value = res.uploadToken ?? ''
      if (!uploadToken.value) {
        ElMessage.warning(t('excelMaintenanceWizard.noUploadTokenWarn'))
        return
      }
      step.value = 1
      await doPreview()
    } finally {
      if (generation === workbookGeneration) upLoading.value = false
    }
  }

  async function doPreview() {
    if (!uploadToken.value || applyLoading.value || patchSaving.value) return
    const generation = workbookGeneration
    const sequence = ++previewGeneration
    const currentUploadToken = uploadToken.value
    pvLoading.value = true
    try {
      const data = await tenantPackagePreview(currentUploadToken)
      if (generation !== workbookGeneration || sequence !== previewGeneration) return
      previewRaw.value = data as Record<string, unknown>
      showOnlyInvalidSheets.value = hasInvalidSheets.value
      if (errorRows.value.length > 0) ensureGuideIndexLoaded()
    } finally {
      if (generation === workbookGeneration && sequence === previewGeneration)
        pvLoading.value = false
    }
  }

  async function doDownloadWorkbook() {
    if (!uploadToken.value || wbLoading.value) return
    const generation = workbookGeneration
    const currentUploadToken = uploadToken.value
    wbLoading.value = true
    try {
      const blob = await tenantPackageDownloadPreviewWorkbook(currentUploadToken)
      if (generation !== workbookGeneration) return
      const fallback = `tenant-package-preview-${currentUploadToken}.xlsx`
      triggerBlobDownload(blob, resolveDownloadedFilename(blob, fallback))
      ElMessage.success(t('excelMaintenanceWizard.annotatedDownloadedToast'))
    } finally {
      if (generation === workbookGeneration) wbLoading.value = false
    }
  }

  async function doApply() {
    if (
      !uploadToken.value ||
      !previewToken.value ||
      applyLoading.value ||
      upLoading.value ||
      pvLoading.value ||
      patchSaving.value
    )
      return
    const generation = workbookGeneration
    const currentUploadToken = uploadToken.value
    const currentPreviewToken = previewToken.value
    if (hasBlockingIssues.value) {
      ElMessage.error(t('tenantPackageImportWizard.applyBlockedTitle'))
      return
    }
    // 每次应用尝试都重新确认，避免重试时绕过用户确认。
    applyError.value = null
    try {
      const breakdown = sheetStats.value
        .filter((s: SheetStats) => s.valid > 0)
        .map((s: SheetStats) => `${s.sheetName}: ${s.valid}`)
        .join(' · ')
      const detail = breakdown
        ? t('tenantPackageImportWizard.applyConfirmDetail', {
            n: previewStats.value?.valid ?? 0,
            breakdown,
          })
        : t('tenantPackageImportWizard.applyConfirmText')
      await confirmDanger({
        verb: t('tenantPackageImportWizard.applyConfirmTitle'),
        target: '',
        consequence: t('tenantPackageImportWizard.applyConfirmContext', {
          tenantId: tenant.tenantId,
          fileName: file.value?.name ?? '',
          detail,
        }),
        irreversible: true,
        confirmButtonText: t('tenantPackageImportWizard.applyConfirmYes'),
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return /* 用户取消确认 */
    }
    if (
      generation !== workbookGeneration ||
      currentUploadToken !== uploadToken.value ||
      currentPreviewToken !== previewToken.value
    )
      return
    applyLoading.value = true
    applyError.value = null
    try {
      const res = await tenantPackageApply(currentUploadToken, {
        previewToken: currentPreviewToken,
      })
      if (generation !== workbookGeneration) return
      // 后端 apply 返每实体 insert/update 拆分,放进 applyResult 让 I10 面板展示完整 breakdown
      applyResult.value = res
      ElMessage.success(t('tenantPackageImportWizard.appliedToast'))
    } catch (err: unknown) {
      if (generation !== workbookGeneration) return
      const recovery = await refreshTenantPackagePreviewOnConflict(err, async () => {
        applyLoading.value = false
        await doPreview()
      })
      if (generation !== workbookGeneration) return
      if (recovery !== 'not-conflict') {
        step.value = 1
        const previewWasRefreshed = recovery === 'refreshed'
        const recoveryMessageType = previewWasRefreshed ? 'warning' : 'error'
        const recoveryMessageKey = `tenantPackageImportWizard.conflictPreview${previewWasRefreshed ? 'Refreshed' : 'Failed'}`
        ElMessage[recoveryMessageType](t(recoveryMessageKey))
        return
      }
      applyError.value = userErrorMessage(err, t('tenantPackageImportWizard.applyBlockedTitle'))
    } finally {
      if (generation === workbookGeneration) applyLoading.value = false
    }
  }
</script>

<style scoped src="./TenantPackageImportWizard.css"></style>

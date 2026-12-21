<template>
  <PageContainer>
    <FileSummaryCards
      :summary="summary"
      :active-summary-key="activeSummaryKey"
      @today="applyTodayFilter"
      @status="applyStatusFilter"
    />

    <SectionCard class="workspace-card">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="dateRangeSegmentValue"
            :items="dateRangeSegmentItems"
            :aria-label="t('fileList.bizDate')"
            @update:model-value="onDateRangeSegmentChange"
          />
        </div>
        <div class="workspace-card__bar-right">
          <el-button @click="arrivalGroupsVisible = true">
            {{ t('fileList.arrivalGroupsAction') }}
          </el-button>
          <el-button v-if="canMutateConfig" type="primary" :icon="Upload" @click="openUploadDialog">
            {{ t('fileList.uploadAction') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <ProTable
          :data="rows"
          :loading="tableBlocking"
          :total="total ?? 0"
          pagination-mode="cursor"
          :has-more="fileHasMore"
          :has-prev="hasPrev"
          column-config-id="file-list"
          :column-defs="columnDefs"
          v-model:page="page"
          v-model:page-size="pageSize"
          @change="resetFileCursorAndLoad"
          @cursor-next="nextFilePage"
          @cursor-prev="prevFilePage"
          :error="loadError"
          :on-retry="load"
        >
          <template #query>
            <ListPageQueryBar
              :model="filters"
              :filter-busy="filterBusy"
              :refresh-busy="loading"
              @search="onSearch"
              @reset="reset"
              @refresh="() => runRefresh(load)"
            >
              <el-form-item :label="t('fileList.fileName')">
                <el-input
                  class="query-w-120"
                  v-model="filters.fileName"
                  clearable
                  :placeholder="t('fileList.fileNamePlaceholder')"
                />
              </el-form-item>
              <el-form-item :label="t('fileList.bizDate')">
                <DateRangePresetPicker
                  v-model="bizDateRange"
                  type="daterange"
                  default-preset="7d"
                  hide-preset-select
                />
              </el-form-item>
              <el-form-item :label="t('fileList.bizType')">
                <MetaSelect
                  class="query-w-120"
                  v-model="filters.bizType"
                  clearable
                  filterable
                  :placeholder="t('fileList.bizTypePlaceholder')"
                  :options="bizTypeOptions"
                />
              </el-form-item>
              <el-form-item :label="t('fileList.statusLabel')">
                <MetaSelect
                  class="query-w-120"
                  v-model="filters.fileStatus"
                  clearable
                  filterable
                  enum-key="fileStatus"
                  :placeholder="t('fileList.statusPlaceholder')"
                  :options="fileStatusSelectOptions"
                />
              </el-form-item>
              <el-form-item :label="t('fileList.trace')">
                <TraceIdInput
                  class="query-w-120"
                  v-model="filters.traceId"
                  :go-to="false"
                  :placeholder="t('fileList.tracePlaceholder')"
                />
              </el-form-item>
            </ListPageQueryBar>
          </template>

          <template #empty>
            <ListEmptyState
              :filtered="hasListFilters"
              @reset="reset"
              :title="t('fileList.emptyTitle')"
              :description="t('fileList.emptyDescription')"
              :action-text="t('fileList.emptyGoTemplates')"
              action-to="/files/templates"
            />
          </template>

          <template #default="{ isColVisible }">
            <el-table-column v-if="isColVisible('id')" prop="id" label="ID" width="90" />
            <!-- 照设计 dump 列序:文件名 / 渠道(→业务类型) / 大小(后端无,缺) / 状态 / 到达时间 / 操作 -->
            <!-- 文件名 = mono 强调色可点(点击开详情抽屉,对应 dump scpn accent + cursor:pointer) -->
            <el-table-column
              v-if="isColVisible('fileName')"
              prop="fileName"
              :label="t('fileList.fileName')"
              min-width="240"
            >
              <template #default="{ row }">
                <span class="file-list-value">
                  <span
                    class="cell-link file-name-link"
                    role="link"
                    tabindex="0"
                    @click="openDetail(row as ConsoleFileRecordResponse)"
                    @keydown.enter="openDetail(row as ConsoleFileRecordResponse)"
                  >
                    {{ row.fileName }}
                  </span>
                  <CopyableText v-if="row.fileName" :text="row.fileName" icon-only />
                </span>
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('bizType')"
              prop="bizType"
              :label="t('fileList.bizType')"
              min-width="118"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.bizType" :text="row.bizType" />
              </template>
            </el-table-column>
            <el-table-column
              v-if="isColVisible('bizDate')"
              prop="bizDate"
              :label="t('fileList.bizDate')"
              width="120"
              align="center"
            >
              <template #default="{ row }">
                <span class="cell-mono">{{ row.bizDate }}</span>
              </template>
            </el-table-column>
            <el-table-column
              prop="fileStatus"
              :label="t('fileList.statusLabel')"
              width="120"
              align="center"
            >
              <template #default="{ row }">
                <StatusTag :value="String(row.fileStatus ?? '')" category="file" />
              </template>
            </el-table-column>
            <!-- 到达时间(file_record.createdAt = 文件登记/到达时刻;dump 列名「到达时间」) -->
            <DatetimeColumn
              v-if="isColVisible('createdAt')"
              prop="createdAt"
              :label="t('fileList.colArrivedAt')"
            />
            <el-table-column
              v-if="isColVisible('traceId')"
              prop="traceId"
              :label="t('fileList.trace')"
              width="200"
            >
              <template #default="{ row }">
                <span v-if="row.traceId" class="file-list-value">
                  <router-link
                    class="cell-link"
                    :to="`/observability/trace?traceId=${row.traceId}`"
                  >
                    {{ row.traceId }}
                  </router-link>
                  <CopyableText :text="row.traceId" icon-only />
                </span>
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <!-- 统一遵循 RowActions 折叠规则：3 个及以下平铺，超过 3 个直显 2 项并折叠其余 -->
            <el-table-column
              :label="t('fileList.colActions')"
              width="216"
              align="right"
              fixed="right"
            >
              <template #default="{ row }">
                <RowActions :actions="rowActions(row as ConsoleFileRecordResponse)" />
              </template>
            </el-table-column>
          </template>
        </ProTable>
      </div>
    </SectionCard>

    <FileDetailDrawer v-model:visible="detailVisible" :detail="detail" :is-mobile="isMobile" />
    <ArrivalGroupDrawer v-model:visible="arrivalGroupsVisible" @changed="refreshListAndSummary" />
    <FileAuditDialog v-model:visible="auditVisible" :rows="auditRows" :loading="loading" />

    <FormDialog
      v-model:visible="uploadDialogVisible"
      :title="t('fileList.uploadTitle')"
      size="md"
      :saving="uploading"
      :cancel-text="t('common.close')"
      :submit-text="t('fileList.uploadSubmit')"
      :submit-disabled="!canSubmitManualUpload"
      @submit="submitManualUpload"
    >
      <el-alert
        :title="t('fileList.uploadScope', { tenant: uploadTenantId || tenant.tenantId })"
        type="info"
        :closable="false"
        show-icon
      />
      <el-form label-position="top" class="file-upload-form">
        <el-form-item :label="t('fileList.uploadChannel')" required>
          <el-select
            v-model="uploadChannelCode"
            filterable
            :loading="uploadChannelsLoading"
            :disabled="uploading || uploadTenantId !== tenant.tenantId"
            :placeholder="t('fileList.uploadChannelPlaceholder')"
          >
            <el-option
              v-for="channel in enabledUploadChannels"
              :key="channel.channelCode"
              :label="
                channel.channelName
                  ? `${channel.channelName} (${channel.channelCode})`
                  : channel.channelCode
              "
              :value="channel.channelCode"
            />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('fileList.uploadTarget')">
          <el-select
            v-model="uploadTargetKey"
            clearable
            filterable
            :loading="uploadTargetsLoading"
            :disabled="uploading || uploadTenantId !== tenant.tenantId"
            :placeholder="t('fileList.uploadTargetPlaceholder')"
            @change="onUploadTargetChange"
          >
            <el-option
              v-for="target in uploadTargets"
              :key="uploadTargetKeyFor(target)"
              :label="uploadTargetLabel(target)"
              :value="uploadTargetKeyFor(target)"
            />
          </el-select>
        </el-form-item>
        <template v-if="selectedUploadTarget">
          <el-form-item :label="t('fileList.uploadBizDate')" required>
            <el-date-picker
              v-model="uploadBizDate"
              type="date"
              value-format="YYYY-MM-DD"
              :disabled="uploading || uploadTenantId !== tenant.tenantId"
              :placeholder="t('fileList.uploadBizDatePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('fileList.uploadRequiredFiles')" required>
            <el-input
              v-model="uploadRequiredFilesText"
              type="textarea"
              :rows="2"
              :disabled="uploading || uploadTenantId !== tenant.tenantId"
              :placeholder="t('fileList.uploadRequiredFilesPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('fileList.uploadBundleTemplate')" required>
            <el-select
              v-model="uploadBundleTemplateCode"
              filterable
              :loading="uploadTargetsLoading"
              :disabled="uploading || uploadTenantId !== tenant.tenantId"
              :placeholder="t('fileList.uploadBundleTemplatePlaceholder')"
            >
              <el-option
                v-for="template in enabledUploadTemplates"
                :key="template.templateCode"
                :label="
                  template.templateName
                    ? `${template.templateName} (${template.templateCode})`
                    : template.templateCode
                "
                :value="template.templateCode"
              />
            </el-select>
          </el-form-item>
          <el-alert
            class="file-upload-alert"
            type="info"
            :closable="false"
            show-icon
            :title="t('fileList.uploadGroupHint')"
          />
        </template>
        <el-form-item :label="t('fileList.uploadFile')" required>
          <el-upload
            ref="uploadRef"
            class="file-upload-dropzone"
            drag
            :auto-upload="false"
            :limit="1"
            :show-file-list="false"
            :file-list="uploadFileList"
            :disabled="uploading || uploadTenantId !== tenant.tenantId"
            :on-change="onUploadFileChange"
            :on-exceed="onUploadFileExceed"
            :on-remove="onUploadFileRemove"
          >
            <div class="file-upload-dropzone__inner">
              <Upload :size="20" class="file-upload-dropzone__icon" aria-hidden="true" />
              <span class="file-upload-dropzone__title">{{ t('fileList.uploadChooseFile') }}</span>
            </div>
          </el-upload>
          <div v-if="selectedUploadFile" class="file-upload-selected">
            <FileText :size="15" class="file-upload-selected__icon" aria-hidden="true" />
            <span class="file-upload-selected__name" :title="selectedUploadFile.name">
              {{ selectedUploadFile.name }}
            </span>
            <span class="file-upload-selected__size">
              {{ formatFileSize(selectedUploadFile.size) }}
            </span>
            <el-button
              v-if="!uploading"
              link
              type="info"
              class="file-upload-selected__remove"
              :icon="X"
              :aria-label="t('common.delete')"
              @click="onUploadFileRemove"
            />
          </div>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="uploadChannelsError"
        class="file-upload-alert"
        type="error"
        :closable="false"
        show-icon
        :title="t('fileList.uploadChannelsFailed')"
      />
      <el-alert
        v-if="uploadTargetsError"
        class="file-upload-alert"
        type="error"
        :closable="false"
        show-icon
        :title="t('fileList.uploadTargetsFailed')"
      />
      <el-alert
        v-if="uploadErrorKey"
        class="file-upload-alert"
        type="error"
        :closable="false"
        show-icon
        :title="t(`fileList.${uploadErrorKey}`, { id: uploadErrorFileId ?? '—' })"
      />
      <FileUploadProgressPanel
        :checkpoint="chunkUpload.checkpoint.value"
        :progress="chunkUpload.progress.value"
        :uploading="uploading"
        :paused="chunkUpload.paused.value"
        :format-bytes="formatFileSize"
        @pause="chunkUpload.pause()"
        @resume="submitManualUpload(true)"
        @discard-checkpoint="chunkUpload.discardCheckpoint()"
      />
      <el-alert
        v-if="uploadResult"
        class="file-upload-alert"
        type="success"
        :closable="false"
        show-icon
        :title="
          t('fileList.uploadVerified', {
            id: uploadResult.id,
            name: uploadResult.fileName,
            status: uploadResult.fileStatus,
          })
        "
        :description="uploadStageKey ? t(`fileList.${uploadStageKey}`) : undefined"
      />
      <p v-else-if="uploadStageKey" class="file-upload-stage" role="status">
        {{ t(`fileList.${uploadStageKey}`) }}
      </p>
    </FormDialog>
  </PageContainer>
</template>

<script setup lang="ts">
  import FileDetailDrawer from './components/FileDetailDrawer.vue'
  import ArrivalGroupDrawer from './components/ArrivalGroupDrawer.vue'
  import FileAuditDialog from './components/FileAuditDialog.vue'
  import FileUploadProgressPanel from './FileUploadProgressPanel.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import { computed, onActivated, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { FileText, Upload, X } from '@lucide/vue'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import type { UploadFile, UploadInstance, UploadRawFile, UploadUserFile } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { fileApi } from '@/api/file'
  import { queryFileChannels } from '@/api/fileChannelsQuery'
  import { downloadBlob } from '@/utils/download'
  import { useTenantStore } from '@/stores/tenant'
  import { useRoute } from 'vue-router'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useCursorList } from '@/composables/useCursorList'
  import { createFileListQuery, type FileListQuery } from './fileListQuery'
  import { usePermission } from '@/composables/usePermission'
  import { useResponsive } from '@/composables/useResponsive'

  const route = useRoute()
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import TraceIdInput from '@/components/common/TraceIdInput.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import FileSummaryCards from './components/FileSummaryCards.vue'
  import { validateUploadSession } from './manualUploadSession'
  import { useChunkedFileUploadState } from './useChunkedFileUploadState'
  import DateRangePresetPicker from '@/components/common/DateRangePresetPicker.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { recentBusinessDateRange, todayBusinessDate } from '@/utils/datetime'
  import { createIdempotencyKey } from '@/utils/idempotency'
  import { getMetaBizTypes } from '@/api/meta'
  import { listFileTemplates } from '@/api/system'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import type {
    ConsoleAuditLogResponse,
    ConsoleFileRecordDetailResponse,
    ConsoleFileRecordResponse,
    ConsoleFileChannelResponse,
    ConsoleFileTemplateResponse,
    ConsoleFileSummaryResponse,
    ConsoleFileUploadBindingRequest,
    ConsoleFileUploadTargetResponse,
  } from '@/types/console-api'

  const tenant = useTenantStore()
  const { isMobile } = useResponsive()
  const { canMutateConfig } = usePermission()
  const uploadDialogVisible = ref(false)
  const uploadChannelsLoading = ref(false)
  const uploadTargetsLoading = ref(false)
  const uploadChannelsError = ref(false)
  const uploadTargetsError = ref(false)
  const uploadTenantId = ref('')
  const uploadChannels = ref<ConsoleFileChannelResponse[]>([])
  const uploadTargets = ref<ConsoleFileUploadTargetResponse[]>([])
  const uploadTemplates = ref<ConsoleFileTemplateResponse[]>([])
  const uploadChannelCode = ref('')
  const uploadTargetKey = ref('')
  const uploadBizDate = ref('')
  const uploadRequiredFilesText = ref('')
  const uploadBundleTemplateCode = ref('')
  const uploadRef = ref<UploadInstance>()
  const uploadFileList = ref<UploadUserFile[]>([])
  const selectedUploadFile = ref<File | null>(null)
  const uploading = ref(false)
  const uploadStageKey = ref('')
  const uploadErrorKey = ref('')
  const uploadErrorFileId = ref<number | null>(null)
  const uploadResult = ref<ConsoleFileRecordResponse | null>(null)
  const chunkUpload = useChunkedFileUploadState({
    tenantId: uploadTenantId,
    channelCode: uploadChannelCode,
    targetKey: uploadTargetKey,
    bizDate: uploadBizDate,
    file: selectedUploadFile,
  })
  const enabledUploadChannels = computed(() =>
    uploadChannels.value.filter(
      (row): row is ConsoleFileChannelResponse & { channelCode: string } =>
        row.enabled === true && typeof row.channelCode === 'string' && row.channelCode.length > 0,
    ),
  )
  const enabledUploadTemplates = computed(() =>
    uploadTemplates.value.filter(
      (row): row is ConsoleFileTemplateResponse & { templateCode: string } =>
        row.enabled === true &&
        row.templateType === 'IMPORT' &&
        typeof row.templateCode === 'string' &&
        row.templateCode.length > 0,
    ),
  )
  const selectedUploadTarget = computed(
    () =>
      uploadTargets.value.find((target) => uploadTargetKeyFor(target) === uploadTargetKey.value) ??
      null,
  )
  const uploadRequiredFileNames = computed(() =>
    uploadRequiredFilesText.value
      .split(/[\n,]/)
      .map((name) => name.trim())
      .filter(Boolean),
  )
  const canSubmitManualUpload = computed(() => {
    // 当前文件已完成上传并验证后禁止重复提交同一份文件，避免误点反复生成重复文件记录；
    // 同时阻止 0 字节空文件进入 presignUpload，避免产生无内容的孤儿记录。
    const baseReady =
      canMutateConfig.value &&
      !uploading.value &&
      !uploadResult.value &&
      Boolean(uploadChannelCode.value) &&
      Boolean(selectedUploadFile.value) &&
      (selectedUploadFile.value?.size ?? 0) > 0 &&
      uploadTenantId.value === tenant.tenantId
    if (!baseReady) return false
    if (!selectedUploadTarget.value) return true
    return Boolean(
      uploadBizDate.value &&
      uploadRequiredFileNames.value.includes(selectedUploadFile.value?.name ?? '') &&
      uploadBundleTemplateCode.value &&
      enabledUploadTemplates.value.some(
        (template) => template.templateCode === uploadBundleTemplateCode.value,
      ),
    )
  })
  let uploadChannelRequestSequence = 0

  watch(
    () => tenant.tenantId,
    () => {
      uploadChannelRequestSequence += 1
      uploadChannels.value = []
      uploadTargets.value = []
      uploadTemplates.value = []
      if (uploading.value) return
      uploadDialogVisible.value = false
      uploadTenantId.value = ''
      uploadChannelCode.value = ''
      uploadTargetKey.value = ''
      uploadBizDate.value = ''
      uploadRequiredFilesText.value = ''
      uploadBundleTemplateCode.value = ''
      selectedUploadFile.value = null
      uploadFileList.value = []
    },
    { flush: 'sync' },
  )

  async function openUploadDialog() {
    if (!canMutateConfig.value || !tenant.tenantId) return
    uploadDialogVisible.value = true
    uploadTenantId.value = tenant.tenantId
    uploadChannelCode.value = ''
    uploadTargetKey.value = ''
    uploadBizDate.value = ''
    uploadRequiredFilesText.value = ''
    uploadBundleTemplateCode.value = ''
    uploadFileList.value = []
    selectedUploadFile.value = null
    uploadErrorKey.value = ''
    uploadErrorFileId.value = null
    uploadResult.value = null
    uploadStageKey.value = ''
    chunkUpload.reset()
    uploadChannelsError.value = false
    uploadTargetsError.value = false
    const sequence = ++uploadChannelRequestSequence
    uploadChannelsLoading.value = true
    uploadTargetsLoading.value = true
    try {
      const [channelsResult, targetsResult, templatesResult] = await Promise.allSettled([
        queryFileChannels(uploadTenantId.value),
        fileApi.listManualUploadTargets(uploadTenantId.value),
        listFileTemplates(uploadTenantId.value),
      ])
      if (sequence !== uploadChannelRequestSequence || uploadTenantId.value !== tenant.tenantId)
        return
      if (channelsResult.status === 'fulfilled') uploadChannels.value = channelsResult.value ?? []
      else uploadChannelsError.value = true
      if (targetsResult.status === 'fulfilled') uploadTargets.value = targetsResult.value ?? []
      else uploadTargetsError.value = true
      if (templatesResult.status === 'fulfilled')
        uploadTemplates.value = templatesResult.value ?? []
      else uploadTargetsError.value = true
    } finally {
      if (sequence === uploadChannelRequestSequence) {
        uploadChannelsLoading.value = false
        uploadTargetsLoading.value = false
      }
    }
  }

  function uploadTargetKeyFor(target: ConsoleFileUploadTargetResponse) {
    return `${target.calendarCode}:${target.workflowDefinitionId}:${target.fileGroupCode}`
  }

  function uploadTargetLabel(target: ConsoleFileUploadTargetResponse) {
    return `${target.fileGroupCode} · ${target.workflowCode} · ${target.workflowName}`
  }

  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  watch(uploadChannelCode, () => {
    uploadResult.value = null
    uploadStageKey.value = ''
  })

  function onUploadTargetChange(targetKey: string | undefined) {
    uploadResult.value = null
    uploadStageKey.value = ''
    if (!targetKey) {
      uploadBizDate.value = ''
      uploadRequiredFilesText.value = ''
      uploadBundleTemplateCode.value = ''
      return
    }
    uploadBizDate.value = todayBusinessDate()
    uploadRequiredFilesText.value = selectedUploadFile.value?.name ?? ''
    uploadBundleTemplateCode.value = ''
  }

  function onUploadFileChange(file: UploadFile, files: UploadUserFile[]) {
    uploadFileList.value = files.slice(-1)
    selectedUploadFile.value = file.raw ?? null
    if (selectedUploadTarget.value && !uploadRequiredFilesText.value.trim()) {
      uploadRequiredFilesText.value = file.name
    }
    uploadErrorKey.value = ''
    uploadResult.value = null
    uploadStageKey.value = ''
  }

  function onUploadFileExceed(files: File[]) {
    const nextFile = files[0] as UploadRawFile | undefined
    if (!nextFile) return
    uploadRef.value?.clearFiles()
    uploadRef.value?.handleStart(nextFile)
  }

  function onUploadFileRemove() {
    uploadRef.value?.clearFiles()
    uploadFileList.value = []
    selectedUploadFile.value = null
    uploadResult.value = null
    uploadStageKey.value = ''
  }

  async function submitManualUpload(skipConfirm = false) {
    const selectedFile = selectedUploadFile.value
    const channelCode = uploadChannelCode.value
    const tenantId = uploadTenantId.value
    const target = selectedUploadTarget.value
    if (
      !canSubmitManualUpload.value ||
      !selectedFile ||
      !channelCode ||
      tenantId !== tenant.tenantId
    )
      return
    const binding: ConsoleFileUploadBindingRequest | undefined = target
      ? {
          calendarCode: target.calendarCode,
          workflowDefinitionId: target.workflowDefinitionId,
          fileGroupCode: target.fileGroupCode,
          bizDate: uploadBizDate.value,
          requiredFileNames: uploadRequiredFileNames.value,
          bundleTemplateCode: uploadBundleTemplateCode.value,
        }
      : undefined
    const targetKey = uploadTargetKey.value
    const confirmed = skipConfirm
      ? true
      : await ElMessageBox.confirm(
          t('fileList.uploadConfirmText', {
            name: selectedFile.name,
            channel: channelCode,
            target: target
              ? `${target.fileGroupCode} / ${uploadBizDate.value}`
              : t('fileList.uploadTargetNone'),
          }),
          t('fileList.uploadConfirmTitle'),
          {
            type: 'warning',
            confirmButtonText: t('common.confirm'),
            cancelButtonText: t('common.cancel'),
          },
        ).then(
          () => true,
          () => false,
        )
    if (
      !confirmed ||
      tenantId !== tenant.tenantId ||
      selectedUploadFile.value !== selectedFile ||
      uploadChannelCode.value !== channelCode ||
      uploadTargetKey.value !== targetKey
    )
      return
    uploading.value = true
    uploadErrorKey.value = ''
    uploadErrorFileId.value = null
    uploadResult.value = null
    const existingCheckpoint = chunkUpload.checkpoint.value
    const resumed = existingCheckpoint !== null && existingCheckpoint.tenantId === tenantId
    let fileId: number | null = resumed ? existingCheckpoint.fileId : null
    try {
      if (fileId == null) {
        uploadStageKey.value = 'uploadStageCreating'
        const session = await fileApi.presignUpload(
          tenantId,
          channelCode,
          selectedFile.name,
          createIdempotencyKey(),
          binding,
        )
        fileId = session.fileId
        uploadErrorFileId.value = fileId
        if (!validateUploadSession(session, tenantId)) throw new Error('invalid upload session')
        if (chunkUpload.shouldUseChunkedUpload(selectedFile.size)) {
          chunkUpload.persistCheckpoint(fileId, selectedFile, tenantId)
        }
      } else {
        uploadErrorFileId.value = fileId
      }

      uploadStageKey.value = 'uploadStageTransferring'
      await chunkUpload.transferFileContent({
        file: selectedFile,
        fileId,
        tenantId,
        resumed,
        createIdempotencyKey,
        onMerging: () => {
          uploadStageKey.value = 'uploadStageMerging'
        },
      })

      uploadStageKey.value = 'uploadStageConfirming'
      await fileApi.confirmFileArrival(fileId, tenantId, createIdempotencyKey())

      uploadStageKey.value = 'uploadStageVerifying'
      const reread = await fileApi.list({
        tenantId,
        fileId: String(fileId),
        page: 1,
        pageSize: 15,
      })
      const persisted = reread.records.find((record) => record.id === fileId)
      if (!persisted) throw new Error('uploaded file record was not visible after confirmation')
      chunkUpload.clearCurrentCheckpoint()
      uploadResult.value = persisted
      uploadStageKey.value = binding ? 'uploadStageGroupComplete' : 'uploadStageComplete'
      if (tenantId === tenant.tenantId) refreshListAndSummary()
    } catch (error) {
      if (chunkUpload.isPausedError(error)) {
        uploadStageKey.value = 'uploadStagePaused'
        return
      }
      uploadStageKey.value = ''
      if (fileId == null) uploadErrorKey.value = 'uploadSessionUnknown'
      else uploadErrorKey.value = 'uploadStepUnconfirmed'
      uploadErrorFileId.value = fileId
    } finally {
      uploading.value = false
    }
  }

  // 列设置:状态/操作列始终显示;工程字段(ID/Trace)默认隐藏。
  // 到达时间(createdAt)照设计 dump 是主表列,默认显示。
  const columnDefs = computed(() => [
    { key: 'id', label: 'ID', defaultHidden: true },
    { key: 'fileName', label: t('fileList.fileName') },
    { key: 'bizType', label: t('fileList.bizType') },
    { key: 'bizDate', label: t('fileList.bizDate') },
    { key: 'createdAt', label: t('fileList.colArrivedAt') },
    { key: 'traceId', label: t('fileList.trace'), defaultHidden: true },
  ])

  const {
    loading,
    error: loadError,
    rows,
    total,
    pageNo: page,
    pageSize,
    hasMore: fileHasMore,
    hasPrev,
    setQuery,
    reset: resetFileCursor,
    applyResult: applyFileResult,
    nextPage: advanceFilePage,
    prevPage: rewindFilePage,
    load: loadCursor,
  } = useCursorList<ConsoleFileRecordResponse, FileListQuery>({
    initialQuery: createFileListQuery(),
    initialPageSize: 15,
  })
  const { filterBusy, tableBlocking, runSearch, runReset, runRefresh } =
    useListFilterFeedback(loading)
  // 汇总、业务类型各用独立请求作用域，旧租户或旧请求迟到不得覆盖新结果
  const summaryRequestScope = useTenantRequestScope()
  const bizTypeRequestScope = useTenantRequestScope()
  const detailVisible = ref(false)
  const arrivalGroupsVisible = ref(false)
  const auditVisible = ref(false)
  const detail = ref<ConsoleFileRecordDetailResponse | null>(null)
  const auditRows = ref<ConsoleAuditLogResponse[]>([])
  // 列表筛选默认锚到「近 7 天 + 全部状态」:文件 bizDate 多为 T-1 及更早,默认只看
  // "今天单日"(start==end)常空屏(当天尚无文件到达时尤甚)。近 7 天更贴合运维诉求;
  // 需精确单日用户自行收窄。
  function recentRange(days = 7): [string, string] {
    return recentBusinessDateRange(days)
  }
  const initialBizRange = recentRange()
  const bizDateRange = ref<[string, string] | null>(initialBizRange)
  const dateRangeSegmentValue = computed(() => {
    const r = bizDateRange.value
    if (!r || !r[0] || !r[1]) return 'all'
    const today = todayBusinessDate()
    if (r[0] === today && r[1] === today) return 'today'
    const r7 = recentRange(7)
    if (r[0] === r7[0] && r[1] === r7[1]) return '7d'
    const r30 = recentRange(30)
    if (r[0] === r30[0] && r[1] === r30[1]) return '30d'
    return 'custom'
  })
  const dateRangeSegmentItems = computed<StatusSegmentItem[]>(() => [
    { value: 'today', label: t('dateRangePicker.today'), tone: 'info' },
    { value: '7d', label: t('dateRangePicker.last7d'), tone: 'neutral' },
    { value: '30d', label: t('dateRangePicker.last30d'), tone: 'neutral' },
    { value: 'all', label: t('common.all'), tone: 'muted' },
  ])
  function onDateRangeSegmentChange(next: string) {
    if (next === 'today') {
      const today = todayBusinessDate()
      bizDateRange.value = [today, today]
    } else if (next === '7d') {
      bizDateRange.value = recentRange(7)
    } else if (next === '30d') {
      bizDateRange.value = recentRange(30)
    } else {
      bizDateRange.value = null
    }
    void onSearch()
  }
  // 接受深链 ?fileId=xxx / ?traceId=xxx 跳入,自动套用筛选
  const initialFileId = (route.query.fileId as string) || ''
  const initialTraceId = (route.query.traceId as string) || ''
  const filters = reactive({
    tenantId: tenant.tenantId,
    fileStatus: '',
    bizType: '',
    fileName: '',
    traceId: initialTraceId,
    fileId: initialFileId,
    startDate: initialBizRange[0],
    endDate: initialBizRange[1],
    arrivalToday: false,
  })
  setQuery({ ...filters })
  // 行操作:可写角色 5 项按 RowActions 规则直显 2 项 + 3 项折进“更多”；只读角色 3 项直接平铺
  function rowActions(row: ConsoleFileRecordResponse): RowAction[] {
    const actions: RowAction[] = [
      {
        key: 'detail',
        label: t('fileList.actionDetail'),
        primary: true,
        onClick: () => openDetail(row),
      },
      { key: 'audit', label: t('fileList.actionAudit'), onClick: () => openAudit(row) },
      { key: 'download', label: t('fileList.actionDownload'), onClick: () => downloadFile(row) },
    ]
    if (canMutateConfig.value) {
      actions.push({
        key: 'redispatch',
        label: t('fileList.actionRedispatch'),
        divided: true,
        onClick: () => redispatchFile(row),
      })
      actions.push({
        key: 'archive',
        label: t('fileList.actionArchive'),
        danger: true,
        onClick: () => archiveFile(row),
      })
    }
    return actions
  }

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const fileStatusSelectOptions = computed(() => pickMetaEnumGroup(metaEnums.value, 'fileStatus'))

  const bizTypeOptions = ref<{ value: string; label: string }[]>([])

  async function loadBizTypes() {
    const scope = bizTypeRequestScope.begin()
    if (!scope.tenantId) return
    try {
      const options = await getMetaBizTypes(scope.tenantId)
      if (!bizTypeRequestScope.isCurrent(scope)) return
      bizTypeOptions.value = options
    } catch {
      if (!bizTypeRequestScope.isCurrent(scope)) return
      bizTypeOptions.value = []
    }
  }

  // 领域汇总卡:今日到达 / 待处理(RECEIVED) / 已处理(LOADED) / 失败(FAILED)。
  const summary = ref<ConsoleFileSummaryResponse | null>(null)

  async function loadSummary() {
    const scope = summaryRequestScope.begin()
    if (!scope.tenantId) return
    try {
      const next = await fileApi.summary(scope.tenantId)
      if (!summaryRequestScope.isCurrent(scope)) return
      summary.value = next
    } catch {
      if (!summaryRequestScope.isCurrent(scope)) return
      summary.value = null
    }
  }

  // 当前筛选命中哪张卡(用于高亮激活态)。
  const activeSummaryKey = computed(() => {
    if (filters.fileStatus === 'RECEIVED') return 'RECEIVED'
    if (filters.fileStatus === 'LOADED') return 'LOADED'
    if (filters.fileStatus === 'FAILED') return 'FAILED'
    const todaySummaryIsActive = !filters.fileStatus && filters.arrivalToday
    if (todaySummaryIsActive) {
      return 'today'
    }
    return ''
  })

  // 点状态卡:套用状态筛选并清日期锚(汇总为租户全量,清日期才与卡上数字口径一致);
  // 再次点同一张 = 取消,恢复默认近 7 天。
  function applyStatusFilter(status: string) {
    return runSearch(async () => {
      const active = filters.fileStatus === status
      filters.arrivalToday = false
      filters.fileStatus = active ? '' : status
      if (active) {
        const r = recentRange()
        filters.startDate = r[0]
        filters.endDate = r[1]
        bizDateRange.value = r
      } else {
        filters.startDate = ''
        filters.endDate = ''
        bizDateRange.value = null
      }
      page.value = 1
      resetFileCursor()
      await load()
    })
  }

  // 点「今日到达」:按服务端时区的到达日筛选并清业务日期;再次点恢复默认近 7 天。
  function applyTodayFilter() {
    return runSearch(async () => {
      if (activeSummaryKey.value === 'today') {
        filters.arrivalToday = false
        const r = recentRange()
        filters.startDate = r[0]
        filters.endDate = r[1]
        bizDateRange.value = r
      } else {
        filters.fileStatus = ''
        filters.startDate = ''
        filters.endDate = ''
        bizDateRange.value = null
        filters.arrivalToday = true
      }
      page.value = 1
      resetFileCursor()
      await load()
    })
  }

  async function load() {
    // 每次请求前冻结当前筛选，翻页与刷新沿用最近一次生效条件
    setQuery({ ...filters })
    return loadCursor(
      (ctx) =>
        fileApi.list({
          ...ctx.query,
          // 使用本次请求开始时的租户快照，避免切换租户后仍带入旧筛选值
          tenantId: ctx.tenantId,
          page: ctx.pageNo,
          pageSize: ctx.pageSize,
          cursor: ctx.cursor,
        }),
      (pr) => {
        applyFileResult({
          rows: pr.records,
          total: pr.total,
          nextCursor: pr.nextCursor ?? null,
          hasMore: Boolean(pr.hasMore),
        })
      },
    )
  }

  async function resetFileCursorAndLoad() {
    resetFileCursor()
    await load()
  }

  async function nextFilePage() {
    if (!advanceFilePage()) return
    await load()
  }

  async function prevFilePage() {
    if (!rewindFilePage()) return
    await load()
  }

  function onSearch() {
    return runSearch(async () => {
      // traceId 是全局唯一键,搜它时清掉默认的今日日期锚定——否则别的业务日的文件被日期挡掉
      // 搜不到(与实例列表 JobInstanceList 同款修复)。
      if (filters.traceId?.trim()) {
        filters.arrivalToday = false
        filters.startDate = ''
        filters.endDate = ''
        bizDateRange.value = null
      }
      page.value = 1
      resetFileCursor()
      await load()
    })
  }

  // 状态 / 业务类型 / 文件名 / 链路 / 文件 ID / 今日到达任一生效时，空表是筛选造成的
  const hasListFilters = computed(() =>
    Boolean(
      filters.fileStatus ||
      filters.bizType ||
      filters.fileName ||
      filters.traceId ||
      filters.fileId ||
      filters.arrivalToday,
    ),
  )

  function reset() {
    return runReset(async () => {
      const t = recentRange()
      filters.tenantId = tenant.tenantId
      filters.fileStatus = ''
      filters.bizType = ''
      filters.fileName = ''
      filters.traceId = ''
      filters.fileId = ''
      filters.arrivalToday = false
      filters.startDate = t[0]
      filters.endDate = t[1]
      bizDateRange.value = t
      page.value = 1
      resetFileCursor()
      await load()
    })
  }

  async function openDetail(row: ConsoleFileRecordResponse) {
    detail.value = await fileApi.detail(row.id, row.tenantId ?? tenant.tenantId)
    detailVisible.value = true
  }

  function refreshListAndSummary() {
    void load().catch(() => undefined)
    void loadSummary()
  }

  async function openAudit(row: ConsoleFileRecordResponse) {
    auditRows.value = await fileApi.audit(row.id, row.tenantId ?? tenant.tenantId)
    auditVisible.value = true
  }

  async function downloadFile(row: ConsoleFileRecordResponse) {
    try {
      const res = await fileApi.download(row.id, row.tenantId ?? tenant.tenantId)
      downloadBlob(res.data as Blob, row.fileName || `file-${row.id}`)
    } catch {
      ElMessage.error(t('fileList.downloadFail'))
    }
  }

  async function redispatchFile(row: ConsoleFileRecordResponse) {
    try {
      await ElMessageBox.confirm(
        t('fileList.redispatchConfirm', { id: row.id, name: row.fileName }),
        t('fileList.redispatchTitle'),
        {
          type: 'warning',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      await fileApi.redispatch({ tenantId: row.tenantId ?? tenant.tenantId, fileId: row.id })
      ElMessage.success(t('fileList.redispatchSuccess'))
      await load()
      void loadSummary()
    } catch {
      /* cancel */
    }
  }

  async function archiveFile(row: ConsoleFileRecordResponse) {
    try {
      await confirmDanger({
        verb: t('fileList.archiveVerb'),
        target: t('fileList.archiveTarget', { name: row.fileName }),
        consequence: t('fileList.archiveConsequence'),
        irreversible: false,
      })
      await fileApi.archive({ tenantId: row.tenantId ?? tenant.tenantId, fileId: row.id })
      ElMessage.success(t('fileList.archiveSuccess'))
      await load()
      void loadSummary()
    } catch {
      /* cancel */
    }
  }

  watch(bizDateRange, (value) => {
    if (value) filters.arrivalToday = false
    filters.startDate = value?.[0] ?? ''
    filters.endDate = value?.[1] ?? ''
  })

  function syncTraceFromRoute() {
    if (route.path && route.path !== '/files/list') return
    const nextTrace = typeof route.query.traceId === 'string' ? route.query.traceId.trim() : ''
    const nextFileId = typeof route.query.fileId === 'string' ? route.query.fileId.trim() : ''
    if (!nextTrace && !nextFileId) return
    if (nextTrace === filters.traceId && nextFileId === filters.fileId) return
    filters.traceId = nextTrace
    filters.fileId = nextFileId
    filters.arrivalToday = false
    filters.startDate = ''
    filters.endDate = ''
    bizDateRange.value = null
    void resetFileCursorAndLoad()
  }

  onActivated(syncTraceFromRoute)
  watch(() => [route.path, route.query.traceId, route.query.fileId], syncTraceFromRoute)

  useTenantReload(() => {
    // 切租户时同步筛选租户，清空当前/下一页/历史游标并回到第一页
    const tenantId = tenant.tenantId
    filters.tenantId = tenantId
    resetFileCursor()
    void load()
    void loadBizTypes()
    void loadSummary()
  })
</script>

<style scoped src="./FileList.css"></style>

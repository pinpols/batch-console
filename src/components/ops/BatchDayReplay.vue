<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'replay-embedded': embedded }">
    <!-- 统一单卡 Tab 工作台：独立路由套 workspace-card，内嵌批次日页签时复用外层卡片容器 -->
    <div
      :class="
        embedded
          ? 'replay-workbench replay-workbench--embedded'
          : 'workspace-card workspace-card--flat-body replay-workbench'
      "
    >
      <div :class="embedded ? 'replay-workbench--embedded__body' : 'workspace-card__body'">
        <div v-if="!embedded" class="hub-tabs-shell hub-tabs-shell--wide-actions">
          <div v-if="activeTab !== 'versions'" class="hub-tabs-shell__actions">
            <el-button :icon="Refresh" :loading="loadingDetail" @click="reloadCurrent">
              {{ t('common.refresh') }}
            </el-button>
            <el-button :disabled="writesFrozen" @click="openRangeDrawer">
              {{ t('batchDayReplay.rangeSubmitBtn') }}
            </el-button>
            <el-button
              type="primary"
              :icon="Plus"
              :disabled="writesFrozen"
              @click="openSubmitDrawer"
            >
              {{ t('batchDayReplay.submitBtn') }}
            </el-button>
          </div>
          <el-tabs v-model="activeTab" class="pill-tabs pill-tabs--nav-only replay-workbench__tabs">
            <el-tab-pane name="sessions">
              <template #label>
                <span class="pill-tab-label">
                  <span>{{ t('batchDayReplay.tabSessions') }}</span>
                  <span class="pill-tab-count">{{ sessions.length }}</span>
                </span>
              </template>
            </el-tab-pane>
            <el-tab-pane name="operations">
              <template #label>
                <span class="pill-tab-label">
                  <span>{{ t('batchDayReplay.tabOperations') }}</span>
                  <span class="pill-tab-count">{{ operations.length }}</span>
                </span>
              </template>
            </el-tab-pane>
            <el-tab-pane :label="t('batchDayReplay.tabVersions')" name="versions" />
          </el-tabs>
        </div>

        <div v-else-if="activeTab !== 'versions'" class="replay-subbar">
          <StatusSegment
            role-mode="tablist"
            :model-value="activeTab"
            :items="replayTabItems"
            :aria-label="t('batchDayReplay.tabSessions')"
            @update:model-value="onReplayTabSelect"
          />
          <div class="replay-subbar__actions button-row--gap">
            <el-button size="small" :disabled="writesFrozen" @click="openRangeDrawer">
              {{ t('batchDayReplay.rangeSubmitBtn') }}
            </el-button>
            <el-button
              size="small"
              type="primary"
              :icon="Plus"
              :disabled="writesFrozen"
              @click="openSubmitDrawer"
            >
              {{ t('batchDayReplay.submitBtn') }}
            </el-button>
            <span class="replay-subbar__sep" aria-hidden="true" />
            <el-button
              size="small"
              class="query-icon-btn"
              :icon="Refresh"
              :loading="loadingDetail"
              :title="t('common.refresh')"
              :aria-label="t('common.refresh')"
              @click="reloadCurrent"
            />
          </div>
        </div>

        <div :class="embedded ? 'subview-table-pane' : 'workspace-card__panel subview-table-pane'">
          <template v-if="activeTab === 'sessions'">
            <div v-if="historyUnavailable" class="replay-pane-notice">
              <el-tag size="small" type="info" effect="plain">
                {{ t('batchDayReplay.historyUnavailableTag') }}
              </el-tag>
            </div>
            <el-alert
              v-if="historyUnavailable"
              type="info"
              :closable="false"
              show-icon
              class="replay-compat-alert"
            >
              <template #title>{{ t('batchDayReplay.historyUnavailableTitle') }}</template>
              <template #default>{{ t('batchDayReplay.historyUnavailableBody') }}</template>
            </el-alert>
            <BatchDayReplaySessionsTable
              :sessions="pagedSessions.records"
              :loading="loadingSessions"
              :history-unavailable="historyUnavailable"
              :writes-frozen="writesFrozen"
              :scope-label="replayScopeLabel"
              :scope-tag-type="scopeTagType"
              :status-tag-type="statusTagType"
              :progress-pct="progressPct"
              :progress-status="progressStatus"
              @open-detail="openDetail"
              @submit="openSubmitDrawer"
            />
            <TablePagerBar
              v-model:page="sessionPage"
              v-model:page-size="sessionPageSize"
              :total="pagedSessions.total"
              @update:page-size="sessionPage = 1"
            />
          </template>

          <template v-else-if="activeTab === 'operations'">
            <BatchDayReplayOperationsTable
              :operations="pagedOperations.records"
              :loading="loadingOperations"
              :scope-label="replayScopeLabel"
              :status-tag-type="statusTagType"
              :progress-pct="operationProgressPct"
              @open-operation="openOperation"
            />
            <TablePagerBar
              v-model:page="operationPage"
              v-model:page-size="operationPageSize"
              :total="pagedOperations.total"
              @update:page-size="operationPage = 1"
            />
          </template>

          <ResultVersionGovernancePanel v-else embedded>
            <template v-if="embedded" #leading>
              <div class="subview-leading">
                <StatusSegment
                  role-mode="tablist"
                  :model-value="activeTab"
                  :items="replayTabItems"
                  :aria-label="t('batchDayReplay.tabVersions')"
                  @update:model-value="onReplayTabSelect"
                />
                <span class="subview-leading__sep" aria-hidden="true" />
              </div>
            </template>
          </ResultVersionGovernancePanel>
        </div>
      </div>
    </div>

    <FormDrawer
      v-model:visible="rangeDrawerOpen"
      :title="t('batchDayReplay.rangeSubmitTitle')"
      size="lg"
      :saving="rangeSubmitting"
    >
      <p class="replay-flow-hint">{{ t('batchDayReplay.submitFlowHint') }}</p>
      <el-form label-position="top" @submit.prevent>
        <FormSection :title="t('batchDayReplay.sectionTarget')" :columns="2">
          <el-form-item
            :class="{ 'form-block__full': rangeForm.executionMode !== 'DRY_RUN' }"
            :label="t('batchDayReplay.fieldMode')"
            required
          >
            <el-segmented
              v-model="rangeForm.executionMode"
              :options="[
                { label: t('batchDayReplay.modeReplay'), value: 'REPLAY' },
                { label: t('batchDayReplay.modeDryRun'), value: 'DRY_RUN' },
              ]"
            />
          </el-form-item>
          <el-form-item
            v-if="rangeForm.executionMode === 'DRY_RUN'"
            :label="t('batchDayReplay.fieldCandidateSource')"
            required
          >
            <el-segmented
              v-model="rangeForm.candidateSource"
              :options="[
                { label: t('batchDayReplay.sourceExisting'), value: 'EXISTING_INSTANCES' },
                { label: t('batchDayReplay.sourcePlan'), value: 'SCHEDULE_PLAN' },
              ]"
            />
          </el-form-item>
          <el-form-item :label="t('batchDayReplay.fieldCalendar')" required>
            <el-input v-model="rangeForm.calendarCode" />
          </el-form-item>
          <el-form-item
            class="form-block__full"
            :label="t('batchDayReplay.fieldDateRange')"
            required
          >
            <el-date-picker
              v-model="rangeDates"
              type="daterange"
              value-format="YYYY-MM-DD"
              class="query-w-full"
            />
          </el-form-item>
          <el-form-item class="form-block__full" :label="t('batchDayReplay.fieldScope')" required>
            <el-radio-group v-model="rangeForm.scope" class="replay-scope-group">
              <el-radio value="ALL">{{ t('batchDayReplay.scopeAll') }}</el-radio>
              <el-radio v-if="rangeForm.candidateSource !== 'SCHEDULE_PLAN'" value="ALL_FAILED">
                {{ t('batchDayReplay.scopeAllFailed') }}
              </el-radio>
              <el-radio value="SUBSET_JOB_CODES">{{
                t('batchDayReplay.scopeSubsetJobCodes')
              }}</el-radio>
              <el-radio v-if="rangeForm.executionMode !== 'DRY_RUN'" value="OUTPUTS_ONLY">
                {{ t('batchDayReplay.scopeOutputsOnly') }}
              </el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item
            class="form-block__full"
            v-if="rangeForm.scope === 'SUBSET_JOB_CODES'"
            :label="t('batchDayReplay.fieldJobCodes')"
            required
          >
            <el-select
              v-model="selectedRangeJobCodes"
              class="query-w-full"
              multiple
              filterable
              collapse-tags
              :loading="loadingJobCodes"
              :placeholder="t('batchDayReplay.jobCodePickerPlaceholder')"
            >
              <el-option v-for="code in jobCodeOptions" :key="code" :label="code" :value="code" />
            </el-select>
          </el-form-item>
          <el-form-item
            class="form-block__full"
            v-if="rangeForm.scope === 'OUTPUTS_ONLY'"
            :label="t('batchDayReplay.fieldVersionIds')"
            required
          >
            <RangeOutputVersionPicker
              v-if="rangeDrawerOpen"
              :dates="rangeDates"
              :jobs="jobCodeOptions"
              @add="addRangeVersion"
            />
            <el-input
              v-model="rangeVersionIdsText"
              type="textarea"
              :rows="3"
              :placeholder="t('batchDayReplay.rangeVersionIdsHint')"
            />
          </el-form-item>
        </FormSection>
        <FormSection
          :title="t('batchDayReplay.sectionPolicy')"
          :columns="rangeForm.executionMode === 'DRY_RUN' ? 1 : 2"
        >
          <el-form-item
            v-if="rangeForm.executionMode !== 'DRY_RUN'"
            :label="t('batchDayReplay.fieldResultPolicy')"
          >
            <el-select v-model="rangeForm.resultPolicy" class="query-w-full">
              <el-option
                :label="t('batchDayReplay.resultPolicyCreateNewVersion')"
                value="CREATE_NEW_VERSION"
              />
              <el-option :label="t('batchDayReplay.resultPolicyKeepBoth')" value="KEEP_BOTH" />
              <el-option
                :label="t('batchDayReplay.resultPolicyManualConfirmEffective')"
                value="MANUAL_CONFIRM_EFFECTIVE"
              />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('batchDayReplay.fieldConfigPolicy')">
            <el-select v-model="rangeForm.configVersionPolicy" class="query-w-full">
              <el-option
                :label="t('batchDayReplay.configPolicyUseOriginal')"
                value="USE_ORIGINAL_CONFIG"
              />
              <el-option
                :label="t('batchDayReplay.configPolicyUseLatest')"
                value="USE_LATEST_CONFIG"
              />
              <el-option
                :label="t('batchDayReplay.configPolicyUseSpecified')"
                value="USE_SPECIFIED_VERSION"
              />
            </el-select>
          </el-form-item>
          <el-form-item
            v-if="rangeForm.configVersionPolicy === 'USE_SPECIFIED_VERSION'"
            :label="t('batchDayReplay.fieldConfigVersion')"
            required
          >
            <el-input-number v-model="rangeForm.configVersion" :min="1" controls-position="right" />
          </el-form-item>
        </FormSection>
        <FormSection :title="t('batchDayReplay.sectionApproval')">
          <el-form-item :label="t('batchDayReplay.fieldReason')" required>
            <el-input v-model="rangeForm.reason" type="textarea" :rows="3" />
          </el-form-item>
          <el-form-item :label="t('batchDayReplay.fieldAutoApprove')">
            <el-switch v-model="rangeForm.autoApprove" />
          </el-form-item>
        </FormSection>
      </el-form>
      <el-alert v-if="rangePreview" type="info" :closable="false" class="preview-panel">
        <template #title>{{
          t('batchDayReplay.rangePreviewSummary', {
            days: rangePreview.days.length,
            candidates: rangePreview.totalCandidateCount,
          })
        }}</template>
        <p v-if="isCurrentRangePreview && rangeForm.scope === 'OUTPUTS_ONLY'">
          {{ t('batchDayReplay.fieldVersionIds') }}: {{ rangeVersionIdsText }}
        </p>
        <el-table :data="rangePreview.days" size="small" max-height="300">
          <el-table-column prop="bizDate" :label="t('batchDayReplay.colBizDate')" width="120" />
          <el-table-column :label="t('batchDayReplay.colStatus')" min-width="170">
            <template #default="{ row }">
              {{
                te(`batchDayReplay.rangeDisposition.${row.disposition}`)
                  ? t(`batchDayReplay.rangeDisposition.${row.disposition}`)
                  : row.disposition
              }}
            </template>
          </el-table-column>
          <el-table-column
            prop="candidateCount"
            :label="t('batchDayReplay.rangeCandidates')"
            width="120"
            align="right"
          />
        </el-table>
      </el-alert>
      <template #footer>
        <StepActionFooter
          :preview-text="t('batchDayReplay.previewBtn')"
          :submit-text="t('batchDayReplay.submitConfirm')"
          :preview-loading="rangePreviewing"
          :preview-disabled="rangeSubmitting"
          :submit-loading="rangeSubmitting"
          :submit-disabled="!isCurrentRangePreview || !rangePreview?.totalCandidateCount"
          :hint="rangeSubmitHint"
          :show-cancel="false"
          @preview="previewRange"
          @submit="submitRange"
        />
      </template>
    </FormDrawer>

    <DetailDrawer
      v-model:visible="operationDrawerOpen"
      :title="t('batchDayReplay.operationDetailTitle')"
      size="660px"
    >
      <ReplayStatusSummary v-if="currentOperation" :record="currentOperation" />
      <el-descriptions v-if="currentOperation" :column="1" border>
        <el-descriptions-item :label="t('batchDayReplay.colId')">{{
          currentOperation.id
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.operationRange')"
          >{{ currentOperation.fromDate }} –
          {{ currentOperation.throughDate }}</el-descriptions-item
        >
        <el-descriptions-item :label="t('batchDayReplay.colStatus')">{{
          te(`batchDayReplay.statusLabels.${currentOperation.status}`)
            ? t(`batchDayReplay.statusLabels.${currentOperation.status}`)
            : currentOperation.status
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.colProgress')"
          >{{ currentOperation.succeededCount }} / {{ currentOperation.totalCount }} ({{
            currentOperation.failedCount
          }}
          {{ t('batchDayReplay.colFailed') }})</el-descriptions-item
        >
        <el-descriptions-item :label="t('batchDayReplay.colRequestedBy')">{{
          currentOperation.requestedBy
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('batchDayReplay.fieldApprovedBy')">{{
          currentOperation.approvedBy || '—'
        }}</el-descriptions-item>
      </el-descriptions>
      <h4>{{ t('batchDayReplay.operationDays') }}</h4>
      <el-table
        :data="operationSessions"
        v-loading="loadingOperationSessions"
        row-key="id"
        size="small"
      >
        <el-table-column :label="t('batchDayReplay.colDate')" prop="bizDate" width="120" />
        <el-table-column :label="t('batchDayReplay.colStatus')" prop="status" width="150" />
        <el-table-column :label="t('batchDayReplay.colProgress')" min-width="160">
          <template #default="{ row }">
            {{ row.succeededCount ?? '—' }} / {{ row.totalCount ?? '—' }}
            <span class="cell-mute"
              >({{ row.failedCount ?? '—' }} {{ t('batchDayReplay.colFailed') }})</span
            >
          </template>
        </el-table-column>
        <el-table-column :label="t('common.actions')" width="124" fixed="right">
          <template #default="{ row }">
            <el-button
              size="small"
              plain
              type="primary"
              :icon="Eye"
              @click="openChildSession(row as BatchDayReplaySession)"
            >
              {{ t('batchDayReplay.viewDaySession') }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="refreshOperation">{{ t('common.refresh') }}</el-button>
        <el-button
          v-if="canApproveOperation"
          type="success"
          :loading="operationActing"
          @click="approveOperation"
        >
          {{ t('batchDayReplay.approveBtn') }}
        </el-button>
        <el-button
          v-if="canCancelOperation"
          type="danger"
          plain
          :loading="operationActing"
          @click="cancelOperation"
        >
          {{ t('batchDayReplay.cancelBtn') }}
        </el-button>
      </template>
    </DetailDrawer>

    <!-- 提交工作台弹层：宽屏左右两栏对照参数与影响预演，窄屏自动回落单栏 -->
    <WorkspaceDialog
      v-model:visible="submitDrawerOpen"
      :title="t('batchDayReplay.submitTitle')"
      :prevent-close="Boolean(submissionOutcomeUnknown)"
      :before-close="onSubmitClose"
    >
      <template #banner>
        <p v-if="!submissionOutcomeUnknown" class="replay-flow-hint">
          {{ t('batchDayReplay.submitFlowHint') }}
        </p>
        <el-alert
          v-if="submissionOutcomeUnknown"
          type="warning"
          :closable="false"
          show-icon
          class="replay-outcome-unknown"
          :title="t('batchDayReplay.submitOutcomeUnknownTitle')"
          :description="t('batchDayReplay.submitOutcomeUnknownBody')"
        />
      </template>
      <template #left>
        <el-form
          id="batch-day-replay-form"
          class="replay-submit-form"
          ref="submitFormRef"
          :model="submitForm"
          :disabled="Boolean(submissionOutcomeUnknown)"
          label-position="top"
          @submit.prevent="doSubmit"
        >
          <FormSection :title="t('batchDayReplay.sectionTarget')" :columns="2">
            <el-form-item
              :class="{ 'form-block__full': submitForm.executionMode !== 'DRY_RUN' }"
              :label="t('batchDayReplay.fieldMode')"
              required
            >
              <el-segmented
                v-model="submitForm.executionMode"
                :options="[
                  { label: t('batchDayReplay.modeReplay'), value: 'REPLAY' },
                  { label: t('batchDayReplay.modeDryRun'), value: 'DRY_RUN' },
                ]"
              />
            </el-form-item>
            <el-form-item
              v-if="submitForm.executionMode === 'DRY_RUN'"
              :label="t('batchDayReplay.fieldCandidateSource')"
              required
            >
              <el-segmented
                v-model="submitForm.candidateSource"
                :options="[
                  { label: t('batchDayReplay.sourceExisting'), value: 'EXISTING_INSTANCES' },
                  { label: t('batchDayReplay.sourcePlan'), value: 'SCHEDULE_PLAN' },
                ]"
              />
            </el-form-item>
            <el-form-item :label="t('batchDayReplay.fieldCalendar')" required>
              <el-input
                v-model="submitForm.calendarCode"
                :placeholder="t('batchDayReplay.calendarPlaceholder')"
              />
            </el-form-item>
            <el-form-item :label="t('batchDayReplay.fieldBizDate')" required>
              <el-date-picker
                v-model="submitForm.bizDate"
                class="query-w-full"
                type="date"
                value-format="YYYY-MM-DD"
              />
            </el-form-item>
            <el-form-item class="form-block__full" :label="t('batchDayReplay.fieldScope')" required>
              <el-radio-group v-model="submitForm.scope" class="replay-scope-group">
                <el-radio value="ALL">{{ t('batchDayReplay.scopeAll') }}</el-radio>
                <el-radio v-if="submitForm.candidateSource !== 'SCHEDULE_PLAN'" value="ALL_FAILED">
                  {{ t('batchDayReplay.scopeAllFailed') }}
                </el-radio>
                <el-radio value="SUBSET_JOB_CODES">
                  {{ t('batchDayReplay.scopeSubsetJobCodes') }}
                </el-radio>
                <el-radio v-if="submitForm.executionMode !== 'DRY_RUN'" value="OUTPUTS_ONLY">
                  {{ t('batchDayReplay.scopeOutputsOnly') }}
                </el-radio>
              </el-radio-group>
            </el-form-item>
            <el-form-item
              v-if="submitForm.scope === 'SUBSET_JOB_CODES'"
              class="form-block__full"
              :label="t('batchDayReplay.fieldJobCodes')"
              required
            >
              <el-select
                v-model="selectedJobCodes"
                class="query-w-full"
                multiple
                filterable
                collapse-tags
                collapse-tags-tooltip
                :loading="loadingJobCodes"
                :placeholder="t('batchDayReplay.jobCodePickerPlaceholder')"
              >
                <el-option v-for="code in jobCodeOptions" :key="code" :label="code" :value="code" />
              </el-select>
            </el-form-item>
            <el-form-item
              v-if="submitForm.scope === 'OUTPUTS_ONLY'"
              class="form-block__full"
              :label="t('batchDayReplay.fieldOutputJobs')"
              required
            >
              <el-select
                v-model="selectedOutputJobCodes"
                class="query-w-full"
                multiple
                filterable
                collapse-tags
                collapse-tags-tooltip
                :loading="loadingJobCodes"
                :placeholder="t('batchDayReplay.jobCodePickerPlaceholder')"
              >
                <el-option v-for="code in jobCodeOptions" :key="code" :label="code" :value="code" />
              </el-select>
              <p class="cell-mute">{{ t('batchDayReplay.outputJobsHint') }}</p>
            </el-form-item>
            <el-form-item
              v-if="submitForm.scope === 'OUTPUTS_ONLY'"
              class="form-block__full"
              :label="t('batchDayReplay.fieldVersionIds')"
              required
            >
              <el-select
                v-model="selectedVersionIds"
                class="query-w-full"
                multiple
                filterable
                collapse-tags
                collapse-tags-tooltip
                :loading="loadingOutputVersions"
                :placeholder="t('batchDayReplay.versionPickerPlaceholder')"
              >
                <el-option
                  v-for="version in outputVersionOptions"
                  :key="version.id"
                  :label="version.label"
                  :value="version.id"
                />
              </el-select>
              <p v-if="!selectedOutputJobCodes.length" class="cell-mute">
                {{ t('batchDayReplay.selectOutputJobsFirst') }}
              </p>
              <p
                v-else-if="!loadingOutputVersions && outputVersionOptions.length === 0"
                class="cell-mute"
              >
                {{ t('batchDayReplay.noPendingVersions') }}
              </p>
              <el-collapse class="advanced-version-ids">
                <el-collapse-item
                  :title="t('batchDayReplay.advancedVersionIds')"
                  name="version-ids"
                >
                  <el-input
                    v-model="versionIdsText"
                    type="textarea"
                    :rows="2"
                    :placeholder="t('batchDayReplay.fieldVersionIdsPlaceholder')"
                  />
                </el-collapse-item>
              </el-collapse>
            </el-form-item>
          </FormSection>
          <FormSection
            :title="t('batchDayReplay.sectionPolicy')"
            :columns="
              submitForm.executionMode === 'DRY_RUN' &&
              submitForm.configVersionPolicy !== 'USE_SPECIFIED_VERSION'
                ? 1
                : 2
            "
          >
            <el-form-item
              v-if="submitForm.executionMode !== 'DRY_RUN'"
              :label="t('batchDayReplay.fieldResultPolicy')"
            >
              <el-select v-model="submitForm.resultPolicy" class="query-w-full">
                <el-option
                  :label="t('batchDayReplay.resultPolicyCreateNewVersion')"
                  value="CREATE_NEW_VERSION"
                />
                <el-option :label="t('batchDayReplay.resultPolicyKeepBoth')" value="KEEP_BOTH" />
                <el-option
                  :label="t('batchDayReplay.resultPolicyManualConfirmEffective')"
                  value="MANUAL_CONFIRM_EFFECTIVE"
                />
              </el-select>
            </el-form-item>
            <el-form-item :label="t('batchDayReplay.fieldConfigPolicy')">
              <el-select v-model="submitForm.configVersionPolicy" class="query-w-full">
                <el-option
                  :label="t('batchDayReplay.configPolicyUseOriginal')"
                  value="USE_ORIGINAL_CONFIG"
                />
                <el-option
                  :label="t('batchDayReplay.configPolicyUseLatest')"
                  value="USE_LATEST_CONFIG"
                />
                <el-option
                  :label="t('batchDayReplay.configPolicyUseSpecified')"
                  value="USE_SPECIFIED_VERSION"
                />
              </el-select>
            </el-form-item>
            <el-form-item
              v-if="submitForm.configVersionPolicy === 'USE_SPECIFIED_VERSION'"
              :label="t('batchDayReplay.fieldConfigVersion')"
            >
              <el-input-number
                v-model="submitForm.configVersion"
                :min="1"
                controls-position="right"
                class="query-w-full"
              />
            </el-form-item>
          </FormSection>
          <FormSection :title="t('batchDayReplay.sectionApproval')" class="replay-approval-section">
            <el-form-item :label="t('batchDayReplay.fieldReason')" required>
              <el-input
                v-model="submitForm.reason"
                type="textarea"
                :rows="3"
                :placeholder="t('batchDayReplay.fieldReasonPlaceholder')"
              />
            </el-form-item>
            <div class="replay-approval-card" :class="{ 'is-enabled': submitForm.autoApprove }">
              <div class="replay-approval-card__text">
                <div class="replay-approval-card__label">
                  {{ t('batchDayReplay.fieldAutoApprove') }}
                </div>
                <div class="replay-approval-card__hint">
                  {{
                    submitForm.autoApprove
                      ? t('batchDayReplay.autoApproveOnHint')
                      : t('batchDayReplay.autoApproveOffHint')
                  }}
                </div>
              </div>
              <el-switch v-model="submitForm.autoApprove" />
            </div>
          </FormSection>
        </el-form>
      </template>

      <template #right>
        <div v-if="preview" class="preview-panel preview-panel--workspace">
          <div class="preview-panel__head">
            <div>
              <div class="preview-panel__title">{{ t('batchDayReplay.previewTitle') }}</div>
              <div class="preview-panel__sub">
                {{
                  t('batchDayReplay.previewSummary', {
                    total: preview.totalCount,
                    result: preview.resultVersionImpacts.length,
                    asset: preview.assetPartitionImpacts.length,
                    dispatch: preview.dispatchImpacts.length,
                  })
                }}
              </div>
            </div>
            <el-tag size="small" effect="plain">{{ replayScopeLabel(preview.scope) }}</el-tag>
          </div>
          <el-alert
            v-if="preview.warnings.length"
            type="warning"
            show-icon
            :closable="false"
            class="preview-warning"
          >
            <template #default>
              <div v-for="w in preview.warnings" :key="w">{{ w }}</div>
            </template>
          </el-alert>
          <div class="preview-panel__summary">
            {{ t('batchDayReplay.previewEntriesSummary', { count: preview.entries.length }) }}
          </div>
          <el-table
            class="replay-preview-table"
            :data="previewPageEntries"
            size="small"
            border
            :empty-text="t('common.noData')"
          >
            <el-table-column prop="jobCode" :label="t('batchDayReplay.colJobCode')" min-width="130">
              <template #default="{ row }">
                <CopyableText v-if="row.jobCode" :text="row.jobCode" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              prop="action"
              :label="t('batchDayReplay.previewColAction')"
              width="120"
            >
              <template #default="{ row }">{{ replayActionLabel(row.action) }}</template>
            </el-table-column>
            <el-table-column
              prop="businessKey"
              :label="t('batchDayReplay.previewColBusinessKey')"
              min-width="150"
            >
              <template #default="{ row }"
                ><span class="wrap-cell">{{ row.businessKey || '—' }}</span></template
              >
            </el-table-column>
            <el-table-column
              prop="sourceInstanceId"
              :label="t('batchDayReplay.previewColSourceInstance')"
              width="104"
            />
            <el-table-column
              prop="resultVersionId"
              :label="t('batchDayReplay.previewColResultVersion')"
              width="104"
            />
          </el-table>
          <TablePagerBar
            v-if="preview.entries.length > previewPageSize"
            v-model:page="previewPage"
            :page-size="previewPageSize"
            :page-sizes="[previewPageSize]"
            :total="preview.entries.length"
            layout="total, prev, pager, next"
            class="replay-preview-pagination"
          />
        </div>
        <div v-else class="preview-panel preview-panel--empty">
          <div class="preview-empty-state">
            <div class="preview-empty-state__icon" aria-hidden="true">
              <ScanSearch :size="24" />
            </div>
            <div class="preview-panel__title">{{ t('batchDayReplay.previewTitle') }}</div>
            <p class="preview-panel__sub">{{ t('batchDayReplay.hintPreviewFirst') }}</p>
            <el-button
              plain
              type="primary"
              :loading="previewing"
              :disabled="Boolean(submissionOutcomeUnknown)"
              class="preview-empty-state__btn"
              @click="doPreview"
            >
              {{ t('batchDayReplay.previewBtn') }}
            </el-button>
          </div>
        </div>
      </template>
      <template #footer>
        <StepActionFooter
          :preview-text="t('batchDayReplay.previewBtn')"
          :submit-text="
            submissionOutcomeUnknown
              ? t('batchDayReplay.resolveSubmitOutcome')
              : t('batchDayReplay.submitConfirm')
          "
          :preview-loading="previewing"
          :preview-disabled="Boolean(submissionOutcomeUnknown)"
          :cancel-disabled="Boolean(submissionOutcomeUnknown)"
          :submit-loading="submitting"
          :submit-disabled="
            !submissionOutcomeUnknown && (writesFrozen || !preview || preview.totalCount === 0)
          "
          submit-form="batch-day-replay-form"
          :hint="preview || submissionOutcomeUnknown ? submitHint : ''"
          @cancel="submitDrawerOpen = false"
          @preview="doPreview"
        />
      </template>
    </WorkspaceDialog>

    <!-- 详情抽屉 -->
    <DetailDrawer
      v-model:visible="detailDrawerOpen"
      :title="
        currentSession
          ? t('batchDayReplay.detailTitle', { id: currentSession.id })
          : t('batchDayReplay.detailTitleEmpty')
      "
      size="720px"
    >
      <div v-if="currentSession">
        <ReplayStatusSummary :record="currentSession" />
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item :label="t('batchDayReplay.colStatus')">
            <el-tag :type="statusTagType(currentSession.status)">{{
              te(`batchDayReplay.statusLabels.${currentSession.status}`)
                ? t(`batchDayReplay.statusLabels.${currentSession.status}`)
                : currentSession.status
            }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item :label="t('batchDayReplay.colScope')">
            {{ replayScopeLabel(currentSession.scope) }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('batchDayReplay.colBizDate')">
            {{ currentSession.bizDate }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('batchDayReplay.fieldCalendar')">
            {{ currentSession.calendarCode }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('batchDayReplay.colRequestedBy')">
            {{ currentSession.requestedBy }}
          </el-descriptions-item>
          <el-descriptions-item
            v-if="currentSession.approvedBy"
            :label="t('batchDayReplay.fieldApprovedBy')"
          >
            {{ currentSession.approvedBy }}
          </el-descriptions-item>
          <el-descriptions-item :label="t('batchDayReplay.fieldReason')" :span="2">
            {{ currentSession.reason }}
          </el-descriptions-item>
        </el-descriptions>

        <el-progress
          v-if="
            currentSession.totalCount != null &&
            currentSession.totalCount > 0 &&
            currentSession.succeededCount != null &&
            currentSession.failedCount != null
          "
          :percentage="progressPct(currentSession)"
          :status="progressStatus(currentSession)"
          class="detail-progress"
        />
        <div class="cell-mute">
          {{
            t('batchDayReplay.entriesSummary', {
              ok: currentSession.succeededCount ?? '—',
              fail: currentSession.failedCount ?? '—',
              pending: currentSession.inFlightCount ?? '—',
              total: currentSession.totalCount ?? '—',
            })
          }}
        </div>

        <el-divider />
        <div class="entries-toolbar">
          <StatusSegment
            v-model="entriesStatusFilter"
            :items="entriesStatusItems"
            :aria-label="t('batchDayReplay.allEntries')"
            @update:model-value="loadEntries"
          />
        </div>
        <el-table
          class="replay-entries-table"
          :data="entries"
          v-loading="loadingEntries"
          :empty-text="t('batchDayReplay.noEntries')"
          size="small"
        >
          <el-table-column :label="t('batchDayReplay.colId')" prop="id" width="80" />
          <el-table-column :label="t('batchDayReplay.colJobCode')" prop="jobCode">
            <template #default="{ row }">
              <CopyableText v-if="row.jobCode" :text="row.jobCode" />
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column :label="t('batchDayReplay.colStatus')" width="120">
            <template #default="{ row }">
              <el-tag size="small" :type="entryStatusTagType(row.status)">
                {{
                  row.status === 'SUCCEEDED'
                    ? t('batchDayReplay.entryStatusSucceeded')
                    : row.status === 'FAILED'
                      ? t('batchDayReplay.entryStatusFailed')
                      : t('batchDayReplay.entryStatusPending')
                }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column :label="t('batchDayReplay.colFailureReason')" prop="failureReason">
            <template #default="{ row }"
              ><span class="wrap-cell">{{ row.failureReason || '—' }}</span></template
            >
          </el-table-column>
          <el-table-column :label="t('common.actions')" width="156" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="canRetryEntry(row as BatchDayReplayEntry)"
                size="small"
                plain
                type="primary"
                :icon="RotateCcw"
                :disabled="writesFrozen || retryingEntryId === row.id"
                :loading="retryingEntryId === row.id"
                @click="retryFailedSubmission(row as BatchDayReplayEntry)"
              >
                {{ t('batchDayReplay.retrySubmission') }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <template #footer>
        <!-- 批准是唯一主操作放最右；取消重放属于危险次操作，用描边避免两个实心按钮抢视线 -->
        <el-button @click="detailDrawerOpen = false">{{ t('common.close') }}</el-button>
        <el-button
          v-if="canCancel"
          type="danger"
          plain
          :loading="cancelling"
          :disabled="writesFrozen"
          @click="doCancel"
        >
          {{ t('batchDayReplay.cancelBtn') }}
        </el-button>
        <el-button
          v-if="canApprove"
          type="primary"
          :loading="approving"
          :disabled="writesFrozen"
          @click="doApprove"
        >
          {{ t('batchDayReplay.approveBtn') }}
        </el-button>
      </template>
    </DetailDrawer>
  </component>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import { Eye, Plus, RefreshCw as Refresh, RotateCcw, ScanSearch } from '@lucide/vue'
  import StepActionFooter from '@/components/common/StepActionFooter.vue'
  import WorkspaceDialog from '@/components/common/WorkspaceDialog.vue'
  import { computed, inject, ref, watch } from 'vue'
  import { routeLocationKey, routerKey } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import ResultVersionGovernancePanel from './components/ResultVersionGovernancePanel.vue'
  import BatchDayReplayOperationsTable from './components/BatchDayReplayOperationsTable.vue'
  import BatchDayReplaySessionsTable from './components/BatchDayReplaySessionsTable.vue'
  import ReplayStatusSummary from './components/ReplayStatusSummary.vue'
  import RangeOutputVersionPicker from './components/RangeOutputVersionPicker.vue'
  import type {
    BatchDayReplaySession,
    BatchDayReplayEntry,
    ReplayOperation,
  } from '@/api/batchDayReplay'
  import { toPageResult } from '@/api/adapters'
  import { useBatchDayReplay } from './composables/useBatchDayReplay'

  const props = withDefaults(
    defineProps<{
      embedded?: boolean
      defaultCalendarCode?: string
    }>(),
    { embedded: false, defaultCalendarCode: '' },
  )

  const { te } = useI18n({ useScope: 'global' })

  type ReplayTab = 'sessions' | 'operations' | 'versions'
  const validReplayTabs = new Set<ReplayTab>(['sessions', 'operations', 'versions'])
  const injectedRoute = inject(routeLocationKey, null)
  const injectedRouter = inject(routerKey, null)
  function resolveReplayTab(raw: unknown): ReplayTab {
    const value = Array.isArray(raw) ? raw[0] : raw
    return typeof value === 'string' && validReplayTabs.has(value as ReplayTab)
      ? (value as ReplayTab)
      : 'sessions'
  }
  const tabQueryKey = props.embedded ? 'replayTab' : 'tab'
  const activeTab = ref<ReplayTab>(resolveReplayTab(injectedRoute?.query[tabQueryKey]))
  // 内嵌到批次日页签时使用 replayTab 参数，与外层主视图 tab=replay 严格隔离，支持区间重放/结果版本深链直达
  if (injectedRoute) {
    watch(
      () => injectedRoute.query[tabQueryKey],
      (raw) => {
        const next = resolveReplayTab(raw)
        if (next !== activeTab.value) activeTab.value = next
      },
    )
    watch(activeTab, (tab) => {
      if (!injectedRouter) return
      const current = injectedRoute.query[tabQueryKey]
      if (props.embedded && tab === 'sessions' && !current) return
      if (current !== tab) {
        void injectedRouter.replace({ query: { ...injectedRoute.query, [tabQueryKey]: tab } })
      }
    })
  }
  function addRangeVersion(id: number) {
    const tokens = rangeVersionIdsText.value.split(/[\s,，]+/).filter(Boolean)
    if (!tokens.includes(String(id))) rangeVersionIdsText.value = [...tokens, String(id)].join(', ')
  }
  const {
    t,
    writesFrozen,
    sessions,
    operations,
    operationSessions,
    loadingOperationSessions,
    loadingOperations,
    loadingSessions,
    loadingDetail,
    historyUnavailable,
    rangeDrawerOpen,
    rangeDates,
    rangePreview,
    rangePreviewing,
    rangeSubmitting,
    selectedRangeJobCodes,
    rangeVersionIdsText,
    rangeForm,
    isCurrentRangePreview,
    operationDrawerOpen,
    currentOperation,
    operationActing,
    canApproveOperation,
    canCancelOperation,
    submitDrawerOpen,
    submitting,
    submissionOutcomeUnknown,
    submitForm,
    selectedJobCodes,
    selectedOutputJobCodes,
    selectedVersionIds,
    jobCodeOptions,
    loadingJobCodes,
    loadingOutputVersions,
    outputVersionOptions,
    versionIdsText,
    preview,
    previewing,
    previewPage,
    previewPageSize,
    replayScopeLabel,
    replayActionLabel,
    previewPageEntries,
    detailDrawerOpen,
    currentSession,
    entries,
    retryingEntryId,
    loadingEntries,
    entriesStatusFilter,
    entriesStatusItems,
    approving,
    cancelling,
    canApprove,
    canCancel,
    scopeTagType,
    statusTagType,
    operationProgressPct,
    entryStatusTagType,
    progressPct,
    progressStatus,
    openRangeDrawer,
    previewRange,
    submitRange,
    openOperation,
    refreshOperation,
    approveOperation,
    cancelOperation,
    doPreview,
    doSubmit,
    onSubmitClose,
    openSubmitDrawer,
    openDetail,
    openChildSession,
    reloadCurrent,
    loadEntries,
    retryFailedSubmission,
    canRetryEntry,
    doApprove,
    doCancel,
  } = useBatchDayReplay()

  const sessionPage = ref(1)
  const sessionPageSize = ref(15)
  const operationPage = ref(1)
  const operationPageSize = ref(15)
  const replayTabItems = computed<StatusSegmentItem[]>(() => [
    { value: 'sessions', label: t('batchDayReplay.tabSessions'), count: sessions.value.length },
    {
      value: 'operations',
      label: t('batchDayReplay.tabOperations'),
      count: operations.value.length,
    },
    { value: 'versions', label: t('batchDayReplay.tabVersions') },
  ])
  function onReplayTabSelect(next: string) {
    activeTab.value = resolveReplayTab(next)
  }
  const pagedSessions = computed(() =>
    toPageResult(sessions.value, sessionPage.value, sessionPageSize.value),
  )
  const pagedOperations = computed(() =>
    toPageResult(operations.value, operationPage.value, operationPageSize.value),
  )
  watch(
    () => sessions.value.length,
    (len) => {
      const maxPage = Math.max(1, Math.ceil(len / sessionPageSize.value))
      if (sessionPage.value > maxPage) sessionPage.value = maxPage
    },
  )
  watch(
    () => operations.value.length,
    (len) => {
      const maxPage = Math.max(1, Math.ceil(len / operationPageSize.value))
      if (operationPage.value > maxPage) operationPage.value = maxPage
    },
  )

  // 内嵌批次日页面时，自动同步当前选中的业务日历到重放表单默认值
  watch(
    () => props.defaultCalendarCode,
    (code) => {
      const normalized = code?.trim()
      if (!normalized) return
      if (!rangeDrawerOpen.value) rangeForm.calendarCode = normalized
      if (!submitDrawerOpen.value) submitForm.calendarCode = normalized
    },
    { immediate: true },
  )

  // 提交按钮不可用时告诉用户还差哪一步（先预览 / 预览为空 / 维护中）
  const rangeSubmitHint = computed(() => {
    if (!isCurrentRangePreview.value) return t('batchDayReplay.hintPreviewFirst')
    if (!rangePreview.value?.totalCandidateCount) return t('batchDayReplay.hintPreviewEmpty')
    return ''
  })
  const submitHint = computed(() => {
    if (submissionOutcomeUnknown.value) return ''
    if (writesFrozen.value) return t('batchDayReplay.hintWritesFrozen')
    if (!preview.value) return t('batchDayReplay.hintPreviewFirst')
    if (preview.value.totalCount === 0) return t('batchDayReplay.hintPreviewEmpty')
    return ''
  })
</script>

<style scoped src="@/components/ops/BatchDayReplay.css"></style>

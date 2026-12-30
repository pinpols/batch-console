<template>
  <PageContainer class="wizard-page">
    <JobBundleRecoveryPanel
      v-if="canManageSystem && (recoveryCommands.length || recoveryStorageBlocked)"
      :recovery-commands="recoveryCommands"
      :recovery-storage-blocked="recoveryStorageBlocked"
      :recovery-loading-key="recoveryLoadingKey"
      :recovery-current="recoveryCurrent"
      :recovery-kind-label="recoveryKindLabel"
      :can-stop-recovery="canStopRecovery"
      @check="checkRecovery"
      @acknowledge="acknowledgeRecovery"
      @stop="stopTrackingRecovery"
    />

    <JobBundlePrefillDialog
      v-model="bundlePrefillVisible"
      v-model:json="bundlePrefillJson"
      @source="goExportSource"
      @apply="applyBundlePrefill"
    />

    <SectionCard class="wizard-card">
      <!-- 一屏布局：左侧导航栏（竖向步骤 + 实时摘要），右侧主区为步骤标题/内容/居中操作栏，全程无纵向滚动条 -->
      <div class="wizard-shell" :class="{ 'is-rail-collapsed': railCollapsed }">
        <JobWizardLiveSummary
          class="wizard-rail"
          :collapsed="railCollapsed"
          :step="step"
          :steps="steps"
          :job-code="form.jobCode"
          :job-name="form.jobName"
          :job-type="form.jobType"
          :execution-mode="form.executionMode"
          :schedule-type="form.scheduleType"
          :cron-expr="form.scheduleExpr"
          :enabled="form.enabled"
          :association-count="
            selectedChannelIds.length +
            selectedTemplateIds.length +
            selectedWorkflowIds.length +
            selectedAlertRoutingIds.length
          "
          @jump="(idx) => (step = idx)"
          @toggle="toggleRail"
        />

        <div class="wizard-body">
          <!-- 草稿恢复使用全局浮动轻提示，不占版面；进入下一步即视为放弃 -->
          <DraftRecoveryBanner
            :saved-at="wizardDraft.pendingSavedAt.value"
            @restore="onRestoreWizardDraft"
            @discard="wizardDraft.discardDraft()"
          />
          <header class="wizard-head">
            <div class="wizard-head__idx">{{ step + 1 }} / {{ steps.length }}</div>
            <div class="wizard-head__text">
              <div class="wizard-head__title-row">
                <h2 class="wizard-head__title">{{ current.title }}</h2>
                <el-tag size="small" effect="plain" type="info">
                  {{ t('jobDefinitionWizard.adminScopeTag') }}
                </el-tag>
              </div>
              <p class="wizard-head__desc">{{ current.desc }}</p>
            </div>
            <div class="wizard-head__actions">
              <el-button plain @click="switchToQuickCreate">
                {{ t('jobDefinitionWizard.switchToQuickCreate') }}
              </el-button>
              <el-button :icon="Upload" @click="bundlePrefillVisible = !bundlePrefillVisible">
                {{ t('jobDefinitionWizard.importBundleJson') }}
              </el-button>
            </div>
          </header>

          <div class="wizard-steps-compact">
            <el-steps :active="step" finish-status="success" align-center>
              <el-step v-for="item in steps" :key="item.key" :title="item.title" />
            </el-steps>
          </div>

          <div class="wizard-stage">
            <div class="wizard-layout">
              <el-form
                ref="formRef"
                :model="form"
                :rules="rules"
                label-position="top"
                class="wizard-form"
                @submit.prevent
              >
                <JobConfigBasicForm
                  v-if="current.key === 'basic'"
                  :model="form"
                  :tenant-id="tenant.tenantId"
                  :readonly-identity="false"
                  :execution-mode-options="executionModeOptions"
                  :schedule-type-options="scheduleTypeOptions"
                  :queue-options="queueOptions"
                  :can-configure-routing="canManageSystem && !writesFrozen"
                  :sections="['basic']"
                />
                <JobConfigBasicForm
                  v-else-if="current.key === 'schedule'"
                  :model="form"
                  :tenant-id="tenant.tenantId"
                  :execution-mode-options="executionModeOptions"
                  :schedule-type-options="scheduleTypeOptions"
                  :queue-options="queueOptions"
                  :can-configure-routing="canManageSystem && !writesFrozen"
                  :sections="['schedule']"
                >
                  <template #before>
                    <el-alert
                      :title="t('jobDefinitionWizard.workflowScheduleBootstrapHint')"
                      type="info"
                      :closable="false"
                      show-icon
                    />
                  </template>
                </JobConfigBasicForm>
                <JobConfigBasicForm
                  v-else-if="current.key === 'resource'"
                  :model="form"
                  :tenant-id="tenant.tenantId"
                  :execution-mode-options="executionModeOptions"
                  :schedule-type-options="scheduleTypeOptions"
                  :queue-options="queueOptions"
                  :can-configure-routing="canManageSystem && !writesFrozen"
                  :sections="['resource', 'retry']"
                />
                <JobConfigBasicForm
                  v-else-if="current.key === 'trigger'"
                  :model="form"
                  :tenant-id="tenant.tenantId"
                  :execution-mode-options="executionModeOptions"
                  :schedule-type-options="scheduleTypeOptions"
                  :queue-options="queueOptions"
                  :sections="['params']"
                />

                <div v-else-if="current.key === 'associations'" class="association-step">
                  <el-alert
                    :title="t('jobDefinitionWizard.associationsHint')"
                    type="info"
                    :closable="false"
                    show-icon
                  />
                  <section class="association-section">
                    <div class="association-section__head">
                      <h3>{{ t('jobDefinitionWizard.stepFilesTitle') }}</h3>
                      <p class="association-section__desc">
                        {{ t('jobDefinitionWizard.filesHint') }}
                      </p>
                    </div>
                    <div class="json-step">
                      <div class="association-grid">
                        <el-form-item :label="t('jobDefinitionWizard.selectChannelLabel')">
                          <el-select
                            v-model="selectedChannelIds"
                            multiple
                            filterable
                            collapse-tags
                            collapse-tags-tooltip
                            clearable
                            :loading="associationsLoading"
                            :placeholder="t('jobDefinitionWizard.selectChannelPlaceholder')"
                            class="query-w-full"
                          >
                            <el-option
                              v-for="ch in channelOptions"
                              :key="ch.id"
                              :label="
                                ch.channelName
                                  ? `${ch.channelCode} / ${ch.channelName}`
                                  : ch.channelCode
                              "
                              :value="ch.id"
                            />
                          </el-select>
                        </el-form-item>
                        <el-form-item :label="t('jobDefinitionWizard.selectTemplateLabel')">
                          <el-select
                            v-model="selectedTemplateIds"
                            multiple
                            filterable
                            collapse-tags
                            collapse-tags-tooltip
                            clearable
                            :loading="associationsLoading"
                            :placeholder="t('jobDefinitionWizard.selectTemplatePlaceholder')"
                            class="query-w-full"
                          >
                            <el-option
                              v-for="tpl in templateOptions"
                              :key="tpl.id"
                              :label="
                                tpl.templateName
                                  ? `${tpl.templateCode} / ${tpl.templateName}`
                                  : tpl.templateCode
                              "
                              :value="tpl.id"
                            />
                          </el-select>
                        </el-form-item>
                      </div>
                      <el-collapse class="association-collapse">
                        <el-collapse-item
                          :title="t('jobDefinitionWizard.advancedJsonConfig')"
                          name="file-json"
                        >
                          <el-form-item :label="t('jobDefinitionWizard.newChannelsJsonLabel')">
                            <JsonTextareaInput
                              v-model="fileChannelsJson"
                              :rows="4"
                              expect="array"
                              :placeholder="t('jobDefinitionWizard.newChannelsJsonPlaceholder')"
                            />
                          </el-form-item>
                          <el-form-item :label="t('jobDefinitionWizard.newTemplatesJsonLabel')">
                            <JsonTextareaInput
                              v-model="fileTemplatesJson"
                              :rows="4"
                              expect="array"
                              :placeholder="t('jobDefinitionWizard.newTemplatesJsonPlaceholder')"
                            />
                          </el-form-item>
                        </el-collapse-item>
                      </el-collapse>
                    </div>
                  </section>

                  <section class="association-section">
                    <div class="association-section__head">
                      <h3>{{ t('jobDefinitionWizard.stepWorkflowTitle') }}</h3>
                      <p class="association-section__desc">
                        {{ t('jobDefinitionWizard.workflowHint') }}
                      </p>
                    </div>
                    <div class="json-step">
                      <el-form-item :label="t('jobDefinitionWizard.selectWorkflowLabel')">
                        <el-select
                          v-model="selectedWorkflowIds"
                          multiple
                          filterable
                          collapse-tags
                          collapse-tags-tooltip
                          clearable
                          :loading="associationsLoading"
                          :placeholder="t('jobDefinitionWizard.selectWorkflowPlaceholder')"
                          class="query-w-full"
                        >
                          <el-option
                            v-for="wf in workflowOptions"
                            :key="wf.id"
                            :label="
                              wf.workflowName
                                ? `${wf.workflowCode} / ${wf.workflowName}`
                                : wf.workflowCode
                            "
                            :value="wf.id"
                          />
                        </el-select>
                      </el-form-item>
                      <el-collapse class="association-collapse">
                        <el-collapse-item
                          :title="t('jobDefinitionWizard.advancedJsonConfig')"
                          name="workflow-json"
                        >
                          <el-form-item :label="t('jobDefinitionWizard.newWorkflowsJsonLabel')">
                            <JsonTextareaInput
                              v-model="workflowDefinitionsJson"
                              :rows="8"
                              expect="array"
                              :placeholder="t('jobDefinitionWizard.newWorkflowsJsonPlaceholder')"
                            />
                          </el-form-item>
                        </el-collapse-item>
                      </el-collapse>
                    </div>
                  </section>

                  <section class="association-section">
                    <div class="association-section__head">
                      <h3>{{ t('jobDefinitionWizard.stepAlertsTitle') }}</h3>
                      <p class="association-section__desc">
                        {{ t('jobDefinitionWizard.alertsHint') }}
                      </p>
                    </div>
                    <div class="json-step">
                      <el-form-item :label="t('jobDefinitionWizard.selectAlertRoutingLabel')">
                        <el-select
                          v-model="selectedAlertRoutingIds"
                          multiple
                          filterable
                          collapse-tags
                          collapse-tags-tooltip
                          clearable
                          :loading="associationsLoading"
                          :placeholder="t('jobDefinitionWizard.selectAlertRoutingPlaceholder')"
                          class="query-w-full"
                        >
                          <el-option
                            v-for="ar in alertRoutingOptions"
                            :key="ar.id"
                            :label="ar.team ? `${ar.routeCode} / ${ar.team}` : ar.routeCode"
                            :value="ar.id"
                          />
                        </el-select>
                      </el-form-item>
                      <el-collapse class="association-collapse">
                        <el-collapse-item
                          :title="t('jobDefinitionWizard.advancedJsonConfig')"
                          name="alert-json"
                        >
                          <el-form-item :label="t('jobDefinitionWizard.newAlertRoutingsJsonLabel')">
                            <JsonTextareaInput
                              v-model="alertRoutingsJson"
                              :rows="8"
                              expect="array"
                              :placeholder="
                                t('jobDefinitionWizard.newAlertRoutingsJsonPlaceholder')
                              "
                            />
                          </el-form-item>
                        </el-collapse-item>
                      </el-collapse>
                    </div>
                  </section>
                </div>

                <div v-else class="review-step">
                  <!-- 新建作业默认不启用：创建后不会被调度，在复核页明确说明，避免用户以为建完就会跑 -->
                  <el-alert
                    v-if="!form.enabled"
                    class="review-step__disabled-hint"
                    type="warning"
                    :closable="false"
                    show-icon
                    :title="t('jobDefinitionWizard.reviewDisabledHint')"
                  />
                  <JobConfigBasicSection
                    :job="reviewJob"
                    :execution-mode-label="form.executionMode"
                  />
                  <el-descriptions :column="2" border size="small" class="bundle-summary">
                    <el-descriptions-item :label="t('jobDefinitionWizard.selectChannelLabel')">
                      {{ summarizeCount(selectedChannelIds.length, fileChannelsJson) }}
                      <div v-if="selectedReview.channels.length" class="bundle-summary__selection">
                        {{
                          t('jobDefinitionWizard.reviewSelected', {
                            names: selectedReview.channels.join(', '),
                          })
                        }}
                      </div>
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobDefinitionWizard.selectTemplateLabel')">
                      {{ summarizeCount(selectedTemplateIds.length, fileTemplatesJson) }}
                      <div v-if="selectedReview.templates.length" class="bundle-summary__selection">
                        {{
                          t('jobDefinitionWizard.reviewSelected', {
                            names: selectedReview.templates.join(', '),
                          })
                        }}
                      </div>
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobDefinitionWizard.selectWorkflowLabel')">
                      {{ summarizeCount(selectedWorkflowIds.length, workflowDefinitionsJson) }}
                      <div v-if="selectedReview.workflows.length" class="bundle-summary__selection">
                        {{
                          t('jobDefinitionWizard.reviewSelected', {
                            names: selectedReview.workflows.join(', '),
                          })
                        }}
                      </div>
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobDefinitionWizard.selectAlertRoutingLabel')">
                      {{ summarizeCount(selectedAlertRoutingIds.length, alertRoutingsJson) }}
                      <div v-if="selectedReview.alerts.length" class="bundle-summary__selection">
                        {{
                          t('jobDefinitionWizard.reviewSelected', {
                            names: selectedReview.alerts.join(', '),
                          })
                        }}
                      </div>
                    </el-descriptions-item>
                  </el-descriptions>
                </div>
              </el-form>
            </div>
          </div>

          <footer class="wizard-footer button-row--gap">
            <el-button
              class="wizard-footer__btn wizard-footer__btn--prev"
              :disabled="step === 0 || saving"
              @click="step--"
            >
              <el-icon class="wizard-footer__arrow wizard-footer__arrow--left"
                ><ArrowLeft
              /></el-icon>
              <span>{{ t('jobDefinitionWizard.prevStep') }}</span>
            </el-button>
            <el-button
              v-if="step < steps.length - 1"
              class="wizard-footer__btn wizard-footer__btn--next"
              type="primary"
              :loading="advancing"
              :disabled="saving"
              @click="next"
            >
              <span>{{ t('jobDefinitionWizard.nextStep') }}</span>
              <el-icon v-if="!advancing" class="wizard-footer__arrow wizard-footer__arrow--right">
                <ArrowRight />
              </el-icon>
            </el-button>
            <el-button
              v-else
              class="wizard-footer__btn"
              type="primary"
              :loading="saving"
              :disabled="!canWriteSystem"
              @click="submit"
            >
              <el-icon v-if="!saving" class="wizard-footer__arrow wizard-footer__arrow--left">
                <Check />
              </el-icon>
              <span>{{ t('jobDefinitionWizard.submitCreate') }}</span>
            </el-button>
          </footer>
        </div>
      </div>
    </SectionCard>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, onMounted, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import type { FormInstance } from 'element-plus'
  import { ElMessage } from 'element-plus'
  import { ArrowLeft, ArrowRight, Check, Upload } from '@lucide/vue'
  import DraftRecoveryBanner from '@/components/common/DraftRecoveryBanner.vue'
  import JsonTextareaInput from '@/components/common/JsonTextareaInput.vue'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { useFormLocalDraft, useLocalBooleanPreference } from '@/composables/useLocalPreference'
  import { useResponsive } from '@/composables/useResponsive'
  import { jobApi, type JobBundlePayload } from '@/api/job'
  import { parseJsonSafe } from '@/utils/safeJson'
  import { currentAuthSession, isSharedAuthRevisionCurrent } from '@/api/authSession'
  import { clearConfigBatchRecovery } from '@/utils/configBatchRecovery'
  import JobBundleRecoveryPanel from './components/JobBundleRecoveryPanel.vue'
  import { useJobBundleRecovery } from './useJobBundleRecovery'
  import { assessBatchInitOutcome } from '@/utils/batchInitOutcome'
  import { isConsoleServiceUnavailable } from '@/utils/serviceAvailability'
  import { getMetaEnums, getMetaQueues, type MetaOption } from '@/api/meta'
  import { queryFileChannels } from '@/api/fileChannelsQuery'
  import { queryFileTemplates } from '@/api/system'
  import { workflowApi } from '@/api/workflow'
  import { governanceApi, type GovernanceAlertRoutingRow } from '@/api/governance'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useAuthStore } from '@/stores/auth'
  import { logError } from '@/utils/logger'
  import type {
    ConsoleFileChannelResponse,
    ConsoleFileTemplateResponse,
    ConsoleWorkflowDefinitionResponse,
  } from '@/types/console-api'
  import PageContainer from '@/components/common/PageContainer.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import JobBundlePrefillDialog from './components/JobBundlePrefillDialog.vue'
  import JobWizardLiveSummary from './components/JobWizardLiveSummary.vue'
  import JobConfigBasicForm from './components/JobConfigBasicForm.vue'
  import JobConfigBasicSection from './components/JobConfigBasicSection.vue'
  import { createEmptyJobEditForm } from './jobEditFormTypes'
  import { createJobDefinitionWizardRules } from './jobDefinitionWizardRules'

  const { t } = useI18n({ useScope: 'global' })
  const steps = computed(
    () =>
      [
        {
          key: 'basic',
          title: t('jobDefinitionWizard.stepBasicTitle'),
          desc: t('jobDefinitionWizard.stepBasicDesc'),
        },
        {
          key: 'schedule',
          title: t('jobDefinitionWizard.stepScheduleTitle'),
          desc: t('jobDefinitionWizard.stepScheduleDesc'),
        },
        {
          key: 'resource',
          title: t('jobDefinitionWizard.stepResourceTitle'),
          desc: t('jobDefinitionWizard.stepResourceDesc'),
        },
        {
          key: 'trigger',
          title: t('jobDefinitionWizard.stepTriggerTitle'),
          desc: t('jobDefinitionWizard.stepTriggerDesc'),
        },
        {
          key: 'associations',
          title: t('jobDefinitionWizard.stepAssociationsTitle'),
          desc: t('jobDefinitionWizard.stepAssociationsDesc'),
        },
        {
          key: 'review',
          title: t('jobDefinitionWizard.stepReviewTitle'),
          desc: t('jobDefinitionWizard.stepReviewDesc'),
        },
      ] as const,
  )
  const router = useRouter()
  const tenant = useTenantStore()
  const { canManageSystem, canWriteSystem } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const formRef = ref<FormInstance>()
  const step = ref(0)
  const current = computed(() => steps.value[step.value])
  function newWizardForm(): ReturnType<typeof createEmptyJobEditForm> {
    return {
      ...createEmptyJobEditForm(),
      // 不预设作业类型：类型决定编码前缀，由用户先选，避免“编码前缀 IMPORT + 通用任务”这类不一致
      jobType: '',
      scheduleType: 'MANUAL',
      executionMode: 'FULL',
      enabled: false,
    }
  }
  const form = reactive(newWizardForm())
  const saving = ref(false)
  const advancing = ref(false)
  const executionModeOptions = ref<MetaOption[]>([])
  const scheduleTypeOptions = ref<MetaOption[]>([])
  const queueOptions = ref<MetaOption[]>([])
  const fileChannelsJson = ref('')
  const fileTemplatesJson = ref('')
  const workflowDefinitionsJson = ref('')
  const alertRoutingsJson = ref('')
  const bundlePrefillVisible = ref(false)
  const bundlePrefillJson = ref('')
  // 拖拽 / 粘贴 / 选文件能力已下沉到 <JsonTextareaInput>,wizard 自身不再维护这些 state
  const channelOptions = ref<(ConsoleFileChannelResponse & { id: number })[]>([])
  const templateOptions = ref<ConsoleFileTemplateResponse[]>([])
  const workflowOptions = ref<ConsoleWorkflowDefinitionResponse[]>([])
  const alertRoutingOptions = ref<GovernanceAlertRoutingRow[]>([])
  const associationsLoading = ref(false)
  const selectedChannelIds = ref<number[]>([])
  const selectedTemplateIds = ref<number[]>([])
  const selectedWorkflowIds = ref<number[]>([])
  const selectedAlertRoutingIds = ref<number[]>([])

  // 新建定义默认禁用，避免 CRON 在创建后立即持续触发。
  const { markPristine } = useDirtyForm(() => ({
    form,
    fileChannelsJson: fileChannelsJson.value,
    fileTemplatesJson: fileTemplatesJson.value,
    workflowDefinitionsJson: workflowDefinitionsJson.value,
    alertRoutingsJson: alertRoutingsJson.value,
    bundlePrefillJson: bundlePrefillJson.value,
    selectedChannelIds: selectedChannelIds.value,
    selectedTemplateIds: selectedTemplateIds.value,
    selectedWorkflowIds: selectedWorkflowIds.value,
    selectedAlertRoutingIds: selectedAlertRoutingIds.value,
  }))
  const submissionScope = useTenantRequestScope()
  const navigationScope = useTenantRequestScope()
  const optionsScope = useTenantRequestScope()
  const auth = useAuthStore()
  const actor = computed(() => auth.userInfo?.userId ?? auth.userInfo?.username)
  const {
    recoveryCommands,
    recoveryStorageBlocked,
    recoveryLoadingKey,
    recoveryCurrent,
    recoveryKindLabel,
    headerTenant,
    refreshRecoveryCommands,
    prepareRecovery,
    checkRecovery,
    canStopRecovery,
    stopTrackingRecovery,
    acknowledgeRecovery,
  } = useJobBundleRecovery()
  let submissionRevision = 0
  watch(
    [
      () => form,
      fileChannelsJson,
      fileTemplatesJson,
      workflowDefinitionsJson,
      alertRoutingsJson,
      selectedChannelIds,
      selectedTemplateIds,
      selectedWorkflowIds,
      selectedAlertRoutingIds,
      actor,
      canWriteSystem,
      step,
    ],
    () => {
      submissionRevision += 1
    },
    { deep: true, flush: 'sync' },
  )

  const rules = createJobDefinitionWizardRules(form, t)

  // 切非 INCREMENTAL 时自动清空 watermarkField,避免脏数据被 build 进 bundle
  watch(
    () => form.executionMode,
    (mode) => {
      if (mode !== 'INCREMENTAL') form.watermarkField = ''
    },
  )
  // 切 MANUAL 时自动清空 scheduleExpr / calendar / window
  watch(
    () => form.scheduleType,
    (type) => {
      if (type === 'MANUAL') {
        form.scheduleExpr = ''
        form.dependsOnJobCode = ''
        form.calendarCode = ''
        form.windowCode = ''
      }
    },
  )

  const reviewJob = computed(() => ({
    ...form,
    id: 0,
    tenantId: tenant.tenantId,
    createdAt: '',
    updatedAt: '',
  }))

  function clearAssociationOptions() {
    queueOptions.value = []
    channelOptions.value = []
    templateOptions.value = []
    workflowOptions.value = []
    alertRoutingOptions.value = []
    selectedChannelIds.value = []
    selectedTemplateIds.value = []
    selectedWorkflowIds.value = []
    selectedAlertRoutingIds.value = []
  }

  function resetWizardDraft() {
    const initial = newWizardForm()
    for (const key of Object.keys(form)) {
      if (!(key in initial)) Reflect.deleteProperty(form, key)
    }
    Object.assign(form, initial)
    fileChannelsJson.value = ''
    fileTemplatesJson.value = ''
    workflowDefinitionsJson.value = ''
    alertRoutingsJson.value = ''
    bundlePrefillJson.value = ''
    bundlePrefillVisible.value = false
    step.value = 0
    clearAssociationOptions()
    formRef.value?.clearValidate?.()
    markPristine()
  }

  // 左侧导航栏收缩：桌面按用户偏好（持久化）；笔电/平板（≤1280）默认收起、可临时展开；手机隐藏改用顶部紧凑步骤条
  const { isTablet } = useResponsive()
  const railPreferCollapsed = useLocalBooleanPreference(STORAGE_KEYS.jobWizardRailCollapsed, false)
  const railTabletExpanded = ref(false)
  const railCollapsed = computed(() =>
    isTablet.value ? !railTabletExpanded.value : railPreferCollapsed.value,
  )
  function toggleRail() {
    if (isTablet.value) railTabletExpanded.value = !railTabletExpanded.value
    else railPreferCollapsed.value = !railPreferCollapsed.value
  }

  const wizardDraftKey = computed(
    () => `${STORAGE_KEYS.jobWizardDraftPrefix}${tenant.tenantId || 'default'}`,
  )
  const wizardDraft = useFormLocalDraft({
    storageKey: wizardDraftKey,
    capture: () => ({
      step: step.value,
      form: { ...form },
      selectedChannelIds: [...selectedChannelIds.value],
      selectedTemplateIds: [...selectedTemplateIds.value],
      selectedWorkflowIds: [...selectedWorkflowIds.value],
      selectedAlertRoutingIds: [...selectedAlertRoutingIds.value],
      fileChannelsJson: fileChannelsJson.value,
      fileTemplatesJson: fileTemplatesJson.value,
      workflowDefinitionsJson: workflowDefinitionsJson.value,
      alertRoutingsJson: alertRoutingsJson.value,
    }),
    apply: (data) => {
      Object.assign(form, data.form)
      selectedChannelIds.value = Array.isArray(data.selectedChannelIds)
        ? [...data.selectedChannelIds]
        : []
      selectedTemplateIds.value = Array.isArray(data.selectedTemplateIds)
        ? [...data.selectedTemplateIds]
        : []
      selectedWorkflowIds.value = Array.isArray(data.selectedWorkflowIds)
        ? [...data.selectedWorkflowIds]
        : []
      selectedAlertRoutingIds.value = Array.isArray(data.selectedAlertRoutingIds)
        ? [...data.selectedAlertRoutingIds]
        : []
      fileChannelsJson.value = data.fileChannelsJson ?? ''
      fileTemplatesJson.value = data.fileTemplatesJson ?? ''
      workflowDefinitionsJson.value = data.workflowDefinitionsJson ?? ''
      alertRoutingsJson.value = data.alertRoutingsJson ?? ''
      step.value = Math.min(Math.max(0, data.step ?? 0), steps.value.length - 1)
    },
    isEmpty: (data) =>
      !data.form.jobCode.trim() &&
      !data.form.jobName.trim() &&
      !data.fileChannelsJson.trim() &&
      !data.fileTemplatesJson.trim() &&
      !data.workflowDefinitionsJson.trim() &&
      !data.alertRoutingsJson.trim() &&
      data.selectedChannelIds.length === 0 &&
      data.selectedTemplateIds.length === 0,
    autoSaveSource: () => [
      step.value,
      { ...form },
      selectedChannelIds.value,
      selectedTemplateIds.value,
      selectedWorkflowIds.value,
      selectedAlertRoutingIds.value,
      fileChannelsJson.value,
      fileTemplatesJson.value,
      workflowDefinitionsJson.value,
      alertRoutingsJson.value,
    ],
    canAutoSave: () => !saving.value && Boolean(tenant.tenantId),
  })

  // 草稿提示只在进入向导时让用户做一次决定：待决期间暂停自动保存（避免覆盖旧草稿），
  // 用户未恢复就进入下一步视为放弃旧草稿，并从当前输入继续自动保存，防止提示残留到后续步骤。
  watch(step, (value, previous) => {
    if (value > previous && wizardDraft.pendingSavedAt.value != null) {
      wizardDraft.discardDraft()
      wizardDraft.saveDraft()
    }
  })

  function onRestoreWizardDraft() {
    if (wizardDraft.restoreDraft()) {
      ElMessage.success(t('dirtyForm.draftRestored'))
    }
  }

  onMounted(() => {
    wizardDraft.checkDraft()
  })

  watch(
    () => tenant.tenantId,
    () => {
      resetWizardDraft()
      wizardDraft.checkDraft()
    },
    { flush: 'sync' },
  )

  watch(
    [() => tenant.tenantId, actor],
    () => {
      optionsScope.begin()
      clearAssociationOptions()
      associationsLoading.value = false
    },
    { flush: 'sync' },
  )
  useTenantReload(loadWizardOptions)
  watch(actor, () => {
    if (!tenant.tenantId) return
    void loadWizardOptions().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error)
      logError(`Job wizard options reload failed: ${message}`, { kind: 'jobWizardOptions' })
    })
  })

  async function loadWizardOptions() {
    const scope = optionsScope.begin()
    associationsLoading.value = true
    try {
      const [enums, queues] = await Promise.all([getMetaEnums(), getMetaQueues(scope.tenantId)])
      if (!optionsScope.isCurrent(scope)) return
      executionModeOptions.value = enums.executionMode ?? []
      scheduleTypeOptions.value = enums.scheduleType ?? []
      queueOptions.value = queues
      await loadAssociations(scope)
    } finally {
      if (optionsScope.isCurrent(scope)) associationsLoading.value = false
    }
  }

  async function loadAssociations(scope: ReturnType<typeof optionsScope.begin>) {
    const tid = scope.tenantId
    const [channels, templates, workflows, alerts] = await Promise.all([
      queryFileChannels(tid).catch(() => [] as ConsoleFileChannelResponse[]),
      queryFileTemplates(tid, 1, 200)
        .then((p) => p.items ?? [])
        .catch(() => [] as ConsoleFileTemplateResponse[]),
      workflowApi
        .listDefinitions({ tenantId: tid, page: 1, pageSize: 200 })
        .then((r) => r.records ?? [])
        .catch(() => [] as ConsoleWorkflowDefinitionResponse[]),
      governanceApi.listAlertRoutings(tid).catch(() => [] as GovernanceAlertRoutingRow[]),
    ])
    // 同一代次覆盖元数据与关联读取，旧租户回包不能恢复选项或解除新读取状态。
    if (!optionsScope.isCurrent(scope)) return
    channelOptions.value = channels.flatMap((channel) =>
      typeof channel.id === 'number' ? [{ ...channel, id: channel.id }] : [],
    )
    templateOptions.value = templates
    workflowOptions.value = workflows
    alertRoutingOptions.value = alerts
  }

  async function next() {
    if (advancing.value || saving.value || step.value >= steps.value.length - 1) return
    const scope = navigationScope.begin()
    const revision = submissionRevision
    const initialStep = step.value
    advancing.value = true
    try {
      if (initialStep <= 3) {
        const valid = await formRef.value?.validate().catch(() => false)
        if (!valid) return
      }
      // 异步校验只推进发起时的同一步，输入或主体变化后必须重新校验。
      if (
        !navigationScope.isCurrent(scope) ||
        revision !== submissionRevision ||
        step.value !== initialStep
      )
        return
      step.value = initialStep + 1
    } finally {
      advancing.value = false
    }
  }

  function parseArray(raw: string): Array<Record<string, unknown>> {
    if (!raw.trim()) return []
    const parsed = parseJsonSafe(raw)
    if (!Array.isArray(parsed)) throw new Error(t('jobDefinitionWizard.errJsonMustBeArray'))
    return parsed as Array<Record<string, unknown>>
  }

  function countArray(raw: string) {
    try {
      return parseArray(raw).length
    } catch {
      return t('jobDefinitionWizard.countFormatError')
    }
  }

  function summarizeCount(refCount: number, json: string) {
    const newCount = countArray(json)
    if (typeof newCount === 'string') return newCount
    if (refCount === 0 && newCount === 0) return 0
    if (refCount === 0) return t('jobDefinitionWizard.countCreate', { n: newCount })
    if (newCount === 0) return t('jobDefinitionWizard.countRef', { n: refCount })
    return t('jobDefinitionWizard.countRefAndCreate', { ref: refCount, create: newCount })
  }

  function selectedNames<T extends { id?: number }>(
    ids: number[],
    options: T[],
    label: (item: T) => string | undefined,
  ) {
    return ids.flatMap((id) => {
      const item = options.find((option) => option.id === id)
      return item ? [label(item) || String(id)] : []
    })
  }
  const selectedReview = computed(() => ({
    channels: selectedNames(
      selectedChannelIds.value,
      channelOptions.value,
      (item) => item.channelCode,
    ),
    templates: selectedNames(
      selectedTemplateIds.value,
      templateOptions.value,
      (item) => item.templateCode,
    ),
    workflows: selectedNames(
      selectedWorkflowIds.value,
      workflowOptions.value,
      (item) => item.workflowCode,
    ),
    alerts: selectedNames(
      selectedAlertRoutingIds.value,
      alertRoutingOptions.value,
      (item) => item.routeCode,
    ),
  }))

  function stringifyArray(value: unknown) {
    return Array.isArray(value) && value.length ? JSON.stringify(value, null, 2) : ''
  }

  function goExportSource() {
    bundlePrefillVisible.value = false
    void router.push('/jobs/definitions')
  }

  function applyBundlePrefill() {
    try {
      const parsed = parseJsonSafe(bundlePrefillJson.value) as Record<string, unknown> | null
      const dataField = parsed?.data as Record<string, unknown> | undefined
      const payload = (parsed?.bundle ?? dataField?.bundle ?? parsed) as
        Record<string, unknown> | undefined
      const job = Array.isArray(payload?.jobDefinitions) ? payload.jobDefinitions[0] : null
      if (job && typeof job === 'object') {
        Object.assign(form, createEmptyJobEditForm(), job)
        form.jobType = form.jobType || 'GENERAL'
        form.scheduleType = form.scheduleType || 'MANUAL'
        form.executionMode = form.executionMode || 'FULL'
        form.enabled = form.enabled !== false
      }
      fileChannelsJson.value = stringifyArray(payload?.fileChannels)
      fileTemplatesJson.value = stringifyArray(payload?.fileTemplates)
      workflowDefinitionsJson.value = stringifyArray(payload?.workflowDefinitions)
      alertRoutingsJson.value = stringifyArray(payload?.alertRoutings)
      // 预填 bundle 没有显式 ref 概念,统一走 JSON 路径
      selectedChannelIds.value = []
      selectedTemplateIds.value = []
      selectedWorkflowIds.value = []
      selectedAlertRoutingIds.value = []
      bundlePrefillVisible.value = false
      ElMessage.success(t('jobDefinitionWizard.prefillSuccess'))
      bundlePrefillJson.value = ''
    } catch {
      ElMessage.error(t('jobDefinitionWizard.prefillBadJson'))
    }
  }

  function buildBundle(): JobBundlePayload {
    // 引用现有实体: 必须送完整 spec 字段(channelType/channelName/templateType/... 等),
    // 不能只送 {id, code} —— TenantConfigInitApplyHandlers.fileChannelSpec/fileTemplateSpec/...
    // 走 SpecHandler.upsertable() 路径,会读全字段做 upsert,缺字段直接 NPE / 持久化错列。
    // 这里把下拉里选中的整条 response 透传(展开为 Record<string, unknown>),
    // 由后端按 spec 字段名取用,缺失字段保留 null/undefined 不写。
    const channelRefs = selectedChannelIds.value.flatMap((id) => {
      const channel = channelOptions.value.find((candidate) => candidate.id === id)
      return channel ? [{ ...channel } as Record<string, unknown>] : []
    })
    const selectedTemplates = selectedTemplateIds.value.map((id) =>
      templateOptions.value.find((template) => template.id === id),
    )
    const existingTemplates = selectedTemplates.filter(
      (template): template is ConsoleFileTemplateResponse => !!template,
    )
    const templateRefs = existingTemplates.map(
      (template) =>
        ({
          ...template,
        }) as Record<string, unknown>,
    )
    const selectedWorkflows = selectedWorkflowIds.value.map((id) =>
      workflowOptions.value.find((workflow) => workflow.id === id),
    )
    const existingWorkflows = selectedWorkflows.filter(
      (workflow): workflow is ConsoleWorkflowDefinitionResponse => !!workflow,
    )
    const workflowRefs = existingWorkflows.map(
      (workflow) =>
        ({
          ...workflow,
        }) as Record<string, unknown>,
    )
    const selectedAlertRoutings = selectedAlertRoutingIds.value.map((id) =>
      alertRoutingOptions.value.find((routing) => routing.id === id),
    )
    const existingAlertRoutings = selectedAlertRoutings.filter(
      (routing): routing is GovernanceAlertRoutingRow => !!routing,
    )
    const alertRoutingRefs = existingAlertRoutings.map(
      (routing) =>
        ({
          ...routing,
        }) as Record<string, unknown>,
    )

    return {
      jobDefinitions: [
        {
          jobCode: form.jobCode.trim(),
          jobName: form.jobName.trim(),
          jobType: form.jobType,
          bizType: form.bizType.trim() || undefined,
          scheduleType: form.scheduleType,
          scheduleExpr: form.scheduleExpr.trim() || undefined,
          dependsOnJobCode:
            form.scheduleType === 'MANUAL' ? '' : form.dependsOnJobCode.trim() || undefined,
          timezone: form.timezone.trim() || undefined,
          triggerMode: form.triggerMode.trim() || undefined,
          ...(canManageSystem.value
            ? {
                workerGroup: form.workerGroup.trim() || undefined,
                queueCode: form.queueCode || undefined,
              }
            : {}),
          calendarCode: form.calendarCode.trim() || undefined,
          windowCode: form.windowCode.trim() || undefined,
          dagEnabled: form.dagEnabled,
          shardStrategy: form.shardStrategy.trim() || undefined,
          executionMode: form.executionMode,
          watermarkField:
            form.executionMode === 'INCREMENTAL' ? form.watermarkField.trim() : undefined,
          retryPolicy: form.retryPolicy.trim() || undefined,
          retryMaxCount: form.retryMaxCount,
          timeoutSeconds: form.timeoutSeconds,
          executionHandler: form.executionHandler.trim() || undefined,
          paramSchema: form.paramSchema.trim() || undefined,
          defaultParams: form.defaultParams.trim() || undefined,
          priority: form.priority,
          enabled: form.enabled,
          description: form.description.trim() || undefined,
        },
      ],
      fileChannels: [...channelRefs, ...parseArray(fileChannelsJson.value)],
      fileTemplates: [...templateRefs, ...parseArray(fileTemplatesJson.value)],
      workflowDefinitions: [...workflowRefs, ...parseArray(workflowDefinitionsJson.value)],
      alertRoutings: [...alertRoutingRefs, ...parseArray(alertRoutingsJson.value)],
    }
  }

  function switchToQuickCreate() {
    void router.push({ path: '/jobs/definitions', query: { action: 'create' } })
  }

  async function submit() {
    if (saving.value || !canWriteSystem.value) return
    const scope = submissionScope.begin()
    const revision = submissionRevision
    const submittedJobCode = form.jobCode.trim()
    const expectedHeader = headerTenant()
    const authSession = currentAuthSession()
    if (!isSharedAuthRevisionCurrent()) return
    const isCurrent = () =>
      submissionScope.isCurrent(scope) &&
      revision === submissionRevision &&
      headerTenant() === expectedHeader &&
      currentAuthSession() === authSession &&
      isSharedAuthRevisionCurrent()
    saving.value = true
    let sent = false
    try {
      const tenantId = tenant.tenantId
      const bundle = buildBundle()
      const command = prepareRecovery('JOB_BUNDLE_CREATE', tenantId)
      if (!command) return
      sent = true
      const response = await jobApi.createBundle(
        {
          tenantId,
          mode: 'SKIP_EXISTING',
          dryRun: false,
          bundle,
        },
        command.key,
      )
      sent = false
      if (!isCurrent()) return
      const outcome = assessBatchInitOutcome(response.result)
      if (!outcome.fullySuccessful) {
        const failedTenantNames = outcome.failedTenantIds.join(', ')
        const tenantSummary = failedTenantNames || tenant.tenantId
        ElMessage.error(
          t('jobDefinitionWizard.createBundleFailed', {
            tenants: tenantSummary,
          }),
        )
        return
      }
      if (!clearConfigBatchRecovery(command)) {
        ElMessage.warning(t('configBatchRecovery.cleanupFailed'))
      }
      refreshRecoveryCommands()
      ElMessage.success(
        form.enabled
          ? t('jobDefinitionWizard.createBundleSuccess')
          : t('jobDefinitionWizard.createBundleSuccessDisabled'),
      )
      wizardDraft.clearDraft()
      markPristine()
      await router.push({ path: '/jobs/definitions', query: { jobCode: submittedJobCode } })
    } catch (error) {
      if (!isCurrent()) return
      if (error instanceof SyntaxError) {
        ElMessage.error(t('jobDefinitionWizard.relatedJsonInvalid'))
      } else {
        const status = (error as { response?: { status?: number } })?.response?.status
        if (sent && isCurrent() && (isConsoleServiceUnavailable(error) || status === 409)) {
          ElMessage.warning(t('jobDefinitionWizard.createBundleUnknownOutcome'))
        }
        throw error
      }
    } finally {
      saving.value = false
    }
  }
</script>

<style scoped src="./JobDefinitionWizard.css"></style>

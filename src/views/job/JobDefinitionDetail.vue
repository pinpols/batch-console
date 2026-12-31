<template>
  <PageContainer fit>
    <div class="job-detail-shell">
      <el-alert
        v-if="job && !sameTenant"
        :title="t('jobDefinitionDetail.switchTenantForDetails', { tenant: job.tenantId })"
        type="warning"
        :closable="false"
        show-icon
      />

      <el-alert v-if="loadError" type="error" :closable="false" show-icon>
        <template #title>{{ t('jobDefinitionDetail.loadFailed') }}</template>
        <el-button link type="primary" @click="load">{{ t('common.retry') }}</el-button>
      </el-alert>

      <DryRunPlanDialog
        v-if="job && canActOnJob"
        v-model="dryRunVisible"
        :tenant-id="job.tenantId"
        :job-code="job.jobCode"
        :default-params="job.defaultParams"
      />

      <JobDefinitionEditDrawer
        v-if="job && canActOnJob"
        v-model:visible="editDrawerVisible"
        :job="job"
        @saved="onJobEdited"
      />

      <!-- 统一单行顶栏：标题/名称/语义标签居左，操作按钮居右，与运行详情页保持一致 -->
      <header class="job-detail-topbar">
        <div class="job-detail-topbar__left">
          <h1 class="job-detail-topbar__code">{{ job?.jobCode || pageTitle }}</h1>
          <span v-if="job?.jobName" class="job-detail-topbar__sep" aria-hidden="true">·</span>
          <span v-if="job?.jobName" class="job-detail-topbar__name">{{ job.jobName }}</span>
          <div v-if="job" class="job-detail-topbar__tags">
            <StatusTag :value="job.jobType" category="jobType" />
            <StatusTag :value="String(job.enabled)" category="yn" />
            <StatusTag :value="job.executionMode || 'FULL'" category="executionMode" />
            <button
              v-if="job.version != null"
              type="button"
              class="job-detail-version-chip mono"
              :title="t('jobDefinitionVersions.tabVersions')"
              @click="activeTab = 'versions'"
            >
              v{{ job.version }}
            </button>
          </div>
        </div>
        <div class="job-detail-topbar__actions">
          <el-button :icon="Refresh" :loading="loading" @click="load">
            {{ t('common.refresh') }}
          </el-button>
          <el-button v-if="canActOnJob" :icon="Edit" @click="openEditDrawer">
            {{ t('common.edit') }}
          </el-button>
          <el-button v-if="canActOnJob" :icon="Plus" @click="createSingleNodeWorkflow">
            {{ t('jobDefinitionDetail.createWorkflow') }}
          </el-button>
          <el-button v-if="canActOnJob" :icon="MagicStick" @click="dryRunVisible = true">
            {{ t('jobDefinitionDetail.dryRun') }}
          </el-button>
          <el-button
            v-if="canActOnJob"
            type="primary"
            :icon="Play"
            :loading="triggering"
            @click="triggerJob"
          >
            {{ t('jobDefinitionDetail.manualTrigger') }}
          </el-button>
        </div>
      </header>

      <!-- 全高工作卡：统一胶囊页签 + 铺满视口，消除底部大片留白 -->
      <section class="workspace-card job-detail-workspace">
        <div v-if="loading && !job" class="workspace-card__body job-detail-loading">
          <el-skeleton :rows="8" animated />
        </div>
        <div v-else-if="!job && !loadError" class="workspace-card__body job-detail-empty">
          <EmptyState :description="t('jobDefinitionDetail.emptyJob')" />
        </div>
        <div v-else-if="job" class="workspace-card__body job-detail-workspace__body">
          <div class="hub-tabs-shell">
            <div class="hub-tabs-shell__actions">
              <el-button
                v-show="activeTab === 'runs'"
                size="small"
                text
                type="primary"
                @click="goAllRuns"
              >
                {{ t('jobDefinitionDetail.viewAll') }}
              </el-button>
              <el-button
                v-if="canActOnJob"
                v-show="activeTab === 'workflow'"
                size="small"
                type="primary"
                plain
                :icon="Plus"
                @click="createSingleNodeWorkflow"
              >
                {{ t('jobDefinitionDetail.createWorkflow') }}
              </el-button>
              <span v-if="job.createdAt || job.updatedAt" class="job-detail-meta">
                {{ t('jobConfigBasic.fieldUpdatedAt') }}
                {{ fmtDatetime(job.updatedAt || job.createdAt) }}
              </span>
            </div>
            <el-tabs v-model="activeTab" class="pill-tabs pill-tabs--nav-only">
              <el-tab-pane :label="t('jobDefinitionDetail.tabBasic')" name="basic" />
              <el-tab-pane name="runs">
                <template #label>
                  <span class="pill-tab-label">
                    <span>{{ t('jobDefinitionDetail.tabRuns') }}</span>
                    <span v-if="runsLoaded" class="pill-tab-count">{{ runs.length }}</span>
                  </span>
                </template>
              </el-tab-pane>
              <el-tab-pane name="workflow">
                <template #label>
                  <span class="pill-tab-label">
                    <span>{{ t('jobDefinitionDetail.tabWorkflow') }}</span>
                    <span v-if="workflowsLoaded" class="pill-tab-count">{{
                      workflowRows.length
                    }}</span>
                  </span>
                </template>
              </el-tab-pane>
              <el-tab-pane
                v-if="isFileJob"
                :label="t('jobDefinitionDetail.tabFiles')"
                name="files"
              />
              <el-tab-pane name="alerts">
                <template #label>
                  <span class="pill-tab-label">
                    <span>{{ t('jobDefinitionDetail.tabAlerts') }}</span>
                    <span v-if="alertsLoaded" class="pill-tab-count">{{ alertRows.length }}</span>
                  </span>
                </template>
              </el-tab-pane>
              <el-tab-pane name="audit">
                <template #label>
                  <span class="pill-tab-label">
                    <span>{{ t('jobDefinitionDetail.tabAudit') }}</span>
                    <span v-if="auditsLoaded" class="pill-tab-count">{{ auditRows.length }}</span>
                  </span>
                </template>
              </el-tab-pane>
              <el-tab-pane name="versions">
                <template #label>
                  <span class="pill-tab-label">
                    <span>{{ t('jobDefinitionVersions.tabVersions') }}</span>
                    <span v-if="versionsCount !== null" class="pill-tab-count">{{
                      versionsCount
                    }}</span>
                  </span>
                </template>
              </el-tab-pane>
            </el-tabs>
          </div>

          <div class="workspace-card__panel job-detail-panel">
            <!-- Tab 1: 配置概览（方案 B：纯执行单元配置，不含 Cron/日历/调度概念） -->
            <div v-show="activeTab === 'basic'" class="jd-overview">
              <div class="jd-overview-grid">
                <section class="jd-section">
                  <header class="jd-section__head">
                    <h3>{{ t('jobDefinitionDetail.sectionExecution') }}</h3>
                  </header>
                  <el-descriptions :column="isMobile ? 1 : 2" border size="small">
                    <el-descriptions-item :label="t('jobConfigBasic.fieldJobType')">
                      <StatusTag :value="job.jobType" category="jobType" />
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldExecutionMode')">
                      <StatusTag :value="job.executionMode || 'FULL'" category="executionMode" />
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldEnabled')">
                      <StatusTag :value="String(job.enabled)" category="yn" />
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldWatermark')">
                      <span class="mono">{{ job.watermarkField || '—' }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item
                      :label="t('jobConfigBasic.fieldExecutionHandler')"
                      :span="isMobile ? 1 : 2"
                    >
                      <span class="mono">{{ job.executionHandler || '—' }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldCreatedAt')">
                      {{ fmtDatetime(job.createdAt) }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldUpdatedAt')">
                      {{ fmtDatetime(job.updatedAt) }}
                    </el-descriptions-item>
                  </el-descriptions>
                </section>

                <section class="jd-section">
                  <header class="jd-section__head">
                    <h3>{{ t('jobConfigBasic.groupResource') }}</h3>
                  </header>
                  <el-descriptions :column="isMobile ? 1 : 2" border size="small">
                    <el-descriptions-item :label="t('jobConfigBasic.fieldQueueCode')">
                      <span class="mono">{{ job.queueCode || '—' }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldWorkerGroup')">
                      <span v-if="job.workerGroup" class="jd-worker-val">
                        <component
                          :is="resolveWorkerTypeIcon(job.workerGroup)"
                          :size="13"
                          class="jd-worker-val__icon"
                          aria-hidden="true"
                        />
                        <span class="mono">{{ job.workerGroup }}</span>
                      </span>
                      <span v-else>—</span>
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldPriority')">
                      {{ job.priority ?? '—' }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldShardStrategy')">
                      {{ job.shardStrategy || '—' }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldTimeoutSeconds')">
                      {{ job.timeoutSeconds ?? '—' }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldRetryPolicy')">
                      {{ job.retryPolicy || '—' }}
                    </el-descriptions-item>
                    <el-descriptions-item :label="t('jobConfigBasic.fieldRetryMaxCount')">
                      {{ job.retryMaxCount ?? '—' }}
                    </el-descriptions-item>
                  </el-descriptions>
                  <div v-if="canActOnJob" class="jd-section__actions">
                    <el-button
                      v-if="canManageSystem && canOpenGovernance('/governance/queues')"
                      size="small"
                      @click="router.push('/governance/queues')"
                    >
                      {{ t('jobDefinitionDetail.maintainQueue') }}
                    </el-button>
                    <el-button
                      v-if="canOpenGovernance('/governance/quota')"
                      size="small"
                      @click="router.push('/governance/quota')"
                    >
                      {{ t('jobDefinitionDetail.maintainQuota') }}
                    </el-button>
                    <el-button size="small" @click="router.push('/self-service')">
                      {{ t('jobDefinitionDetail.btnSelfService') }}
                    </el-button>
                  </div>
                </section>
              </div>

              <section class="jd-section">
                <header class="jd-section__head">
                  <h3>{{ t('jobDefinitionList.systemPipelineTitle') }}</h3>
                </header>
                <SystemPipelineStages :code="systemPipelineCode" :stages="systemPipelineStages" />
              </section>

              <section class="jd-section">
                <header class="jd-section__head">
                  <h3>{{ t('jobConfigBasic.groupParams') }}</h3>
                </header>
                <p v-if="!hasDefaultParams && !hasParamSchema" class="jd-params-empty">
                  {{ t('common.notConfigured') }}
                </p>
                <div v-else class="jd-params-stack">
                  <div v-if="hasDefaultParams" class="jd-param-box">
                    <StructuredSummaryList :data="job.defaultParams" layout="list" />
                    <RawJsonDisclosure
                      :data="job.defaultParams"
                      :title="t('jobConfigBasic.fieldDefaultParams')"
                      compact
                    />
                  </div>
                  <RawJsonDisclosure
                    v-if="hasParamSchema"
                    :data="job.paramSchema"
                    :title="t('jobConfigBasic.fieldParamSchema')"
                    compact
                  />
                </div>
              </section>
            </div>

            <!-- Tab 2: 运行历史 -->
            <div v-show="activeTab === 'runs'" class="tab-panel tab-panel--fill">
              <el-table
                v-loading="runsLoading"
                :data="runs"
                size="small"
                stripe
                border
                class="console-table detail-table"
                :empty-text="t('jobDefinitionDetail.emptyRuns')"
                @row-click="goRunDetail"
              >
                <template #empty>
                  <EmptyState :description="t('jobDefinitionDetail.emptyRuns')" :image-size="64">
                    <template v-if="canActOnJob && canWriteSystem" #action>
                      <el-button
                        type="primary"
                        plain
                        size="small"
                        :icon="Play"
                        :loading="triggering"
                        @click="triggerJob"
                        >{{ t('jobDefinitionDetail.btnTrigger') }}</el-button
                      >
                    </template>
                  </EmptyState>
                </template>
                <el-table-column
                  prop="instanceNo"
                  :label="t('jobDefinitionDetail.colInstanceNo')"
                  min-width="220"
                >
                  <template #default="{ row }">
                    <span class="long-link-cell">
                      <span class="cell-link">{{ row.instanceNo }}</span>
                      <CopyableText v-if="row.instanceNo" :text="row.instanceNo" icon-only />
                    </span>
                  </template>
                </el-table-column>
                <el-table-column :label="t('jobDefinitionDetail.colStatus')" width="124">
                  <template #default="{ row }">
                    <StatusTag :value="row.instanceStatus" category="instance" />
                  </template>
                </el-table-column>
                <el-table-column
                  prop="bizDate"
                  :label="t('jobDefinitionDetail.colBizDate')"
                  width="120"
                />
                <DatetimeColumn
                  prop="startedAt"
                  :label="t('jobDefinitionDetail.colStartedAt')"
                  width="168"
                />
                <DatetimeColumn
                  prop="finishedAt"
                  :label="t('jobDefinitionDetail.colFinishedAt')"
                  width="168"
                />
              </el-table>
            </div>

            <!-- Tab 3: 关联编排 -->
            <div v-show="activeTab === 'workflow'" class="tab-panel tab-panel--fill">
              <el-table
                v-loading="workflowsLoading"
                :data="workflowRows"
                size="small"
                stripe
                border
                class="console-table detail-table"
                :empty-text="t('jobDefinitionDetail.emptyWorkflows')"
                @row-click="goWorkflowDesigner"
              >
                <template #empty>
                  <EmptyState
                    :description="t('jobDefinitionDetail.emptyWorkflows')"
                    :image-size="64"
                  >
                    <template v-if="canActOnJob" #action>
                      <el-button
                        type="primary"
                        plain
                        size="small"
                        :icon="Plus"
                        @click="createSingleNodeWorkflow"
                      >
                        {{ t('jobDefinitionDetail.createWorkflow') }}
                      </el-button>
                    </template>
                  </EmptyState>
                </template>
                <el-table-column
                  prop="workflowCode"
                  :label="t('jobDefinitionDetail.colWorkflowCode')"
                  min-width="200"
                >
                  <template #default="{ row }">
                    <span class="long-link-cell">
                      <span class="cell-link">{{ row.workflowCode }}</span>
                      <CopyableText v-if="row.workflowCode" :text="row.workflowCode" icon-only />
                    </span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="workflowName"
                  :label="t('jobDefinitionDetail.colName')"
                  min-width="180"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.workflowName" :text="row.workflowName" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column
                  prop="workflowType"
                  :label="t('jobDefinitionDetail.colType')"
                  width="112"
                />
                <el-table-column
                  prop="version"
                  :label="t('jobDefinitionDetail.colVersion')"
                  width="76"
                />
                <el-table-column
                  prop="enabled"
                  :label="t('jobDefinitionDetail.colEnabled')"
                  width="96"
                >
                  <template #default="{ row }">
                    <StatusTag :value="String(row.enabled)" category="yn" />
                  </template>
                </el-table-column>
              </el-table>
            </div>

            <!-- Tab 4: 关联文件（仅导入/导出作业） -->
            <div v-if="isFileJob" v-show="activeTab === 'files'" class="tab-panel tab-panel--fill">
              <JobRelatedFilesTab :tenant-id="job.tenantId" :job-code="job.jobCode" hide-toolbar />
            </div>

            <!-- Tab 5: 告警监控 -->
            <div v-show="activeTab === 'alerts'" class="tab-panel tab-panel--fill">
              <section class="monitoring-summary">
                <span class="monitoring-summary__title">{{
                  t('jobDefinitionDetail.monitoringTitle')
                }}</span>
                <span class="monitoring-summary__divider" aria-hidden="true" />
                <dl class="monitoring-summary__items">
                  <div v-for="item in monitoringSummary" :key="item.label">
                    <dt>{{ item.label }}</dt>
                    <dd>{{ item.value }}</dd>
                  </div>
                </dl>
                <router-link
                  class="cell-link monitoring-summary__edit"
                  :to="{
                    path: '/observability/job-monitoring-policies',
                    query: { jobCode: job.jobCode },
                  }"
                >
                  {{ t('jobDefinitionDetail.monitoringEdit') }}
                </router-link>
              </section>
              <el-table
                v-loading="alertsLoading"
                :data="alertRows"
                size="small"
                stripe
                border
                class="console-table detail-table"
                :empty-text="t('jobDefinitionDetail.emptyAlerts')"
              >
                <template #empty>
                  <EmptyState :description="t('jobDefinitionDetail.emptyAlerts')" :image-size="64">
                    <template v-if="canOpenPath('/observability/job-monitoring-policies')" #action>
                      <el-button
                        type="primary"
                        plain
                        size="small"
                        :icon="ArrowUpRight"
                        @click="
                          router.push({
                            path: '/observability/job-monitoring-policies',
                            query: { fromPath: route.fullPath },
                          })
                        "
                        >{{ t('jobDefinitionDetail.goMonitoringPolicy') }}</el-button
                      >
                    </template>
                  </EmptyState>
                </template>
                <el-table-column
                  prop="routeCode"
                  :label="t('jobDefinitionDetail.colRouteCode')"
                  min-width="160"
                >
                  <template #default="{ row }">
                    <CopyableText v-if="row.routeCode" :text="row.routeCode" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <el-table-column prop="team" :label="t('jobDefinitionDetail.colTeam')" width="140">
                  <template #default="{ row }"
                    ><CopyableText v-if="row.team" :text="row.team" /><span v-else
                      >—</span
                    ></template
                  >
                </el-table-column>
                <el-table-column
                  prop="severity"
                  :label="t('jobDefinitionDetail.colSeverity')"
                  width="100"
                />
                <el-table-column
                  prop="receiver"
                  :label="t('jobDefinitionDetail.colReceiver')"
                  min-width="200"
                >
                  <template #default="{ row }"
                    ><CopyableText v-if="row.receiver" :text="row.receiver" /><span v-else
                      >—</span
                    ></template
                  >
                </el-table-column>
                <el-table-column
                  prop="enabled"
                  :label="t('jobDefinitionDetail.colEnabled')"
                  width="96"
                >
                  <template #default="{ row }">
                    <StatusTag :value="String(row.enabled)" category="yn" />
                  </template>
                </el-table-column>
              </el-table>
            </div>

            <!-- Tab 6: 审计日志 -->
            <div v-show="activeTab === 'audit'" class="tab-panel tab-panel--fill">
              <el-table
                v-loading="auditLoading"
                :data="auditRows"
                size="small"
                stripe
                border
                class="console-table detail-table"
                :empty-text="t('jobDefinitionDetail.emptyAudit')"
              >
                <template #empty>
                  <EmptyState :description="t('jobDefinitionDetail.emptyAudit')" :image-size="64" />
                </template>
                <el-table-column
                  prop="operationType"
                  :label="t('jobDefinitionDetail.colOperation')"
                  width="180"
                />
                <el-table-column
                  prop="operationResult"
                  :label="t('jobDefinitionDetail.colResult')"
                  width="100"
                />
                <el-table-column
                  prop="operatorId"
                  :label="t('jobDefinitionDetail.colOperator')"
                  min-width="140"
                >
                  <template #default="{ row }"
                    ><CopyableText v-if="row.operatorId" :text="String(row.operatorId)" /><span
                      v-else
                      >—</span
                    ></template
                  >
                </el-table-column>
                <el-table-column
                  prop="detailSummary"
                  :label="t('jobDefinitionDetail.colSummary')"
                  min-width="168"
                >
                  <template #default="{ row }">
                    <JsonPreviewPopover v-if="row.detailSummary" :data="row.detailSummary" />
                    <span v-else class="cell-empty">—</span>
                  </template>
                </el-table-column>
                <DatetimeColumn
                  prop="createdAt"
                  :label="t('jobDefinitionDetail.colCreatedAt')"
                  width="168"
                />
              </el-table>
            </div>
            <!-- Tab 7: 版本历史 -->
            <div v-show="activeTab === 'versions'" class="tab-panel tab-panel--fill">
              <JobDefinitionVersionsTab
                :job-id="job.id"
                :tenant-id="job.tenantId"
                :job-code="job.jobCode"
                :current-version="job.version"
                :can-rollback="canActOnJob"
                :active="activeTab === 'versions'"
                :reload-seq="versionsReloadSeq"
                @loaded="onVersionsLoaded"
                @rolled-back="onJobVersionRolledBack"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { parseJsonSafe } from '@/utils/safeJson'
  import {
    ArrowUpRight,
    Pencil as Edit,
    Play,
    Plus,
    RefreshCw as Refresh,
    Sparkles as MagicStick,
  } from '@lucide/vue'
  import DryRunPlanDialog from '@/components/dialogs/DryRunPlanDialog.vue'
  import { jobApi } from '@/api/job'
  import { instanceApi } from '@/api/instance'
  import { governanceApi, type GovernanceAlertRoutingRow } from '@/api/governance'
  import { workflowApi } from '@/api/workflow'
  import { triggerJobWithReceipt } from './triggerJobWithReceipt'
  import { queryAuditsPage } from '@/api/observabilityQueries'
  import type { ConsoleWorkflowDefinitionResponse } from '@/types/console-api'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { usePermissionStore } from '@/stores/permission'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { currentAuthSession, isSharedAuthRevisionCurrent } from '@/api/authSession'
  import { useResponsive } from '@/composables/useResponsive'
  import { fmtDatetime } from '@/utils/datetime'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import RawJsonDisclosure from '@/components/common/RawJsonDisclosure.vue'
  import StructuredSummaryList from '@/components/common/StructuredSummaryList.vue'
  import JsonPreviewPopover from '@/components/common/JsonPreviewPopover.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import { resolveWorkerTypeIcon } from '@/constants/semanticIcons'
  import JobRelatedFilesTab from './components/JobRelatedFilesTab.vue'
  import SystemPipelineStages from './components/SystemPipelineStages.vue'
  import { fetchPipelineStages } from '@/api/pipelineMeta'
  import JobDefinitionEditDrawer from './components/JobDefinitionEditDrawer.vue'
  import JobDefinitionVersionsTab from './components/JobDefinitionVersionsTab.vue'
  import type {
    ConsoleAuditLogResponse,
    ConsoleJobDefinitionResponse,
    ConsoleJobInstanceResponse,
  } from '@/types/console-api'

  type DetailTab = 'basic' | 'runs' | 'workflow' | 'files' | 'alerts' | 'audit' | 'versions'

  const DETAIL_TABS = new Set<DetailTab>([
    'basic',
    'runs',
    'workflow',
    'files',
    'alerts',
    'audit',
    'versions',
  ])

  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const tenant = useTenantStore()
  const { t } = useI18n({ useScope: 'global' })
  const { canMutateConfig, canManageSystem, canWriteSystem } = usePermission()
  const permissionStore = usePermissionStore()
  function canOpenGovernance(path: string) {
    return (
      permissionStore.hasBackendMenuAccess(path) ||
      (path !== '/governance/queues' &&
        path !== '/governance/quota' &&
        permissionStore.hasBackendMenuAccess('/governance/queues'))
    )
  }
  const { isMobile } = useResponsive()

  type JobDefinitionDetailModel = ConsoleJobDefinitionResponse &
    Partial<{
      dagEnabled: boolean
      defaultParams: string
      expectedDurationSeconds: number
      priority: number
      timezone: string
      triggerMode: string
    }>

  function tabFromQuery(): DetailTab {
    const raw = String(route.query.tab || 'basic')
    // 兼容旧 9-tab 链接：schedule / resource / trigger 已收敛至配置概览
    if (raw === 'schedule' || raw === 'resource' || raw === 'trigger') return 'basic'
    return DETAIL_TABS.has(raw as DetailTab) ? (raw as DetailTab) : 'basic'
  }

  const activeTab = ref<DetailTab>(tabFromQuery())
  const loading = ref(false)
  const loadError = ref(false)
  const triggering = ref(false)
  const dryRunVisible = ref(false)
  const editDrawerVisible = ref(false)
  const job = ref<JobDefinitionDetailModel | null>(null)

  function hasNonEmptyJson(raw?: string | null): boolean {
    if (!raw) return false
    const trimmed = raw.trim()
    return trimmed.length > 0 && trimmed !== '{}' && trimmed !== '[]' && trimmed !== 'null'
  }

  const hasDefaultParams = computed(() => hasNonEmptyJson(job.value?.defaultParams))
  const hasParamSchema = computed(() => hasNonEmptyJson(job.value?.paramSchema))

  /** 监控规则只读摘要：0 或未设置表示已关闭 */
  const monitoringSummary = computed(() => {
    const current = job.value
    if (!current) return []
    const off = t('jobMonitoringPolicy.disabled')
    const seconds = (value?: number | null) =>
      value && value > 0 ? t('jobDefinitionDetail.monitoringSeconds', { n: value }) : off
    const deadline = current.completionDeadlineLocalTime
      ? String(current.completionDeadlineLocalTime)
      : current.dependencyCompletionWindowSeconds
        ? seconds(current.dependencyCompletionWindowSeconds)
        : off
    return [
      { label: t('jobMonitoringPolicy.softRuntime'), value: seconds(current.softRuntimeSeconds) },
      { label: t('jobMonitoringPolicy.startGrace'), value: seconds(current.startGraceSeconds) },
      { label: t('jobMonitoringPolicy.completionDeadline'), value: deadline },
    ]
  })

  // 系统流水线阶段：原列表查看抽屉的内容，查看统一到详情页后放在基本信息页签
  const pipelineStagesByType = ref<Record<string, string[]>>({})
  const systemPipelineCode = computed(() => {
    const type = job.value?.jobType?.toUpperCase() || ''
    if (type === 'BUNDLE_IMPORT') return 'IMPORT'
    if (type === 'BUNDLE_EXPORT') return 'EXPORT'
    if (type === 'BUNDLE_DISPATCH') return 'DISPATCH'
    return type
  })
  const systemPipelineStages = computed(
    () => pipelineStagesByType.value[systemPipelineCode.value] ?? [],
  )
  void fetchPipelineStages()
    .then((stages) => {
      pipelineStagesByType.value = stages
    })
    .catch(() => {
      /* 阶段说明为辅助信息，加载失败时不显示即可 */
    })
  let contextRevision = 0
  let loadRevision = 0
  let runsRevision = 0
  let auditsRevision = 0
  let alertsRevision = 0
  let workflowsRevision = 0
  const triggerScope = useTenantRequestScope()
  const sameTenant = computed(() => !!job.value && job.value.tenantId === tenant.tenantId)
  const canActOnJob = computed(() => sameTenant.value && canMutateConfig.value)
  const runs = ref<ConsoleJobInstanceResponse[]>([])
  const runsLoading = ref(false)
  const runsLoaded = ref(false)
  const auditRows = ref<ConsoleAuditLogResponse[]>([])
  const auditLoading = ref(false)
  const auditsLoaded = ref(false)
  const alertRows = ref<GovernanceAlertRoutingRow[]>([])
  const alertsLoading = ref(false)
  const alertsLoaded = ref(false)
  const workflowRows = ref<ConsoleWorkflowDefinitionResponse[]>([])
  const workflowsLoading = ref(false)
  const workflowsLoaded = ref(false)
  const versionsCount = ref<number | null>(null)
  const versionsReloadSeq = ref(0)

  const jobId = computed(() => {
    if (route.path && !route.path.startsWith('/jobs/')) return 0
    return Number(route.params.id)
  })
  const tenantId = computed(() => String(route.query.tenantId || tenant.tenantId))
  const pageTitle = computed(() =>
    job.value
      ? t('jobDefinitionDetail.pageTitleWithCode', { code: job.value.jobCode })
      : t('jobDefinitionDetail.pageTitle'),
  )

  const isFileJob = computed(
    () => job.value?.jobType === 'IMPORT' || job.value?.jobType === 'EXPORT',
  )

  function isUnsupportedFileTabJobType(jobType: string | null | undefined): boolean {
    return jobType !== 'IMPORT' && jobType !== 'EXPORT'
  }

  async function load() {
    const targetId = jobId.value
    const targetTenant = tenantId.value
    const context = contextRevision
    const request = ++loadRevision
    loadError.value = false
    if (!Number.isFinite(targetId) || targetId <= 0) {
      job.value = null
      loading.value = false
      return
    }
    if (job.value && (job.value.id !== targetId || job.value.tenantId !== targetTenant)) {
      job.value = null
      runs.value = []
      auditRows.value = []
      alertRows.value = []
      workflowRows.value = []
      versionsCount.value = null
    }
    loading.value = true
    try {
      const result = await jobApi.getDefinition(targetId, targetTenant)
      if (request !== loadRevision || context !== contextRevision) return
      ++runsRevision
      ++auditsRevision
      ++alertsRevision
      ++workflowsRevision
      runsLoading.value = false
      auditLoading.value = false
      alertsLoading.value = false
      workflowsLoading.value = false
      job.value = result
      if (activeTab.value === 'files' && isUnsupportedFileTabJobType(job.value.jobType)) {
        activeTab.value = 'basic'
      }
      runsLoaded.value = false
      auditsLoaded.value = false
      alertsLoaded.value = false
      workflowsLoaded.value = false
      void loadLazyTab(activeTab.value)
    } catch {
      if (request === loadRevision && context === contextRevision) loadError.value = true
    } finally {
      if (request === loadRevision && context === contextRevision) loading.value = false
    }
  }

  async function loadRuns() {
    if (!job.value || runsLoaded.value) return
    const sourceJob = job.value
    const context = contextRevision
    const request = ++runsRevision
    runsLoading.value = true
    try {
      const result = await instanceApi.list({
        tenantId: sourceJob.tenantId,
        exactJobCode: sourceJob.jobCode,
        page: 1,
        pageSize: 15,
      })
      if (request !== runsRevision || context !== contextRevision) return
      runs.value = result.records ?? []
      runsLoaded.value = true
    } finally {
      if (request === runsRevision && context === contextRevision) runsLoading.value = false
    }
  }

  async function loadAudits() {
    if (!job.value) return
    const sourceJob = job.value
    const context = contextRevision
    const request = ++auditsRevision
    auditLoading.value = true
    try {
      const result = await queryAuditsPage(sourceJob.tenantId, 1, 50)
      if (request !== auditsRevision || context !== contextRevision) return
      auditRows.value = (result.items ?? [])
        .filter((row) => {
          const text = `${row.operationType ?? ''} ${row.detailSummary ?? ''} ${row.evidenceRef ?? ''}`
          return text.includes(sourceJob.jobCode)
        })
        .slice(0, 50)
      auditsLoaded.value = true
    } finally {
      if (request === auditsRevision && context === contextRevision) auditLoading.value = false
    }
  }

  async function loadAlerts() {
    if (!job.value) return
    const sourceJob = job.value
    const context = contextRevision
    const request = ++alertsRevision
    alertsLoading.value = true
    try {
      const result = await governanceApi.listAlertRoutings(sourceJob.tenantId)
      if (request !== alertsRevision || context !== contextRevision) return
      alertRows.value = result
      alertsLoaded.value = true
    } finally {
      if (request === alertsRevision && context === contextRevision) alertsLoading.value = false
    }
  }

  async function loadWorkflows() {
    if (!job.value) return
    const sourceJob = job.value
    const context = contextRevision
    const request = ++workflowsRevision
    workflowsLoading.value = true
    try {
      const result = await workflowApi.listDefinitions({
        tenantId: sourceJob.tenantId,
        relatedJobCode: sourceJob.jobCode,
        page: 1,
        pageSize: 50,
      })
      if (request !== workflowsRevision || context !== contextRevision) return
      workflowRows.value = result.records ?? []
      workflowsLoaded.value = true
    } finally {
      if (request === workflowsRevision && context === contextRevision)
        workflowsLoading.value = false
    }
  }

  function goWorkflowDesigner(row: ConsoleWorkflowDefinitionResponse) {
    if (!isCurrentTenantForNavigation()) return
    void router.push(`/workflow/viewer/${row.id}`)
  }

  function isCurrentTenantForNavigation() {
    if (!job.value) return false
    if (job.value.tenantId === tenant.tenantId) return true
    ElMessage.warning(
      t('jobDefinitionDetail.switchTenantForDetails', { tenant: job.value.tenantId }),
    )
    return false
  }

  function createSingleNodeWorkflow() {
    if (!job.value || !canActOnJob.value || !isCurrentTenantForNavigation()) return
    void router.push({
      path: '/workflow/designer',
      query: {
        fromJobCode: job.value.jobCode,
        ...(job.value.jobName ? { fromJobName: job.value.jobName } : {}),
      },
    })
  }

  function loadLazyTab(tab: DetailTab) {
    if (tab === 'runs') return loadRuns()
    if (tab === 'audit' && !auditsLoaded.value) return loadAudits()
    if (tab === 'alerts' && !alertsLoaded.value) return loadAlerts()
    if (tab === 'workflow' && !workflowsLoaded.value) return loadWorkflows()
  }

  async function triggerJob() {
    if (!job.value || !canMutateConfig.value || !isCurrentTenantForNavigation()) return
    const sourceJob = job.value
    const scope = triggerScope.begin()
    const authSession = currentAuthSession()
    const isCurrent = () =>
      triggerScope.isCurrent(scope) &&
      isSharedAuthRevisionCurrent() &&
      currentAuthSession() === authSession &&
      canActOnJob.value &&
      job.value?.id === sourceJob.id &&
      job.value?.tenantId === sourceJob.tenantId
    let payloadText = sourceJob.defaultParams?.trim() || '{}'
    try {
      const { value } = await ElMessageBox.prompt(
        t('jobDefinitionDetail.triggerPromptMessage'),
        t('jobDefinitionDetail.triggerPromptTitle', { code: sourceJob.jobCode }),
        {
          inputType: 'textarea',
          inputValue: payloadText,
          confirmButtonText: t('jobDefinitionDetail.triggerConfirm'),
          cancelButtonText: t('common.cancel'),
          inputValidator: (v: string) => {
            const text = v?.trim() || '{}'
            try {
              parseJsonSafe(text)
              return true
            } catch {
              return t('jobDefinitionDetail.invalidJson')
            }
          },
        },
      )
      payloadText = value?.trim() || '{}'
    } catch {
      return
    }
    if (!isCurrent()) return
    triggering.value = true
    try {
      const workflowDefinitionId = sourceJob.defaultWorkflowDefinitionId ?? 0
      const requestTenantId = sourceJob.tenantId
      const triggerPayload = parseJsonSafe(payloadText) as Record<string, unknown>
      await triggerJobWithReceipt({
        workflowDefinitionId,
        tenantId: requestTenantId,
        jobCode: sourceJob.jobCode,
        payload: triggerPayload,
        router,
        t,
        isCurrent,
      })
      if (!isCurrent()) return
      runsLoaded.value = false
      if (activeTab.value === 'runs') await loadRuns()
    } finally {
      triggering.value = false
    }
  }

  function goAllRuns() {
    if (!job.value || !isCurrentTenantForNavigation()) return
    void router.push({
      path: ROUTE_PATHS.jobInstances,
      query: { exactJobCode: job.value.jobCode, range: 'all' },
    })
  }

  function openEditDrawer() {
    if (!job.value || !canMutateConfig.value || !isCurrentTenantForNavigation()) return
    editDrawerVisible.value = true
  }

  function onJobEdited() {
    versionsReloadSeq.value += 1
    void load()
  }

  function onVersionsLoaded(count: number) {
    versionsCount.value = count
  }

  function onJobVersionRolledBack() {
    auditsLoaded.value = false
    void load()
  }

  function goRunDetail(row: ConsoleJobInstanceResponse) {
    if (!isCurrentTenantForNavigation()) return
    void router.push(`/monitor/job-instances/${row.id}`)
  }

  watch(activeTab, (tab) => {
    void loadLazyTab(tab)
    if (route.query.tab !== tab) {
      void router.replace({ query: { ...route.query, tab } })
    }
  })

  watch(
    () => route.query.tab,
    () => {
      const next = tabFromQuery()
      if (next !== activeTab.value) activeTab.value = next
    },
  )

  watch(
    () => job.value?.jobType,
    (jobType) => {
      if (activeTab.value === 'files' && isUnsupportedFileTabJobType(jobType)) {
        activeTab.value = 'basic'
      }
    },
    { immediate: true },
  )

  watch(
    () => route.query.tenantId,
    () => {
      void load()
    },
  )

  watch(
    [() => tenant.tenantId, () => route.params.id, () => route.query.tenantId],
    () => {
      ++contextRevision
      triggerScope.begin()
      dryRunVisible.value = false
      editDrawerVisible.value = false
    },
    { flush: 'sync' },
  )
  watch(
    canMutateConfig,
    () => {
      triggerScope.begin()
      dryRunVisible.value = false
      editDrawerVisible.value = false
    },
    { flush: 'sync' },
  )

  watch(
    () => route.params.id,
    () => {
      void load()
    },
  )

  useTenantReload(load)
</script>

<style scoped src="./JobDefinitionDetail.css"></style>

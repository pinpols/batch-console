<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'cr-embedded': embedded }">
    <section :class="embedded ? 'cr-embedded__card' : 'workspace-card'">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="statusSegmentValue"
            :items="statusSegmentItems"
            :aria-label="t('configReleaseList.statusLabel')"
            @update:model-value="onStatusSegmentChange"
          />
        </div>
        <div class="workspace-card__bar-right">
          <ExportCenterLink report="config-releases" size="default" :plain="false" />
          <el-button :icon="Settings2" @click="openGovernance">
            {{ t('configReleaseList.governanceCatalog') }}
          </el-button>
          <el-button
            v-if="canManageSystem"
            type="primary"
            :icon="Plus"
            :disabled="writesFrozen"
            @click="openCreate"
          >
            {{ t('configReleaseList.headerCreate') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <ListPageQueryBar
          class="cr-query"
          :filter-busy="queryActionBusy"
          :refresh-busy="loading"
          :disabled="loading"
          @search="onSearch"
          @reset="reset"
          @refresh="() => runRefresh(load)"
        >
          <el-form-item :label="t('configReleaseList.keyLabel')">
            <el-input
              class="query-w-240"
              v-model="filters.key"
              clearable
              :placeholder="t('configReleaseList.keyPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('configReleaseList.nameLabel')">
            <el-input
              class="query-w-220"
              v-model="filters.name"
              clearable
              :placeholder="t('configReleaseList.namePlaceholder')"
            />
          </el-form-item>
        </ListPageQueryBar>

        <el-alert
          v-if="loadError"
          class="cr-load-error"
          type="error"
          :closable="false"
          :title="t('configReleaseList.loadError')"
        >
          <el-button size="small" @click="load">{{ t('common.retry') }}</el-button>
        </el-alert>

        <!-- 主体:左时间线卡片流 + 右侧 sticky 详情面板(照 dump 双栏结构) -->
        <div class="cr-layout" v-loading="tableBlocking">
          <div class="cr-timeline">
            <ListEmptyState
              v-if="!tableBlocking && !loadError && rows.length === 0 && releaseFilterActive"
              filtered
              class="cr-empty"
              @reset="reset"
            />
            <EmptyState
              v-else-if="!tableBlocking && !loadError && rows.length === 0"
              class="cr-empty"
              :title="t('configReleaseList.listEmpty')"
              :description="t('configReleaseList.listEmptyHint')"
            >
              <template v-if="canManageSystem" #action>
                <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
                  {{ t('configReleaseList.headerCreate') }}
                </el-button>
              </template>
            </EmptyState>
            <div v-if="rows.length > 0" class="cr-timeline__scroll">
              <ConfigReleaseStackItem
                v-for="group in releaseStacks"
                :key="group.key"
                :group="group"
                :selected-id="selectedRow?.id ?? null"
                :expanded="isStackExpanded(group)"
                :status-label="statusLabel"
                @select="selectRelease"
                @toggle="toggleStack"
              />
            </div>
            <TablePagerBar
              v-model:page="page"
              v-model:page-size="pageSize"
              class="cr-pagination"
              :total="total"
              @update:page-size="changePageSize"
            />
          </div>

          <aside v-if="selectedRow" class="cr-panel">
            <div class="cr-panel__body">
              <div class="cr-panel__head">
                <span class="cr-panel__key">{{ selectedRow.configKey }}</span>
                <span
                  class="cr-pill"
                  :class="`cr-tone--${configReleaseStatusTone(selectedRow.configStatus)}`"
                >
                  {{ statusLabel(selectedRow.configStatus) }}
                </span>
              </div>
              <div class="cr-panel__name">
                {{ selectedRow.configName || selectedRow.configKey }}
              </div>
              <div class="cr-panel__summary">
                <div class="cr-panel__summary-item">
                  <span class="cr-panel__stat-label">{{ t('configReleaseList.colVersion') }}</span>
                  <span class="cr-panel__stat-num">v{{ selectedRow.versionNo }}</span>
                </div>
                <span class="cr-panel__summary-sep" aria-hidden="true" />
                <div class="cr-panel__summary-item">
                  <span class="cr-panel__stat-label">{{
                    t('configReleaseList.colCreatedBy')
                  }}</span>
                  <span class="cr-panel__stat-text">{{ selectedRow.createdBy || '—' }}</span>
                </div>
              </div>
              <div class="cr-panel__section">{{ t('configReleaseList.panelInfoTitle') }}</div>
              <dl class="cr-panel__kv">
                <template v-for="item in panelInfoItems" :key="item.label">
                  <dt>{{ item.label }}</dt>
                  <dd>{{ item.value }}</dd>
                </template>
              </dl>
            </div>
            <div class="cr-panel__actions button-row--gap">
              <el-button
                v-if="canManageSystem && selectedRow.configStatus === 'DRAFT'"
                size="small"
                type="primary"
                :disabled="writesFrozen"
                @click="doSubmitApproval(selectedRow)"
              >
                {{ t('configReleaseList.actionSubmit') }}
              </el-button>
              <el-button
                size="small"
                :type="
                  canManageSystem && selectedRow.configStatus === 'DRAFT' ? 'default' : 'primary'
                "
                plain
                @click="viewDetail(selectedRow)"
              >
                {{ t('configReleaseList.actionDetail') }}
              </el-button>
              <el-button
                v-if="selectedRow.configStatus === 'PENDING_APPROVAL' && canOpenPath('/approvals')"
                size="small"
                type="primary"
                plain
                @click="
                  router.push({
                    path: '/approvals',
                    query: { status: 'PENDING', fromPath: currentReleaseFromPath },
                  })
                "
              >
                {{ t('configReleaseList.actionGoApprovals') }}
              </el-button>
              <el-button size="small" plain @click="openDiff(selectedRow)">
                {{ t('configReleaseList.actionDiff') }}
              </el-button>
              <el-button size="small" plain @click="doDeps(selectedRow)">
                {{ t('configReleaseList.actionDeps') }}
              </el-button>
              <el-button
                v-if="canOpenPath('/observability/audit')"
                size="small"
                plain
                @click="
                  router.push({
                    path: '/observability/audit',
                    query: {
                      aggregateType: 'config_release',
                      aggregateId: String(selectedRow.id),
                      fromPath: currentReleaseFromPath,
                    },
                  })
                "
              >
                {{ t('configReleaseList.actionGoAudit') }}
              </el-button>
              <el-button
                v-if="canManageSystem && ['PUBLISHED', 'GRAY'].includes(selectedRow.configStatus)"
                size="small"
                plain
                type="danger"
                :disabled="writesFrozen"
                @click="doRollback(selectedRow)"
              >
                {{ t('configReleaseList.actionRollback') }}
              </el-button>
            </div>
          </aside>

          <aside
            v-else-if="targetState !== 'idle' && targetQuery.hasTarget"
            class="cr-panel cr-panel--missing"
          >
            <EmptyState
              :variant="targetState === 'load_error' ? 'error' : 'empty'"
              :title="
                targetState === 'filtered_out'
                  ? t('configReleaseList.targetFilteredOutTitle', { id: targetQuery.rawText })
                  : targetState === 'load_error'
                    ? t('configReleaseList.targetLoadErrorTitle', { id: targetQuery.rawText })
                    : t('configReleaseList.targetNotFoundTitle', { id: targetQuery.rawText })
              "
              :description="
                targetState === 'filtered_out'
                  ? t('configReleaseList.targetFilteredOutDesc')
                  : targetState === 'load_error'
                    ? t('configReleaseList.loadError')
                    : t('configReleaseList.targetNotFoundDesc')
              "
              :image-size="72"
            >
              <template #action>
                <el-button
                  v-if="targetState === 'filtered_out'"
                  size="small"
                  type="primary"
                  @click="clearFiltersForTarget"
                >
                  {{ t('configReleaseList.targetClearFilters') }}
                </el-button>
                <el-button
                  v-else-if="targetState === 'load_error'"
                  size="small"
                  type="primary"
                  @click="load"
                >
                  {{ t('common.retry') }}
                </el-button>
                <el-button v-else size="small" plain @click="clearTargetId">
                  {{ t('configReleaseList.targetClearSelection') }}
                </el-button>
              </template>
            </EmptyState>
          </aside>
        </div>
      </div>
    </section>

    <DetailDrawer
      v-model:visible="governanceVisible"
      :title="t('configReleaseList.governanceCatalog')"
      size="lg"
      fill-body
    >
      <el-table
        v-loading="governanceLoading"
        :data="governanceItems"
        size="small"
        border
        stripe
        height="100%"
      >
        <template #empty>
          <EmptyState variant="empty" :description="t('common.noData')" :image-size="80" />
        </template>
        <el-table-column :label="t('configReleaseList.governanceClass')" min-width="140">
          <template #default="{ row }">
            <CopyableText
              v-if="row.className"
              class="cr-governance__class"
              :text="String(row.className)"
            />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="prefix"
          :label="t('configReleaseList.governancePrefix')"
          min-width="150"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.prefix" :text="String(row.prefix)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('configReleaseList.configSource')" width="112">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ configSourceLabel(row.source) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="t('configReleaseList.activationMode')" min-width="124">
          <template #default="{ row }">
            <el-tag :type="row.restartRequired ? 'warning' : 'success'" size="small" effect="plain">
              {{ activationLabel(row.activation) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="t('configReleaseList.governanceSensitivity')" width="92">
          <template #default="{ row }">
            <el-tag :type="row.sensitivity === 'SECRET' ? 'danger' : 'info'" size="small">
              {{ sensitivityLabel(row.sensitivity) }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="governanceVisible = false">{{ t('common.close') }}</el-button>
      </template>
    </DetailDrawer>

    <FormDrawer
      v-model:visible="createVisible"
      :title="t('configReleaseList.createTitle')"
      :description="t('configReleaseList.createDescription')"
      size="md"
      :saving="createSaving"
      :submit-disabled="writesFrozen"
      :submit-text="t('configReleaseList.createSubmit')"
      :before-close="confirmCreateDiscard"
      @opened="focusCreateForm"
      @submit="submitCreate"
    >
      <el-form
        ref="createFormRef"
        :model="createForm"
        :rules="createRules"
        :disabled="createSaving"
        label-position="top"
        @submit.prevent="submitCreate"
      >
        <FormSection
          :title="t('configReleaseList.createSectionIdentity')"
          :description="t('configReleaseList.createSectionIdentityHint')"
          :columns="2"
        >
          <el-form-item :label="t('configReleaseList.createKeyLabel')" prop="configKey">
            <el-input
              v-model="createForm.configKey"
              maxlength="128"
              show-word-limit
              :placeholder="t('configReleaseList.createKeyPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('configReleaseList.createTypeLabel')" prop="configType">
            <el-input
              v-model="createForm.configType"
              maxlength="64"
              :placeholder="t('configReleaseList.createTypePlaceholder')"
            />
          </el-form-item>
          <el-form-item
            class="form-block__full"
            :label="t('configReleaseList.createNameLabel')"
            prop="configName"
          >
            <el-input
              v-model="createForm.configName"
              maxlength="256"
              show-word-limit
              :placeholder="t('configReleaseList.createNamePlaceholder')"
            />
          </el-form-item>
        </FormSection>
        <FormSection
          :title="t('configReleaseList.createSectionContent')"
          :description="t('configReleaseList.createSectionContentHint')"
        >
          <el-form-item :label="t('configReleaseList.createPayloadLabel')" prop="configPayloadJson">
            <el-input
              v-model="createForm.configPayloadJson"
              class="cr-payload-input"
              type="textarea"
              :rows="12"
              maxlength="1048576"
              spellcheck="false"
              :placeholder="t('configReleaseList.createPayloadPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('configReleaseList.createNoteLabel')" prop="releaseNote">
            <el-input
              v-model="createForm.releaseNote"
              type="textarea"
              :rows="3"
              maxlength="512"
              show-word-limit
              :placeholder="t('configReleaseList.createNotePlaceholder')"
            />
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>

    <DetailDrawer
      v-model:visible="depsVisible"
      :title="t('configReleaseList.depsTitle')"
      size="640px"
    >
      <div v-loading="depsLoading">
        <EmptyState
          v-if="!depsLoading && !depsData"
          :description="t('configReleaseList.depsEmpty')"
        />
        <template v-else>
          <StructuredSummaryList :data="depsData" layout="list" />
          <RawJsonDisclosure :data="depsData" compact />
        </template>
      </div>
    </DetailDrawer>

    <FormDialog
      v-model:visible="diffVisible"
      :title="t('configReleaseList.diffTitle')"
      size="lg"
      hide-footer
    >
      <el-form label-position="top" class="diff-form" @submit.prevent>
        <el-form-item :label="t('configReleaseList.diffVersionA')">
          <el-select
            class="w-full"
            v-model="diffForm.releaseIdA"
            filterable
            :placeholder="t('configReleaseList.diffPlaceholder')"
          >
            <el-option
              v-for="r in allRows"
              :key="r.id"
              :label="`#${r.id} ${r.configKey} v${r.versionNo}`"
              :value="r.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item :label="t('configReleaseList.diffVersionB')">
          <el-select
            class="w-full"
            v-model="diffForm.releaseIdB"
            filterable
            :placeholder="t('configReleaseList.diffPlaceholder')"
          >
            <el-option
              v-for="r in allRows.filter((x) => x.id !== diffForm.releaseIdA)"
              :key="r.id"
              :label="`#${r.id} ${r.configKey} v${r.versionNo}`"
              :value="r.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item class="diff-form__action">
          <el-button
            type="primary"
            :loading="diffLoading"
            :disabled="!diffForm.releaseIdA || !diffForm.releaseIdB"
            @click="doDiff"
          >
            {{ t('configReleaseList.diffButton') }}
          </el-button>
        </el-form-item>
      </el-form>
      <div v-if="diffData" class="diff-result">
        <el-descriptions :column="1" border>
          <el-descriptions-item :label="t('configReleaseList.diffPayload')">{{
            t(
              diffData.payloadChanged
                ? 'configReleaseList.diffChanged'
                : 'configReleaseList.diffUnchanged',
            )
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('configReleaseList.diffGray')">{{
            t(
              diffData.grayScopeChanged
                ? 'configReleaseList.diffChanged'
                : 'configReleaseList.diffUnchanged',
            )
          }}</el-descriptions-item>
          <el-descriptions-item :label="t('configReleaseList.diffStatus')"
            >{{
              t(
                diffData.statusChanged
                  ? 'configReleaseList.diffChanged'
                  : 'configReleaseList.diffUnchanged',
              )
            }}
            · {{ statusLabel(diffData.releaseA.configStatus) }} →
            {{ statusLabel(diffData.releaseB.configStatus) }}</el-descriptions-item
          >
        </el-descriptions>
        <template v-if="diffData.payloadChanged && diffPaths.paths.length">
          <p class="diff-result__label">{{ t('configReleaseList.diffPaths') }}</p>
          <ul class="diff-result__paths">
            <li v-for="path in diffPaths.paths" :key="path">
              <code>{{ path }}</code>
            </li>
          </ul>
          <p v-if="diffPaths.truncated" class="diff-result__note">
            {{ t('configReleaseList.diffPathsTruncated') }}
          </p>
        </template>
        <el-collapse>
          <el-collapse-item :title="t('configReleaseList.diffRaw')" name="raw">
            <JsonPreview class="release-json" :data="diffData" />
          </el-collapse-item>
        </el-collapse>
        <JobInstanceDiagnosisPanel
          v-if="diffData.releaseB?.id"
          target-type="CONFIG_RELEASE"
          :instance-id="diffData.releaseB.id"
          :compare-release-id="diffData.releaseA?.id ?? null"
          :version-key="diffData.releaseB.versionNo ?? null"
        />
      </div>
    </FormDialog>

    <DetailDrawer
      v-model:visible="detailVisible"
      :title="t('configReleaseList.detailTitle')"
      size="640px"
    >
      <el-descriptions v-if="detail" :column="isMobile ? 1 : 2" border size="small">
        <el-descriptions-item :label="t('common.id')">{{ detail.id }}</el-descriptions-item>
        <el-descriptions-item :label="t('configReleaseList.detailConfigKey')">{{
          detail.configKey
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('configReleaseList.detailConfigName')">{{
          detail.configName
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('configReleaseList.detailConfigStatus')">{{
          statusLabel(typeof detail.configStatus === 'string' ? detail.configStatus : undefined)
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('configReleaseList.detailVersion')">{{
          detail.versionNo
        }}</el-descriptions-item>
        <el-descriptions-item :label="t('configReleaseList.detailPublishedAt')">{{
          fmtDatetime(typeof detail.publishedAt === 'string' ? detail.publishedAt : undefined)
        }}</el-descriptions-item>
      </el-descriptions>
      <JobInstanceDiagnosisPanel
        v-if="detail && detail.id != null"
        target-type="CONFIG_RELEASE"
        :instance-id="String(detail.id)"
        :version-key="detail.versionNo == null ? null : String(detail.versionNo)"
      />
      <el-collapse v-if="detail" class="cr-detail-raw">
        <el-collapse-item :title="t('configReleaseList.detailRawResponse')" name="raw">
          <JsonPreview :data="detail" />
        </el-collapse-item>
      </el-collapse>
    </DetailDrawer>
  </component>
</template>

<script setup lang="ts">
  withDefaults(defineProps<{ embedded?: boolean }>(), { embedded: false })
  import { ref, watch, computed, reactive } from 'vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import JobInstanceDiagnosisPanel from '@/components/diagnosis/JobInstanceDiagnosisPanel.vue'
  import { useI18n } from 'vue-i18n'
  import type { components } from '@/types/api.generated'
  import { releaseDiffPaths } from './releaseDiffPaths'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { Plus, Settings2 } from '@lucide/vue'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'
  import { usePermission } from '@/composables/usePermission'
  import { useResponsive } from '@/composables/useResponsive'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    createConfigRelease,
    listConfigReleases,
    rollbackRelease,
    getConfigRelease,
    submitReleaseApproval,
    listConfigDependencies,
    diffConfigReleases,
    listConfigGovernance,
  } from '@/api/configReleases'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantRequirement } from '@/composables/useTenantRequirement'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { fmtDatetime } from '@/utils/datetime'
  import {
    buildConfigReleasePanelInfoItems,
    configReleaseStatusTone,
    createConfigReleaseFormRules,
    createConfigReleaseStatusLabel,
    resolveConfigReleaseEnumLabel,
  } from './configReleasePresentation'
  import { groupReleaseStacks, type ConfigReleaseStackGroup } from './configReleaseStack'
  import ConfigReleaseStackItem from './components/ConfigReleaseStackItem.vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { locateConfigReleasePage, parseConfigReleaseTargetId } from './configReleaseTarget'
  import { readQueryText } from '@/utils/queryValue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import JsonPreview from '@/components/common/JsonPreview.vue'
  import RawJsonDisclosure from '@/components/common/RawJsonDisclosure.vue'
  import StructuredSummaryList from '@/components/common/StructuredSummaryList.vue'
  import type { FormInstance } from 'element-plus'
  import type {
    ConfigGovernanceItemResponse,
    ConsoleConfigReleaseResponse,
  } from '@/types/console-api'
  import { trimmedText } from '@/utils/trimmedText'

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const { isOwnedActive } = useRouteOwnership(route, ['/config/releases', '/config/management'])
  const currentReleaseFromPath = computed(() =>
    route.path === '/config/management' ? '/config/management?tab=releases' : '/config/releases',
  )
  const statusLabel = createConfigReleaseStatusLabel(t, te)
  const { canManageSystem } = usePermission()
  const { isMobile } = useResponsive()
  const { writesFrozen } = useWriteAvailability()

  const tenant = useTenantStore()
  const { ensureTenantSelected } = useTenantRequirement()
  const auth = useAuthStore()
  const detailScope = useTenantRequestScope()
  const depsScope = useTenantRequestScope()
  const diffScope = useTenantRequestScope()
  const actionScope = useTenantRequestScope()
  const createScope = useTenantRequestScope()
  const { loading, error: loadError, load: loadLatest } = useLatestListLoad()
  const {
    filterBusy: queryActionBusy,
    tableBlocking,
    runSearch,
    runReset,
    runRefresh,
  } = useListFilterFeedback(loading)
  const allRows = ref<ConsoleConfigReleaseResponse[]>([])
  const releaseStacks = computed(() => groupReleaseStacks(rows.value))
  const expandedStacks = ref<Record<string, boolean>>({})
  function isStackExpanded(group: ConfigReleaseStackGroup) {
    if (expandedStacks.value[group.key]) return true
    return group.history.some((row) => row.id === selectedRow.value?.id)
  }
  function toggleStack(key: string) {
    expandedStacks.value = { ...expandedStacks.value, [key]: !expandedStacks.value[key] }
  }
  const filters = reactive({
    key: typeof route?.query?.key === 'string' ? route.query.key.trim() : '',
    name: '',
    status: '',
  })
  const releaseFilterActive = computed(
    () => !!(filters.key.trim() || filters.name.trim() || trimmedText(filters.status)),
  )
  const createVisible = ref(false)
  const governanceVisible = ref(false)
  const governanceLoading = ref(false)
  const governanceItems = ref<ConfigGovernanceItemResponse[]>([])
  const createSaving = ref(false)
  const createFormRef = ref<FormInstance>()
  const createForm = reactive({
    configKey: '',
    configType: '',
    configName: '',
    configPayloadJson: '',
    releaseNote: '',
  })
  const createRules = createConfigReleaseFormRules(t)

  const { data: metaEnums } = useConsoleMetaEnumsQuery()

  const configReleaseStatusOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'configStatus'),
  )

  const statusSegmentValue = computed(() => trimmedText(filters.status) || 'ALL')
  const statusSegmentItems = computed<StatusSegmentItem[]>(() => {
    const counts = new Map<string, number>()
    for (const row of allRows.value) {
      const code = String(row.configStatus ?? '').trim()
      if (code) counts.set(code, (counts.get(code) ?? 0) + 1)
    }
    const coreCodes = ['PUBLISHED', 'GRAY', 'DRAFT', 'ROLLED_BACK']
    const optionCodes = configReleaseStatusOptions.value.map((o) => String(o.value))
    const visibleCodes = [...new Set([...coreCodes, ...optionCodes])].filter(
      (code) => coreCodes.includes(code) || (counts.get(code) ?? 0) > 0,
    )
    const toneMap: Record<string, StatusSegmentItem['tone']> = {
      PUBLISHED: 'success',
      GRAY: 'warning',
      DRAFT: 'info',
      PENDING_APPROVAL: 'warning',
      ROLLED_BACK: 'muted',
      DEPRECATED: 'muted',
      ROLLING_BACK: 'danger',
    }
    return [
      { value: 'ALL', label: t('common.all'), count: allRows.value.length, tone: 'neutral' },
      ...visibleCodes.map((code) => ({
        value: code,
        label: statusLabel(code),
        count: counts.get(code) ?? 0,
        tone: toneMap[code] ?? 'neutral',
      })),
    ]
  })
  function onStatusSegmentChange(next: string) {
    filters.status = next === 'ALL' ? '' : next
    void onSearch()
  }

  async function openGovernance() {
    governanceVisible.value = true
    if (governanceItems.value.length > 0) return
    governanceLoading.value = true
    try {
      governanceItems.value = await listConfigGovernance()
    } finally {
      governanceLoading.value = false
    }
  }

  const filtered = computed(() => {
    let r = allRows.value
    const k = filters.key.trim()
    if (k) r = r.filter((x) => String(x.configKey ?? '').includes(k))
    const n = filters.name.trim()
    if (n) r = r.filter((x) => String(x.configName ?? '').includes(n))
    const s = trimmedText(filters.status)
    if (s) {
      r = r.filter((x) => {
        const rowStatusText = String(x.configStatus ?? '')
        const rowStatus = rowStatusText.toUpperCase()
        const filterStatus = s.toUpperCase()
        return rowStatus === filterStatus
      })
    }
    return r
  })

  const { page, pageSize, rows, total, resetPage, changePageSize } = useLocalList(filtered)

  // ── 照 dump 双栏结构:左侧时间线卡片选中项驱动右侧 sticky 面板 ────────────
  // URL 指定 ?id=... 时严格按完整列表定位并自动翻页；无效或未命中时绝不回退到首行
  const targetQuery = computed(() =>
    isOwnedActive.value
      ? parseConfigReleaseTargetId(route?.query?.id)
      : { rawText: '', hasTarget: false, targetId: null },
  )
  const requestedId = computed<number | null>(() => targetQuery.value.targetId)
  const selectedId = ref<number | null>(requestedId.value)

  function alignPageToRequestedTarget(): boolean {
    if (!targetQuery.value.hasTarget) return false
    const targetId = requestedId.value
    if (targetId == null) {
      selectedId.value = null
      return true
    }
    const located = locateConfigReleasePage(filtered.value, targetId, pageSize.value)
    if (located.found) {
      selectedId.value = targetId
      if (page.value !== located.page) {
        page.value = located.page
      }
      return true
    }
    selectedId.value = null
    return true
  }

  watch(
    [targetQuery, filtered, pageSize],
    () => {
      alignPageToRequestedTarget()
    },
    { immediate: true },
  )

  const selectedRow = computed<ConsoleConfigReleaseResponse | null>(() => {
    if (targetQuery.value.hasTarget) {
      if (requestedId.value == null) return null
      return filtered.value.find((r) => r.id === requestedId.value) ?? null
    }
    return rows.value.find((r) => r.id === selectedId.value) ?? rows.value[0] ?? null
  })

  const targetState = computed<'idle' | 'filtered_out' | 'load_error' | 'not_found'>(() => {
    if (!targetQuery.value.hasTarget || selectedRow.value != null || loading.value) {
      return 'idle'
    }
    if (loadError.value) return 'load_error'
    if (requestedId.value != null && allRows.value.some((r) => r.id === requestedId.value)) {
      return 'filtered_out'
    }
    return 'not_found'
  })

  function selectRelease(row: ConsoleConfigReleaseResponse) {
    selectedId.value = row.id
    if (
      targetQuery.value.hasTarget &&
      requestedId.value !== row.id &&
      typeof router?.replace === 'function'
    ) {
      void router.replace({ query: { ...route.query, id: String(row.id) } })
    }
  }

  function stripRouteKeyFilter() {
    lastRouteKey = ''
    if (
      isOwnedActive.value &&
      typeof router?.replace === 'function' &&
      route?.query?.key !== undefined
    ) {
      const nextQuery = { ...route.query }
      delete nextQuery.key
      void router.replace({ query: nextQuery })
    }
  }

  function clearFiltersForTarget() {
    filters.key = ''
    filters.name = ''
    filters.status = ''
    stripRouteKeyFilter()
  }

  function clearTargetId() {
    selectedId.value = rows.value[0]?.id ?? null
    if (typeof router?.replace === 'function' && route.query.id !== undefined) {
      const nextQuery = { ...route.query }
      delete nextQuery.id
      void router.replace({ query: nextQuery })
    }
  }

  const configSourceLabel = (value?: string | null) =>
    resolveConfigReleaseEnumLabel(t, te, 'configSourceEnum', value)
  const activationLabel = (value?: string | null) =>
    resolveConfigReleaseEnumLabel(t, te, 'activationEnum', value)
  const sensitivityLabel = (value?: string | null) =>
    resolveConfigReleaseEnumLabel(t, te, 'sensitivityEnum', value)

  const panelInfoItems = computed(() => buildConfigReleasePanelInfoItems(selectedRow.value, t, te))

  async function load(): Promise<boolean> {
    return loadLatest(
      (ctx) => listConfigReleases(ctx.tenantId),
      (result) => {
        allRows.value = result
        if (!alignPageToRequestedTarget()) {
          resetPage()
        }
      },
    )
  }

  function onSearch() {
    return runSearch(() => {
      if (!alignPageToRequestedTarget()) resetPage()
    })
  }

  function reset() {
    return runReset(() => {
      filters.key = ''
      filters.name = ''
      filters.status = ''
      stripRouteKeyFilter()
      if (!alignPageToRequestedTarget()) resetPage()
    })
  }

  let lastRouteKey = filters.key
  watch([isOwnedActive, () => readQueryText(route?.query?.key)], ([ownedActive, nextKey]) => {
    if (!ownedActive || nextKey === lastRouteKey) return
    lastRouteKey = nextKey
    filters.key = nextKey
  })

  watch(filters, () => {
    if (!alignPageToRequestedTarget()) resetPage()
  })

  function resetCreateForm() {
    createForm.configKey = ''
    createForm.configType = ''
    createForm.configName = ''
    createForm.configPayloadJson = ''
    createForm.releaseNote = ''
  }

  // 脏数据保护 + autofocus
  const createDirty = useDirtyForm(() => createForm, { enabled: () => createVisible.value })
  const { focusFirst: focusCreateForm } = useFormFocus(createFormRef)

  function openCreate() {
    if (!canManageSystem.value || writesFrozen.value || !ensureTenantSelected()) return
    createScope.begin()
    createSaving.value = false
    resetCreateForm()
    createVisible.value = true
    void createFormRef.value?.clearValidate()
    createDirty.markPristine()
  }

  /** 新增抽屉关闭前确认是否丢弃未保存内容；保存中由 FormDrawer 拦截 */
  function confirmCreateDiscard() {
    return createDirty.confirmDiscard()
  }

  async function submitCreate() {
    if (createSaving.value || !createVisible.value || !canManageSystem.value || writesFrozen.value)
      return
    const scope = createScope.begin()
    if (!scope.tenantId) return
    const body = {
      tenantId: scope.tenantId,
      configType: createForm.configType.trim(),
      configKey: createForm.configKey.trim(),
      configName: createForm.configName.trim(),
      configPayloadJson: createForm.configPayloadJson.trim(),
      reason: createForm.releaseNote.trim() || undefined,
    }
    createSaving.value = true
    try {
      const valid = await createFormRef.value?.validate().catch(() => false)
      if (!valid || !createScope.isCurrent(scope)) return
      await createConfigRelease(body)
      if (!createScope.isCurrent(scope)) return
      ElMessage.success(t('configReleaseList.createSuccess', { key: body.configKey }))
      createDirty.markPristine()
      createVisible.value = false
      filters.key = body.configKey
      await load()
    } finally {
      if (createScope.isCurrent(scope)) createSaving.value = false
    }
  }

  /** 确认与原因输入共享同一操作代次，租户、主体或写权限变化后旧操作失效。 */
  function captureReleaseAction(row: ConsoleConfigReleaseResponse) {
    const scope = actionScope.begin()
    const isCurrent = () =>
      actionScope.isCurrent(scope) &&
      canManageSystem.value &&
      !writesFrozen.value &&
      (!row.tenantId || row.tenantId === scope.tenantId) &&
      allRows.value.some((current) => current.id === row.id && current.versionNo === row.versionNo)
    return { tenantId: scope.tenantId, isCurrent }
  }

  async function doRollback(row: ConsoleConfigReleaseResponse) {
    const context = captureReleaseAction(row)
    if (!context.isCurrent()) return
    try {
      await confirmDanger({
        verb: t('configReleaseList.rollbackConfirmVerb'),
        target: t('configReleaseList.rollbackConfirmTarget', { key: row.configKey }),
        consequence: t('configReleaseList.rollbackConfirmConsequence'),
        confirmButtonText: t('configReleaseList.rollbackConfirmButton'),
      })
      if (!context.isCurrent()) return
      const { value: reason } = await ElMessageBox.prompt(
        t('configReleaseList.rollbackPrompt'),
        t('configReleaseList.rollbackTitle'),
        {
          confirmButtonText: t('configReleaseList.rollbackSubmit'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!context.isCurrent()) return
      await rollbackRelease(row.id, {
        tenantId: context.tenantId,
        expectedVersionNo: row.versionNo,
        reason: reason || undefined,
      })
      if (!context.isCurrent()) return
      ElMessage.success(t('configReleaseList.rollbackSuccess', { key: row.configKey }))
      await load()
    } catch {
      /* cancel */
    }
  }

  const detailVisible = ref(false)
  const detail = ref<Record<string, unknown> | null>(null)

  async function viewDetail(row: ConsoleConfigReleaseResponse) {
    const scope = detailScope.begin()
    if (!scope.tenantId || (row.tenantId && row.tenantId !== scope.tenantId)) return
    detail.value = null
    detailVisible.value = false
    const result = await getConfigRelease(row.id, scope.tenantId)
    if (!detailScope.isCurrent(scope)) return
    detail.value = result as Record<string, unknown>
    detailVisible.value = true
  }

  async function doSubmitApproval(row: ConsoleConfigReleaseResponse) {
    const context = captureReleaseAction(row)
    if (!context.isCurrent()) return
    try {
      const { value: reason } = await ElMessageBox.prompt(
        t('configReleaseList.submitPrompt'),
        t('configReleaseList.submitTitle', { key: row.configKey }),
        {
          confirmButtonText: t('configReleaseList.rollbackSubmit'),
          cancelButtonText: t('common.cancel'),
        },
      )
      if (!context.isCurrent()) return
      await submitReleaseApproval(row.id, {
        tenantId: context.tenantId,
        reason: reason || undefined,
      })
      if (!context.isCurrent()) return
      ElMessage.success(t('configReleaseList.submitSuccess', { key: row.configKey }))
      await load()
    } catch {
      /* cancel */
    }
  }

  // --- 依赖查询 ---
  const depsVisible = ref(false)
  const depsLoading = ref(false)
  const depsData = ref<unknown>(null)

  async function doDeps(row: ConsoleConfigReleaseResponse) {
    const scope = depsScope.begin()
    if (!scope.tenantId || (row.tenantId && row.tenantId !== scope.tenantId)) return
    depsData.value = null
    depsVisible.value = true
    depsLoading.value = true
    try {
      const result = await listConfigDependencies(
        scope.tenantId,
        String(row.configType ?? ''),
        String(row.configKey ?? ''),
      )
      if (depsScope.isCurrent(scope)) depsData.value = result
    } finally {
      if (depsScope.isCurrent(scope)) depsLoading.value = false
    }
  }

  // --- 版本对比 ---
  const diffVisible = ref(false)
  const diffLoading = ref(false)
  const diffData = ref<components['schemas']['ConfigReleaseDiffResponse'] | null>(null)
  const diffPaths = computed(() =>
    releaseDiffPaths(diffData.value?.payloadA, diffData.value?.payloadB),
  )
  const diffForm = reactive<{ releaseIdA?: number; releaseIdB?: number }>({})

  function openDiff(row: ConsoleConfigReleaseResponse) {
    diffForm.releaseIdA = row.id
    diffForm.releaseIdB = undefined
    diffData.value = null
    diffVisible.value = true
  }

  async function doDiff() {
    const scope = diffScope.begin()
    const { releaseIdA, releaseIdB } = diffForm
    if (!scope.tenantId || !releaseIdA || !releaseIdB || releaseIdA === releaseIdB) return
    if (![releaseIdA, releaseIdB].every((id) => allRows.value.some((row) => row.id === id))) return
    diffData.value = null
    diffLoading.value = true
    try {
      const result = await diffConfigReleases(scope.tenantId, releaseIdA, releaseIdB)
      if (diffScope.isCurrent(scope)) diffData.value = result
    } finally {
      if (diffScope.isCurrent(scope)) diffLoading.value = false
    }
  }

  watch(
    [() => diffForm.releaseIdA, () => diffForm.releaseIdB, diffVisible],
    () => {
      diffScope.begin()
      diffData.value = null
      diffLoading.value = false
    },
    { flush: 'sync' },
  )
  watch(
    createVisible,
    () => {
      createScope.begin()
      createSaving.value = false
    },
    { flush: 'sync' },
  )
  watch(
    [() => auth.userInfo?.username ?? auth.userInfo?.userId, canManageSystem, writesFrozen],
    () => {
      actionScope.begin()
      createScope.begin()
      createSaving.value = false
    },
    { flush: 'sync' },
  )
  watch(
    () => tenant.tenantId,
    () => {
      detailScope.begin()
      depsScope.begin()
      diffScope.begin()
      actionScope.begin()
      createScope.begin()
      allRows.value = []
      filters.key = ''
      filters.name = ''
      lastRouteKey = ''
      expandedStacks.value = {}
      resetPage()
      selectedId.value = null
      loading.value = false
      loadError.value = null
      createVisible.value = false
      resetCreateForm()
      createDirty.markPristine()
      createSaving.value = false
      detailVisible.value = false
      detail.value = null
      depsVisible.value = false
      depsData.value = null
      depsLoading.value = false
      diffVisible.value = false
      diffData.value = null
      diffLoading.value = false
      diffForm.releaseIdA = undefined
      diffForm.releaseIdB = undefined
    },
    { flush: 'sync' },
  )

  useTenantReload(load)
</script>

<style scoped src="./ConfigReleaseListPanel.css"></style>

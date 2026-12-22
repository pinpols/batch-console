<template>
  <div>
    <ProTable
      :data="pagedRules"
      :loading="loadingRules"
      :error="loadRulesError"
      :on-retry="loadRules"
      :total="filteredRules.length"
      v-model:page="rulePage"
      v-model:page-size="rulePageSize"
      @change="() => {}"
      :has-active-filters="hasActiveRuleFilters"
      @reset="resetRuleFilter"
    >
      <template v-if="!hasActiveRuleFilters" #empty>
        <EmptyState :description="t('notificationRulesTab.emptyDescription')" :image-size="80">
          <template #action>
            <el-button type="primary" :icon="Plus" @click="openRuleCreate">
              {{ t('notificationCommon.btnAdd') }}
            </el-button>
          </template>
        </EmptyState>
      </template>
      <template #query>
        <ListPageQueryBar
          :filter-busy="filterBusy"
          :refresh-busy="loadingRules"
          @search="applyRuleFilter"
          @reset="resetRuleFilter"
          @refresh="() => runRefresh(loadRules)"
        >
          <el-form-item :label="t('notificationCommon.keywordLabel')">
            <el-input
              class="query-w-240"
              v-model="ruleFilterDraft.keyword"
              clearable
              :placeholder="t('notificationRulesTab.kwPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('notificationCommon.enabledLabel')">
            <EnabledStatusFilter
              v-model="ruleFilterDraft.enabled"
              :ariaLabel="t('notificationCommon.enabledLabel')"
              @update:model-value="applyRuleFilter"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <el-table-column prop="ruleId" :label="t('notificationRulesTab.colId')" width="64" />
      <el-table-column prop="ruleName" :label="t('notificationRulesTab.colName')" min-width="160">
        <template #default="{ row }">
          <CopyableText v-if="row.ruleName" :text="String(row.ruleName)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="eventTypes"
        :label="t('notificationRulesTab.colEventTypes')"
        min-width="200"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.eventTypes" :text="String(row.eventTypes)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="channelCode"
        :label="t('notificationRulesTab.colChannelId')"
        width="120"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.channelCode" :text="String(row.channelCode)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="enabled" :label="t('notificationCommon.colEnabled')" width="96">
        <template #default="{ row }">
          <StatusTag :value="String(row.enabled)" category="yn" />
        </template>
      </el-table-column>
      <el-table-column
        :label="t('notificationCommon.colActions')"
        :width="ruleActionColumnWidth"
        fixed="right"
      >
        <template #default="{ row }">
          <div class="table-actions">
            <RowActions :actions="ruleRowActions(row)" />
          </div>
        </template>
      </el-table-column>
    </ProTable>

    <FormDrawer
      :description="t('notificationRulesTab.formDescription')"
      v-model:visible="ruleFormVisible"
      :title="
        ruleEditingId
          ? t('notificationRulesTab.dialogTitleEdit')
          : t('notificationRulesTab.dialogTitleCreate')
      "
      :before-close="onRuleFormClose"
      @opened="onRuleFormOpened"
      :saving="savingRule"
      @submit="saveRule"
    >
      <el-form ref="ruleFormRef" :model="ruleForm" :rules="ruleFormRules" label-position="top">
        <FormSection :columns="2">
          <el-form-item
            class="form-block__full"
            :label="t('notificationRulesTab.fieldName')"
            prop="ruleName"
          >
            <el-input
              v-model="ruleForm.ruleName"
              :placeholder="t('notificationRulesTab.namePlaceholder')"
              maxlength="128"
            />
          </el-form-item>
          <el-form-item
            class="form-block__full"
            :label="t('notificationRulesTab.fieldEventTypes')"
            prop="eventTypes"
          >
            <el-input
              v-model="ruleForm.eventTypes"
              :placeholder="t('notificationRulesTab.eventTypesPlaceholder')"
              maxlength="512"
            />
          </el-form-item>
          <el-form-item :label="t('notificationRulesTab.fieldChannelId')" prop="channelCode">
            <el-select
              v-model="ruleForm.channelCode"
              class="query-w-full"
              filterable
              :placeholder="t('notificationRulesTab.channelIdPlaceholder')"
            >
              <el-option
                v-for="c in channelOptions"
                :key="c.code"
                :label="`${c.code}${c.name ? ' / ' + c.name : ''}`"
                :value="c.code"
              />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('notificationCommon.enabledLabel')" prop="enabled">
            <el-switch v-model="ruleForm.enabled" />
          </el-form-item>
        </FormSection>
        <div class="rule-preview">
          <strong>{{ t('notificationRulesTab.routeSummary') }}</strong>
          <p>{{ t('notificationRulesTab.routeSummaryHint') }}</p>
          <p>{{ t('notificationRulesTab.fieldEventTypes') }}: {{ ruleForm.eventTypes || '—' }}</p>
          <p>{{ t('notificationRulesTab.fieldChannelId') }}: {{ selectedChannelLabel }}</p>
          <p>
            {{ t('notificationCommon.enabledLabel') }}:
            {{
              t(
                ruleForm.enabled
                  ? 'notificationRulesTab.routeEnabled'
                  : 'notificationRulesTab.routeDisabled',
              )
            }}
          </p>
        </div>
      </el-form>
    </FormDrawer>
  </div>
</template>

<script setup lang="ts">
  import FormSection from '@/components/common/FormSection.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { ref, reactive, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import type { FormRules } from 'element-plus'
  import { useFormValidate, rules as r } from '@/composables/useFormValidate'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'
  import { Plus } from '@lucide/vue'
  import {
    listNotificationChannels,
    listNotificationRules,
    createNotificationRule,
    updateNotificationRule,
    deleteNotificationRule,
  } from '@/api/notifications'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantRequirement } from '@/composables/useTenantRequirement'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import ProTable from '@/components/table/ProTable.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import EnabledStatusFilter from '@/components/table/EnabledStatusFilter.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'

  const tenant = useTenantStore()
  const { ensureTenantSelected } = useTenantRequirement()
  const {
    loading: loadingRules,
    error: loadRulesError,
    load: loadRulesLatest,
  } = useLatestListLoad()
  const { load: loadChannelOptionsLatest } = useLatestListLoad()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingRules)
  const savingRule = ref(false)
  const ruleFormVisible = ref(false)
  const ruleEditingId = ref<number | null>(null)
  const rules = ref<Record<string, unknown>[]>([])
  const ruleFilterDraft = reactive({ keyword: '', enabled: undefined as boolean | undefined })
  const ruleFilterApplied = reactive({ keyword: '', enabled: undefined as boolean | undefined })
  const hasActiveRuleFilters = computed(
    () => !!(ruleFilterApplied.keyword.trim() || ruleFilterApplied.enabled !== undefined),
  )
  const ruleForm = reactive({ ruleName: '', eventTypes: '', channelCode: '', enabled: true })
  // 通知渠道下拉源:避免手输不存在的 channelCode 形成悬挂引用
  const channelOptions = ref<Array<{ id: number; code: string; name: string }>>([])
  const selectedChannelLabel = computed(() => {
    if (!ruleForm.channelCode) return '—'
    const channel = channelOptions.value.find((option) => option.code === ruleForm.channelCode)
    return channel?.name ? `${channel.code} / ${channel.name}` : ruleForm.channelCode
  })
  const formScope = useTenantRequestScope()
  const deleteScope = useTenantRequestScope()
  let openedForm: ReturnType<typeof formScope.begin> | null = null
  async function loadChannelOptions(): Promise<boolean> {
    if (!tenant.tenantId) channelOptions.value = []
    return loadChannelOptionsLatest(
      (ctx) => listNotificationChannels(ctx.tenantId),
      (data) => {
        const list = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
        const normalizedOptions = list.map((channel) => ({
          id: Number(channel.id ?? 0),
          code: String(channel.channelCode ?? ''),
          name: String(channel.channelName ?? ''),
        }))
        channelOptions.value = normalizedOptions.filter((option) => !!option.code)
      },
      {
        rethrow: false,
        onError: () => {
          channelOptions.value = []
        },
      },
    )
  }
  void loadChannelOptions()

  const { formRef: ruleFormRef, validate: validateRuleForm } = useFormValidate()
  const ruleFormRules: FormRules = {
    ruleName: [r.required(t('notificationRulesTab.ruleName')), r.maxLength(128)],
    eventTypes: [r.required(t('notificationRulesTab.ruleEventTypes')), r.maxLength(512)],
    channelCode: [r.required(t('notificationRulesTab.ruleChannelId'), 'change')],
  }

  async function loadRules(): Promise<boolean> {
    if (!tenant.tenantId) rules.value = []
    return loadRulesLatest(
      (ctx) => listNotificationRules(ctx.tenantId),
      (data) => {
        rules.value = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
      },
      {
        rethrow: false,
        onError: () => {
          rules.value = []
        },
      },
    )
  }

  // 脏数据保护
  const ruleDirty = useDirtyForm(() => ruleForm, { enabled: () => ruleFormVisible.value })
  const { focusFirst: focusRuleForm } = useFormFocus(ruleFormRef)

  function onRuleFormOpened() {
    ruleFormRef.value?.clearValidate()
    focusRuleForm()
  }

  async function openRuleCreate() {
    if (!ensureTenantSelected()) return
    const request = formScope.begin()
    openedForm = request
    ruleEditingId.value = null
    ruleForm.ruleName = ''
    ruleForm.eventTypes = ''
    ruleForm.channelCode = ''
    ruleForm.enabled = true
    ruleFormVisible.value = true
    ruleDirty.markPristine()
    // 先打开抽屉再刷新通道列表（相邻页签可能刚新建通道），避免等待请求时点击像没反应
    await loadChannelOptions()
  }

  function openRuleEdit(row: Record<string, unknown>) {
    if (!tenant.tenantId || (row.tenantId && row.tenantId !== tenant.tenantId)) return
    openedForm = formScope.begin()
    ruleEditingId.value = Number(row.ruleId ?? row.id ?? 0) || null
    ruleForm.ruleName = String(row.ruleName ?? '')
    ruleForm.eventTypes = String(row.eventTypes ?? '')
    ruleForm.channelCode = String(row.channelCode ?? '')
    ruleForm.enabled = !!row.enabled
    ruleFormVisible.value = true
    ruleDirty.markPristine()
  }

  const ruleActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [t('notificationCommon.btnEdit'), t('notificationCommon.btnDelete')],
      {
        minWidth: 164,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function ruleRowActions(row: Record<string, unknown>): RowAction[] {
    return [
      {
        key: 'edit',
        label: t('notificationCommon.btnEdit'),
        primary: true,
        onClick: () => openRuleEdit(row),
      },
      {
        key: 'delete',
        label: t('notificationCommon.btnDelete'),
        danger: true,
        divided: true,
        onClick: () => confirmDeleteRule(row),
      },
    ]
  }

  // 保存中的关闭拦截由 FormDrawer 统一处理
  function onRuleFormClose() {
    return ruleDirty.confirmDiscard()
  }

  async function saveRule() {
    const request = openedForm
    if (savingRule.value || !request || !formScope.isCurrent(request)) return
    if (!(await validateRuleForm()) || !formScope.isCurrent(request)) return
    savingRule.value = true
    try {
      const body = { ...ruleForm }
      if (ruleEditingId.value) {
        await updateNotificationRule(ruleEditingId.value, request.tenantId, body)
      } else {
        await createNotificationRule(request.tenantId, body)
      }
      if (!formScope.isCurrent(request)) return
      ElMessage.success(t('notificationCommon.savedToast'))
      ruleDirty.markPristine()
      ruleFormVisible.value = false
      await loadRules()
    } finally {
      if (formScope.isCurrent(request)) savingRule.value = false
    }
  }

  async function confirmDeleteRule(row: Record<string, unknown>) {
    if (!tenant.tenantId || (row.tenantId && row.tenantId !== tenant.tenantId)) return
    const request = deleteScope.begin()
    const ruleId = Number(row.ruleId ?? row.id ?? 0)
    try {
      await confirmDanger({
        verb: t('notificationCommon.deleteVerb'),
        target: t('notificationRulesTab.deleteTarget', { name: row.ruleName }),
        consequence: t('notificationRulesTab.deleteConsequence'),
        // 后端为物理删除（delete from），无法恢复
        irreversible: true,
      })
      if (!deleteScope.isCurrent(request)) return
      await deleteNotificationRule(ruleId, request.tenantId)
      if (!deleteScope.isCurrent(request)) return
      ElMessage.success(t('notificationCommon.deletedToast'))
      await loadRules()
    } catch {
      /* cancel */
    }
  }

  function normalize(s: unknown) {
    return String(s ?? '')
      .trim()
      .toLowerCase()
  }

  const filteredRules = computed(() => {
    const k = normalize(ruleFilterApplied.keyword)
    const en = ruleFilterApplied.enabled
    const list = Array.isArray(rules.value) ? rules.value : []
    return list.filter((row) => {
      const okEnabled = en === undefined ? true : !!row.enabled === en
      if (!okEnabled) return false
      if (!k) return true
      const hay = `${row.ruleName ?? ''} ${row.eventTypes ?? ''}`.toLowerCase()
      return hay.includes(k)
    })
  })

  const {
    page: rulePage,
    pageSize: rulePageSize,
    rows: pagedRules,
    resetPage,
  } = useLocalList(filteredRules)

  function applyRuleFilter() {
    return runSearch(() => {
      ruleFilterApplied.keyword = ruleFilterDraft.keyword.trim()
      ruleFilterApplied.enabled = ruleFilterDraft.enabled
      resetPage()
    })
  }

  function resetRuleFilter() {
    return runReset(() => {
      ruleFilterDraft.keyword = ''
      ruleFilterDraft.enabled = undefined
      ruleFilterApplied.keyword = ''
      ruleFilterApplied.enabled = undefined
      resetPage()
    })
  }

  watch(
    () => tenant.tenantId,
    () => {
      ruleFormVisible.value = false
      openedForm = null
      savingRule.value = false
      rules.value = []
      channelOptions.value = []
      loadingRules.value = false
      loadRulesError.value = null
    },
    { flush: 'sync' },
  )
  useTenantReload(() => {
    void loadChannelOptions()
    resetPage()
    void loadRules()
  })

  defineExpose({ openRuleCreate })
</script>

<style scoped>
  .rule-preview {
    margin-top: var(--space-md);
    padding: var(--space-md);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
  }
  .rule-preview p {
    margin: var(--space-sm) 0 0;
  }
</style>

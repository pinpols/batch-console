<template>
  <div>
    <ProTable
      :data="pagedWebhookRows"
      :loading="loadingWebhooks"
      :error="loadWebhooksError"
      :on-retry="loadWebhooks"
      :total="filteredWebhooks.length"
      v-model:page="webhookPage"
      v-model:page-size="webhookPageSize"
      @change="() => {}"
      :has-active-filters="hasActiveWebhookFilters"
      @reset="resetWebhookFilter"
    >
      <template v-if="!hasActiveWebhookFilters" #empty>
        <EmptyState :description="t('notificationWebhooksTab.emptyDescription')" :image-size="80">
          <template #action>
            <el-button type="primary" :icon="Plus" @click="openWebhookCreate">
              {{ t('notificationCommon.btnAdd') }}
            </el-button>
          </template>
        </EmptyState>
      </template>
      <template #query>
        <ListPageQueryBar
          :filter-busy="filterBusy"
          :refresh-busy="loadingWebhooks"
          @search="applyWebhookFilter"
          @reset="resetWebhookFilter"
          @refresh="() => runRefresh(loadWebhooks)"
        >
          <el-form-item :label="t('notificationWebhooksTab.kwLabel')">
            <el-input
              class="query-w-280"
              v-model="webhookFilterDraft.keyword"
              clearable
              :placeholder="t('notificationWebhooksTab.kwPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('notificationCommon.enabledLabel')">
            <EnabledStatusFilter
              v-model="webhookFilterDraft.enabled"
              :ariaLabel="t('notificationCommon.enabledLabel')"
              @update:model-value="applyWebhookFilter"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <el-table-column prop="id" :label="t('notificationWebhooksTab.colId')" width="84" />
      <el-table-column prop="name" :label="t('notificationWebhooksTab.colName')" min-width="140">
        <template #default="{ row }">
          <CopyableText v-if="row.name" :text="String(row.name)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="callbackUrl"
        :label="t('notificationWebhooksTab.colUrl')"
        min-width="220"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.callbackUrl" :text="String(row.callbackUrl)" :copyable="false" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="eventTypes"
        :label="t('notificationWebhooksTab.colEventTypes')"
        min-width="160"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.eventTypes" :text="String(row.eventTypes)" />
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
        :width="webhookActionColumnWidth"
        fixed="right"
      >
        <template #default="{ row }">
          <div class="table-actions">
            <RowActions :actions="webhookRowActions(row as WebhookSubscription)" />
          </div>
        </template>
      </el-table-column>
    </ProTable>

    <FormDrawer
      v-model:visible="webhookFormVisible"
      :title="
        webhookEditingId
          ? t('notificationWebhooksTab.dialogTitleEdit')
          : t('notificationWebhooksTab.dialogTitleCreate')
      "
      :description="t('notificationWebhooksTab.formDescription')"
      size="md"
      :saving="savingWebhook"
      @submit="saveWebhook"
    >
      <el-form
        ref="webhookFormRef"
        :model="webhookForm"
        :rules="webhookFormRules"
        label-position="top"
        @submit.prevent
      >
        <FormSection :title="t('notificationWebhooksTab.sectionEndpoint')" :columns="2">
          <el-form-item
            class="form-block__full"
            :label="t('notificationWebhooksTab.fieldName')"
            prop="name"
          >
            <el-input
              v-model="webhookForm.name"
              :placeholder="t('notificationWebhooksTab.namePlaceholder')"
              :disabled="webhookEditingId !== null"
              maxlength="128"
            />
          </el-form-item>
          <el-form-item
            class="form-block__full"
            :label="t('notificationWebhooksTab.fieldUrl')"
            prop="callbackUrl"
          >
            <el-input
              v-model="webhookForm.callbackUrl"
              :placeholder="t('notificationWebhooksTab.urlPlaceholder')"
              maxlength="1024"
            />
          </el-form-item>
        </FormSection>
        <FormSection
          :title="t('notificationWebhooksTab.sectionDelivery')"
          :description="t('notificationWebhooksTab.sectionDeliveryDesc')"
          :columns="2"
        >
          <el-form-item
            class="form-block__full"
            :label="t('notificationWebhooksTab.fieldEventTypes')"
            prop="eventTypes"
          >
            <el-input
              v-model="webhookForm.eventTypes"
              :placeholder="t('notificationWebhooksTab.eventTypesPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('notificationWebhooksTab.fieldSecret')" prop="secret">
            <el-input
              v-model="webhookForm.secret"
              :placeholder="t('notificationWebhooksTab.secretPlaceholder')"
              maxlength="256"
            />
          </el-form-item>
          <el-form-item :label="t('notificationCommon.enabledLabel')" prop="enabled">
            <el-switch v-model="webhookForm.enabled" />
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>

    <el-dialog
      v-model="webhookLogVisible"
      :title="t('notificationWebhooksTab.deliveryLogDialogTitle')"
      width="var(--dialog-w-lg)"
    >
      <el-table :data="webhookDeliveryLogs" border size="small" height="400" class="console-table">
        <template #empty>
          <EmptyState :description="t('common.noData')" :image-size="64" />
        </template>
        <el-table-column prop="id" :label="t('notificationWebhooksTab.colId')" width="84" />
        <el-table-column
          prop="eventType"
          :label="t('notificationWebhooksTab.logColEvent')"
          width="160"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.eventType" :text="String(row.eventType)" />
            <span v-else>{{ row.eventType }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="httpStatus"
          :label="t('notificationWebhooksTab.logColHttp')"
          width="80"
        />
        <el-table-column
          prop="responseBody"
          :label="t('notificationWebhooksTab.logColResponse')"
          min-width="200"
        >
          <template #default="{ row }">
            <CopyableText
              v-if="row.responseBody"
              :text="String(row.responseBody)"
              :copyable="false"
            />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <DatetimeColumn
          prop="createdAt"
          :label="t('notificationWebhooksTab.logColTime')"
          width="174"
        />
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import { ref, reactive, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import type { FormRules } from 'element-plus'
  import { Plus } from '@lucide/vue'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import {
    listWebhooks,
    createWebhook,
    updateWebhook,
    deleteWebhook,
    listWebhookDeliveryLogs,
    type WebhookDeliveryLog,
    type WebhookSubscription,
  } from '@/api/webhooks'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantRequirement } from '@/composables/useTenantRequirement'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import ProTable from '@/components/table/ProTable.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import EnabledStatusFilter from '@/components/table/EnabledStatusFilter.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'

  const tenant = useTenantStore()
  const { ensureTenantSelected } = useTenantRequirement()
  const {
    loading: loadingWebhooks,
    error: loadWebhooksError,
    load: loadWebhooksLatest,
  } = useLatestListLoad()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingWebhooks)
  const savingWebhook = ref(false)
  const webhookFormVisible = ref(false)
  const webhookLogVisible = ref(false)
  const webhookEditingId = ref<number | null>(null)
  const webhookRows = ref<WebhookSubscription[]>([])
  const webhookFilterDraft = reactive({ keyword: '', enabled: undefined as boolean | undefined })
  const webhookFilterApplied = reactive({ keyword: '', enabled: undefined as boolean | undefined })
  const hasActiveWebhookFilters = computed(
    () => !!(webhookFilterApplied.keyword.trim() || webhookFilterApplied.enabled !== undefined),
  )
  const webhookDeliveryLogs = ref<WebhookDeliveryLog[]>([])
  const webhookForm = reactive({
    name: '',
    callbackUrl: '',
    eventTypes: '',
    secret: '',
    enabled: true,
  })

  const { formRef: webhookFormRef, validate: validateWebhookForm } = useFormValidate()
  const webhookFormRules: FormRules = {
    name: [rules.required(t('notificationWebhooksTab.ruleName')), rules.maxLength(128)],
    callbackUrl: [
      rules.required(t('notificationWebhooksTab.ruleUrl')),
      rules.pattern(/^https?:\/\/[^\s]+$/i, t('notificationWebhooksTab.ruleUrlPattern')),
      rules.maxLength(1024),
    ],
    eventTypes: [
      rules.required(t('notificationWebhooksTab.ruleEventTypes')),
      {
        validator: (_rule, value: string, callback) => {
          const eventTypes = String(value ?? '')
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean)
          if (!eventTypes.length) callback(new Error(t('notificationWebhooksTab.ruleEventTypes')))
          else if (eventTypes.some((item) => item.length > 64))
            callback(new Error(t('notificationWebhooksTab.ruleEventTypeLength')))
          else if (
            Array.from([...new Set(eventTypes.map((item) => item.toUpperCase()))].join(','))
              .length > 512
          )
            callback(new Error(t('notificationWebhooksTab.ruleEventListLength')))
          else callback()
        },
        trigger: 'blur',
      },
    ],
    secret: [rules.maxLength(256)],
  }

  const formScope = useTenantRequestScope()
  const deleteScope = useTenantRequestScope()
  const detailScope = useTenantRequestScope()
  let openedForm: ReturnType<typeof formScope.begin> | null = null
  async function loadWebhooks(): Promise<boolean> {
    return loadWebhooksLatest(
      (ctx) => listWebhooks(ctx.tenantId),
      (data) => {
        webhookRows.value = data
      },
      {
        rethrow: false,
        onError: () => {
          webhookRows.value = []
        },
      },
    )
  }

  function openWebhookCreate() {
    if (!ensureTenantSelected()) return
    openedForm = formScope.begin()
    webhookEditingId.value = null
    webhookForm.name = ''
    webhookForm.callbackUrl = ''
    webhookForm.eventTypes = ''
    webhookForm.secret = ''
    webhookForm.enabled = true
    webhookFormVisible.value = true
  }

  function openWebhookEdit(row: WebhookSubscription) {
    if (!tenant.tenantId || (row.tenantId && row.tenantId !== tenant.tenantId)) return
    openedForm = formScope.begin()
    webhookEditingId.value = row.id
    webhookForm.name = row.name
    webhookForm.callbackUrl = row.callbackUrl
    webhookForm.eventTypes = row.eventTypes
    webhookForm.secret = ''
    webhookForm.enabled = row.enabled !== false
    webhookFormVisible.value = true
  }

  const webhookActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [
        t('notificationCommon.btnEdit'),
        t('notificationWebhooksTab.btnDeliveryLogs'),
        t('notificationCommon.btnDelete'),
      ],
      {
        minWidth: 232,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function webhookRowActions(row: WebhookSubscription): RowAction[] {
    return [
      {
        key: 'edit',
        label: t('notificationCommon.btnEdit'),
        primary: true,
        onClick: () => openWebhookEdit(row),
      },
      {
        key: 'detail',
        label: t('notificationWebhooksTab.btnDeliveryLogs'),
        onClick: () => viewWebhookLogs(row),
      },
      {
        key: 'delete',
        label: t('notificationCommon.btnDelete'),
        danger: true,
        divided: true,
        onClick: () => confirmDeleteWebhook(row),
      },
    ]
  }

  async function saveWebhook() {
    const request = openedForm
    if (savingWebhook.value || !request || !formScope.isCurrent(request)) return
    if (!(await validateWebhookForm()) || !formScope.isCurrent(request)) return
    savingWebhook.value = true
    try {
      const rawEventTypes = webhookForm.eventTypes.split(',')
      const trimmedEventTypes = rawEventTypes.map((eventType) => eventType.trim())
      const eventTypeList = trimmedEventTypes.filter(Boolean)
      const baseBody = {
        callbackUrl: webhookForm.callbackUrl,
        eventTypes: eventTypeList,
        secret: webhookForm.secret || undefined,
        enabled: webhookForm.enabled,
      }
      if (webhookEditingId.value) {
        await updateWebhook(webhookEditingId.value, request.tenantId, baseBody)
      } else {
        await createWebhook(request.tenantId, { name: webhookForm.name, ...baseBody })
      }
      if (!formScope.isCurrent(request)) return
      ElMessage.success(t('notificationCommon.savedToast'))
      webhookFormVisible.value = false
      await loadWebhooks()
    } finally {
      if (formScope.isCurrent(request)) savingWebhook.value = false
    }
  }

  async function confirmDeleteWebhook(row: WebhookSubscription) {
    const request = deleteScope.begin()
    if (!request.tenantId || (row.tenantId && row.tenantId !== request.tenantId)) return
    try {
      await confirmDanger({
        verb: t('notificationCommon.deleteVerb'),
        target: t('notificationWebhooksTab.deleteTarget', {
          name: row.name || row.callbackUrl || '#' + row.id,
        }),
        consequence: t('notificationWebhooksTab.deleteConsequence'),
        irreversible: false,
      })
      if (!deleteScope.isCurrent(request)) return
      await deleteWebhook(row.id, request.tenantId)
      if (!deleteScope.isCurrent(request)) return
      ElMessage.success(t('notificationCommon.deletedToast'))
      await loadWebhooks()
    } catch {
      /* cancel */
    }
  }

  async function viewWebhookLogs(row: WebhookSubscription) {
    const request = detailScope.begin()
    if (!request.tenantId || (row.tenantId && row.tenantId !== request.tenantId)) return
    const data = await listWebhookDeliveryLogs(request.tenantId, row.id)
    if (!detailScope.isCurrent(request)) return
    webhookDeliveryLogs.value = data
    webhookLogVisible.value = true
  }

  function normalize(s: unknown) {
    return String(s ?? '')
      .trim()
      .toLowerCase()
  }

  const filteredWebhooks = computed(() => {
    const k = normalize(webhookFilterApplied.keyword)
    const en = webhookFilterApplied.enabled
    const list = Array.isArray(webhookRows.value) ? webhookRows.value : []
    return list.filter((row) => {
      const okEnabled = en === undefined ? true : !!row.enabled === en
      if (!okEnabled) return false
      if (!k) return true
      const hay = `${row.callbackUrl ?? ''} ${row.eventTypes ?? ''}`.toLowerCase()
      return hay.includes(k)
    })
  })

  const {
    page: webhookPage,
    pageSize: webhookPageSize,
    rows: pagedWebhookRows,
    resetPage,
  } = useLocalList(filteredWebhooks)

  function applyWebhookFilter() {
    return runSearch(() => {
      webhookFilterApplied.keyword = webhookFilterDraft.keyword.trim()
      webhookFilterApplied.enabled = webhookFilterDraft.enabled
      resetPage()
    })
  }

  function resetWebhookFilter() {
    return runReset(() => {
      webhookFilterDraft.keyword = ''
      webhookFilterDraft.enabled = undefined
      webhookFilterApplied.keyword = ''
      webhookFilterApplied.enabled = undefined
      resetPage()
    })
  }

  watch(
    () => tenant.tenantId,
    () => {
      webhookRows.value = []
      webhookDeliveryLogs.value = []
      webhookFormVisible.value = false
      webhookLogVisible.value = false
      webhookForm.secret = ''
      openedForm = null
      savingWebhook.value = false
      loadingWebhooks.value = false
      loadWebhooksError.value = null
    },
    { flush: 'sync' },
  )
  useTenantReload(() => {
    resetPage()
    void loadWebhooks()
  })

  defineExpose({ openWebhookCreate })
</script>

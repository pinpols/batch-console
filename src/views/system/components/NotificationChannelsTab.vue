<template>
  <div>
    <ProTable
      :data="pagedChannels"
      :loading="loadingChannels"
      :error="loadChannelsError"
      :on-retry="loadChannels"
      :total="filteredChannels.length"
      v-model:page="channelPage"
      v-model:page-size="channelPageSize"
      @change="() => {}"
      :has-active-filters="hasActiveChannelFilters"
      @reset="resetChannelFilter"
    >
      <template v-if="!hasActiveChannelFilters" #empty>
        <EmptyState :description="t('notificationChannelsTab.emptyDescription')" :image-size="80">
          <template v-if="canMutateConfig" #action>
            <el-button
              type="primary"
              :icon="Plus"
              :disabled="writesFrozen"
              @click="openChannelCreate"
            >
              {{ t('notificationCommon.btnAdd') }}
            </el-button>
          </template>
        </EmptyState>
      </template>
      <template #query>
        <ListPageQueryBar
          :filter-busy="filterBusy"
          :refresh-busy="loadingChannels"
          @search="applyChannelFilter"
          @reset="resetChannelFilter"
          @refresh="() => runRefresh(loadChannels)"
        >
          <el-form-item :label="t('notificationCommon.keywordLabel')">
            <el-input
              class="query-w-220"
              v-model="channelFilterDraft.keyword"
              clearable
              :placeholder="t('notificationChannelsTab.kwPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('notificationCommon.enabledLabel')">
            <EnabledStatusFilter
              v-model="channelFilterDraft.enabled"
              :ariaLabel="t('notificationCommon.enabledLabel')"
              @update:model-value="applyChannelFilter"
            />
          </el-form-item>
        </ListPageQueryBar>
      </template>
      <el-table-column
        prop="channelCode"
        :label="t('notificationChannelsTab.colCode')"
        min-width="132"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.channelCode" :text="String(row.channelCode)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="channelName"
        :label="t('notificationChannelsTab.colName')"
        min-width="160"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.channelName" :text="String(row.channelName)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="channelType" :label="t('notificationChannelsTab.colType')" width="104">
        <template #default="{ row }">
          <StatusTag
            v-if="row.channelType"
            :value="String(row.channelType)"
            category="channelType"
          />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="enabled" :label="t('notificationCommon.colEnabled')" width="72">
        <template #default="{ row }">
          <StatusTag :value="String(row.enabled)" category="yn" />
        </template>
      </el-table-column>
      <DatetimeColumn
        prop="createdAt"
        :label="t('notificationChannelsTab.colCreatedAt')"
        width="156"
      />
      <el-table-column
        v-if="canMutateConfig"
        :label="t('notificationCommon.colActions')"
        width="220"
        fixed="right"
      >
        <template #default="{ row }">
          <div class="table-actions">
            <RowActions :actions="channelRowActions(row)" />
          </div>
        </template>
      </el-table-column>
    </ProTable>

    <FormDrawer
      v-model:visible="channelFormVisible"
      :title="
        channelEditingCode
          ? t('notificationChannelsTab.dialogTitleEdit')
          : t('notificationChannelsTab.dialogTitleCreate')
      "
      :before-close="onChannelFormClose"
      @opened="onChannelFormOpened"
      :saving="savingChannel"
      @submit="saveChannel"
    >
      <el-form
        ref="channelFormRef"
        :model="channelForm"
        :rules="channelFormRules"
        label-position="top"
      >
        <FormSection :title="t('notificationChannelsTab.sectionBasic')" :columns="2">
          <el-form-item :label="t('notificationChannelsTab.fieldCode')" prop="channelCode">
            <el-input
              v-model="channelForm.channelCode"
              :disabled="!!channelEditingCode"
              :placeholder="t('notificationChannelsTab.codePlaceholder')"
              maxlength="64"
            />
          </el-form-item>
          <el-form-item :label="t('notificationChannelsTab.fieldName')" prop="channelName">
            <el-input
              v-model="channelForm.channelName"
              :placeholder="t('notificationChannelsTab.namePlaceholder')"
              maxlength="128"
            />
          </el-form-item>
          <el-form-item :label="t('notificationChannelsTab.fieldType')" prop="channelType">
            <el-select
              v-model="channelForm.channelType"
              :placeholder="t('notificationChannelsTab.typePlaceholder')"
              class="query-w-full"
            >
              <el-option
                v-for="opt in channelTypeOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('notificationChannelsTab.fieldEnabled')" prop="enabled">
            <el-switch v-model="channelForm.enabled" />
          </el-form-item>
        </FormSection>
        <FormSection
          :title="t('notificationChannelsTab.sectionConfig')"
          :description="t('notificationChannelsTab.sectionConfigDesc')"
        >
          <el-form-item :label="t('notificationChannelsTab.fieldConfig')" prop="configJson">
            <el-input
              v-model="channelForm.configJson"
              type="textarea"
              :rows="4"
              :placeholder="t('notificationChannelsTab.configPlaceholder')"
            />
            <div class="field-hint">{{ t('notificationChannelsTab.configSecretHint') }}</div>
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>
  </div>
</template>

<script setup lang="ts">
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { ref, reactive, computed, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import type { FormRules } from 'element-plus'
  import { Plus } from '@lucide/vue'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'
  import FormSection from '@/components/common/FormSection.vue'
  import {
    listNotificationChannels,
    createNotificationChannel,
    updateNotificationChannel,
    deleteNotificationChannel,
    testNotificationChannel,
  } from '@/api/notifications'
  import { toPageResult } from '@/api/adapters'
  import { useTenantStore } from '@/stores/tenant'
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { useTenantRequirement } from '@/composables/useTenantRequirement'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import ProTable from '@/components/table/ProTable.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import EnabledStatusFilter from '@/components/table/EnabledStatusFilter.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import { createNotificationChannelRequestFence } from './notificationChannelTenantScope'

  const tenant = useTenantStore()
  const { canMutateConfig } = usePermission()
  const { writesFrozen } = useWriteAvailability()
  const { ensureTenantSelected } = useTenantRequirement()
  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  // 通知渠道用 notificationChannelType(EMAIL/FEISHU/DINGDING/SMS 等),
  // 不能用 channelType(那是文件渠道:SFTP/API/API_PUSH...)。
  const channelTypeOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'notificationChannelType', 'channelType'),
  )

  const { loading: loadingChannels, error: loadChannelsError } = useListLoadState()
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(loadingChannels)
  const savingChannel = ref(false)
  const channelFormVisible = ref(false)
  const channelEditingCode = ref<string | null>(null)
  const channelFormTenantId = ref<string | null>(null)
  const channelRequestFence = createNotificationChannelRequestFence()
  const channels = ref<Record<string, unknown>[]>([])
  const channelPage = ref(1)
  const channelPageSize = ref(15)
  const channelFilterDraft = reactive({ keyword: '', enabled: undefined as boolean | undefined })
  const channelFilterApplied = reactive({ keyword: '', enabled: undefined as boolean | undefined })
  const hasActiveChannelFilters = computed(
    () => !!(channelFilterApplied.keyword.trim() || channelFilterApplied.enabled !== undefined),
  )
  const channelForm = reactive({
    channelCode: '',
    channelName: '',
    channelType: '',
    configJson: '',
    enabled: true,
  })

  const { formRef: channelFormRef, validate: validateChannelForm } = useFormValidate()
  const channelFormRules: FormRules = {
    channelCode: [
      rules.required(t('notificationChannelsTab.ruleCode')),
      rules.code(t('notificationChannelsTab.ruleCodePattern')),
      rules.maxLength(128),
    ],
    channelName: [rules.required(t('notificationChannelsTab.ruleName')), rules.maxLength(128)],
    channelType: [rules.required(t('notificationChannelsTab.ruleType'), 'change')],
  }

  async function loadChannels() {
    const requestedTenantId = tenant.tenantId
    if (!requestedTenantId) {
      channelRequestFence.invalidate()
      channels.value = []
      loadingChannels.value = false
      loadChannelsError.value = null
      return
    }
    const requestScope = channelRequestFence.begin(requestedTenantId)
    loadingChannels.value = true
    loadChannelsError.value = null
    try {
      const data = await listNotificationChannels(requestedTenantId)
      if (!channelRequestFence.isCurrent(requestScope, tenant.tenantId)) return
      channels.value = Array.isArray(data) ? (data as Record<string, unknown>[]) : []
    } catch (error) {
      if (!channelRequestFence.isCurrent(requestScope, tenant.tenantId)) return
      channels.value = []
      loadChannelsError.value = error
    } finally {
      if (channelRequestFence.isCurrent(requestScope, tenant.tenantId)) {
        loadingChannels.value = false
      }
    }
  }

  // 脏数据保护
  const channelDirty = useDirtyForm(() => channelForm, {
    enabled: () => channelFormVisible.value,
  })
  const { focusFirst: focusChannelForm } = useFormFocus(channelFormRef)

  function onChannelFormOpened() {
    channelFormRef.value?.clearValidate()
    focusChannelForm()
  }

  function openChannelCreate() {
    if (!ensureTenantSelected()) return
    channelEditingCode.value = null
    channelFormTenantId.value = tenant.tenantId
    channelForm.channelCode = ''
    channelForm.channelName = ''
    channelForm.channelType = ''
    channelForm.configJson = ''
    channelForm.enabled = true
    channelFormVisible.value = true
    channelDirty.markPristine()
  }

  function openChannelEdit(row: Record<string, unknown>) {
    const rowTenantId = String(row.tenantId ?? '')
    if (!rowTenantId || rowTenantId !== tenant.tenantId) return
    channelFormTenantId.value = rowTenantId
    channelEditingCode.value = String(row.channelCode ?? '')
    channelForm.channelCode = channelEditingCode.value
    channelForm.channelName = String(row.channelName ?? '')
    channelForm.channelType = String(row.channelType ?? '')
    const config = row.configJson ?? row.config ?? ''
    channelForm.configJson = typeof config === 'string' ? config : JSON.stringify(config, null, 2)
    channelForm.enabled = !!row.enabled
    channelFormVisible.value = true
    channelDirty.markPristine()
  }

  function channelRowActions(row: Record<string, unknown>): RowAction[] {
    if (!canMutateConfig.value) return []
    return [
      {
        key: 'edit',
        label: t('notificationCommon.btnEdit'),
        primary: true,
        disabled: writesFrozen.value,
        onClick: () => openChannelEdit(row),
      },
      {
        key: 'test',
        label: t('notificationChannelsTab.btnTest'),
        disabled: writesFrozen.value,
        track: {
          action: t('notificationChannelsTab.trackTest'),
          code: row.channelCode,
        },
        onClick: () => testChannel(row),
      },
      {
        key: 'delete',
        label: t('notificationCommon.btnDelete'),
        danger: true,
        divided: true,
        disabled: writesFrozen.value,
        track: {
          action: t('notificationChannelsTab.trackDelete'),
          code: row.channelCode,
        },
        onClick: () => confirmDeleteChannel(row),
      },
    ]
  }

  // 保存中的关闭拦截由 FormDrawer 统一处理
  function onChannelFormClose() {
    return channelDirty.confirmDiscard()
  }

  async function saveChannel() {
    const submittedTenantId = channelFormTenantId.value
    if (!submittedTenantId || submittedTenantId !== tenant.tenantId) return
    if (!(await validateChannelForm())) return
    if (submittedTenantId !== channelFormTenantId.value || submittedTenantId !== tenant.tenantId)
      return
    savingChannel.value = true
    try {
      const body = { ...channelForm }
      if (channelEditingCode.value) {
        await updateNotificationChannel(channelEditingCode.value, submittedTenantId, body)
      } else {
        await createNotificationChannel(submittedTenantId, body)
      }
      if (tenant.tenantId !== submittedTenantId) return
      ElMessage.success(t('notificationCommon.savedToast'))
      channelDirty.markPristine()
      channelFormVisible.value = false
      await loadChannels()
    } finally {
      savingChannel.value = false
    }
  }

  async function testChannel(row: Record<string, unknown>) {
    const rowTenantId = String(row.tenantId ?? '')
    if (!rowTenantId || rowTenantId !== tenant.tenantId) return
    try {
      await testNotificationChannel(String(row.channelCode), rowTenantId)
      ElMessage.success(t('notificationChannelsTab.testSent'))
    } catch {
      ElMessage.error(t('notificationChannelsTab.testFailed'))
    }
  }

  async function confirmDeleteChannel(row: Record<string, unknown>) {
    const rowTenantId = String(row.tenantId ?? '')
    if (!rowTenantId || rowTenantId !== tenant.tenantId) return
    try {
      await confirmDanger({
        verb: t('notificationCommon.deleteVerb'),
        target: t('notificationChannelsTab.deleteTarget', { name: row.channelName }),
        consequence: t('notificationChannelsTab.deleteConsequence'),
        irreversible: false,
      })
      if (tenant.tenantId !== rowTenantId) return
      await deleteNotificationChannel(String(row.channelCode), rowTenantId)
      ElMessage.success(t('notificationCommon.deletedToast'))
      await loadChannels()
    } catch {
      /* cancel */
    }
  }

  function normalize(s: unknown) {
    return String(s ?? '')
      .trim()
      .toLowerCase()
  }

  const filteredChannels = computed(() => {
    const k = normalize(channelFilterApplied.keyword)
    const en = channelFilterApplied.enabled
    const list = Array.isArray(channels.value) ? channels.value : []
    return list.filter((row) => {
      const okEnabled = en === undefined ? true : !!row.enabled === en
      if (!okEnabled) return false
      if (!k) return true
      const hay = `${row.channelCode ?? ''} ${row.channelName ?? ''}`.toLowerCase()
      return hay.includes(k)
    })
  })

  const pagedChannels = computed(
    () => toPageResult(filteredChannels.value, channelPage.value, channelPageSize.value).records,
  )

  function applyChannelFilter() {
    return runSearch(() => {
      channelFilterApplied.keyword = channelFilterDraft.keyword.trim()
      channelFilterApplied.enabled = channelFilterDraft.enabled
      channelPage.value = 1
    })
  }

  function resetChannelFilter() {
    return runReset(() => {
      channelFilterDraft.keyword = ''
      channelFilterDraft.enabled = undefined
      channelFilterApplied.keyword = ''
      channelFilterApplied.enabled = undefined
      channelPage.value = 1
    })
  }

  watch(
    () => tenant.tenantId,
    (tenantId) => {
      channelRequestFence.invalidate()
      channels.value = []
      channelPage.value = 1
      if (channelFormTenantId.value !== tenantId) {
        channelFormVisible.value = false
        channelFormTenantId.value = null
        channelEditingCode.value = null
      }
      if (tenantId) void loadChannels()
      else {
        loadingChannels.value = false
        loadChannelsError.value = null
      }
    },
    { immediate: true },
  )

  defineExpose({ openChannelCreate })
</script>

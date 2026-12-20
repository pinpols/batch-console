<template>
  <ProTable
    :data="pagedRows"
    :loading="loading"
    :error="error"
    :on-retry="load"
    :total="filteredRows.length"
    v-model:page="page"
    v-model:page-size="pageSize"
    :has-active-filters="hasActiveFilters"
    @change="() => {}"
    @reset="resetFilter"
  >
    <template #query>
      <ListPageQueryBar
        :cols="2"
        :filter-busy="loading"
        :refresh-busy="loading"
        @search="applyFilter"
        @reset="resetFilter"
        @refresh="load"
      >
        <el-form-item :label="t('notificationDeliveryLogsTab.kwLabel')">
          <el-input
            v-model="filterDraft.keyword"
            class="query-w-260"
            clearable
            :placeholder="`${t('terminalNotifications.eventType')} / ${t('terminalNotifications.eventKey')}`"
          />
        </el-form-item>
        <el-form-item :label="t('terminalNotifications.status')">
          <el-select
            v-model="filterDraft.status"
            class="query-w-180"
            clearable
            :placeholder="t('notificationDeliveryLogsTab.statusPlaceholder')"
          >
            <el-option
              v-for="opt in statusOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
        </el-form-item>
      </ListPageQueryBar>
    </template>
    <el-table-column prop="eventType" :label="t('terminalNotifications.eventType')" min-width="176">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <CopyableText v-if="row.eventType" :text="String(row.eventType)" />
          <span v-else>{{ row.eventType }}</span>
          <span v-if="row.source" class="cell-inline-pair__sub">· {{ row.source }}</span>
        </span>
      </template>
    </el-table-column>
    <el-table-column
      prop="terminalEventKey"
      :label="t('terminalNotifications.eventKey')"
      min-width="144"
    >
      <template #default="{ row }">
        <CopyableText
          v-if="row.terminalEventKey"
          :text="String(row.terminalEventKey)"
          :copyable="false"
        />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column prop="deliveryStatus" :label="t('terminalNotifications.status')" width="126">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <el-tag
            size="small"
            :type="terminalDeliveryTone(row as TerminalDelivery)"
            effect="light"
            disable-transitions
          >
            {{ displayStatus(row as TerminalDelivery) }}
          </el-tag>
          <span v-if="row.attempt" class="cell-inline-pair__sub mono">×{{ row.attempt }}</span>
        </span>
      </template>
    </el-table-column>
    <el-table-column prop="errorMessage" :label="t('terminalNotifications.error')" min-width="140">
      <template #default="{ row }">
        <CopyableText v-if="row.errorMessage" :text="String(row.errorMessage)" :copyable="false" />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <DatetimeColumn prop="createdAt" :label="t('terminalNotifications.createdAt')" />
    <el-table-column :label="t('terminalNotifications.actions')" width="256" fixed="right">
      <template #default="{ row }">
        <div class="table-actions">
          <el-button
            v-if="canManage"
            size="small"
            plain
            type="primary"
            :icon="RotateCcw"
            :disabled="!canRetryTerminalDelivery(row as TerminalDelivery)"
            @click="open(row as TerminalDelivery)"
          >
            {{ t('terminalNotifications.reconcileRetry') }}
          </el-button>
          <RouterLink
            class="el-button el-button--small is-plain terminal-audit-link"
            :to="{
              path: '/observability/operation-audits',
              query: {
                aggregateType: 'NOTIFICATION_DELIVERY',
                aggregateId: `${row.source}:${row.id}`,
              },
            }"
          >
            <FileText :size="12" aria-hidden="true" />
            <span>{{ t('terminalNotifications.audit') }}</span>
          </RouterLink>
        </div>
      </template>
    </el-table-column>
  </ProTable>
  <FormDialog
    v-model:visible="visible"
    :title="t('terminalNotifications.reconcileRetry')"
    size="md"
    :saving="submitting"
    :submit-disabled="!ready"
    :cancel-text="t('terminalNotifications.cancel')"
    :submit-text="t('terminalNotifications.queueRetry')"
    @submit="submit"
  >
    <el-alert type="warning" :closable="false" :title="t('terminalNotifications.reconcileHint')" />
    <el-form label-position="top" @submit.prevent="submit">
      <el-form-item :label="t('terminalNotifications.eventKey')">
        <el-input :model-value="selected?.row.terminalEventKey" disabled />
      </el-form-item>
      <el-form-item :label="t('terminalNotifications.reason')" required>
        <el-input v-model="reason" type="textarea" :maxlength="500" show-word-limit />
      </el-form-item>
      <el-form-item :label="t('terminalNotifications.reference')" required>
        <el-input v-model="reference" :maxlength="500" />
      </el-form-item>
      <el-form-item>
        <el-checkbox v-model="confirmed">{{ t('terminalNotifications.confirmed') }}</el-checkbox>
      </el-form-item>
    </el-form>
  </FormDialog>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import FormDialog from '@/components/common/FormDialog.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { computed, reactive, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RouterLink } from 'vue-router'
  import { ElMessage } from 'element-plus'
  import { FileText, RotateCcw } from '@lucide/vue'
  import {
    listTerminalDeliveries,
    retryTerminalDelivery,
    type TerminalDelivery,
  } from '@/api/terminalNotifications'
  import { toPageResult } from '@/api/adapters'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantReload } from '@/composables/useTenantReload'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import {
    canRetryTerminalDelivery,
    terminalDeliveryStatusKey,
    terminalDeliveryTone,
  } from './terminalDeliveryRecovery'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const rows = ref<TerminalDelivery[]>([])
  const page = ref(1)
  const pageSize = ref(15)
  const loading = ref(false)
  const error = ref('')
  let generation = 0
  const visible = ref(false)
  const submitting = ref(false)
  const reason = ref('')
  const reference = ref('')
  const confirmed = ref(false)
  const selected = ref<{ tenantId: string; row: TerminalDelivery; requestId: string } | null>(null)
  const canManage = computed(
    () =>
      auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )
  const ready = computed(
    () =>
      canManage.value &&
      !!selected.value &&
      confirmed.value &&
      !!reason.value.trim() &&
      !!reference.value.trim() &&
      !submitting.value,
  )
  const filterDraft = reactive({ keyword: '', status: '' })
  const filterApplied = reactive({ keyword: '', status: '' })
  const hasActiveFilters = computed(() =>
    Boolean(filterApplied.keyword.trim() || filterApplied.status.trim()),
  )
  const statusOptions = computed(() => {
    const seen = new Map<string, string>()
    for (const item of rows.value) {
      const code = String(item.deliveryStatus ?? '').trim()
      if (!code || seen.has(code)) continue
      seen.set(code, displayStatus(item))
    }
    return Array.from(seen, ([value, label]) => ({ value, label }))
  })
  const filteredRows = computed(() => {
    const kw = filterApplied.keyword.trim().toLowerCase()
    const st = filterApplied.status.trim()
    return rows.value.filter((item) => {
      if (st && String(item.deliveryStatus ?? '') !== st) return false
      if (!kw) return true
      return (
        String(item.eventType ?? '')
          .toLowerCase()
          .includes(kw) ||
        String(item.terminalEventKey ?? '')
          .toLowerCase()
          .includes(kw) ||
        String(item.errorMessage ?? '')
          .toLowerCase()
          .includes(kw) ||
        String(item.source ?? '')
          .toLowerCase()
          .includes(kw)
      )
    })
  })
  const pagedRows = computed(
    () => toPageResult(filteredRows.value, page.value, pageSize.value).records,
  )

  function applyFilter() {
    filterApplied.keyword = filterDraft.keyword.trim()
    filterApplied.status = filterDraft.status.trim()
    page.value = 1
  }

  function resetFilter() {
    filterDraft.keyword = ''
    filterDraft.status = ''
    filterApplied.keyword = ''
    filterApplied.status = ''
    page.value = 1
  }

  function displayStatus(row: TerminalDelivery): string {
    const statusKey = terminalDeliveryStatusKey(row)
    return statusKey ? t(statusKey) : row.deliveryStatus
  }

  async function load() {
    const expectedTenant = tenant.tenantId
    if (!expectedTenant) return
    const current = ++generation
    loading.value = true
    error.value = ''
    try {
      const result = await listTerminalDeliveries(expectedTenant)
      if (current === generation && expectedTenant === tenant.tenantId) {
        rows.value = Array.isArray(result) ? result : []
      }
    } catch {
      if (current === generation && expectedTenant === tenant.tenantId) {
        rows.value = []
        error.value = t('terminalNotifications.loadFailed')
      }
    } finally {
      if (current === generation) loading.value = false
    }
  }

  function open(row: TerminalDelivery) {
    if (!canManage.value || !canRetryTerminalDelivery(row)) return
    selected.value = { tenantId: tenant.tenantId, row: { ...row }, requestId: crypto.randomUUID() }
    reason.value = ''
    reference.value = ''
    confirmed.value = false
    visible.value = true
  }

  async function submit() {
    const target = selected.value
    if (!ready.value || !target || target.tenantId !== tenant.tenantId) return
    submitting.value = true
    try {
      await retryTerminalDelivery(target.tenantId, target.row.source, target.row.id, {
        requestId: target.requestId,
        expectedAttempt: target.row.attempt,
        reason: reason.value.trim(),
        reconciliationReference: reference.value.trim(),
        confirmedNotDelivered: true,
      })
      if (target.tenantId === tenant.tenantId && selected.value?.requestId === target.requestId) {
        visible.value = false
        ElMessage.success(t('terminalNotifications.queued'))
        await load()
      }
    } catch {
      // 统一客户端显示错误,保留同一请求身份供网络中断后安全重试。
    } finally {
      submitting.value = false
    }
  }

  useTenantReload(() => {
    ++generation
    visible.value = false
    selected.value = null
    rows.value = []
    filterDraft.keyword = ''
    filterDraft.status = ''
    filterApplied.keyword = ''
    filterApplied.status = ''
    page.value = 1
    return load()
  })
</script>

<style scoped>
  .terminal-audit-link {
    text-decoration: none;
    gap: 4px;
  }
</style>

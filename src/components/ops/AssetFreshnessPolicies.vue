<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded">
      <template #actions>
        <el-button :icon="Refresh" :loading="loading" @click="load">
          {{ t('assetFreshness.refresh') }}
        </el-button>
        <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
          {{ t('assetFreshness.create') }}
        </el-button>
      </template>
    </PageHeader>
    <Teleport v-else-if="hubActionsTarget" :to="hubActionsTarget">
      <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
        {{ t('assetFreshness.create') }}
      </el-button>
    </Teleport>
    <div v-else class="embedded-tab-actions">
      <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
        {{ t('assetFreshness.create') }}
      </el-button>
    </div>

    <div :class="{ 'workspace-card': !embedded, 'freshness-body': embedded }">
      <div :class="{ 'workspace-card__body': !embedded, 'freshness-body__inner': embedded }">
        <ListPageQueryBar
          :cols="2"
          :filter-busy="loading"
          :refresh-busy="loading"
          :disabled="loading"
          @search="onSearch"
          @reset="resetFilters"
          @refresh="load"
        >
          <el-form-item :label="t('assetFreshness.assetCode')">
            <el-input
              v-model="query.assetCode"
              class="query-w-240"
              clearable
              :placeholder="t('assetFreshness.assetCodePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('assetFreshness.enabled')">
            <EnabledStatusFilter
              v-model="query.enabled"
              :ariaLabel="t('assetFreshness.enabled')"
              @update:model-value="onSearch"
            />
          </el-form-item>
        </ListPageQueryBar>

        <div class="policy-table-wrap">
          <EmptyState
            v-if="loadError && rows.length === 0"
            variant="error"
            :description="loadError"
          >
            <template #action>
              <el-button type="primary" :icon="Refresh" :loading="loading" @click="load">
                {{ t('assetFreshness.refresh') }}
              </el-button>
            </template>
          </EmptyState>
          <el-table
            v-else
            v-loading="loading"
            :data="rows"
            row-key="id"
            stripe
            border
            size="small"
            class="console-table"
          >
            <template #empty>
              <ListEmptyState
                v-if="query.assetCode.trim() || query.enabled !== undefined"
                filtered
                @reset="resetFilters"
              />
              <EmptyState
                v-else
                variant="empty"
                :description="t('common.noData')"
                :image-size="80"
              />
            </template>
            <el-table-column
              prop="assetCode"
              :label="t('assetFreshness.assetCode')"
              min-width="220"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.assetCode" :text="row.assetCode" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              prop="expectedByLocalTime"
              :label="t('assetFreshness.expectedBy')"
              width="108"
              align="center"
            />
            <el-table-column
              prop="timezone"
              :label="t('assetFreshness.timezone')"
              width="144"
              align="center"
            >
              <template #default="{ row }">
                <CopyableText v-if="row.timezone" :text="row.timezone" />
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column :label="t('assetFreshness.staleAfter')" width="104" align="right">
              <template #default="{ row }">{{ formatSeconds(row.staleAfterSeconds) }}</template>
            </el-table-column>
            <el-table-column
              prop="lookbackDays"
              :label="t('assetFreshness.lookbackDays')"
              width="96"
              align="right"
            />
            <el-table-column
              prop="severity"
              :label="t('assetFreshness.severity')"
              width="96"
              align="center"
            >
              <template #default="{ row }">
                <el-tag size="small" :type="severityTag(row.severity)" effect="plain">{{
                  te(`enum.severity.${row.severity}`)
                    ? t(`enum.severity.${row.severity}`)
                    : row.severity
                }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column
              prop="enabled"
              :label="t('assetFreshness.enabled')"
              width="80"
              align="center"
            >
              <template #default="{ row }">
                <el-switch
                  size="small"
                  :model-value="!!row.enabled"
                  :loading="togglingId === row.id"
                  :disabled="writesFrozen"
                  @change="(value: unknown) => toggle(row as AssetFreshnessPolicy, Boolean(value))"
                />
              </template>
            </el-table-column>
            <el-table-column :label="t('common.actions')" width="112" align="center" fixed="right">
              <template #default="{ row }">
                <el-tooltip :content="t('common.edit')" placement="top" :trigger-keys="[]">
                  <el-button
                    size="small"
                    :icon="Edit"
                    plain
                    type="primary"
                    :aria-label="t('assetFreshness.editPolicy', { code: row.assetCode })"
                    :disabled="writesFrozen"
                    @click="openEdit(row as AssetFreshnessPolicy)"
                  />
                </el-tooltip>
              </template>
            </el-table-column>
          </el-table>
          <TablePagerBar
            :page="pageNo"
            :page-size="pageSize"
            :total="total"
            :disabled="loading"
            @update:page="onPageChange"
            @update:page-size="onPageSizeChange"
          />
        </div>
      </div>
    </div>

    <FormDrawer
      v-model:visible="drawerOpen"
      :title="editingId ? t('assetFreshness.editTitle') : t('assetFreshness.createTitle')"
      :saving="saving"
      :submit-disabled="writesFrozen"
      @submit="save"
    >
      <el-form id="asset-freshness-form" label-position="top" :model="form" @submit.prevent="save">
        <FormSection
          :title="t('assetFreshness.sectionTarget')"
          :description="t('assetFreshness.sectionTargetDesc')"
          :columns="2"
        >
          <el-form-item class="form-block__full" :label="t('assetFreshness.assetCode')" required>
            <el-input
              v-model="form.assetCode"
              :placeholder="t('assetFreshness.assetCodePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('assetFreshness.expectedBy')" required>
            <el-time-picker
              v-model="form.expectedByLocalTime"
              value-format="HH:mm:ss"
              :placeholder="t('assetFreshness.expectedByPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('assetFreshness.timezone')">
            <el-input
              v-model="form.timezone"
              :placeholder="t('assetFreshness.timezonePlaceholder')"
            />
          </el-form-item>
        </FormSection>
        <FormSection :title="t('assetFreshness.sectionAlert')" :columns="2">
          <el-form-item :label="t('assetFreshness.staleAfterSeconds')">
            <el-input-number v-model="form.staleAfterSeconds" :min="0" controls-position="right" />
          </el-form-item>
          <el-form-item :label="t('assetFreshness.lookbackDays')">
            <el-input-number
              v-model="form.lookbackDays"
              :min="1"
              :max="31"
              controls-position="right"
            />
          </el-form-item>
          <el-form-item :label="t('assetFreshness.severity')">
            <el-select v-model="form.severity">
              <el-option :label="t('enum.severity.INFO')" value="INFO" />
              <el-option :label="t('enum.severity.WARN')" value="WARN" />
              <el-option :label="t('enum.severity.ERROR')" value="ERROR" />
              <el-option :label="t('enum.severity.CRITICAL')" value="CRITICAL" />
            </el-select>
          </el-form-item>
          <el-form-item :label="t('assetFreshness.enabled')">
            <el-switch
              :model-value="form.enabled ?? false"
              @update:model-value="(value: unknown) => (form.enabled = value === true)"
            />
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import FormSection from '@/components/common/FormSection.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import { inject, reactive, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import EnabledStatusFilter from '@/components/table/EnabledStatusFilter.vue'
  import { ElMessage } from 'element-plus'
  import { Pencil as Edit, Plus, RefreshCw as Refresh } from '@lucide/vue'
  import {
    createAssetFreshnessPolicy,
    listAssetFreshnessPolicies,
    toggleAssetFreshnessPolicy,
    updateAssetFreshnessPolicy,
    type AssetFreshnessPolicy,
    type AssetFreshnessPolicyUpsertRequest,
  } from '@/api/assetFreshnessPolicies'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { userErrorMessage } from '@/utils/userErrorMessage'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'

  const { t, te } = useI18n({ useScope: 'global' })
  const hubActionsTarget = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null)
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const tenant = useTenantStore()
  const rows = ref<AssetFreshnessPolicy[]>([])
  const pageNo = ref(1)
  const pageSize = ref(15)
  const total = ref(0)
  const loading = ref(false)
  const loadError = ref('')
  const saving = ref(false)
  const togglingId = ref<number | null>(null)
  const drawerOpen = ref(false)
  const editingId = ref<number | null>(null)
  const query = reactive<{ assetCode: string; enabled?: boolean }>({ assetCode: '' })
  const form = reactive<AssetFreshnessPolicyUpsertRequest>({
    assetCode: '',
    assetType: 'JOB',
    expectedByLocalTime: '02:00:00',
    timezone: 'Asia/Shanghai',
    staleAfterSeconds: 0,
    lookbackDays: 1,
    severity: 'WARN',
    enabled: true,
  })

  function resetForm() {
    Object.assign(form, {
      assetCode: '',
      assetType: 'JOB',
      expectedByLocalTime: '02:00:00',
      timezone: 'Asia/Shanghai',
      staleAfterSeconds: 0,
      lookbackDays: 1,
      severity: 'WARN',
      enabled: true,
    })
  }

  function openCreate() {
    if (!ensureWriteAvailable()) return
    editingId.value = null
    resetForm()
    drawerOpen.value = true
  }

  function openEdit(row: AssetFreshnessPolicy) {
    if (!ensureWriteAvailable()) return
    editingId.value = row.id
    Object.assign(form, {
      assetCode: row.assetCode,
      assetType: 'JOB',
      expectedByLocalTime: row.expectedByLocalTime,
      timezone: row.timezone,
      staleAfterSeconds: row.staleAfterSeconds,
      lookbackDays: row.lookbackDays,
      severity: row.severity,
      enabled: row.enabled,
    })
    drawerOpen.value = true
  }

  function formatSeconds(value: unknown): string {
    const seconds = Number(value)
    if (!Number.isFinite(seconds) || seconds <= 0) return '0 s'
    if (seconds < 60) return `${seconds} s`
    return `${Math.round(seconds / 60)} min`
  }

  function severityTag(severity: string | undefined) {
    if (severity === 'CRITICAL' || severity === 'ERROR') return 'danger'
    if (severity === 'WARN' || severity === 'WARNING') return 'warning'
    return 'info'
  }

  async function load() {
    loading.value = true
    loadError.value = ''
    try {
      const page = await listAssetFreshnessPolicies({
        tenantId: tenant.tenantId,
        assetCode: query.assetCode,
        enabled: query.enabled,
        pageNo: pageNo.value,
        pageSize: pageSize.value,
      })
      rows.value = page.items
      total.value = page.total
    } catch (error) {
      rows.value = []
      total.value = 0
      loadError.value = userErrorMessage(error, t('assetFreshness.loadFailed'))
    } finally {
      loading.value = false
    }
  }

  function resetFilters() {
    query.assetCode = ''
    query.enabled = undefined
    pageNo.value = 1
    void load()
  }

  function onSearch() {
    pageNo.value = 1
    void load()
  }

  function onPageChange(value: number) {
    pageNo.value = value
    void load()
  }

  function onPageSizeChange(value: number) {
    pageSize.value = value
    pageNo.value = 1
    void load()
  }

  async function save() {
    if (!ensureWriteAvailable()) return
    if (!form.assetCode?.trim() || !form.expectedByLocalTime) {
      ElMessage.warning(t('assetFreshness.required'))
      return
    }
    const assetCode = form.assetCode.trim()
    if (assetCode.length > 128) {
      ElMessage.warning(`${t('assetFreshness.assetCode')}: ${t('form.maxLength', { max: 128 })}`)
      return
    }
    if ((form.timezone?.length ?? 0) > 64) {
      ElMessage.warning(`${t('assetFreshness.timezone')}: ${t('form.maxLength', { max: 64 })}`)
      return
    }
    saving.value = true
    try {
      const payload: AssetFreshnessPolicyUpsertRequest = {
        ...form,
        assetCode,
      }
      if (editingId.value)
        await updateAssetFreshnessPolicy(editingId.value, tenant.tenantId, payload)
      else {
        await createAssetFreshnessPolicy(tenant.tenantId, payload)
        pageNo.value = 1
      }
      drawerOpen.value = false
      ElMessage.success(t('assetFreshness.saveOk'))
      await load()
    } finally {
      saving.value = false
    }
  }

  async function toggle(row: AssetFreshnessPolicy, enabled: boolean) {
    if (!ensureWriteAvailable()) return
    togglingId.value = row.id
    try {
      await toggleAssetFreshnessPolicy(row.id, tenant.tenantId, { enabled })
      await load()
      ElMessage.success(t('assetFreshness.toggleOk'))
    } finally {
      togglingId.value = null
    }
  }

  useTenantReload(load)
</script>

<style scoped>
  .freshness-body,
  .freshness-body__inner {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    max-width: 100%;
  }

  #asset-freshness-form :deep(.el-date-editor),
  #asset-freshness-form :deep(.el-input-number) {
    width: 100%;
  }
</style>

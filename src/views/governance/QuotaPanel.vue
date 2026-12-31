<template>
  <PageContainer>
    <section class="workspace-card">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="enabledSegmentValue"
            :items="enabledSegmentItems"
            :aria-label="t('quotaPanel.enabledLabel')"
            @update:model-value="onEnabledSegmentChange"
          />
        </div>
        <div class="workspace-card__bar-right">
          <el-button
            v-if="canMutateConfig"
            type="primary"
            :icon="Plus"
            :disabled="!hasTenant || writesFrozen"
            @click="openCreate"
          >
            {{ t('quotaPanel.actionCreate') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <div v-if="!hasTenant" class="quota-empty-state">
          <EmptyState :description="t('apiError.selectTenantFirst')" />
        </div>
        <template v-else>
          <ListPageQueryBar
            class="quota-query"
            :filter-busy="filterBusy"
            :refresh-busy="loading"
            @search="onQuotaSearch"
            @reset="onQuotaReset"
            @refresh="onQuotaRefresh"
          >
            <el-form-item :label="t('quotaPanel.keywordLabel')">
              <el-input
                v-model="kwDraft"
                :placeholder="t('quotaPanel.keywordPlaceholder')"
                clearable
                class="query-w-240"
              />
            </el-form-item>
          </ListPageQueryBar>

          <el-alert
            v-if="loadError"
            type="error"
            show-icon
            :closable="false"
            :title="t('quotaPanel.loadError')"
          >
            <template #default>
              <el-button link type="primary" @click="reload">{{ t('common.retry') }}</el-button>
            </template>
          </el-alert>
          <div v-else class="workspace-stage quota-stage">
            <div class="workspace-stage__body quota-stage__body">
              <div v-if="loading && policies.length === 0" class="quota-loading">
                <el-skeleton :rows="5" animated />
              </div>
              <ListEmptyState
                v-else-if="
                  !loading &&
                  filtered.length === 0 &&
                  (kwApplied.trim() || enabledApplied !== undefined)
                "
                filtered
                @reset="onQuotaReset"
              />
              <EmptyState
                v-else-if="!loading && filtered.length === 0"
                :description="t('quotaPanel.empty')"
              >
                <template v-if="canMutateConfig" #action>
                  <el-button
                    type="primary"
                    :icon="Plus"
                    :disabled="writesFrozen"
                    @click="openCreate"
                  >
                    {{ t('quotaPanel.actionCreate') }}
                  </el-button>
                </template>
              </EmptyState>

              <div v-else class="grid">
                <el-card
                  v-for="p in pagedPolicies"
                  :key="p.id || p.policyCode"
                  shadow="never"
                  class="quota-card"
                  :class="{ 'quota-card--disabled': !p.enabled }"
                >
                  <div class="quota-card__head">
                    <div class="quota-card__heading">
                      <CopyableText class="quota-card__code" :text="p.policyCode" />
                      <el-tag
                        :type="p.enabled ? 'success' : 'info'"
                        size="small"
                        effect="light"
                        round
                        class="quota-card__status"
                      >
                        {{ p.enabled ? t('quotaPanel.switchOn') : t('quotaPanel.switchOff') }}
                      </el-tag>
                    </div>
                    <div class="quota-card__actions">
                      <el-switch
                        :model-value="p.enabled"
                        size="small"
                        :loading="togglingId === p.id"
                        :disabled="!canMutateConfig || writesFrozen"
                        @change="togglePolicy(p)"
                      />
                      <el-tooltip
                        :content="t('quotaPanel.actionEdit')"
                        placement="top"
                        :show-after="150"
                        :trigger-keys="[]"
                      >
                        <el-button
                          size="small"
                          class="quota-card__icon-btn"
                          :icon="Edit"
                          :aria-label="t('quotaPanel.actionEdit')"
                          :disabled="!canMutateConfig || writesFrozen || !p?.policyCode"
                          @click="openEdit(p)"
                        >
                          <span class="sr-only">{{ t('quotaPanel.actionEdit') }}</span>
                        </el-button>
                      </el-tooltip>
                    </div>
                  </div>

                  <p class="quota-card__desc" :title="p.description || undefined">
                    {{ p.description || '—' }}
                  </p>

                  <div class="kpi-row">
                    <div class="kpi kpi--primary">
                      <span class="kpi__label">{{ t('quotaPanel.kpiConcurrent') }}</span>
                      <strong class="kpi__value">{{ num(p.maxRunningJobsPerTenant) }}</strong>
                    </div>
                    <div class="kpi">
                      <span class="kpi__label">{{ t('quotaPanel.kpiQps') }}</span>
                      <strong class="kpi__value">{{ num(p.maxQpsPerTenant) }}</strong>
                    </div>
                    <div class="kpi">
                      <span class="kpi__label">{{ t('quotaPanel.kpiPartitions') }}</span>
                      <strong class="kpi__value">{{ num(p.maxPartitionsPerTenant) }}</strong>
                    </div>
                  </div>

                  <footer class="quota-card__foot">
                    <div class="quota-card__meta">
                      <span class="quota-card__chip">
                        <span class="quota-card__chip-label">{{ t('quotaPanel.chipWeight') }}</span>
                        <span class="quota-card__chip-value">{{ num(p.fairShareWeight) }}</span>
                      </span>
                      <span v-if="p.tenantId" class="quota-card__chip">
                        <span class="quota-card__chip-label">{{ t('quotaPanel.chipTenant') }}</span>
                        <span class="quota-card__chip-value">{{ p.tenantId }}</span>
                      </span>
                    </div>
                    <span class="quota-card__updated" :title="t('quotaPanel.descUpdatedAt')">
                      <Clock3 :size="12" aria-hidden="true" />
                      <DatetimeText :value="p.updatedAt" />
                    </span>
                  </footer>
                </el-card>
              </div>
            </div>
            <TablePagerBar
              v-model:page="page"
              v-model:page-size="pageSize"
              class="workspace-stage__pager quota-stage__pager"
              :total="filtered.length"
            />
          </div>
        </template>
      </div>
    </section>

    <FormDrawer
      v-model:visible="dialogVisible"
      :title="
        editingId == null ? t('quotaPanel.drawerCreateTitle') : t('quotaPanel.drawerEditTitle')
      "
      size="md"
      destroy-on-close
      :saving="submitAction.loading.value"
      :submit-disabled="!canMutateConfig || writesFrozen"
      @submit="submitForm"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
        <FormSection :title="t('quotaPanel.sectionBasic')" :columns="3">
          <el-form-item
            class="form-block__span-2"
            :label="t('quotaPanel.fieldPolicyCode')"
            prop="policyCode"
          >
            <el-input v-model="form.policyCode" :disabled="editingId != null" maxlength="128" />
          </el-form-item>
          <el-form-item :label="t('quotaPanel.fieldEnabled')">
            <el-switch v-model="form.enabled" />
          </el-form-item>
          <el-form-item class="form-block__full" :label="t('quotaPanel.descriptionLabel')">
            <el-input
              v-model="form.description"
              type="textarea"
              :rows="3"
              maxlength="512"
              show-word-limit
            />
          </el-form-item>
        </FormSection>
        <FormSection
          :title="t('quotaPanel.sectionLimits')"
          :description="t('quotaPanel.sectionLimitsDesc')"
          :columns="2"
        >
          <el-form-item
            :label="t('quotaPanel.fieldMaxRunningJobsPerTenant')"
            prop="maxRunningJobsPerTenant"
          >
            <el-input-number
              v-model="form.maxRunningJobsPerTenant"
              :min="0"
              :max="INT32_MAX"
              controls-position="right"
            />
          </el-form-item>
          <el-form-item
            :label="t('quotaPanel.fieldMaxPartitionsPerTenant')"
            prop="maxPartitionsPerTenant"
          >
            <el-input-number
              v-model="form.maxPartitionsPerTenant"
              :min="0"
              :max="INT32_MAX"
              controls-position="right"
            />
          </el-form-item>
          <el-form-item :label="t('quotaPanel.fieldMaxQpsPerTenant')" prop="maxQpsPerTenant">
            <el-input-number
              v-model="form.maxQpsPerTenant"
              :min="0"
              :max="INT32_MAX"
              controls-position="right"
            />
          </el-form-item>
          <el-form-item :label="t('quotaPanel.fieldFairShareWeight')" prop="fairShareWeight">
            <el-input-number
              v-model="form.fairShareWeight"
              :min="1"
              :max="INT32_MAX"
              controls-position="right"
            />
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>
  </PageContainer>
</template>

<script setup lang="ts">
  import FormSection from '@/components/common/FormSection.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import { computed, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Clock3, Pencil as Edit, Plus } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { logError } from '@/utils/logger'
  import type { FormInstance, FormRules } from 'element-plus'

  const { t } = useI18n({ useScope: 'global' })
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { governanceApi, type GovernanceQuotaPolicyRow } from '@/api/governance'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useAsyncAction } from '@/composables/useAsyncAction'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import DatetimeText from '@/components/common/DatetimeText.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import { DEFAULT_PAGE_SIZE } from '@/constants/pagination'

  const tenant = useTenantStore()
  const hasTenant = computed(() => Boolean(tenant.tenantId?.trim()))
  const loadScope = useTenantRequestScope()
  const listRemote = ref(false)
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(listRemote)
  import { usePermission } from '@/composables/usePermission'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'

  const { canMutateConfig } = usePermission()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const INT32_MAX = 2147483647
  const loading = ref(Boolean(tenant.tenantId?.trim()))
  const loadError = ref(false)
  const togglingId = ref<number | null>(null)
  const policies = ref<GovernanceQuotaPolicyRow[]>([])
  const kwDraft = ref('')
  const enabledDraft = ref<boolean | undefined>(undefined)
  const kwApplied = ref('')
  const enabledApplied = ref<boolean | undefined>(undefined)
  const page = ref(1)
  const pageSize = ref(DEFAULT_PAGE_SIZE)

  const enabledSegmentValue = computed(() =>
    enabledApplied.value === undefined ? 'ALL' : enabledApplied.value ? 'ENABLED' : 'DISABLED',
  )
  const enabledSegmentItems = computed<StatusSegmentItem[]>(() => {
    const enabledCount = policies.value.filter((p) => Boolean(p.enabled)).length
    const disabledCount = policies.value.length - enabledCount
    return [
      { value: 'ALL', label: t('common.all'), count: policies.value.length, tone: 'neutral' },
      {
        value: 'ENABLED',
        label: t('quotaPanel.optEnabled'),
        count: enabledCount,
        tone: 'success',
      },
      {
        value: 'DISABLED',
        label: t('quotaPanel.optDisabled'),
        count: disabledCount,
        tone: 'muted',
      },
    ]
  })
  function onEnabledSegmentChange(next: string) {
    const val = next === 'ENABLED' ? true : next === 'DISABLED' ? false : undefined
    enabledDraft.value = val
    enabledApplied.value = val
  }

  const dialogVisible = ref(false)
  const editingId = ref<number | null>(null)
  const formRef = ref<FormInstance>()
  const form = reactive({
    policyCode: '',
    maxRunningJobsPerTenant: 0,
    maxPartitionsPerTenant: 0,
    maxQpsPerTenant: 0,
    fairShareWeight: 1,
    enabled: true,
    description: '',
  })

  // BE @Min(0) / @Min(1) — null 也会 400,前端拦截可减 BE 4xx
  const nonNegativeRule = (msgKey: string) => [
    { required: true, message: t(msgKey), trigger: 'change' as const },
    { type: 'number' as const, min: 0, message: t(msgKey), trigger: 'change' as const },
  ]
  const rules: FormRules = {
    policyCode: [{ required: true, message: t('quotaPanel.rulePolicyCode'), trigger: 'blur' }],
    maxRunningJobsPerTenant: nonNegativeRule('quotaPanel.ruleNonNegative'),
    maxPartitionsPerTenant: nonNegativeRule('quotaPanel.ruleNonNegative'),
    maxQpsPerTenant: nonNegativeRule('quotaPanel.ruleNonNegative'),
    fairShareWeight: [
      { required: true, message: t('quotaPanel.ruleFairShareWeight'), trigger: 'change' },
      {
        type: 'number',
        min: 1,
        message: t('quotaPanel.ruleFairShareWeight'),
        trigger: 'change',
      },
    ],
  }

  function num(v: unknown): string {
    if (v == null) return '—'
    const n = Number(v)
    return Number.isFinite(n) ? String(n) : '—'
  }

  function onQuotaSearch() {
    return runSearch(() => {
      kwApplied.value = kwDraft.value.trim()
      enabledApplied.value = enabledDraft.value
    })
  }

  function onQuotaReset() {
    return runReset(() => {
      kwDraft.value = ''
      enabledDraft.value = undefined
      kwApplied.value = ''
      enabledApplied.value = undefined
    })
  }

  function onQuotaRefresh() {
    return runRefresh(load).catch((error) => {
      logError('quotaPanel.refresh_failed', {
        reason: error instanceof Error ? error.message : String(error),
      })
    })
  }

  const filtered = computed(() => {
    const trimmedKeyword = kwApplied.value.trim()
    const k = trimmedKeyword.toLowerCase()
    return policies.value.filter((p) => {
      let matchKeyword = true
      if (k) {
        const searchableQuotaText = `${p.policyCode} ${p.description}`.toLowerCase()
        matchKeyword = searchableQuotaText.includes(k)
      }
      const matchEnabled =
        enabledApplied.value === undefined ? true : Boolean(p.enabled) === enabledApplied.value
      return matchKeyword && matchEnabled
    })
  })

  async function load() {
    const scope = loadScope.begin()
    if (!scope.tenantId) {
      policies.value = []
      loadError.value = false
      loading.value = false
      return
    }
    loading.value = true
    loadError.value = false
    try {
      const list = await governanceApi.listQuotaPolicies(scope.tenantId)
      if (!loadScope.isCurrent(scope)) return
      policies.value = list
    } catch (error) {
      if (!loadScope.isCurrent(scope)) return
      policies.value = []
      loadError.value = true
      throw error
    } finally {
      if (loadScope.isCurrent(scope)) loading.value = false
    }
  }

  watch(
    () => tenant.tenantId,
    () => {
      loadScope.begin()
      policies.value = []
      loadError.value = false
      loading.value = Boolean(tenant.tenantId?.trim())
      dialogVisible.value = false
    },
    { flush: 'sync' },
  )

  function reload() {
    return load().catch((error) => {
      logError('quotaPanel.load_failed', {
        reason: error instanceof Error ? error.message : String(error),
      })
    })
  }

  function resetForm(row?: GovernanceQuotaPolicyRow) {
    editingId.value = row?.id ?? null
    form.policyCode = row?.policyCode ?? ''
    form.maxRunningJobsPerTenant = row?.maxRunningJobsPerTenant ?? 0
    form.maxPartitionsPerTenant = row?.maxPartitionsPerTenant ?? 0
    form.maxQpsPerTenant = row?.maxQpsPerTenant ?? 0
    form.fairShareWeight = row?.fairShareWeight ?? 1
    form.enabled = row?.enabled ?? true
    form.description = row?.description ?? ''
  }

  function openCreate() {
    if (!hasTenant.value || !canMutateConfig.value || !ensureWriteAvailable()) return
    resetForm()
    dialogVisible.value = true
  }

  function openEdit(row: GovernanceQuotaPolicyRow) {
    if (!canMutateConfig.value || !ensureWriteAvailable()) return
    resetForm(row)
    dialogVisible.value = true
  }

  // useAsyncAction:连点抗抖,300ms cooldown 防关弹窗动画期间二次提交
  const submitAction = useAsyncAction(
    async () => {
      const body = { tenantId: tenant.tenantId, ...form }
      if (editingId.value == null) {
        await governanceApi.createQuotaPolicy(body)
      } else {
        await governanceApi.updateQuotaPolicy(editingId.value, body)
      }
      ElMessage.success(t('quotaPanel.saveSuccess', { code: form.policyCode }))
      dialogVisible.value = false
      await reload()
    },
    { cooldownMs: 300 },
  )

  async function submitForm() {
    if (!canMutateConfig.value || !ensureWriteAvailable()) return
    const valid = await formRef.value
      ?.validate()
      .catch((errors: Record<string, Array<{ message?: string }>> | unknown) => {
        const firstField =
          errors && typeof errors === 'object' ? Object.keys(errors as object)[0] : null
        if (firstField) formRef.value?.scrollToField(firstField)
        return false
      })
    if (!valid) return
    await submitAction.run()
  }

  async function togglePolicy(row: GovernanceQuotaPolicyRow) {
    if (!row.id || !canMutateConfig.value || !ensureWriteAvailable()) return
    const target = !row.enabled
    try {
      const action = target ? t('quotaPanel.switchOn') : t('quotaPanel.switchOff')
      await confirmDanger({
        reversible: true,
        verb: t('quotaPanel.toggleConfirmTitle'),
        target: '',
        consequence: t('quotaPanel.toggleConfirmText', { code: row.policyCode, action }),
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return
    }

    togglingId.value = row.id
    try {
      // 用 row.tenantId 避免租户切换 race(BE 防跨租户泄漏会返 404)
      await governanceApi.toggleQuotaPolicy(row.id, row.tenantId ?? tenant.tenantId, target)
      row.enabled = target
      const action = target ? t('quotaPanel.switchOn') : t('quotaPanel.switchOff')
      ElMessage.success(t('quotaPanel.toggleSuccess', { action, code: row.policyCode }))
    } finally {
      togglingId.value = null
    }
  }

  watch(
    () => [kwApplied.value, enabledApplied.value, pageSize.value, tenant.tenantId],
    () => {
      page.value = 1
    },
  )

  watch(
    () => filtered.value.length,
    (total) => {
      const maxPage = Math.max(1, Math.ceil(total / pageSize.value))
      if (page.value > maxPage) page.value = maxPage
    },
  )

  const pagedPolicies = computed(() => {
    const start = (page.value - 1) * pageSize.value
    return filtered.value.slice(start, start + pageSize.value)
  })

  useTenantReload(reload)
</script>

<style scoped>
  .quota-query {
    margin-bottom: var(--page-block-gap);
  }
  .quota-empty-state {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* 流体多列网格：笔电 2 列、桌面 3 列、2K/4K 宽屏平滑扩展，避免卡片过窄或过宽 */
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(clamp(320px, 25vw, 420px), 1fr));
    align-items: stretch;
    align-content: start;
    gap: var(--ops-section-gap);
  }

  .quota-card {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    position: relative;
    overflow: hidden;
    min-width: 0;
    transition:
      border-color 0.16s ease,
      box-shadow 0.16s ease;
  }

  .quota-card :deep(.el-card__body) {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-md);
    padding: var(--ops-card-py) var(--ops-card-px) var(--ops-card-py)
      calc(var(--ops-card-px) + var(--space-xs));
  }

  .quota-card::before {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 3px;
    background: var(--color-success);
  }

  .quota-card--disabled::before {
    background: var(--color-text-tertiary);
    opacity: 0.45;
  }

  .quota-card--disabled {
    background: var(--surface-recessed);
  }

  .quota-card:hover {
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--color-border-light));
    box-shadow: 0 4px 14px color-mix(in srgb, var(--color-primary) 8%, transparent);
  }

  .quota-card__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    min-width: 0;
  }

  .quota-card__heading {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    min-width: 0;
    flex: 1 1 auto;
  }

  .quota-card__code {
    min-width: 0;
    font-family: var(--font-mono);
    font-size: var(--font-size-md);
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--color-text-primary);
  }

  .quota-card__status {
    flex-shrink: 0;
  }

  .quota-card__actions {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    flex-shrink: 0;
  }

  .quota-card__desc {
    margin: 0;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1.5;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    min-height: 3em;
  }

  .kpi-row {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-sm);
  }

  .kpi {
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    padding: var(--metric-card-py) var(--metric-card-px);
    background: var(--color-bg-subtle);
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
    min-width: 0;
  }

  .kpi--primary {
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
    border-color: color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
  }

  .kpi--primary .kpi__value {
    color: var(--color-primary-text);
  }

  .kpi__label {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .kpi__value {
    font-size: var(--metric-card-value-size);
    font-weight: 700;
    letter-spacing: -0.02em;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-primary);
  }

  .quota-card__foot {
    margin-top: auto;
    padding-top: var(--space-sm);
    border-top: 1px solid var(--color-border-light);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .quota-card__meta {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
    min-width: 0;
  }

  .quota-card__chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
    padding: var(--space-xs) var(--space-sm);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    line-height: 1.2;
  }

  .quota-card__chip-label {
    color: var(--color-text-tertiary);
  }

  .quota-card__chip-value {
    color: var(--color-text-primary);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .quota-card__updated {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  @media (max-width: 1120px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .quota-card__icon-btn {
    width: 26px;
    height: 26px;
    padding: 0;
    justify-content: center;
  }

  .quota-card__icon-btn :deep(> span) {
    margin-left: 0 !important;
  }

  @media (max-width: 720px) {
    .grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .quota-card {
      transition: none;
    }
  }
</style>

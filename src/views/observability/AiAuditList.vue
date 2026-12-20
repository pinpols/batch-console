<template>
  <component
    :is="embedded ? 'div' : PageContainer"
    :class="{ 'embedded-tab-pane ai-audit-pane': embedded }"
  >
    <PageHeader v-if="!embedded" />

    <AiGovernanceSummaryCard ref="summaryRef" />

    <SectionCard>
      <ProTable
        class="audit-table-shell"
        :data="auditRows"
        :loading="auditTableBlocking"
        :total="auditTotal"
        pagination-mode="cursor"
        :has-more="auditHasMore"
        :has-prev="auditCursorStack.length > 0"
        v-model:page="auditPage"
        v-model:page-size="auditPageSize"
        @change="resetAuditCursorAndLoad"
        @cursor-next="nextAuditPage"
        @cursor-prev="prevAuditPage"
      >
        <template #query>
          <ListPageQueryBar
            :filter-busy="auditQueryBusy"
            :refresh-busy="auditLoading"
            :disabled="auditLoading"
            @search="onAuditSearch"
            @reset="onAuditReset"
            @refresh="() => runAuditRefresh(refreshAll)"
          >
            <el-form-item :label="t('aiChat.traceLabel')">
              <el-input
                class="query-w-200"
                v-model="auditTraceDraft"
                clearable
                :placeholder="t('aiChat.tracePlaceholder')"
              />
            </el-form-item>
            <el-form-item :label="t('aiChat.operatorLabel')">
              <el-input
                class="query-w-140"
                v-model="auditOperatorDraft"
                clearable
                :placeholder="t('aiChat.operatorPlaceholder')"
              />
            </el-form-item>
            <el-form-item :label="t('aiChat.categoryLabel')">
              <MetaSelect
                class="query-w-150"
                v-model="auditCategoryDraft"
                clearable
                filterable
                allow-create
                default-first-option
                :placeholder="t('aiChat.categoryPlaceholder')"
                :options="auditCategoryOptions"
              />
            </el-form-item>
          </ListPageQueryBar>
        </template>
        <DatetimeColumn prop="createdAt" :label="t('aiChat.colTime')" />
        <el-table-column prop="operatorId" :label="t('aiChat.colOperator')" width="88">
          <template #default="{ row }">
            <CopyableText v-if="row.operatorId" :text="String(row.operatorId)" :copyable="false" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="promptCategory"
          :label="t('aiChat.colCategory')"
          width="116"
          align="center"
        >
          <template #default="{ row }">
            <StatusTag
              v-if="row.promptCategory"
              :value="String(row.promptCategory)"
              category="aiPromptCategory"
            />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="promptDecision"
          :label="t('aiChat.colDecision')"
          width="116"
          align="center"
        >
          <template #default="{ row }">
            <StatusTag :value="String(row.promptDecision ?? '')" category="aiPromptDecision" />
          </template>
        </el-table-column>
        <el-table-column
          prop="promptPreview"
          :label="t('aiChat.colPromptPreview')"
          min-width="140"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <span v-if="row.promptPreview" class="audit-prompt-preview">{{
              row.promptPreview
            }}</span>
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column prop="modelName" :label="t('aiChat.colModel')" min-width="140">
          <template #default="{ row }">
            <CopyableText v-if="row.modelName" :text="String(row.modelName)" />
            <span v-else class="cell-empty">—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('common.detail')" width="100" align="center" fixed="right">
          <template #default="{ row }">
            <el-button size="small" :icon="Eye" @click="openAuditDetail(row as AiAuditLogResponse)">
              {{ t('common.detail') }}
            </el-button>
          </template>
        </el-table-column>
      </ProTable>
    </SectionCard>

    <AiAuditDetailDrawer
      v-model:visible="auditDetailOpen"
      :audit="selectedAudit"
      :usage-text="selectedAuditUsage"
    />
  </component>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Eye } from '@lucide/vue'
  import { queryAiAuditsPage } from '@/api/observabilityQueries'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { useListLoadState } from '@/composables/useListLoadState'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantStore } from '@/stores/tenant'
  import { formatAiUsd } from '@/utils/formatAiUsd'
  import { pickMetaEnumGroup } from '@/utils/metaEnumPick'
  import { trimmedText } from '@/utils/trimmedText'
  import type { AiAuditLogResponse } from '@/types/console-api'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import MetaSelect from '@/components/common/MetaSelect.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import AiAuditDetailDrawer from '@/components/ai/AiAuditDetailDrawer.vue'
  import AiGovernanceSummaryCard from './components/AiGovernanceSummaryCard.vue'

  defineProps<{ embedded?: boolean }>()

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()

  const { loading: auditLoading, run: runLoadAudits } = useListLoadState()
  const {
    filterBusy: auditQueryBusy,
    tableBlocking: auditTableBlocking,
    runSearch: runAuditSearch,
    runReset: runAuditReset,
    runRefresh: runAuditRefresh,
  } = useListFilterFeedback(auditLoading)

  const summaryRef = ref<{ reload: () => Promise<void> } | null>(null)
  const auditRows = ref<AiAuditLogResponse[]>([])
  const selectedAudit = ref<AiAuditLogResponse | null>(null)
  const auditDetailOpen = ref(false)
  const auditTotal = ref(0)
  const auditPage = ref(1)
  const auditPageSize = ref(15)
  const auditCursor = ref<string | null>(null)
  const auditNextCursor = ref<string | null>(null)
  const auditCursorStack = ref<(string | null)[]>([])
  const auditHasMore = ref(false)
  const auditTraceDraft = ref('')
  const auditOperatorDraft = ref('')
  const auditCategoryDraft = ref('')
  const auditTraceApplied = ref('')
  const auditOperatorApplied = ref('')
  const auditCategoryApplied = ref('')
  let auditRequestSequence = 0

  const selectedAuditUsage = computed(() => {
    const audit = selectedAudit.value
    if (!audit) return ''
    const cost =
      audit.estimatedCostUsd == null
        ? t('aiChat.auditUsageUnpriced')
        : `$${formatAiUsd(audit.estimatedCostUsd)}`
    return t('aiChat.auditUsageValue', {
      prompt: audit.promptTokens == null ? '—' : audit.promptTokens.toLocaleString(),
      completion: audit.completionTokens == null ? '—' : audit.completionTokens.toLocaleString(),
      cost,
    })
  })

  async function refreshAll() {
    await Promise.all([loadAudits(), summaryRef.value?.reload()])
  }

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const auditCategoryOptions = computed(() =>
    pickMetaEnumGroup(metaEnums.value, 'aiPromptCategory'),
  )

  function openAuditDetail(row: AiAuditLogResponse) {
    selectedAudit.value = row
    auditDetailOpen.value = true
  }

  function resetAuditCursor() {
    auditCursor.value = null
    auditNextCursor.value = null
    auditCursorStack.value = []
    auditHasMore.value = false
    auditPage.value = 1
  }

  async function loadAudits() {
    const sequence = ++auditRequestSequence
    const tenantId = tenant.tenantId
    const tenantRevision = tenant.revision
    const isCurrent = () =>
      sequence === auditRequestSequence &&
      tenant.tenantId === tenantId &&
      tenant.revision === tenantRevision
    await runLoadAudits(async () => {
      const resp = await queryAiAuditsPage(
        tenant.tenantId,
        auditPageSize.value,
        auditCursor.value,
        {
          traceId: auditTraceApplied.value.trim() || undefined,
          operatorId: auditOperatorApplied.value.trim() || undefined,
          promptCategory: trimmedText(auditCategoryApplied.value) || undefined,
        },
      )
      if (!isCurrent()) return
      auditRows.value = resp.items ?? []
      auditTotal.value = resp.total ?? 0
      auditNextCursor.value = resp.nextCursor ?? null
      auditHasMore.value = Boolean(resp.hasMore)
    }).catch(() => {
      if (!isCurrent()) return
      auditRows.value = []
      auditTotal.value = 0
      auditNextCursor.value = null
      auditHasMore.value = false
    })
  }

  function onAuditSearch() {
    return runAuditSearch(async () => {
      auditTraceApplied.value = auditTraceDraft.value.trim()
      auditOperatorApplied.value = auditOperatorDraft.value.trim()
      auditCategoryApplied.value = trimmedText(auditCategoryDraft.value)
      resetAuditCursor()
      await loadAudits()
    })
  }

  function onAuditReset() {
    return runAuditReset(async () => {
      auditTraceDraft.value = ''
      auditOperatorDraft.value = ''
      auditCategoryDraft.value = ''
      auditTraceApplied.value = ''
      auditOperatorApplied.value = ''
      auditCategoryApplied.value = ''
      resetAuditCursor()
      await loadAudits()
    })
  }

  async function resetAuditCursorAndLoad() {
    resetAuditCursor()
    await loadAudits()
  }

  async function nextAuditPage() {
    if (!auditHasMore.value || !auditNextCursor.value) return
    auditCursorStack.value.push(auditCursor.value)
    auditCursor.value = auditNextCursor.value
    auditPage.value += 1
    await loadAudits()
  }

  async function prevAuditPage() {
    const prev = auditCursorStack.value.pop()
    auditCursor.value = prev ?? null
    auditPage.value = Math.max(1, auditPage.value - 1)
    await loadAudits()
  }

  useTenantReload(async () => {
    resetAuditCursor()
    await loadAudits()
  })
</script>

<style scoped>
  .ai-audit-pane {
    gap: var(--page-block-gap, 8px);
  }

  .audit-table-shell {
    width: 100%;
  }

  .audit-prompt-preview {
    color: var(--color-text-primary);
  }
</style>

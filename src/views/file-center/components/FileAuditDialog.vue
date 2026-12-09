<template>
  <el-dialog v-model="visible" :title="t('fileList.auditTitle')" width="var(--dialog-w-lg)">
    <el-table
      v-loading="loading"
      :data="pagedRows.records"
      border
      size="small"
      height="420"
      :empty-text="t('fileList.auditEmpty')"
      highlight-current-row
      class="console-table"
    >
      <DatetimeColumn prop="createdAt" :label="t('fileList.auditTime')" width="174" />
      <el-table-column prop="operationType" :label="t('fileList.auditOperationType')" width="120" />
      <el-table-column
        prop="operationResult"
        :label="t('fileList.auditOperationResult')"
        width="120"
      />
      <el-table-column prop="operatorType" :label="t('fileList.auditOperatorType')" width="110" />
      <el-table-column prop="operatorId" :label="t('fileList.auditOperatorId')" width="120">
        <template #default="{ row }">
          <CopyableText v-if="row.operatorId" :text="String(row.operatorId)" :copyable="false" />
          <span v-else>{{ row.operatorId }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="traceId" :label="t('fileList.trace')" min-width="150">
        <template #default="{ row }">
          <span v-if="row.traceId" class="audit-trace-cell">
            <router-link class="cell-link" :to="`/observability/trace?traceId=${row.traceId}`">
              {{ row.traceId }}
            </router-link>
            <CopyableText :text="row.traceId" icon-only />
          </span>
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="evidenceRef" :label="t('fileList.auditEvidence')" width="140">
        <template #default="{ row }">
          <CopyableText v-if="row.evidenceRef" :text="row.evidenceRef" :copyable="false" />
        </template>
      </el-table-column>
      <el-table-column
        prop="detailSummary"
        :label="t('fileList.auditDetailSummary')"
        min-width="180"
      >
        <template #default="{ row }">
          <JsonPreviewPopover :data="row.detailSummary" />
        </template>
      </el-table-column>
    </el-table>
    <TablePagerBar
      :page="page"
      :page-size="pageSize"
      :total="pagedRows.total"
      hide-when-single-page
      @update:page="page = $event"
      @update:page-size="onPageSize"
    />
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { toPageResult } from '@/api/adapters'
  import CopyableText from '@/components/common/CopyableText.vue'
  import JsonPreviewPopover from '@/components/common/JsonPreviewPopover.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import type { ConsoleAuditLogResponse } from '@/types/console-api'

  const visible = defineModel<boolean>('visible', { required: true })

  const props = defineProps<{
    rows: ConsoleAuditLogResponse[]
    loading?: boolean
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const page = ref(1)
  const pageSize = ref(15)

  const pagedRows = computed(() => toPageResult(props.rows, page.value, pageSize.value))

  function onPageSize(size: number) {
    pageSize.value = size
    page.value = 1
  }

  watch(
    () => [props.rows, pageSize.value] as const,
    () => {
      const max = Math.max(1, Math.ceil(props.rows.length / pageSize.value) || 1)
      if (page.value > max) page.value = max
    },
  )

  watch(visible, (open) => {
    if (open) page.value = 1
  })
</script>

<style scoped>
  .audit-trace-cell {
    display: flex;
    align-items: center;
    min-width: 0;
    max-width: 100%;
    gap: var(--space-xs);
  }

  .audit-trace-cell > .cell-link {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

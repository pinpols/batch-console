<template>
  <el-table
    :data="props.operations"
    v-loading="props.loading"
    row-key="id"
    table-layout="fixed"
    border
    stripe
    size="small"
    class="console-table"
  >
    <template #empty>
      <EmptyState :description="t('common.noData')" :image-size="72" />
    </template>
    <el-table-column :label="t('batchDayReplay.operationRange')" min-width="196">
      <template #default="{ row }">{{ row.fromDate }} – {{ row.throughDate }}</template>
    </el-table-column>
    <el-table-column :label="t('batchDayReplay.colScope')" width="112">
      <template #default="{ row }">{{ props.scopeLabel(String(row.scope ?? '')) }}</template>
    </el-table-column>
    <el-table-column :label="t('batchDayReplay.colStatus')" width="118">
      <template #default="{ row }">
        <el-tag size="small" :type="props.statusTagType(String(row.status ?? ''))">{{
          te(`batchDayReplay.statusLabels.${row.status}`)
            ? t(`batchDayReplay.statusLabels.${row.status}`)
            : row.status
        }}</el-tag>
      </template>
    </el-table-column>
    <el-table-column :label="t('batchDayReplay.colProgress')" width="176">
      <template #default="{ row }">
        <div class="cell-inline-pair" style="width: 100%">
          <el-progress
            style="flex: 1 1 82px; min-width: 68px"
            :percentage="props.progressPct(row as ReplayOperation)"
            :stroke-width="6"
          />
          <span class="cell-inline-pair__sub mono"
            >{{ row.succeededCount }} / {{ row.totalCount }}</span
          >
        </div>
      </template>
    </el-table-column>
    <el-table-column :label="t('batchDayReplay.colRequestedBy')" prop="requestedBy" min-width="104">
      <template #default="{ row }">
        <CopyableText v-if="row.requestedBy" :text="row.requestedBy" />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <DatetimeColumn :label="t('batchDayReplay.colCreatedAt')" prop="createdAt" width="164" />
    <el-table-column :label="t('batchDayReplay.colActions')" width="112" fixed="right">
      <template #default="{ row }">
        <el-button
          size="small"
          plain
          type="primary"
          :icon="Eye"
          @click="emit('open-operation', row as ReplayOperation)"
        >
          {{ t('common.detail') }}
        </el-button>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { Eye } from '@lucide/vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import type { ReplayOperation } from '@/api/batchDayReplay'

  type TagType = 'info' | 'primary' | 'success' | 'warning' | 'danger'

  const props = defineProps<{
    operations: ReplayOperation[]
    loading: boolean
    scopeLabel: (scope: string) => string
    statusTagType: (status: string) => TagType
    progressPct: (row: ReplayOperation) => number
  }>()

  const emit = defineEmits<{
    (e: 'open-operation', row: ReplayOperation): void
  }>()

  const { t, te } = useI18n({ useScope: 'global' })
</script>

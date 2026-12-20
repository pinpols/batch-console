<template>
  <el-table
    class="console-table replay-sessions-table"
    :data="props.sessions"
    v-loading="props.loading"
    :empty-text="t('batchDayReplay.noSessions')"
    row-key="id"
    stripe
    border
    size="small"
    @row-click="emit('open-detail', $event as BatchDayReplaySession)"
    table-layout="fixed"
  >
    <template #empty>
      <EmptyState
        variant="empty"
        :title="t('batchDayReplay.emptyTitle')"
        :description="
          props.historyUnavailable
            ? t('batchDayReplay.emptyLegacyDesc')
            : t('batchDayReplay.emptyDesc')
        "
      >
        <template #action>
          <el-button
            type="primary"
            :icon="Plus"
            :disabled="props.writesFrozen"
            @click.stop="emit('submit')"
          >
            {{ t('batchDayReplay.submitBtn') }}
          </el-button>
        </template>
      </EmptyState>
    </template>
    <el-table-column :label="t('batchDayReplay.colBizDate')" prop="bizDate" width="120" />
    <el-table-column :label="t('batchDayReplay.colMode')" width="92">
      <template #default="{ row }">
        <el-tag size="small" :type="row.executionMode === 'DRY_RUN' ? 'warning' : 'info'">
          {{
            row.executionMode === 'DRY_RUN'
              ? t('batchDayReplay.modeDryRun')
              : t('batchDayReplay.modeReplay')
          }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column :label="t('batchDayReplay.colScope')" width="132">
      <template #default="{ row }">
        <el-tag size="small" :type="props.scopeTagType(row.scope)" effect="plain">
          {{ props.scopeLabel(row.scope) }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column :label="t('batchDayReplay.colStatus')" width="124">
      <template #default="{ row }">
        <el-tag size="small" :type="props.statusTagType(row.status)">{{
          te(`batchDayReplay.statusLabels.${row.status}`)
            ? t(`batchDayReplay.statusLabels.${row.status}`)
            : row.status
        }}</el-tag>
      </template>
    </el-table-column>
    <el-table-column :label="t('batchDayReplay.colProgress')" min-width="176">
      <template #default="{ row }">
        <div class="cell-inline-pair" style="width: 100%">
          <el-progress
            style="flex: 1 1 88px; min-width: 72px"
            :percentage="props.progressPct(row as BatchDayReplaySession)"
            :status="props.progressStatus(row as BatchDayReplaySession)"
            :stroke-width="6"
          />
          <span class="cell-inline-pair__sub mono"
            >{{ row.succeededCount ?? 0 }} / {{ row.totalCount ?? 0 }}</span
          >
        </div>
      </template>
    </el-table-column>
    <el-table-column :label="t('batchDayReplay.colRequestedBy')" prop="requestedBy" width="108">
      <template #default="{ row }">
        <CopyableText v-if="row.requestedBy" :text="row.requestedBy" @click.stop />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <DatetimeColumn :label="t('batchDayReplay.colCreatedAt')" prop="createdAt" width="164" />
  </el-table>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import { Plus } from '@lucide/vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import DatetimeColumn from '@/components/common/DatetimeColumn.vue'
  import type { BatchDayReplaySession } from '@/api/batchDayReplay'

  const props = defineProps<{
    sessions: BatchDayReplaySession[]
    loading: boolean
    historyUnavailable: boolean
    writesFrozen: boolean
    scopeLabel: (scope: string) => string
    scopeTagType: (scope: string) => 'primary' | 'warning' | 'success' | 'info'
    statusTagType: (status: string) => 'primary' | 'success' | 'danger' | 'warning' | 'info'
    progressPct: (session: BatchDayReplaySession) => number
    progressStatus: (session: BatchDayReplaySession) => 'success' | 'exception' | undefined
  }>()
  const emit = defineEmits<{
    'open-detail': [session: BatchDayReplaySession]
    submit: []
  }>()
  const { t, te } = useI18n({ useScope: 'global' })
</script>

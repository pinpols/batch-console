<template>
  <el-table
    v-loading="props.loading"
    :data="props.waits"
    :row-key="persistentWaitRowKey"
    stripe
    border
    size="small"
    class="console-table"
    max-height="calc(100dvh - 368px)"
    :aria-label="t('dependencyWaits.persistentTab')"
  >
    <template #empty>
      <EmptyState
        variant="empty"
        :description="t('dependencyWaits.noPersistentWaits')"
        :image-size="80"
      />
    </template>
    <el-table-column :label="t('dependencyWaits.waitType')" width="86" show-overflow-tooltip>
      <template #default="{ row }">{{ t(`dependencyWaits.waitTypes.${row.waitType}`) }}</template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.workflowCalendar')" min-width="116">
      <template #default="{ row }">
        <div class="cell-stack">
          <CopyableText v-if="row.workflowCode" :text="String(row.workflowCode)" />
          <span v-else>—</span>
          <span v-if="row.calendarCode" class="cell-sub" :title="String(row.calendarCode)">
            {{ row.calendarCode }}
          </span>
        </div>
      </template>
    </el-table-column>
    <el-table-column prop="bizDate" :label="t('dependencyWaits.businessDate')" width="88" />
    <el-table-column :label="t('dependencyWaits.status')" width="80">
      <template #default="{ row }">
        <el-tag size="small" :type="persistentWaitStatusTone(row.waitStatus)">
          {{ t(`dependencyWaits.states.${row.waitStatus}`) }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.blockedReason')" min-width="94">
      <template #default="{ row }">
        <CopyableText
          v-if="row.reasonCode || row.lastErrorCode"
          :text="String(row.reasonCode || row.lastErrorCode)"
          :copyable="false"
        />
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column
      prop="dependencyJobCodes"
      :label="t('dependencyWaits.dependencies')"
      min-width="94"
    >
      <template #default="{ row }">
        <CopyableText v-if="row.dependencyJobCodes" :text="String(row.dependencyJobCodes)" />
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.waitScheduleWindow')" width="138">
      <template #default="{ row }">
        <div class="cell-range">
          <span>{{ fmtDatetime(row.deferredSince) }}</span>
          <span class="cell-range__sub">{{ fmtDatetime(row.scheduledFireTime) }}</span>
        </div>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.deadline')" width="130">
      <template #default="{ row }">
        <span class="cell-range">{{ fmtDatetime(row.deadline || row.nextAttemptAt) }}</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.attempts')" width="74" align="right">
      <template #default="{ row }">{{ row.attemptCount ?? '—' }}</template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.requestTraceId')" min-width="110">
      <template #default="{ row }">
        <div class="cell-stack">
          <CopyableText v-if="row.requestId" :text="String(row.requestId)" />
          <span v-else>—</span>
          <CopyableText v-if="row.traceId" class="cell-sub" :text="String(row.traceId)" />
        </div>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import type { PersistentWait } from '@/api/persistentWaits'
  import { fmtDatetime } from '@/utils/datetime'
  import { persistentWaitRowKey, persistentWaitStatusTone } from '../../dependencyWaitsPresentation'

  const props = defineProps<{ waits: PersistentWait[]; loading: boolean }>()
  const { t } = useI18n({ useScope: 'global' })
</script>

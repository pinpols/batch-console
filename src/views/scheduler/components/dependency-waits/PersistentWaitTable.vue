<template>
  <el-table
    v-loading="props.loading"
    :data="props.waits"
    :row-key="persistentWaitRowKey"
    stripe
    border
    size="small"
    class="console-table"
    :aria-label="t('dependencyWaits.persistentTab')"
  >
    <template #empty>
      <EmptyState
        variant="empty"
        :description="t('dependencyWaits.noPersistentWaits')"
        :image-size="80"
      />
    </template>
    <el-table-column :label="t('dependencyWaits.waitType')" min-width="112">
      <template #default="{ row }">{{ t(`dependencyWaits.waitTypes.${row.waitType}`) }}</template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.workflowCalendar')" min-width="168">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <CopyableText v-if="row.workflowCode" :text="String(row.workflowCode)" />
          <span v-else>—</span>
          <span
            v-if="row.calendarCode"
            class="cell-inline-pair__sub"
            :title="String(row.calendarCode)"
          >
            · {{ row.calendarCode }}
          </span>
        </span>
      </template>
    </el-table-column>
    <el-table-column prop="bizDate" :label="t('dependencyWaits.businessDate')" min-width="124" />
    <el-table-column :label="t('dependencyWaits.status')" min-width="132">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <el-tag size="small" :type="persistentWaitStatusTone(row.waitStatus)">
            {{ t(`dependencyWaits.states.${row.waitStatus}`) }}
          </el-tag>
          <span v-if="row.attemptCount != null" class="cell-inline-pair__sub"
            >· {{ t('dependencyWaits.attempts') }} {{ row.attemptCount }}</span
          >
        </span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.blockedReason')" min-width="148">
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
      min-width="172"
    >
      <template #default="{ row }">
        <CopyableText v-if="row.dependencyJobCodes" :text="String(row.dependencyJobCodes)" />
        <span v-else>—</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.waitScheduleWindow')" min-width="184">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <span class="cell-inline-pair__main">{{ fmtDatetime(row.deferredSince) }}</span>
          <span v-if="row.scheduledFireTime" class="cell-inline-pair__sub"
            >~ {{ fmtDatetime(row.scheduledFireTime) }}</span
          >
        </span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.deadline')" min-width="180">
      <template #default="{ row }">
        <span class="cell-range">{{ fmtDatetime(row.deadline || row.nextAttemptAt) }}</span>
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

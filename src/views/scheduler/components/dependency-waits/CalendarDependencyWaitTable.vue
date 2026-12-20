<template>
  <el-table
    v-loading="props.loading"
    :data="props.waits"
    row-key="id"
    stripe
    border
    size="small"
    class="console-table"
    :aria-label="t('dependencyWaits.calendarTab')"
  >
    <template #empty>
      <EmptyState
        variant="empty"
        :description="t('dependencyWaits.noCalendarWaits')"
        :image-size="80"
      />
    </template>
    <el-table-column prop="calendarCode" :label="t('dependencyWaits.calendarCode')" min-width="150">
      <template #default="{ row }">
        <CopyableText v-if="row.calendarCode" :text="String(row.calendarCode)" />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column prop="bizDate" :label="t('dependencyWaits.businessDate')" width="118" />
    <el-table-column :label="t('dependencyWaits.status')" width="124">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <el-tag size="small" :type="waitStatusTone(row.waitStatus)">
            {{ t(`dependencyWaits.states.${row.waitStatus}`) }}
          </el-tag>
          <span v-if="row.attemptCount" class="cell-inline-pair__sub"
            >· {{ t('dependencyWaits.attempts') }} {{ row.attemptCount }}</span
          >
        </span>
      </template>
    </el-table-column>
    <el-table-column
      prop="blockedReason"
      :label="t('dependencyWaits.blockedReason')"
      min-width="140"
    >
      <template #default="{ row }">
        <CopyableText
          v-if="row.blockedReason"
          :text="String(row.blockedReason)"
          :copyable="false"
        />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.dependencies')" min-width="160">
      <template #default="{ row }">
        <CopyableText
          v-if="dependencySnapshotText(row.dependencySnapshot) !== '—'"
          :text="dependencySnapshotText(row.dependencySnapshot)"
          :copyable="false"
        />
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.slaDeadlineAt')" width="180">
      <template #default="{ row }">
        <span class="cell-inline-pair">
          <span class="cell-inline-pair__main">{{ fmtDatetime(row.slaDeadlineAt) }}</span>
          <span v-if="row.lastCheckedAt" class="cell-inline-pair__sub"
            >· {{ fmtDatetime(row.lastCheckedAt) }}</span
          >
        </span>
      </template>
    </el-table-column>
    <el-table-column :label="t('dependencyWaits.manualDecision')" width="168">
      <template #default="{ row }">
        <div v-if="row.manualAction" class="dependency-waits__decision">
          <el-tag size="small" type="warning">{{
            t('dependencyWaits.actionPending', {
              action: t(`dependencyWaits.actions.${row.manualAction}`),
            })
          }}</el-tag>
          <span>{{ fmtDatetime(row.manualRequestedAt) }}</span>
          <CopyableText
            v-if="row.manualReason"
            class="dependency-waits__reason"
            :text="String(row.manualReason)"
            :copyable="false"
          />
        </div>
        <div
          v-else-if="
            canRequestCalendarDependencyAction(row as CalendarDependencyWait, props.canWriteSystem)
          "
          class="dependency-waits__actions"
        >
          <el-button
            text
            type="primary"
            :loading="props.pendingActionId === `${row.id}:RELEASE`"
            :disabled="Boolean(props.pendingActionId)"
            @click="requestAction(row as CalendarDependencyWait, 'RELEASE')"
            >{{ t('dependencyWaits.actions.RELEASE') }}</el-button
          >
          <el-button
            text
            type="warning"
            :loading="props.pendingActionId === `${row.id}:SKIP`"
            :disabled="Boolean(props.pendingActionId)"
            @click="requestAction(row as CalendarDependencyWait, 'SKIP')"
            >{{ t('dependencyWaits.actions.SKIP') }}</el-button
          >
        </div>
        <span v-else class="cell-empty">—</span>
      </template>
    </el-table-column>
  </el-table>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import type { CalendarDependencyWait } from '@/api/dependencyWaits'
  import { fmtDatetime } from '@/utils/datetime'
  import {
    canRequestCalendarDependencyAction,
    dependencySnapshotText,
    waitStatusTone,
  } from '../../dependencyWaitsPresentation'

  const props = defineProps<{
    waits: CalendarDependencyWait[]
    loading: boolean
    canWriteSystem: boolean
    pendingActionId: string
  }>()
  const emit = defineEmits<{
    'request-action': [wait: CalendarDependencyWait, action: 'RELEASE' | 'SKIP']
  }>()
  const { t } = useI18n({ useScope: 'global' })
  const requestAction = (wait: CalendarDependencyWait, action: 'RELEASE' | 'SKIP') =>
    emit('request-action', wait, action)
</script>

<style scoped>
  .dependency-waits__actions,
  .dependency-waits__decision {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-sm);
  }

  .dependency-waits__decision {
    align-items: flex-start;
    flex-direction: column;
  }

  .dependency-waits__decision > span {
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
  }

  .dependency-waits__reason {
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

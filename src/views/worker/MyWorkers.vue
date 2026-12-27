<template>
  <PageContainer>
    <div class="workspace-card">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="statusFilter"
            :items="statusSegmentItems"
            :aria-label="t('myWorkers.colStatus')"
            @update:model-value="onStatusFilterChange"
          />
        </div>
        <div class="workspace-card__bar-right">
          <el-button :icon="RefreshCw" :loading="loading" @click="loadData">
            {{ t('myWorkers.refresh') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <ProTable
          auto-fill-height
          :data="rows"
          :loading="loading"
          :error="loadError"
          :on-retry="loadData"
          :total="filteredWorkers.length"
          :has-active-filters="statusFilter !== 'ALL'"
          v-model:page="page"
          v-model:page-size="pageSize"
          @reset="onResetStatusFilter"
          @change="() => {}"
        >
          <el-table-column prop="workerCode" :label="t('myWorkers.colWorkerCode')" min-width="140">
            <template #default="{ row }">
              <CopyableText :text="row.workerCode" />
            </template>
          </el-table-column>
          <el-table-column prop="workerGroup" :label="t('myWorkers.colGroup')" width="152">
            <template #default="{ row }">
              <span v-if="row.workerGroup" class="my-workers__group">
                <component
                  :is="resolveWorkerTypeIcon(row.workerGroup)"
                  :size="13"
                  class="my-workers__group-icon"
                  aria-hidden="true"
                />
                <CopyableText :text="row.workerGroup" />
              </span>
              <span v-else class="cell-empty">—</span>
            </template>
          </el-table-column>
          <el-table-column prop="status" :label="t('myWorkers.colStatus')" width="120">
            <template #default="{ row }">
              <StatusTag :value="String(row.status ?? '')" category="worker" />
            </template>
          </el-table-column>
          <el-table-column prop="currentLoad" :label="t('myWorkers.colLoad')" width="80" />
          <el-table-column prop="port" :label="t('myWorkers.colPort')" width="90">
            <template #default="{ row }">{{ row.port ?? '—' }}</template>
          </el-table-column>
          <DatetimeColumn prop="heartbeatAt" :label="t('myWorkers.colHeartbeat')" width="174" />

          <template #empty>
            <EmptyState variant="tenant-empty" :description="t('myWorkers.empty')" />
          </template>
        </ProTable>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { RefreshCw } from '@lucide/vue'
  import { resolveWorkerTypeIcon } from '@/constants/semanticIcons'
  import { useI18n } from 'vue-i18n'

  const { t } = useI18n({ useScope: 'global' })
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useSseAutoReload } from '@/composables/useSseAutoReload'
  import { listMyWorkers } from '@/api/myWorkers'
  import { useTenantStore } from '@/stores/tenant'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import StatusTag from '@/components/common/StatusTag.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import type { MyWorkerResponse } from '@/types/console-api'

  const tenant = useTenantStore()

  const allWorkers = ref<MyWorkerResponse[]>([])
  const statusFilter = ref<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL')

  const { loading, error: loadError, load } = useLatestListLoad()

  const statusSegmentItems = computed<StatusSegmentItem[]>(() => {
    const onlineCount = allWorkers.value.filter(
      (worker) => String(worker.status ?? '').toUpperCase() === 'ONLINE',
    ).length
    const offlineCount = allWorkers.value.length - onlineCount
    return [
      { value: 'ALL', label: t('common.all'), count: allWorkers.value.length, tone: 'neutral' },
      {
        value: 'ONLINE',
        label: t('enum.workerStatus.ONLINE'),
        count: onlineCount,
        tone: 'success',
      },
      {
        value: 'OFFLINE',
        label: t('enum.workerStatus.OFFLINE'),
        count: offlineCount,
        tone: 'muted',
      },
    ]
  })

  const filteredWorkers = computed(() => {
    if (statusFilter.value === 'ALL') return allWorkers.value
    if (statusFilter.value === 'ONLINE') {
      return allWorkers.value.filter(
        (worker) => String(worker.status ?? '').toUpperCase() === 'ONLINE',
      )
    }
    return allWorkers.value.filter(
      (worker) => String(worker.status ?? '').toUpperCase() !== 'ONLINE',
    )
  })

  const { page, pageSize, rows, resetPage } = useLocalList(filteredWorkers)

  function onStatusFilterChange(next: string) {
    statusFilter.value = next as 'ALL' | 'ONLINE' | 'OFFLINE'
    resetPage()
  }

  function onResetStatusFilter() {
    statusFilter.value = 'ALL'
    resetPage()
  }

  async function loadData(): Promise<boolean> {
    return load(
      (ctx) => listMyWorkers(ctx.tenantId),
      (list) => {
        allWorkers.value = list ?? []
        resetPage()
      },
    )
  }

  useTenantReload(loadData)

  useSseAutoReload({
    domain: 'workers',
    reload: loadData,
    scope: () => tenant.tenantId,
  })
</script>

<style scoped>
  .my-workers__group {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
  }

  .my-workers__group-icon {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
  }
</style>

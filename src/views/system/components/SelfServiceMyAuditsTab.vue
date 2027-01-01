<template>
  <div class="my-audits">
    <div v-if="canViewAllAudits && !hideHeaderLink" class="my-audits__toolbar">
      <router-link to="/observability/audit" class="my-audits__link">
        {{ t('selfServicePanel.viewAllInAudit') }} →
      </router-link>
    </div>
    <ProTable
      :data="rows"
      :loading="loading"
      :error="error"
      :error-text="t('selfServicePanel.listError')"
      :on-retry="load"
      :total="rows.length"
      :page="1"
      :page-size="20"
      :show-pager="false"
      :persist-page-size="false"
      auto-fill-height
      :empty-text="t('selfServicePanel.listEmpty')"
      :skeleton-rows="5"
    >
      <template #empty>
        <EmptyState :description="t('selfServicePanel.listEmpty')" :image-size="72" />
      </template>

      <el-table-column :label="t('selfServicePanel.colTime')" width="150">
        <template #default="{ row }">{{ fmtDatetime(row.createdAt) }}</template>
      </el-table-column>
      <el-table-column prop="operationType" :label="t('selfServicePanel.colAction')" width="136">
        <template #default="{ row }">
          <CopyableText
            v-if="row.operationType"
            :text="String(row.operationType)"
            :copyable="false"
          />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="targetType" :label="t('selfServicePanel.colTarget')" min-width="120">
        <template #default="{ row }">
          <CopyableText
            :text="`${row.targetType ?? ''}/${row.targetId ?? '—'}`"
            :copyable="false"
          />
        </template>
      </el-table-column>
      <el-table-column :label="t('selfServicePanel.colResult')" width="88">
        <template #default="{ row }">
          <el-tag
            size="small"
            effect="plain"
            :type="row.operationResult === 'SUCCESS' ? 'success' : 'danger'"
          >
            {{ row.operationResult ?? '—' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="traceId" :label="t('selfServicePanel.colTrace')" width="96">
        <template #default="{ row }">
          <CopyableText
            v-if="row.traceId != null && String(row.traceId) !== ''"
            :text="String(row.traceId)"
            :copyable="false"
          >
            <span class="trace-short">{{ String(row.traceId).slice(0, 8) }}</span>
          </CopyableText>
          <span v-else class="trace-short">—</span>
        </template>
      </el-table-column>
    </ProTable>
  </div>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import ProTable from '@/components/table/ProTable.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { queryAuditsPage } from '@/api/observabilityQueries'
  import type { ConsoleAuditLogResponse } from '@/types/console-api'

  defineProps<{
    hideHeaderLink?: boolean
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canOpenPath } = useRouteAccess()
  const canViewAllAudits = computed(() => canOpenPath('/observability/audit'))

  const rows = ref<ConsoleAuditLogResponse[]>([])
  const { loading, error: loadError, load: loadLatest } = useLatestListLoad()
  const error = computed(() => loadError.value != null)
  async function load(): Promise<boolean> {
    const operatorId = auth.userInfo?.userId
    return loadLatest(
      (ctx) =>
        queryAuditsPage(ctx.tenantId, 1, 20, {
          operatorId,
        }),
      (result) => {
        rows.value = (result.items ?? []) as ConsoleAuditLogResponse[]
      },
      { rethrow: false },
    )
  }

  watch(
    () => tenant.tenantId,
    () => {
      rows.value = []
      loadError.value = null
      loading.value = false
    },
    { flush: 'sync' },
  )
  useTenantReload(load)
</script>

<style scoped>
  .my-audits {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }

  .my-audits__toolbar {
    display: flex;
    justify-content: flex-end;
    margin-bottom: var(--space-sm, 8px);
  }

  .my-audits__link {
    color: var(--color-primary);
    font-size: var(--font-size-sm, 13px);
    text-decoration: none;
  }

  .my-audits__link:hover,
  .my-audits__link:focus-visible {
    text-decoration: underline;
  }

  .trace-short {
    font-family: var(--font-mono, monospace);
    font-size: 12px;
    color: var(--color-text-tertiary);
  }
</style>

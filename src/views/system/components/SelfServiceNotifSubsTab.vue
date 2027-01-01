<template>
  <div class="notif-subs">
    <el-alert
      type="info"
      :closable="false"
      show-icon
      :title="t('selfServicePanel.descNotifSubs')"
      class="notif-subs__intro"
    />

    <ProTable
      :data="pagedRules"
      :loading="loading"
      :error="error"
      :error-text="t('selfServicePanel.listError')"
      :on-retry="load"
      :total="rules.length"
      v-model:page="page"
      v-model:page-size="pageSize"
      auto-fill-height
      :persist-page-size="false"
      :empty-text="t('selfServicePanel.listEmpty')"
      :skeleton-rows="4"
    >
      <template #empty>
        <EmptyState :description="t('selfServicePanel.listEmpty')" :image-size="72" />
      </template>

      <el-table-column prop="ruleName" :label="t('notificationRulesTab.colName')" min-width="160">
        <template #default="{ row }">
          <CopyableText v-if="row.ruleName" :text="String(row.ruleName)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column
        prop="eventTypes"
        :label="t('selfServicePanel.colEventType')"
        min-width="160"
      >
        <template #default="{ row }">
          <CopyableText v-if="row.eventTypes" :text="String(row.eventTypes)" />
          <span v-else class="cell-empty">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="severityFilter" :label="t('selfServicePanel.colSeverity')" width="100">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="severityType(row.severityFilter)">
            {{ row.severityFilter ?? '—' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column :label="t('common.status')" width="100">
        <template #default="{ row }">
          <el-tag size="small" effect="plain" :type="row.enabled ? 'success' : 'info'">
            {{
              row.enabled
                ? t('selfServicePanel.triggerStatusActive')
                : t('selfServicePanel.triggerStatusPaused')
            }}
          </el-tag>
        </template>
      </el-table-column>
    </ProTable>

    <div v-if="!hideFooterCta" class="notif-subs__cta">
      <el-button type="primary" :icon="TopRight" @click="goNotifications">
        {{ t('selfServicePanel.actionGoNotifications') }}
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import CopyableText from '@/components/common/CopyableText.vue'
  import { computed, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ArrowUpRight as TopRight } from '@lucide/vue'
  import ProTable from '@/components/table/ProTable.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useLocalList } from '@/composables/useLocalList'
  import { listNotificationRules } from '@/api/notifications'

  type NotificationRule = Awaited<ReturnType<typeof listNotificationRules>>[number]

  defineProps<{
    hideFooterCta?: boolean
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const tenant = useTenantStore()

  const rules = ref<NotificationRule[]>([])
  const { loading, error: loadError, load: loadLatest } = useLatestListLoad()
  const error = computed(() => loadError.value != null)
  const { page, pageSize, rows: pagedRules, resetPage } = useLocalList(rules)

  function severityType(s?: string): 'danger' | 'warning' | 'info' {
    if (s === 'CRITICAL') return 'danger'
    if (s === 'WARNING') return 'warning'
    return 'info'
  }

  async function load(): Promise<boolean> {
    return loadLatest(
      (ctx) => listNotificationRules(ctx.tenantId),
      (list) => {
        rules.value = list ?? []
        resetPage()
      },
      { rethrow: false },
    )
  }

  function goNotifications() {
    void router.push({ path: '/system/notifications' })
  }

  watch(
    () => tenant.tenantId,
    () => {
      rules.value = []
      loadError.value = null
      loading.value = false
    },
    { flush: 'sync' },
  )
  useTenantReload(load)
</script>

<style scoped>
  .notif-subs {
    display: flex;
    flex-direction: column;
    gap: var(--page-block-gap);
    height: 100%;
    min-height: 0;
  }

  .notif-subs__intro {
    flex: 0 0 auto;
  }

  .notif-subs__cta {
    flex: 0 0 auto;
    display: flex;
    justify-content: flex-end;
  }
</style>

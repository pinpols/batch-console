<template>
  <PageContainer>
    <TraceReturnBar />
    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <div ref="hubActionsTarget" class="hub-tabs-shell__actions alert-policy-hub-actions" />
          <el-tabs v-model="activeTab" class="pill-tabs alert-policy-tabs">
            <el-tab-pane
              v-if="canViewJobMonitoring"
              :label="t('alertPolicyCenter.tabJobMonitoring')"
              name="job-monitoring"
              :lazy="activeTab !== 'job-monitoring'"
            >
              <JobMonitoringPolicies v-if="activeTab === 'job-monitoring'" embedded />
            </el-tab-pane>
            <el-tab-pane
              v-if="canViewFreshness"
              :label="t('alertPolicyCenter.tabFreshness')"
              name="freshness"
              :lazy="activeTab !== 'freshness'"
            >
              <AssetFreshnessPolicies v-if="activeTab === 'freshness'" embedded />
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, provide, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import PageContainer from '@/components/common/PageContainer.vue'
  import TraceReturnBar from '@/components/common/TraceReturnBar.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import { useRouteTab } from '@/composables/useRouteTab'
  import JobMonitoringPolicies from './JobMonitoringPolicies.vue'
  import AssetFreshnessPolicies from '@/components/ops/AssetFreshnessPolicies.vue'
  import { useAuthStore } from '@/stores/auth'
  import { usePermissionStore } from '@/stores/permission'

  type AlertPolicyTab = 'job-monitoring' | 'freshness'

  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const permission = usePermissionStore()
  const hubActionsTarget = ref<HTMLElement | null>(null)
  provide(PAGE_HEADER_HUB_ACTIONS_KEY, hubActionsTarget)

  // 两个页签保留原页面权限：作业监控策略限平台/租户管理员，资产新鲜度沿用 OPERATOR
  const canViewJobMonitoring = computed(
    () =>
      auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )
  const canViewFreshness = computed(() => permission.canAccessRole('OPERATOR'))

  const availableTabs = computed<AlertPolicyTab[]>(() => {
    const tabs: AlertPolicyTab[] = []
    if (canViewJobMonitoring.value) tabs.push('job-monitoring')
    if (canViewFreshness.value) tabs.push('freshness')
    return tabs
  })

  const activeTab = useRouteTab<AlertPolicyTab>({ tabs: availableTabs })
</script>

<style scoped>
  .alert-policy-hub-actions {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .alert-policy-hub-actions:empty {
    display: none;
  }

  .alert-policy-tabs :deep(.el-tabs__content) {
    overflow: visible;
    padding: 16px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }
</style>

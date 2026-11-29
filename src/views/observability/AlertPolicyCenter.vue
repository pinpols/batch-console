<template>
  <PageContainer>
    <PageHeader compact />

    <el-tabs v-model="activeTab" class="pill-tabs">
      <el-tab-pane
        v-if="canViewJobMonitoring"
        :label="t('alertPolicyCenter.tabJobMonitoring')"
        name="job-monitoring"
        lazy
      >
        <JobMonitoringPolicies embedded />
      </el-tab-pane>
      <el-tab-pane
        v-if="canViewFreshness"
        :label="t('alertPolicyCenter.tabFreshness')"
        name="freshness"
        lazy
      >
        <AssetFreshnessPolicies embedded />
      </el-tab-pane>
    </el-tabs>
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import { useRouteTab } from '@/composables/useRouteTab'
  import JobMonitoringPolicies from './JobMonitoringPolicies.vue'
  import AssetFreshnessPolicies from '@/views/ops/AssetFreshnessPolicies.vue'
  import { useAuthStore } from '@/stores/auth'
  import { usePermissionStore } from '@/stores/permission'

  type AlertPolicyTab = 'job-monitoring' | 'freshness'

  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const permission = usePermissionStore()

  // 两个页签保留原页面权限：作业监控策略限平台/租户管理员，资产新鲜度沿用 OPERATOR
  const canViewJobMonitoring = computed(
    () => auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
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

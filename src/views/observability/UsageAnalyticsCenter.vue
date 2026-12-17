<template>
  <PageContainer>
    <TraceReturnBar />
    <PageHeader compact />

    <div class="workspace-card workspace-card--flat-tabs">
      <div class="workspace-card__body">
        <el-tabs v-model="activeTab" class="pill-tabs">
          <el-tab-pane
            v-if="canViewUsage"
            :label="t('usageAnalyticsCenter.tabUsage')"
            name="usage"
            :lazy="activeTab !== 'usage'"
          >
            <UsageSummary embedded />
          </el-tab-pane>
          <el-tab-pane
            v-if="canViewCapacity"
            :label="t('page.opsCapacityProfile.title')"
            name="capacity"
            :lazy="activeTab !== 'capacity'"
          >
            <CapacityProfile embedded />
          </el-tab-pane>
        </el-tabs>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import PageContainer from '@/components/common/PageContainer.vue'
  import TraceReturnBar from '@/components/common/TraceReturnBar.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import { useRouteTab } from '@/composables/useRouteTab'
  import UsageSummary from './UsageSummary.vue'
  import CapacityProfile from '@/components/ops/CapacityProfile.vue'
  import { useAuthStore } from '@/stores/auth'
  import { usePermissionStore } from '@/stores/permission'

  type UsageAnalyticsTab = 'usage' | 'capacity'

  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const permission = usePermissionStore()

  // 使用统计限平台管理员/租户管理员/审计员，容量画像沿用 VIEWER 权限
  const canViewUsage = computed(
    () =>
      auth.hasPermission(AUTHORITY_ROLES.ADMIN) ||
      auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN) ||
      auth.hasPermission(AUTHORITY_ROLES.AUDITOR),
  )
  const canViewCapacity = computed(() => permission.canAccessRole('VIEWER'))

  const availableTabs = computed<UsageAnalyticsTab[]>(() => {
    const tabs: UsageAnalyticsTab[] = []
    if (canViewUsage.value) tabs.push('usage')
    if (canViewCapacity.value) tabs.push('capacity')
    return tabs
  })

  const activeTab = useRouteTab<UsageAnalyticsTab>({ tabs: availableTabs })
</script>

<template>
  <PageContainer>
    <PageHeader compact />

    <el-tabs v-if="visibleTabs.length > 0" v-model="activeTab" class="pill-tabs settings-hub-tabs">
      <el-tab-pane
        v-for="tab in visibleTabs"
        :key="tab.name"
        :label="t(tab.titleKey)"
        :name="tab.name"
        lazy
      >
        <div class="settings-hub-pane">
          <component :is="tab.component" />
        </div>
      </el-tab-pane>
    </el-tabs>

    <SectionCard v-else>
      <EmptyState :description="t('platformSettingsHub.emptyDescription')" />
    </SectionCard>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, defineAsyncComponent, type Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useRouteTab } from '@/composables/useRouteTab'

  type SettingsTabName = 'parameters' | 'tags' | 'atomic-task-types' | 'maintenance' | 'shards'

  interface SettingsHubTab {
    name: SettingsTabName
    path: string
    titleKey: string
    component: Component
  }

  const TABS: readonly SettingsHubTab[] = [
    {
      name: 'parameters',
      path: '/system/parameters',
      titleKey: 'page.systemParameters.title',
      component: defineAsyncComponent(() => import('@/views/system/SystemParameterList.vue')),
    },
    {
      name: 'tags',
      path: '/system/tags',
      titleKey: 'page.systemTags.title',
      component: defineAsyncComponent(() => import('@/views/system/TagManagement.vue')),
    },
    {
      name: 'atomic-task-types',
      path: '/system/atomic-task-types',
      titleKey: 'page.systemAtomicTaskTypes.title',
      component: defineAsyncComponent(() => import('@/views/system/AtomicTaskTypeCenter.vue')),
    },
    {
      name: 'maintenance',
      path: '/system/maintenance',
      titleKey: 'page.systemMaintenance.title',
      component: defineAsyncComponent(() => import('@/views/system/MaintenanceSettings.vue')),
    },
    {
      name: 'shards',
      path: '/ops/shard-catalog',
      titleKey: 'page.opsShardCatalog.title',
      component: defineAsyncComponent(() => import('@/views/ops/ShardManagementCenter.vue')),
    },
  ]

  const { t } = useI18n({ useScope: 'global' })
  const { canOpenPath } = useRouteAccess()

  // 页签按原页面权限和后端菜单白名单过滤，无权角色看不到对应页签
  const visibleTabs = computed(() => TABS.filter((tab) => canOpenPath(tab.path)))
  const activeTab = useRouteTab<SettingsTabName>({
    tabs: () => visibleTabs.value.map((tab) => tab.name),
  })
</script>

<style scoped>
  .settings-hub-pane :deep(.page-container) {
    padding: 0;
    min-height: 0;
  }

  .settings-hub-pane :deep(.page-header) {
    padding: 0 0 8px;
    justify-content: flex-end;
  }

  .settings-hub-pane :deep(.page-header__left) {
    display: none;
  }

  .settings-hub-pane :deep(.page-header:not(:has(.actions))) {
    display: none;
  }
</style>

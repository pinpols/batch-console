<template>
  <PageContainer
    class="settings-hub"
    :fit="activeTab === 'atomic-task-types'"
    :class="{ 'settings-hub--fit-pane': activeTab === 'atomic-task-types' }"
  >
    <div v-if="visibleTabs.length > 0" class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <div ref="hubActionsTarget" class="hub-tabs-shell__actions settings-hub-actions" />
          <el-tabs v-model="activeTab" class="pill-tabs settings-hub-tabs">
            <el-tab-pane
              v-for="tab in visibleTabs"
              :key="tab.name"
              :label="t(tab.titleKey)"
              :name="tab.name"
              :lazy="activeTab !== tab.name"
            >
              <div
                v-if="activeTab === tab.name"
                class="settings-hub-pane"
                :class="{ 'subview-table-pane': tab.tablePane }"
              >
                <component :is="tab.component" :key="tab.name" v-bind="tab.props" />
              </div>
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>

    <SectionCard v-else>
      <EmptyState :description="t('platformSettingsHub.emptyDescription')" />
    </SectionCard>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, defineAsyncComponent, provide, ref, watch, type Component } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useI18n } from 'vue-i18n'
  import PageContainer from '@/components/common/PageContainer.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { useRouteAccess } from '@/composables/useRouteAccess'

  type SettingsTabName = 'parameters' | 'tags' | 'shards' | 'atomic-task-types' | 'maintenance'

  interface SettingsHubTab {
    name: SettingsTabName
    path: string
    titleKey: string
    component: Component
    props?: Record<string, unknown>
    tablePane?: boolean
  }

  // 与「告警投递」等其他 Hub 页统一：5 项能力平铺为顶层横向胶囊页签（分片目录与租户分片合入同屏双栏）
  const ALL_TABS: readonly SettingsHubTab[] = [
    {
      name: 'parameters',
      path: '/system/parameters',
      titleKey: 'page.systemParameters.title',
      component: defineAsyncComponent(() => import('@/views/system/SystemParameterList.vue')),
      tablePane: true,
    },
    {
      name: 'tags',
      path: '/system/tags',
      titleKey: 'page.systemTags.title',
      component: defineAsyncComponent(() => import('@/views/system/TagManagement.vue')),
      tablePane: true,
    },
    {
      name: 'shards',
      path: '/ops/shard-catalog',
      titleKey: 'shardManagementCenter.tabMerged',
      component: defineAsyncComponent(() => import('@/views/ops/ShardManagementCenter.vue')),
      props: { embedded: true },
      tablePane: true,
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
      props: { embedded: true },
    },
  ]

  // 兼容旧版 ?tab=general&section=xxx 与 ?tab=shard-catalog|shard-placements 深链，平滑映射到对应页签
  const LEGACY_TAB_MAP: Record<string, SettingsTabName> = {
    parameters: 'parameters',
    tags: 'tags',
    shards: 'shards',
    'shard-catalog': 'shards',
    'shard-placements': 'shards',
  }

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const hubActionsTarget = ref<HTMLElement | null>(null)
  provide(PAGE_HEADER_HUB_ACTIONS_KEY, hubActionsTarget)

  const visibleTabs = computed(() => ALL_TABS.filter((tab) => canOpenPath(tab.path)))

  function resolveInitialTab(): SettingsTabName {
    const rawTab = typeof route.query.tab === 'string' ? route.query.tab : ''
    const rawSection = typeof route.query.section === 'string' ? route.query.section : ''
    const tabNames = visibleTabs.value.map((item) => item.name)
    const fallbackTab: SettingsTabName = tabNames[0] ?? 'parameters'

    if (rawTab === 'general') {
      const mapped = LEGACY_TAB_MAP[rawSection]
      if (mapped && tabNames.includes(mapped)) return mapped
      return fallbackTab
    }
    const legacy = LEGACY_TAB_MAP[rawTab]
    if (legacy && tabNames.includes(legacy)) return legacy
    return tabNames.includes(rawTab as SettingsTabName) ? (rawTab as SettingsTabName) : fallbackTab
  }

  const activeTab = ref<SettingsTabName>(resolveInitialTab())
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/system/settings')

  function syncRoute(tab: SettingsTabName) {
    if (!isOwnedRouteActive()) return
    const currentTab = typeof route.query.tab === 'string' ? route.query.tab : ''
    const currentSection = typeof route.query.section === 'string' ? route.query.section : ''
    if (currentTab === tab && !currentSection) return
    const nextQuery: Record<string, unknown> = { ...route.query, tab }
    delete nextQuery.section
    void router.replace({ query: nextQuery as Record<string, string> })
  }

  watch(
    () => [route.query.tab, route.query.section, isOwnedActive.value] as const,
    ([, , ownedActive]) => {
      if (!ownedActive) return
      const next = resolveInitialTab()
      if (next !== activeTab.value) activeTab.value = next
    },
  )

  watch(activeTab, (tab) => {
    syncRoute(tab)
  })

  watch(visibleTabs, (tabs) => {
    if (tabs.length > 0 && !tabs.some((item) => item.name === activeTab.value)) {
      activeTab.value = tabs[0].name
    }
  })
</script>

<style scoped>
  .settings-hub-actions {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
  }

  .settings-hub-actions:empty {
    display: none;
  }

  .settings-hub-tabs :deep(.el-tabs__content) {
    overflow: visible;
    min-width: 0;
  }

  .settings-hub-pane {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    min-width: 0;
    max-width: 100%;
  }

  .settings-hub-pane :deep(.page-container) {
    padding: 0;
    min-height: 0;
    max-width: 100%;
    gap: clamp(6px, 0.9dvh, 10px);
    box-sizing: border-box;
  }

  /* 消除子视图内层无头 SectionCard 的双重卡片边框与内边距，使筛选栏与表格边缘严格齐平 */
  .settings-hub-pane
    :deep(> .page-container > .el-card.section-card:not(:has(> .el-card__header))) {
    border: none;
    box-shadow: none;
    background: transparent;
  }

  .settings-hub-pane
    :deep(
      > .page-container > .el-card.section-card:not(:has(> .el-card__header)) > .el-card__body
    ) {
    padding: 0;
  }

  /* 内置任务双栏工作台在桌面视口内锁高，左右栏各自独立滚动，避免小屏顶出外层整页滚动条 */
  @media (min-width: 1081px) {
    .page-container.settings-hub--fit-pane > .workspace-card,
    .page-container.settings-hub--fit-pane > .workspace-card > .workspace-card__body,
    .page-container.settings-hub--fit-pane > .workspace-card .hub-tabs-shell,
    .page-container.settings-hub--fit-pane > .workspace-card .hub-tabs-shell > .el-tabs.pill-tabs,
    .page-container.settings-hub--fit-pane
      > .workspace-card
      .hub-tabs-shell
      > .el-tabs.pill-tabs
      :deep(> .el-tabs__content),
    .page-container.settings-hub--fit-pane
      > .workspace-card
      .hub-tabs-shell
      > .el-tabs.pill-tabs
      :deep(> .el-tabs__content > .el-tab-pane),
    .page-container.settings-hub--fit-pane .settings-hub-pane {
      flex: 1 1 0%;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }

    .page-container.settings-hub--fit-pane .pill-tabs :deep(> .el-tabs__header) {
      flex: 0 0 auto;
    }

    .page-container.settings-hub--fit-pane .pill-tabs :deep(> .el-tabs__content) {
      overflow: hidden;
    }
  }
</style>

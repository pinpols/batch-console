<template>
  <PageContainer class="settings-hub">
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
              <!-- 基础配置：左侧垂直分组导航 + 右侧全高内容区，彻底消除双层/三层横向 Tab 叠放 -->
              <div
                v-if="tab.name === 'general' && activeTab === 'general'"
                class="settings-general"
                :class="{ 'settings-general--single': visibleGeneralSections.length <= 1 }"
              >
                <nav
                  v-if="visibleGeneralSections.length > 1"
                  class="settings-general__nav"
                  role="tablist"
                  aria-orientation="vertical"
                  :aria-label="t('platformSettingsHub.tabGeneral')"
                >
                  <button
                    v-for="section in visibleGeneralSections"
                    :key="section.key"
                    type="button"
                    role="tab"
                    :data-tab="section.key"
                    class="settings-general__nav-item"
                    :class="{ 'is-active': activeGeneralSection === section.key }"
                    :aria-selected="activeGeneralSection === section.key"
                    @click="selectGeneralSection(section.key)"
                  >
                    <component
                      :is="section.icon"
                      :size="15"
                      class="settings-general__nav-icon"
                      aria-hidden="true"
                    />
                    <span class="settings-general__nav-text">{{ t(section.titleKey) }}</span>
                  </button>
                </nav>
                <div class="settings-general__content settings-hub-pane subview-table-pane">
                  <component
                    :is="currentGeneralSection.component"
                    v-if="currentGeneralSection"
                    :key="currentGeneralSection.key"
                    v-bind="currentGeneralSection.props"
                  />
                </div>
              </div>
              <div v-else-if="activeTab === tab.name" class="settings-hub-pane">
                <component :is="tab.component" />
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
  import { useI18n } from 'vue-i18n'
  import { Database, Layers, SlidersHorizontal, Tags } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import SectionCard from '@/components/common/SectionCard.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import { useRouteAccess } from '@/composables/useRouteAccess'

  type SettingsTabName = 'general' | 'atomic-task-types' | 'maintenance'
  type GeneralSectionKey = 'parameters' | 'tags' | 'shard-catalog' | 'shard-placements'

  interface GeneralSection {
    key: GeneralSectionKey
    path: string
    titleKey: string
    icon: Component
    component: Component
    props?: Record<string, unknown>
  }

  interface SettingsHubTab {
    name: SettingsTabName
    titleKey: string
    component?: Component
    path?: string
  }

  const GENERAL_SECTIONS: readonly GeneralSection[] = [
    {
      key: 'parameters',
      path: '/system/parameters',
      titleKey: 'page.systemParameters.title',
      icon: SlidersHorizontal,
      component: defineAsyncComponent(() => import('@/views/system/SystemParameterList.vue')),
    },
    {
      key: 'tags',
      path: '/system/tags',
      titleKey: 'page.systemTags.title',
      icon: Tags,
      component: defineAsyncComponent(() => import('@/views/system/TagManagement.vue')),
    },
    {
      key: 'shard-catalog',
      path: '/ops/shard-catalog',
      titleKey: 'shardManagementCenter.tabCatalog',
      icon: Database,
      component: defineAsyncComponent(() => import('@/views/ops/ShardCatalogList.vue')),
      props: { embedded: true },
    },
    {
      key: 'shard-placements',
      path: '/ops/shard-catalog',
      titleKey: 'shardManagementCenter.tabPlacements',
      icon: Layers,
      component: defineAsyncComponent(() => import('@/views/ops/TenantPlacementList.vue')),
      props: { embedded: true },
    },
  ]

  const STANDALONE_TABS: readonly SettingsHubTab[] = [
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
  ]

  // 兼容旧版 ?tab=parameters / ?tab=tags / ?tab=shards 深链，自动映射到基础配置对应分栏
  const LEGACY_GENERAL_TAB_MAP: Record<string, GeneralSectionKey> = {
    parameters: 'parameters',
    tags: 'tags',
    shards: 'shard-catalog',
    'shard-catalog': 'shard-catalog',
    'shard-placements': 'shard-placements',
  }

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const hubActionsTarget = ref<HTMLElement | null>(null)
  provide(PAGE_HEADER_HUB_ACTIONS_KEY, hubActionsTarget)

  const visibleGeneralSections = computed(() =>
    GENERAL_SECTIONS.filter((section) => canOpenPath(section.path)),
  )

  const visibleTabs = computed<SettingsHubTab[]>(() => {
    const list: SettingsHubTab[] = []
    if (visibleGeneralSections.value.length > 0) {
      list.push({ name: 'general', titleKey: 'platformSettingsHub.tabGeneral' })
    }
    for (const tab of STANDALONE_TABS) {
      if (tab.path && canOpenPath(tab.path)) list.push(tab)
    }
    return list
  })

  function resolveInitialState(): { tab: SettingsTabName; section: GeneralSectionKey } {
    const rawTab = typeof route.query.tab === 'string' ? route.query.tab : ''
    const rawSection = typeof route.query.section === 'string' ? route.query.section : ''
    const generalKeys = visibleGeneralSections.value.map((s) => s.key)
    const tabNames = visibleTabs.value.map((item) => item.name)
    const fallbackTab: SettingsTabName = tabNames[0] ?? 'general'
    const fallbackSection: GeneralSectionKey = generalKeys[0] ?? 'parameters'

    const legacySection = LEGACY_GENERAL_TAB_MAP[rawTab]
    if (legacySection && generalKeys.includes(legacySection)) {
      return { tab: 'general', section: legacySection }
    }
    const tab = tabNames.includes(rawTab as SettingsTabName)
      ? (rawTab as SettingsTabName)
      : fallbackTab
    const section = generalKeys.includes(rawSection as GeneralSectionKey)
      ? (rawSection as GeneralSectionKey)
      : fallbackSection
    return { tab, section }
  }

  const initial = resolveInitialState()
  const activeTab = ref<SettingsTabName>(initial.tab)
  const activeGeneralSection = ref<GeneralSectionKey>(initial.section)

  const currentGeneralSection = computed(
    () =>
      visibleGeneralSections.value.find((s) => s.key === activeGeneralSection.value) ??
      visibleGeneralSections.value[0] ??
      null,
  )

  function syncRoute(tab: SettingsTabName, section: GeneralSectionKey) {
    const currentTab = typeof route.query.tab === 'string' ? route.query.tab : ''
    const currentSection = typeof route.query.section === 'string' ? route.query.section : ''
    if (tab === 'general') {
      if (currentTab === tab && currentSection === section) return
    } else if (currentTab === tab && !currentSection) {
      return
    }
    const nextQuery: Record<string, unknown> = { ...route.query, tab }
    if (tab === 'general') nextQuery.section = section
    else delete nextQuery.section
    void router.replace({ query: nextQuery as Record<string, string> })
  }

  function selectGeneralSection(key: GeneralSectionKey) {
    activeGeneralSection.value = key
    syncRoute('general', key)
  }

  watch(
    () => [route.query.tab, route.query.section] as const,
    () => {
      const next = resolveInitialState()
      if (next.tab !== activeTab.value) activeTab.value = next.tab
      if (next.tab === 'general' && next.section !== activeGeneralSection.value) {
        activeGeneralSection.value = next.section
      }
    },
  )

  watch(activeTab, (tab) => {
    syncRoute(tab, activeGeneralSection.value)
  })

  watch(visibleTabs, (tabs) => {
    if (tabs.length > 0 && !tabs.some((item) => item.name === activeTab.value)) {
      activeTab.value = tabs[0].name
    }
  })

  watch(visibleGeneralSections, (sections) => {
    if (sections.length > 0 && !sections.some((item) => item.key === activeGeneralSection.value)) {
      activeGeneralSection.value = sections[0].key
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

  .settings-general {
    display: grid;
    grid-template-columns: 168px minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 14px;
    min-width: 0;
    align-items: stretch;
  }

  .settings-general--single {
    grid-template-columns: minmax(0, 1fr);
  }

  /* 左侧采用无外框的细竖线设置导轨（替代到底部多出一截的内嵌圆角盒），顶部与右侧筛选条齐平、左下角零错位 */
  .settings-general__nav {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 0 12px 0 0;
    border-right: 1px solid var(--color-border-lighter);
    align-self: stretch;
  }

  .settings-general__nav-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 34px;
    padding: 0 10px;
    border: 1px solid transparent;
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition:
      background-color 0.14s ease,
      color 0.14s ease,
      border-color 0.14s ease;
  }

  .settings-general__nav-item:hover {
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }

  .settings-general__nav-item:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .settings-general__nav-item.is-active {
    background: color-mix(in srgb, var(--color-primary) 12%, var(--color-bg-subtle));
    border-color: color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .settings-general__nav-icon {
    flex-shrink: 0;
    opacity: 0.85;
  }

  .settings-general__nav-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .settings-hub-pane {
    min-width: 0;
    max-width: 100%;
  }

  .settings-hub-pane :deep(.page-container) {
    padding: 0;
    min-height: 0;
    max-width: 100%;
    box-sizing: border-box;
  }

  /* 消除子视图内层无头 SectionCard 的双重卡片边框与内边距，使 4 个分栏的筛选栏与表格边缘严格齐平 */
  .settings-general__content
    :deep(> .page-container > .el-card.section-card:not(:has(> .el-card__header))) {
    border: none;
    box-shadow: none;
    background: transparent;
  }

  .settings-general__content
    :deep(
      > .page-container > .el-card.section-card:not(:has(> .el-card__header)) > .el-card__body
    ) {
    padding: 0;
  }

  @media (max-width: 900px) {
    .settings-general {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto minmax(0, 1fr);
    }

    .settings-general__nav {
      flex-direction: row;
      flex-wrap: wrap;
      padding: 0 0 8px;
      border-right: none;
      border-bottom: 1px solid var(--color-border-lighter);
    }

    .settings-general__nav-item {
      width: auto;
      flex: 0 0 auto;
    }
  }
</style>

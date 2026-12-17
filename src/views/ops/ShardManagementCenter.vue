<template>
  <PageContainer>
    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <div ref="hubActionsTarget" class="hub-tabs-shell__actions" />
          <el-tabs v-model="activeTab" class="pill-tabs">
            <el-tab-pane
              :label="t('shardManagementCenter.tabCatalog')"
              name="catalog"
              :lazy="activeTab !== 'catalog'"
            >
              <ShardCatalogList v-if="activeTab === 'catalog'" embedded />
            </el-tab-pane>
            <el-tab-pane
              :label="t('shardManagementCenter.tabPlacements')"
              name="placements"
              :lazy="activeTab !== 'placements'"
            >
              <TenantPlacementList v-if="activeTab === 'placements'" embedded />
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { provide, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import PageContainer from '@/components/common/PageContainer.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import { useRouteTab } from '@/composables/useRouteTab'
  import ShardCatalogList from './ShardCatalogList.vue'
  import TenantPlacementList from './TenantPlacementList.vue'

  type ShardTab = 'catalog' | 'placements'
  const TABS: readonly ShardTab[] = ['catalog', 'placements']

  const { t } = useI18n({ useScope: 'global' })
  const activeTab = useRouteTab<ShardTab>({ tabs: TABS })
  const hubActionsTarget = ref<HTMLElement | null>(null)
  provide(PAGE_HEADER_HUB_ACTIONS_KEY, hubActionsTarget)
</script>

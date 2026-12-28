<template>
  <PageContainer>
    <div v-if="auth.isLoggedIn" class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <div class="hub-tabs-shell__actions">
            <ExportCenterLink
              v-if="activeTab === 'logs' || activeTab === 'secrets'"
              :report="activeTab === 'secrets' ? 'secrets' : 'change-logs'"
            />
          </div>
          <el-tabs v-model="activeTab" class="pill-tabs">
            <el-tab-pane
              v-for="item in navItems"
              :key="item.key"
              :label="item.title"
              :name="item.key"
            >
              <!-- 仅在该 tab 激活时才挂载子组件,避免一进页面拉多套接口 -->
              <template v-if="activeTab === item.key">
                <ConfigReleaseList v-if="item.key === 'releases'" />
                <ConfigChangeLogsTab v-else-if="item.key === 'logs'" />
                <ConfigSecretsTab v-else-if="item.key === 'secrets'" />
                <ConfigSyncTab v-else-if="item.key === 'sync'" />
                <ConfigSyncLogsTab v-else-if="item.key === 'syncLogs'" />
              </template>
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useI18n } from 'vue-i18n'
  import { usePermission } from '@/composables/usePermission'
  import { useAuthStore } from '@/stores/auth'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import ConfigReleaseList from '@/components/config/ConfigReleaseListPanel.vue'
  import ConfigChangeLogsTab from './components/ConfigChangeLogsTab.vue'
  import ConfigSecretsTab from './components/ConfigSecretsTab.vue'
  import ConfigSyncTab from './components/ConfigSyncTab.vue'
  import ConfigSyncLogsTab from './components/ConfigSyncLogsTab.vue'

  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const { canManageSystem } = usePermission()
  const route = useRoute()
  const router = useRouter()

  type ConfigTab = 'releases' | 'logs' | 'secrets' | 'sync' | 'syncLogs'

  const validTabs = new Set<ConfigTab>(['releases', 'logs', 'secrets', 'sync', 'syncLogs'])
  const activeTab = ref<ConfigTab>(
    validTabs.has(route.query.tab as ConfigTab) ? (route.query.tab as ConfigTab) : 'logs',
  )

  const navItems = computed(() =>
    [
      {
        key: 'releases' as const,
        title: t('page.configReleases.title'),
      },
      {
        key: 'logs' as const,
        title: t('configManagement.tabLogs'),
      },
      {
        key: 'secrets' as const,
        title: t('configManagement.tabSecrets'),
      },
      {
        key: 'sync' as const,
        title: t('configManagement.tabSync'),
      },
      {
        key: 'syncLogs' as const,
        title: t('configManagement.tabSyncLogs'),
      },
    ].filter((item) => canManageSystem.value || (item.key !== 'sync' && item.key !== 'syncLogs')),
  )

  watch(
    navItems,
    (items) => {
      if (!items.some((item) => item.key === activeTab.value)) activeTab.value = 'logs'
    },
    { immediate: true },
  )

  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/config/management')

  watch([() => route.query.tab, navItems, isOwnedActive], ([tab, , ownedActive]) => {
    if (!ownedActive) return
    const selected = validTabs.has(tab as ConfigTab) ? (tab as ConfigTab) : 'logs'
    activeTab.value = navItems.value.some((item) => item.key === selected) ? selected : 'logs'
  })

  watch(
    activeTab,
    (tab) => {
      if (!isOwnedRouteActive()) return
      if (route.query.tab === tab) return
      void router.replace({ query: { ...route.query, tab } })
    },
    { immediate: true },
  )
</script>

<style scoped>
  .config-tab__label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .config-tab__icon {
    font-size: 15px;
  }
</style>

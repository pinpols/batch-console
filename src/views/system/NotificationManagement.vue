<template>
  <PageContainer
    :fit="activeTab === 'eventCatalog'"
    :class="{ 'notif-mgmt--fit-pane': activeTab === 'eventCatalog' }"
  >
    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell">
          <div class="hub-tabs-shell__actions">
            <HelpLabel
              v-if="activeTab === 'rules' || activeTab === 'webhooks'"
              :tip="t('notificationCommon.slaAlertHint')"
            />
            <el-button v-if="activeCreateAction" type="primary" :icon="Plus" @click="openCreate">
              {{ activeCreateAction.label }}
            </el-button>
          </div>
          <el-tabs v-model="activeTab" class="pill-tabs notification-tabs">
            <el-tab-pane
              v-if="canManageNotifications"
              :label="t('notificationManagement.tabChannels')"
              name="channels"
            >
              <NotificationChannelsTab ref="channelsTabRef" />
            </el-tab-pane>
            <el-tab-pane
              v-if="canManageNotifications"
              :label="t('notificationManagement.tabRules')"
              name="rules"
            >
              <NotificationRulesTab ref="rulesTabRef" />
            </el-tab-pane>
            <el-tab-pane
              v-if="canManageNotifications"
              :label="t('notificationManagement.tabWebhooks')"
              name="webhooks"
            >
              <NotificationWebhooksTab ref="webhooksTabRef" />
            </el-tab-pane>
            <el-tab-pane
              v-if="canPreviewRoute"
              :label="t('notificationManagement.tabRoutePreview')"
              name="routePreview"
              lazy
            >
              <NotificationRoutePreview />
            </el-tab-pane>
            <el-tab-pane
              v-if="canManageNotifications"
              :label="t('notificationManagement.tabDeliveryLogs')"
              name="deliveryLogs"
            >
              <NotificationDeliveryLogsTab />
            </el-tab-pane>
            <el-tab-pane
              v-if="canManageNotifications"
              :label="t('notificationManagement.tabTerminalDeliveries')"
              name="terminalDeliveries"
            >
              <NotificationTerminalDeliveriesTab />
            </el-tab-pane>
            <el-tab-pane
              :label="t('notificationManagement.tabEventCatalog')"
              name="eventCatalog"
              lazy
            >
              <EventCatalog embedded />
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useI18n } from 'vue-i18n'
  import { Plus } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import NotificationChannelsTab from './components/NotificationChannelsTab.vue'
  import NotificationRulesTab from './components/NotificationRulesTab.vue'
  import NotificationWebhooksTab from './components/NotificationWebhooksTab.vue'
  import NotificationDeliveryLogsTab from './components/NotificationDeliveryLogsTab.vue'
  import NotificationTerminalDeliveriesTab from './components/NotificationTerminalDeliveriesTab.vue'
  import NotificationRoutePreview from './components/NotificationRoutePreview.vue'
  import EventCatalog from '@/components/observability/EventCatalog.vue'
  import { useAuthStore } from '@/stores/auth'
  import { usePermissionStore } from '@/stores/permission'

  const { t } = useI18n({ useScope: 'global' })
  type NotificationTab =
    | 'channels'
    | 'rules'
    | 'webhooks'
    | 'routePreview'
    | 'deliveryLogs'
    | 'terminalDeliveries'
    | 'eventCatalog'
  type CreateTabExpose = {
    openChannelCreate?: () => void
    openRuleCreate?: () => void
    openWebhookCreate?: () => void
  }

  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const permission = usePermissionStore()
  const canManageNotifications = computed(() => permission.canAccessRole('OPERATOR'))
  const canPreviewRoute = computed(
    () =>
      auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )
  const availableTabs = computed<NotificationTab[]>(() => {
    const tabs: NotificationTab[] = []
    if (canManageNotifications.value) {
      tabs.push('channels', 'rules', 'webhooks')
      if (canPreviewRoute.value) tabs.push('routePreview')
      tabs.push('deliveryLogs', 'terminalDeliveries')
    }
    tabs.push('eventCatalog')
    return tabs
  })

  /** 页签与 URL 的 tab 参数双向同步，深链能直接落到对应页签与其新增入口 */
  function tabFromQuery(value: unknown): NotificationTab {
    const tabs = availableTabs.value
    if (tabs.includes(value as NotificationTab)) return value as NotificationTab
    return tabs[0] ?? 'eventCatalog'
  }
  const activeTab = ref<NotificationTab>(tabFromQuery(route.query.tab))
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/system/notifications')
  watch([() => route.query.tab, availableTabs, isOwnedActive], ([tab, , ownedActive]) => {
    if (!ownedActive) return
    const selected = tabFromQuery(tab)
    if (selected !== activeTab.value) activeTab.value = selected
  })
  watch(activeTab, (tab) => {
    if (!isOwnedRouteActive()) return
    if (route.query.tab !== tab) void router.replace({ query: { ...route.query, tab } })
  })
  const channelsTabRef = ref<CreateTabExpose | null>(null)
  const rulesTabRef = ref<CreateTabExpose | null>(null)
  const webhooksTabRef = ref<CreateTabExpose | null>(null)

  const activeCreateAction = computed(() => {
    if (activeTab.value === 'channels') {
      return {
        label: t('notificationChannelsTab.dialogTitleCreate'),
        open: () => channelsTabRef.value?.openChannelCreate?.(),
      }
    }
    if (activeTab.value === 'rules') {
      return {
        label: t('notificationRulesTab.dialogTitleCreate'),
        open: () => rulesTabRef.value?.openRuleCreate?.(),
      }
    }
    if (activeTab.value === 'webhooks') {
      return {
        label: t('notificationWebhooksTab.dialogTitleCreate'),
        open: () => webhooksTabRef.value?.openWebhookCreate?.(),
      }
    }
    return null
  })

  // 无租户提示由各页签的新增守卫统一给出，页签内空态的新增按钮同样适用
  function openCreate() {
    activeCreateAction.value?.open()
  }
</script>

<style scoped>
  .notification-tabs > :deep(.el-tabs__content) {
    overflow: visible;
    min-width: 0;
  }

  /* 事件目录双栏在桌面视口内锁高，右侧长主题列表独立内部滚动，避免小屏顶出外层整页滚动条 */
  @media (min-width: 1081px) {
    .page-container.notif-mgmt--fit-pane > .workspace-card,
    .page-container.notif-mgmt--fit-pane > .workspace-card > .workspace-card__body,
    .page-container.notif-mgmt--fit-pane > .workspace-card .hub-tabs-shell,
    .page-container.notif-mgmt--fit-pane > .workspace-card .hub-tabs-shell > .el-tabs.pill-tabs,
    .page-container.notif-mgmt--fit-pane
      > .workspace-card
      .hub-tabs-shell
      > .el-tabs.pill-tabs
      :deep(> .el-tabs__content),
    .page-container.notif-mgmt--fit-pane
      > .workspace-card
      .hub-tabs-shell
      > .el-tabs.pill-tabs
      :deep(> .el-tabs__content > .el-tab-pane) {
      flex: 1 1 0%;
      min-height: 0;
      display: flex;
      flex-direction: column;
    }

    .page-container.notif-mgmt--fit-pane .pill-tabs :deep(> .el-tabs__header) {
      flex: 0 0 auto;
    }

    .page-container.notif-mgmt--fit-pane .pill-tabs :deep(> .el-tabs__content) {
      overflow: hidden;
    }
  }
</style>

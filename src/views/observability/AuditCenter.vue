<template>
  <PageContainer>
    <div class="workspace-card">
      <div class="workspace-card__body">
        <div class="hub-tabs-shell hub-tabs-shell--wide-actions">
          <div class="hub-tabs-shell__actions">
            <ExportCenterLink
              v-if="activeTab !== 'ai'"
              :report="activeTab === 'operation' ? 'operation-audits' : 'audits'"
              size="default"
              :plain="false"
            />
            <el-button
              v-if="canOpenPath('/observability/queries')"
              :icon="ScrollText"
              @click="
                router.push({ path: '/observability/queries', query: { tab: 'executionLogs' } })
              "
            >
              {{ t('page.logs.title') }}
            </el-button>
            <el-button
              v-if="canOpenPath('/observability/usage')"
              :icon="ChartNoAxesCombined"
              @click="router.push('/observability/usage')"
            >
              {{ t('page.observabilityUsage.title') }}
            </el-button>
          </div>
          <el-tabs v-model="activeTab" class="pill-tabs">
            <el-tab-pane :label="t('page.observabilityOperationAudits.title')" name="operation">
              <OperationAuditList embedded />
            </el-tab-pane>
            <el-tab-pane :label="t('page.observabilityAudits.title')" name="file" lazy>
              <AuditList embedded />
            </el-tab-pane>
            <el-tab-pane :label="t('aiChat.tabAudits')" name="ai" lazy>
              <AiAuditList embedded />
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ChartNoAxesCombined, ScrollText } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import OperationAuditList from './OperationAuditList.vue'
  import AuditList from './AuditList.vue'
  import AiAuditList from './AiAuditList.vue'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useRouteTab } from '@/composables/useRouteTab'

  type AuditTab = 'operation' | 'file' | 'ai'
  const TABS: readonly AuditTab[] = ['operation', 'file', 'ai']

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const activeTab = useRouteTab<AuditTab>({ tabs: TABS })
</script>

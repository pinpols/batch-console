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
            <JumpLinkChip
              v-if="canOpenPath('/observability/queries')"
              :to="{ path: '/observability/queries', query: { tab: 'executionLogs' } }"
            >
              {{ t('page.logs.title') }}
            </JumpLinkChip>
            <JumpLinkChip v-if="canOpenPath('/observability/usage')" to="/observability/usage">
              {{ t('page.observabilityUsage.title') }}
            </JumpLinkChip>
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
  import { useI18n } from 'vue-i18n'
  import PageContainer from '@/components/common/PageContainer.vue'
  import ExportCenterLink from '@/components/common/ExportCenterLink.vue'
  import JumpLinkChip from '@/components/common/JumpLinkChip.vue'
  import OperationAuditList from './OperationAuditList.vue'
  import AuditList from './AuditList.vue'
  import AiAuditList from './AiAuditList.vue'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useRouteTab } from '@/composables/useRouteTab'

  type AuditTab = 'operation' | 'file' | 'ai'
  const TABS: readonly AuditTab[] = ['operation', 'file', 'ai']

  const { t } = useI18n({ useScope: 'global' })
  const { canOpenPath } = useRouteAccess()
  const activeTab = useRouteTab<AuditTab>({ tabs: TABS })
</script>

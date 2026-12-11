<template>
  <PageContainer>
    <div class="workspace-card">
      <div class="workspace-card__body">
        <TraceReturnBar />
        <div class="hub-tabs-shell hub-tabs-shell--wide-actions">
          <!-- Trace 快搜直接融入 Tabs 右侧同一行，释放整行页头高度 -->
          <div class="hub-tabs-shell__actions">
            <el-tooltip :content="t('observability.traceQuickHint')" placement="bottom" :trigger-keys="[]">
              <div class="obs-trace-quick">
                <TraceIdInput
                  v-model="traceQuick"
                  :go-to="false"
                  :placeholder="t('observability.traceQuickPlaceholder')"
                  class="obs-trace-quick__input"
                  @keyup.enter="jumpTrace"
                />
                <el-button type="primary" :disabled="!traceQuick.trim()" @click="jumpTrace">
                  {{ t('observability.traceQuickGo') }}
                </el-button>
              </div>
            </el-tooltip>
          </div>

          <el-tabs v-model="activeTab" class="pill-tabs obs-query-tabs">
            <el-tab-pane :label="t('observability.tabExecLogs')" name="executionLogs">
              <ExecutionLogsTab />
            </el-tab-pane>
            <el-tab-pane :label="t('observability.tabDeadLetters')" name="deadLetters" lazy>
              <DeadLettersTab />
            </el-tab-pane>
            <el-tab-pane :label="t('observability.tabRetries')" name="retries" lazy>
              <RetriesTab />
            </el-tab-pane>
            <el-tab-pane :label="t('observability.tabChannelReceipts')" name="channelReceipts" lazy>
              <ChannelReceiptsTab />
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>
  </PageContainer>
</template>

<style scoped>
  .obs-trace-quick {
    display: flex;
    gap: 8px;
    align-items: center;
    max-width: 100%;
  }
  .obs-trace-quick__input {
    width: clamp(168px, 20vw, 276px);
    max-width: 100%;
  }
  .obs-query-tabs :deep(.el-tabs__header) {
    padding-bottom: 10px;
    border-bottom: 1px solid var(--color-border-light);
    margin-bottom: 12px;
  }
  .obs-query-tabs :deep(.el-tabs__content) {
    padding-top: 2px;
  }
  @media (max-width: 900px) {
    .obs-trace-quick {
      width: 100%;
    }
    .obs-trace-quick__input {
      flex: 1 1 180px;
      width: auto;
    }
  }
</style>

<script setup lang="ts">
  import { ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useRouteTab } from '@/composables/useRouteTab'

  const { t } = useI18n({ useScope: 'global' })
  import PageContainer from '@/components/common/PageContainer.vue'
  import TraceReturnBar from '@/components/common/TraceReturnBar.vue'
  import TraceIdInput from '@/components/common/TraceIdInput.vue'
  import DeadLettersTab from './components/DeadLettersTab.vue'
  import RetriesTab from './components/RetriesTab.vue'
  import ExecutionLogsTab from './components/ExecutionLogsTab.vue'
  import ChannelReceiptsTab from './components/ChannelReceiptsTab.vue'

  type Tab = 'deadLetters' | 'retries' | 'executionLogs' | 'channelReceipts'
  const TABS: readonly Tab[] = ['executionLogs', 'deadLetters', 'retries', 'channelReceipts']

  const router = useRouter()
  // P2.2 默认 tab 改为"执行日志"——比 Dead Letters 更接近"综合搜索"心智
  const activeTab = useRouteTab<Tab>({ tabs: TABS, defaultTab: 'executionLogs' })

  // P2.2 顶部 traceId 快搜:直跳 Trace 诊断页
  const traceQuick = ref<string>('')
  function jumpTrace() {
    const v = traceQuick.value.trim()
    if (!v) return
    const encodedTraceId = encodeURIComponent(v)
    void router.push(`/observability/trace?traceId=${encodedTraceId}`)
  }
</script>

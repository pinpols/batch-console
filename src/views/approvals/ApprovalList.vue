<template>
  <PageContainer>
    <div class="workspace-card">
      <div class="workspace-card__body">
        <el-tabs v-model="activeTab" class="pill-tabs">
          <el-tab-pane name="general">
            <template #label>
              <span class="pill-tab-label">
                <span>{{ t('approvals.tabGeneral') }}</span>
                <span v-if="generalCount !== null" class="pill-tab-count ap-tab__count">{{
                  generalCount
                }}</span>
              </span>
            </template>
            <GeneralApprovalsTab @changed="loadCounts" />
          </el-tab-pane>
          <el-tab-pane name="catch-up">
            <template #label>
              <span class="pill-tab-label">
                <span>{{ t('approvals.tabCatchUp') }}</span>
                <span v-if="catchUpCount !== null" class="pill-tab-count ap-tab__count">{{
                  catchUpCount
                }}</span>
              </span>
            </template>
            <CatchUpApprovalsTab @changed="loadCounts" />
          </el-tab-pane>
        </el-tabs>
      </div>
    </div>
  </PageContainer>
</template>

<script setup lang="ts">
  import { ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'

  const { t } = useI18n({ useScope: 'global' })
  import PageContainer from '@/components/common/PageContainer.vue'
  import GeneralApprovalsTab from './components/GeneralApprovalsTab.vue'
  import CatchUpApprovalsTab from './components/CatchUpApprovalsTab.vue'
  import { queryApprovalsPage, queryCatchUpApprovalsPage } from '@/api/approvals'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useTenantRequestScope } from '@/composables/useTenantRequestScope'
  import { useRouteTab } from '@/composables/useRouteTab'

  const tenant = useTenantStore()
  const countsScope = useTenantRequestScope()
  const TABS = ['general', 'catch-up'] as const
  const activeTab = useRouteTab<(typeof TABS)[number]>({ tabs: TABS, defaultTab: 'general' })

  // tab 计数(dump 的 mono pill):通用 = 待审批数;补跑 = 待处理 catch-up 数。
  // 拉 pageSize=1 只取 total,失败时不显示计数(不编数字)。
  const generalCount = ref<number | null>(null)
  const catchUpCount = ref<number | null>(null)

  watch(
    () => tenant.tenantId,
    () => {
      countsScope.begin()
      generalCount.value = null
      catchUpCount.value = null
    },
    { flush: 'sync' },
  )

  async function loadCounts() {
    const scope = countsScope.begin()
    if (!scope.tenantId) return
    const [g, c] = await Promise.allSettled([
      queryApprovalsPage(scope.tenantId, 1, 1, {
        approvalStatus: 'PENDING',
        excludeApprovalTypes: 'CATCH_UP',
      }),
      queryCatchUpApprovalsPage(scope.tenantId, 1, 1),
    ])
    if (!countsScope.isCurrent(scope)) return
    generalCount.value = g.status === 'fulfilled' ? Number(g.value.total ?? 0) : null
    catchUpCount.value = c.status === 'fulfilled' ? Number(c.value.total ?? 0) : null
  }

  useTenantReload(loadCounts)
</script>

<style scoped>
  /* ── 照 proto-approvals dump 1:1(docs/redesign/proto-approvals.html) ── */
  .ap-tabs {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 14px;
  }

  .ap-tabs__group {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    border-radius: 10px;
  }

  .ap-tab {
    height: 30px;
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 16px;
    border: none;
    border-radius: 7px;
    cursor: pointer;
    font-size: 13px;
    font-family: inherit;
    color: var(--color-text-secondary);
    background: transparent;
    font-weight: 400;
  }

  .ap-tab.is-active {
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    font-weight: 600;
  }

  .ap-tab__count {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .ap-tab.is-active .ap-tab__count {
    color: var(--color-primary);
  }
</style>

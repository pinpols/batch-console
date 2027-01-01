<template>
  <PageContainer>
    <DetailDrawer
      v-if="myRequestsOpen"
      v-model:visible="myRequestsOpen"
      :title="t('selfServicePanel.headerMyApprovals')"
      size="md"
      fill-body
      destroy-on-close
    >
      <SelfServiceMyRequests />
      <template #footer>
        <el-button @click="myRequestsOpen = false">{{ t('common.close') }}</el-button>
      </template>
    </DetailDrawer>
    <div class="workspace-card workspace-card--flat-body">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="serviceGroupFilter"
            :items="serviceGroupItems"
            :aria-label="t('selfServicePanel.navAria')"
            @update:model-value="onServiceGroupFilterChange"
          />
        </div>
        <div class="workspace-card__bar-right">
          <el-button :icon="Document" @click="goMyApprovals">
            {{ t('selfServicePanel.headerMyApprovals') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body service-sections">
        <section
          v-if="serviceGroupFilter !== 'SHORTCUT'"
          class="service-group"
          :aria-label="t('selfServicePanel.groupLocalTitle')"
        >
          <header class="service-group__head">
            <h2 class="service-group__title">{{ t('selfServicePanel.groupLocalTitle') }}</h2>
          </header>
          <div
            class="service-catalog"
            :class="{ 'service-catalog--even': localCards.length === 4 }"
          >
            <article
              v-for="(card, idx) in localCards"
              :key="card.key"
              class="service-card"
              :class="[
                `service-card--${toneOf(idx)}`,
                {
                  'is-active':
                    (drawerOpen && drawerKey === card.key) ||
                    (requestDialogOpen && requestDialogKey === card.key),
                },
              ]"
              role="button"
              tabindex="0"
              @click="onCardClick(card)"
              @keydown.enter.prevent="onCardClick(card)"
              @keydown.space.prevent="onCardClick(card)"
            >
              <div class="service-card__head">
                <span class="service-card__icon">
                  <el-icon><component :is="card.icon" /></el-icon>
                </span>
                <h3 class="service-card__title">{{ card.title }}</h3>
                <div
                  v-if="
                    card.kind === 'request' &&
                    card.selfServiceAction &&
                    pendingCount(card.selfServiceAction) > 0
                  "
                  class="service-card__meta"
                >
                  <el-tag size="small" effect="plain" type="warning">
                    {{ pendingBadge(card.selfServiceAction) }}
                  </el-tag>
                </div>
              </div>

              <p class="service-card__desc">{{ card.desc }}</p>

              <footer class="service-card__go">
                <span>{{ ctaLabel(card) }}</span>
                <PanelRightOpen :size="13" class="service-card__go-icon" aria-hidden="true" />
              </footer>
            </article>
          </div>
        </section>

        <section
          v-if="serviceGroupFilter !== 'LOCAL'"
          class="service-group"
          :aria-label="t('selfServicePanel.groupShortcutTitle')"
        >
          <header class="service-group__head">
            <h2 class="service-group__title">{{ t('selfServicePanel.groupShortcutTitle') }}</h2>
          </header>
          <div class="service-shortcuts">
            <article
              v-for="(card, idx) in shortcutCards"
              :key="card.key"
              class="service-shortcut-card"
              :class="`service-card--${toneOf(idx + 3)}`"
              role="button"
              tabindex="0"
              @click="onCardClick(card)"
              @keydown.enter.prevent="onCardClick(card)"
              @keydown.space.prevent="onCardClick(card)"
            >
              <div class="service-card__head">
                <span class="service-card__icon">
                  <el-icon><component :is="card.icon" /></el-icon>
                </span>
                <div class="service-shortcut-card__titles">
                  <h3 class="service-card__title">{{ card.title }}</h3>
                  <p class="service-card__desc">{{ card.desc }}</p>
                </div>
              </div>
              <footer class="service-shortcut-card__go">
                <span>{{ card.targetLabel }}</span>
                <ArrowUpRight :size="14" class="service-shortcut-card__arrow" aria-hidden="true" />
              </footer>
            </article>
          </div>
        </section>
      </div>
    </div>

    <!-- 只读查看类抽屉：统一 DetailDrawer 语义档位 + 单表格抽屉 fill-body 撑满高度 + 标准底栏 -->
    <DetailDrawer
      v-model:visible="drawerOpen"
      :title="drawerTitle"
      :size="drawerSize"
      :fill-body="drawerFillBody"
      destroy-on-close
      @closed="onDrawerClosed"
    >
      <SelfServiceQuotaTab v-if="drawerKey === 'quota'" hide-footer-hint />
      <SelfServiceNotifSubsTab v-else-if="drawerKey === 'notifSubs'" hide-footer-cta />
      <SelfServiceMyAuditsTab v-else-if="drawerKey === 'myAudits'" hide-header-link />
      <template #footer>
        <div v-if="drawerFooterLink" class="overlay-footer-extra">
          <span v-if="drawerFooterLink.hint">{{ drawerFooterLink.hint }}</span>
          <el-button link type="primary" @click="navigateFromDrawer(drawerFooterLink.path)">
            {{ drawerFooterLink.label }}
          </el-button>
        </div>
        <el-button
          v-if="drawerKey === 'quota'"
          type="primary"
          plain
          @click="openQuotaChangeFromDrawer"
        >
          {{ t('selfServicePanel.actionRequestQuotaChange') }}
        </el-button>
        <el-button @click="drawerOpen = false">{{ t('common.close') }}</el-button>
      </template>
    </DetailDrawer>

    <!-- 申请表单类：统一右侧 FormDrawer，与只读查看抽屉保持一致的侧滑办理心智 -->
    <FormDrawer
      v-model:visible="requestDialogOpen"
      :title="requestDialogTitle"
      size="md"
      :saving="requestSubmitting"
      :submit-form="requestFormId"
      :submit-text="requestSubmitText"
      @closed="onRequestDialogClosed"
    >
      <SelfServiceQuotaChangeTab
        v-if="requestDialogKey === 'quotaChange'"
        ref="requestFormComponentRef"
        :form-id="requestFormId"
        hide-actions
        @submitting-change="requestSubmitting = $event"
      />
      <SelfServiceRerunTab
        v-else-if="requestDialogKey === 'rerun'"
        ref="requestFormComponentRef"
        :form-id="requestFormId"
        hide-actions
        @submitting-change="requestSubmitting = $event"
        @view-approvals="goMyApprovals"
      />
      <SelfServiceCompensationTab
        v-else-if="requestDialogKey === 'compensation'"
        ref="requestFormComponentRef"
        :form-id="requestFormId"
        hide-actions
        @submitting-change="requestSubmitting = $event"
        @view-approvals="goMyApprovals"
      />
      <template #footer-extra>
        <el-button :disabled="requestSubmitting" @click="resetActiveRequestForm">
          {{ t('common.reset') }}
        </el-button>
      </template>
    </FormDrawer>
  </PageContainer>
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, onMounted, ref, watch, type Component } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    ArrowUpRight,
    Bell,
    BarChart3 as DataAnalysis,
    FileText as Document,
    PencilLine as EditPen,
    KeyRound as Key,
    ClipboardList as Memo,
    PanelRightOpen,
    RotateCw as RefreshRight,
    Settings2 as SetUp,
    ShieldCheck,
    TriangleAlert as Warning,
  } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import SelfServiceQuotaTab from './components/SelfServiceQuotaTab.vue'
  import SelfServiceQuotaChangeTab from './components/SelfServiceQuotaChangeTab.vue'
  import SelfServiceMyRequests from './components/SelfServiceMyRequests.vue'
  import SelfServiceRerunTab from './components/SelfServiceRerunTab.vue'
  import SelfServiceCompensationTab from './components/SelfServiceCompensationTab.vue'
  import SelfServiceNotifSubsTab from './components/SelfServiceNotifSubsTab.vue'
  import SelfServiceMyAuditsTab from './components/SelfServiceMyAuditsTab.vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { usePermission } from '@/composables/usePermission'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useRouteOwnership } from '@/composables/useRouteOwnership'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useDrawerAutoClose } from '@/composables/useDrawerAutoClose'
  import { queryApprovalsPage } from '@/api/approvals'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const { isOwnedRouteActive, isOwnedActive } = useRouteOwnership(route, '/self-service')
  const { canOpenPath } = useRouteAccess()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canManageSystem } = usePermission()
  const canManageQuotaPolicy = computed(() => auth.canAccess('ADMIN'))
  const canViewAllAudits = computed(() => canOpenPath('/observability/audit'))
  // 平台管理员和租户管理员拥有直接操作权限，重跑/补偿/暂停卡片直达操作页，仅租户用户走申请
  const canOperateDirectly = computed(
    () =>
      auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )

  /**
   * 卡片类型:
   * - view-drawer: 点击打开右侧抽屉查看只读信息（quota / notifSubs / myAudits）
   * - request: 点击打开居中 FormDialog 提交申请（quotaChange / rerun / compensation）
   * - link-out: 快捷直达独立业务页（failedJobs / apiKey / accountSecurity）
   */
  type CardKind = 'view-drawer' | 'request' | 'link-out'
  type CardKey =
    | 'quota'
    | 'quotaChange'
    | 'rerun'
    | 'compensation'
    | 'apiKey'
    | 'failedJobs'
    | 'notifSubs'
    | 'myAudits'
    | 'accountSecurity'
    | 'triggerPause'

  interface ServiceCard {
    key: CardKey
    icon: Component
    title: string
    desc: string
    kind: CardKind
    /**
     * 自助申请在审批单里的 actionType（approvalType 固定为 SELF_SERVICE），用于“待审批”徽章；
     * 配额变更不走审批单，不显示徽章
     */
    selfServiceAction?: 'RERUN' | 'COMPENSATION'
    cta: { icon: Component; label: string }
    targetLabel?: string
    linkTo?: string
    linkQuery?: Record<string, string>
  }

  const cards = computed<ServiceCard[]>(() => [
    // --- 本页办理（抽屉查看 / 弹窗申请） ---
    {
      key: 'quota',
      icon: DataAnalysis,
      title: t('selfServicePanel.tabQuota'),
      desc: t('selfServicePanel.descQuota'),
      kind: 'view-drawer',
      cta: { icon: DataAnalysis, label: t('selfServicePanel.cardCtaView') },
    },
    {
      key: 'quotaChange',
      icon: EditPen,
      title: t('selfServicePanel.tabQuotaChange'),
      desc: t('selfServicePanel.descQuotaChange'),
      kind: 'request',
      cta: { icon: EditPen, label: t('selfServicePanel.cardCtaRequest') },
    },
    // 仅普通租户用户（无直接操作权限）展示重跑/补偿审批申请卡；管理员已有「我的近期失败作业」直达作业运行页，避免同页重复入口
    ...(!canOperateDirectly.value
      ? [
          {
            key: 'rerun' as const,
            icon: RefreshRight,
            title: t('selfServicePanel.tabRerun'),
            desc: t('selfServicePanel.descRerun'),
            kind: 'request' as const,
            selfServiceAction: 'RERUN' as const,
            cta: { icon: RefreshRight, label: t('selfServicePanel.cardCtaRequest') },
          },
          {
            key: 'compensation' as const,
            icon: SetUp,
            title: t('selfServicePanel.tabCompensation'),
            desc: t('selfServicePanel.descCompensation'),
            kind: 'request' as const,
            selfServiceAction: 'COMPENSATION' as const,
            cta: { icon: SetUp, label: t('selfServicePanel.cardCtaRequest') },
          },
        ]
      : []),
    {
      key: 'notifSubs',
      icon: Bell,
      title: t('selfServicePanel.tabNotifSubs'),
      desc: t('selfServicePanel.descNotifSubs'),
      kind: 'view-drawer',
      cta: { icon: Bell, label: t('selfServicePanel.cardCtaNotifSubs') },
    },
    {
      key: 'myAudits',
      icon: Memo,
      title: t('selfServicePanel.tabMyAudits'),
      desc: t('selfServicePanel.descMyAudits'),
      kind: 'view-drawer',
      cta: { icon: Memo, label: t('selfServicePanel.cardCtaMyAudits') },
    },
    // --- 快捷直达（独立业务页，使用 ↗ 明确告知跳页） ---
    {
      key: 'failedJobs',
      icon: Warning,
      title: t('selfServicePanel.tabFailedJobs'),
      desc: t('selfServicePanel.descFailedJobs'),
      kind: 'link-out',
      cta: { icon: Warning, label: t('selfServicePanel.cardCtaFailedJobs') },
      targetLabel: t('selfServicePanel.targetJobInstances'),
      linkTo: ROUTE_PATHS.jobInstances,
      linkQuery: { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' },
    },
    {
      key: 'apiKey',
      icon: Key,
      title: t('selfServicePanel.tabApiKey'),
      desc: t('selfServicePanel.descApiKey'),
      kind: 'link-out',
      cta: { icon: Key, label: t('selfServicePanel.cardCtaApiKey') },
      targetLabel: t('selfServicePanel.targetApiKeys'),
      linkTo: '/system/api-keys',
    },
    {
      key: 'accountSecurity',
      icon: ShieldCheck,
      title: t('selfServicePanel.tabAccountSecurity'),
      desc: t('selfServicePanel.descAccountSecurity'),
      kind: 'link-out',
      cta: { icon: ShieldCheck, label: t('selfServicePanel.targetAccountSecurity') },
      targetLabel: t('selfServicePanel.targetAccountSecurity'),
      linkTo: '/system/me',
    },
  ])

  const localCards = computed(() => cards.value.filter((c) => c.kind !== 'link-out'))
  const shortcutCards = computed(() => cards.value.filter((c) => c.kind === 'link-out'))

  const serviceGroupFilter = ref<'ALL' | 'LOCAL' | 'SHORTCUT'>('ALL')
  const serviceGroupItems = computed<StatusSegmentItem[]>(() => [
    {
      value: 'ALL',
      label: t('common.all'),
      count: localCards.value.length + shortcutCards.value.length,
      tone: 'neutral',
    },
    {
      value: 'LOCAL',
      label: t('selfServicePanel.groupLocalTitle'),
      count: localCards.value.length,
      tone: 'info',
    },
    {
      value: 'SHORTCUT',
      label: t('selfServicePanel.groupShortcutTitle'),
      count: shortcutCards.value.length,
      tone: 'success',
    },
  ])
  function onServiceGroupFilterChange(next: string) {
    serviceGroupFilter.value = next as 'ALL' | 'LOCAL' | 'SHORTCUT'
  }

  // dump 图标块四色轮转(accent/warning/success/danger),纯视觉
  const TONES = ['accent', 'warning', 'success', 'danger'] as const
  function toneOf(idx: number): (typeof TONES)[number] {
    return TONES[idx % TONES.length] ?? 'accent'
  }

  function ctaLabel(card: ServiceCard): string {
    return card.cta.label
  }

  // 只读查看类抽屉
  const drawerOpen = ref(false)
  useDrawerAutoClose(drawerOpen)
  const drawerKey = ref<CardKey | null>(null)
  const drawerSize = computed<'md' | 'lg'>(() =>
    drawerKey.value === 'myAudits' || drawerKey.value === 'notifSubs' ? 'lg' : 'md',
  )
  const drawerFillBody = computed(
    () => drawerKey.value === 'myAudits' || drawerKey.value === 'notifSubs',
  )
  const drawerTitle = computed(() => {
    switch (drawerKey.value) {
      case 'quota':
        return t('selfServicePanel.tabQuota')
      case 'failedJobs':
        return t('selfServicePanel.drawerTitleFailedJobs')
      case 'notifSubs':
        return t('selfServicePanel.drawerTitleNotifSubs')
      case 'myAudits':
        return t('selfServicePanel.drawerTitleMyAudits')
      case 'triggerPause':
        return t('selfServicePanel.drawerTitleTriggerPause')
      default:
        return ''
    }
  })

  const drawerFooterLink = computed<{ path: string; label: string; hint?: string } | null>(() => {
    if (drawerKey.value === 'quota' && canManageQuotaPolicy.value) {
      return {
        path: '/governance/quota',
        label: t('selfServiceQuotaTab.adminLink'),
        hint: t('selfServiceQuotaTab.adminHint'),
      }
    }
    if (drawerKey.value === 'notifSubs') {
      return {
        path: '/system/notifications',
        label: t('selfServicePanel.actionGoNotifications'),
      }
    }
    if (drawerKey.value === 'myAudits' && canViewAllAudits.value) {
      return {
        path: '/observability/audit',
        label: t('selfServicePanel.viewAllInAudit'),
      }
    }
    return null
  })

  function navigateFromDrawer(path: string) {
    drawerOpen.value = false
    void router.push({ path })
  }

  function openQuotaChangeFromDrawer() {
    drawerOpen.value = false
    drawerKey.value = null
    requestDialogKey.value = 'quotaChange'
    requestSubmitting.value = false
    requestDialogOpen.value = true
    void router.replace({ query: { ...route.query, action: 'quotaChange' } })
  }

  // 短申请表单弹窗（配额变更 / 重跑申请 / 补偿申请）
  type RequestDialogKey = 'quotaChange' | 'rerun' | 'compensation'
  const requestDialogOpen = ref(false)
  useDrawerAutoClose(requestDialogOpen)
  const requestDialogKey = ref<RequestDialogKey | null>(null)
  const requestSubmitting = ref(false)
  const requestFormComponentRef = ref<{ reset?: () => void } | null>(null)

  const requestFormId = computed(() =>
    requestDialogKey.value ? `self-service-${requestDialogKey.value}-form` : '',
  )
  const requestDialogTitle = computed(() => {
    switch (requestDialogKey.value) {
      case 'quotaChange':
        return t('selfServicePanel.drawerTitleQuotaChange')
      case 'rerun':
        return t('selfServicePanel.drawerTitleRerun')
      case 'compensation':
        return t('selfServicePanel.drawerTitleCompensation')
      default:
        return ''
    }
  })
  const requestSubmitText = computed(() => {
    switch (requestDialogKey.value) {
      case 'quotaChange':
        return t('selfServiceQuotaChangeTab.btnSubmit')
      case 'rerun':
        return t('selfServiceRerunTab.btnSubmit')
      case 'compensation':
        return t('selfServiceCompensationTab.btnSubmit')
      default:
        return t('common.submit')
    }
  })

  function resetActiveRequestForm() {
    requestFormComponentRef.value?.reset?.()
  }

  function clearActionQuery() {
    const q = { ...route.query }
    delete q.action
    delete q.jobCode
    delete q.bizDate
    void router.replace({ query: q })
  }

  function onCardClick(card: ServiceCard) {
    if (card.kind === 'link-out' && card.linkTo) {
      void router.push({ path: card.linkTo, ...(card.linkQuery ? { query: card.linkQuery } : {}) })
      return
    }
    if (card.kind === 'request') {
      requestDialogKey.value = card.key as RequestDialogKey
      requestSubmitting.value = false
      requestDialogOpen.value = true
      void router.replace({ query: { ...route.query, action: card.key } })
      return
    }
    drawerKey.value = card.key
    drawerOpen.value = true
    void router.replace({ query: { ...route.query, action: card.key } })
  }

  function onDrawerClosed() {
    drawerKey.value = null
    clearActionQuery()
    void loadPendingCounts()
  }

  function onRequestDialogClosed() {
    requestDialogKey.value = null
    requestSubmitting.value = false
    clearActionQuery()
    void loadPendingCounts()
  }

  const myRequestsOpen = ref(false)
  useDrawerAutoClose(myRequestsOpen)
  function goMyApprovals() {
    if (!canOperateDirectly.value) {
      drawerOpen.value = false
      requestDialogOpen.value = false
      myRequestsOpen.value = true
      return
    }
    void router.push({ path: '/approvals', query: { requester: 'me' } })
  }

  // ---------- 待审批徽章 ----------

  const pendingByAction = ref<Record<string, number>>({})

  function pendingCount(action: string): number {
    return pendingByAction.value[action] ?? 0
  }

  function pendingBadge(action: string): string {
    const n = pendingCount(action)
    return n > 0 ? t('selfServicePanel.badgePending', { n }) : t('selfServicePanel.badgeNoPending')
  }

  async function loadPendingCounts() {
    if (!tenant.tenantId) return
    try {
      const me = auth.userInfo?.userId
      const actions = Array.from(
        new Set(cards.value.map((card) => card.selfServiceAction).filter(Boolean)),
      ) as string[]
      // 后端自助重跑 / 补偿统一写 approvalType=SELF_SERVICE，按 actionType 区分
      const results = await Promise.all(
        actions.map(async (actionType) => ({
          actionType,
          result: await queryApprovalsPage(tenant.tenantId, 1, 1, {
            approvalStatus: 'PENDING',
            approvalType: 'SELF_SERVICE',
            actionType,
            ...(me ? { requesterId: me } : {}),
          }),
        })),
      )
      const counts: Record<string, number> = {}
      for (const { actionType, result } of results) {
        counts[actionType] = result.total ?? 0
      }
      pendingByAction.value = counts
    } catch {
      pendingByAction.value = {}
    }
  }

  // ---------- 深链 ?action=xxx 直接开 drawer ----------

  function syncFromRoute() {
    if (!isOwnedRouteActive()) return
    const a = route.query.action as CardKey | undefined
    if (a === 'failedJobs') {
      void router.replace({
        path: ROUTE_PATHS.jobInstances,
        query: { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' },
      })
      return
    }
    if (a === 'triggerPause' && canManageSystem.value) {
      void router.replace({ path: '/system/triggers' })
      return
    }
    if (canOperateDirectly.value && (a === 'rerun' || a === 'compensation')) {
      void router.replace({
        path: a === 'compensation' ? '/ops/batch-day-replay' : ROUTE_PATHS.jobInstances,
      })
      return
    }
    const targetCard = a ? cards.value.find((card) => card.key === a) : undefined
    if (targetCard?.kind === 'link-out' && targetCard.linkTo) {
      void router.replace({
        path: targetCard.linkTo,
        ...(targetCard.linkQuery ? { query: targetCard.linkQuery } : {}),
      })
      return
    }
    const requestCards: RequestDialogKey[] = ['quotaChange', 'rerun', 'compensation']
    if (a && requestCards.includes(a as RequestDialogKey) && targetCard) {
      requestDialogKey.value = a as RequestDialogKey
      requestDialogOpen.value = true
      return
    }
    const drawerCards: CardKey[] = ['quota', 'notifSubs', 'myAudits']
    // 深链只打开当前角色看得到的抽屉卡片
    if (a && drawerCards.includes(a) && targetCard) {
      drawerKey.value = a
      drawerOpen.value = true
    }
  }

  onMounted(() => {
    syncFromRoute()
    void loadPendingCounts()
  })

  watch([() => route.query.action, isOwnedActive], ([, ownedActive]) => {
    if (ownedActive) syncFromRoute()
  })
  useTenantReload(() => {
    void loadPendingCounts()
  })
</script>

<style scoped>
  .service-sections {
    display: flex;
    flex-direction: column;
    gap: var(--space-lg);
  }

  .service-group {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
  }

  .service-group__head {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: var(--space-sm);
  }

  .service-group__title {
    margin: 0;
    font-size: var(--font-size-sm);
    font-weight: 650;
    color: var(--color-text-primary);
  }

  /* 本页办理卡网格：管理员 4 张时 2×2 工整对齐，普通租户 6 张时 3×2 均衡铺开 */
  .service-catalog {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--ops-section-gap);
  }

  .service-catalog--even {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .service-shortcuts {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--ops-section-gap);
  }

  .service-card,
  .service-shortcut-card {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    padding: var(--ops-card-py) var(--ops-card-px);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: color-mix(in srgb, var(--color-bg-card) 94%, var(--color-bg-canvas) 6%);
    box-shadow: var(--shadow-card);
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard),
      background var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .service-card {
    min-height: 112px;
  }

  .service-shortcut-card {
    justify-content: space-between;
    background: color-mix(in srgb, var(--surface-recessed) 48%, var(--color-bg-card) 52%);
  }

  .service-card:hover,
  .service-shortcut-card:hover {
    border-color: color-mix(in srgb, var(--color-border) 68%, var(--color-primary) 32%);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-surface-hover);
  }

  .service-shortcut-card__titles {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .service-shortcut-card__go {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs);
    padding-top: var(--space-xs);
    border-top: 1px solid var(--color-border-light);
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-text-secondary);
    transition: color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .service-shortcut-card:hover .service-shortcut-card__go {
    color: var(--color-primary-text);
  }

  .service-shortcut-card__arrow {
    flex: none;
    transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .service-shortcut-card:hover .service-shortcut-card__arrow {
    transform: translate(1.5px, -1.5px);
  }

  .service-card.is-active {
    border-color: color-mix(in srgb, var(--color-primary) 35%, var(--color-border) 65%);
    background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-card) 95%);
  }

  .service-card__head {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    min-width: 0;
  }

  /* 图标块:tone 四色轮转，随视口高度流体缩放 */
  .service-card__icon {
    flex: 0 0 auto;
    width: var(--service-icon-size);
    height: var(--service-icon-size);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius-control);
    color: var(--service-tone, var(--color-primary));
    background: color-mix(in srgb, var(--service-tone, var(--color-primary)) 12%, transparent);
  }

  .service-card--accent {
    --service-tone: var(--color-primary);
  }

  .service-card--warning {
    --service-tone: var(--color-warning);
  }

  .service-card--success {
    --service-tone: var(--color-success);
  }

  .service-card--danger {
    --service-tone: var(--color-danger);
  }

  .service-card__icon :deep(svg) {
    width: 17px;
    height: 17px;
  }

  .service-card__title {
    margin: 0;
    flex: 1 1 auto;
    min-width: 0;
    font-size: var(--ui-font-base);
    font-weight: 650;
    line-height: 1.35;
    color: var(--color-text-primary);
  }

  .service-card__desc {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.55;
    color: var(--color-text-secondary);
  }

  .service-card__meta {
    display: flex;
    gap: var(--space-xs);
    flex-wrap: wrap;
    flex-shrink: 0;
    margin-left: auto;
  }

  /* 底部 accent 操作入口 */
  .service-card__go {
    margin-top: auto;
    padding-top: var(--space-xs);
    border-top: 1px solid var(--color-border-light);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs);
    font-size: var(--font-size-xs);
    font-weight: 500;
    color: var(--color-primary-text);
  }

  .service-card__go-icon {
    flex: none;
    opacity: 0.78;
  }

  @media (max-width: 1080px) {
    .service-catalog,
    .service-shortcuts {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .service-catalog,
    .service-catalog--even,
    .service-shortcuts {
      grid-template-columns: 1fr;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .service-card,
    .service-shortcut-card,
    .service-shortcut-card__arrow {
      transition: none;
    }
    .service-shortcut-card:hover .service-shortcut-card__arrow {
      transform: none;
    }
  }
</style>

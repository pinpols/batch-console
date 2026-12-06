<template>
  <PageContainer>
    <PageHeader>
      <template #actions>
        <el-button :icon="Document" @click="goMyApprovals">
          {{ t('selfServicePanel.headerMyApprovals') }}
        </el-button>
      </template>
    </PageHeader>

    <DetailDrawer
      v-if="myRequestsOpen"
      v-model:visible="myRequestsOpen"
      :title="t('selfServicePanel.headerMyApprovals')"
      destroy-on-close
    >
      <SelfServiceMyRequests />
    </DetailDrawer>
    <SectionCard>
      <div class="service-catalog">
        <!-- 照设计 proto-selfservice dump:卡片整卡可点,tone 图标块 + 标题/描述 + 底部「发起 →」式链接 -->
        <article
          v-for="(card, idx) in cards"
          :key="card.key"
          class="service-card"
          :class="[`service-card--${toneOf(idx)}`, { 'is-active': expandedKey === card.key }]"
          role="button"
          tabindex="0"
          @click="onCardClick(card)"
          @keydown.enter.prevent="onCardClick(card)"
          @keydown.space.prevent="onCardClick(card)"
        >
          <span class="service-card__icon">
            <el-icon><component :is="card.icon" /></el-icon>
          </span>
          <h3 class="service-card__title">{{ card.title }}</h3>
          <p class="service-card__desc">{{ card.desc }}</p>

          <div class="service-card__meta">
            <el-tag size="small" effect="plain" :type="kindTagType(card.kind)">
              {{ kindLabel(card.kind) }}
            </el-tag>
            <el-tag
              v-if="card.kind === 'request' && card.selfServiceAction"
              size="small"
              effect="plain"
              :type="pendingCount(card.selfServiceAction) > 0 ? 'warning' : 'info'"
            >
              {{ pendingBadge(card.selfServiceAction) }}
            </el-tag>
          </div>

          <footer class="service-card__go">{{ ctaLabel(card) }} →</footer>
        </article>
      </div>

      <!-- 内联展开:仅 quota(read-only)-->
      <el-collapse-transition>
        <div v-if="expandedKey === 'quota'" class="service-catalog__inline">
          <SelfServiceQuotaTab />
        </div>
      </el-collapse-transition>
    </SectionCard>

    <!-- Drawer:全部 view-drawer + request 类用同一个抽屉,destroy-on-close 确保数据/表单重置 -->
    <DetailDrawer
      v-model:visible="drawerOpen"
      :title="drawerTitle"
      size="600px"
      destroy-on-close
      @closed="onDrawerClosed"
    >
      <SelfServiceQuotaChangeTab v-if="drawerKey === 'quotaChange'" />
      <SelfServiceRerunTab v-else-if="drawerKey === 'rerun'" @view-approvals="goMyApprovals" />
      <SelfServiceCompensationTab
        v-else-if="drawerKey === 'compensation'"
        @view-approvals="goMyApprovals"
      />
      <SelfServiceNotifSubsTab v-else-if="drawerKey === 'notifSubs'" />
      <SelfServiceMyAuditsTab v-else-if="drawerKey === 'myAudits'" />
      <SelfServiceTriggerPauseTab v-else-if="drawerKey === 'triggerPause'" />
    </DetailDrawer>
  </PageContainer>
</template>

<script setup lang="ts">
  import DetailDrawer from '@/components/common/DetailDrawer.vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, onMounted, ref, watch, type Component } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    ChevronDown as ArrowDown,
    Bell,
    BarChart3 as DataAnalysis,
    FileText as Document,
    PencilLine as EditPen,
    KeyRound as Key,
    ClipboardList as Memo,
    RotateCw as RefreshRight,
    Settings2 as SetUp,
    Timer,
    TriangleAlert as Warning,
  } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import SelfServiceQuotaTab from './components/SelfServiceQuotaTab.vue'
  import SelfServiceQuotaChangeTab from './components/SelfServiceQuotaChangeTab.vue'
  import SelfServiceMyRequests from './components/SelfServiceMyRequests.vue'
  import SelfServiceRerunTab from './components/SelfServiceRerunTab.vue'
  import SelfServiceCompensationTab from './components/SelfServiceCompensationTab.vue'
  import SelfServiceNotifSubsTab from './components/SelfServiceNotifSubsTab.vue'
  import SelfServiceMyAuditsTab from './components/SelfServiceMyAuditsTab.vue'
  import SelfServiceTriggerPauseTab from './components/SelfServiceTriggerPauseTab.vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { usePermission } from '@/composables/usePermission'
  import { useTenantReload } from '@/composables/useTenantReload'
  import { useDrawerAutoClose } from '@/composables/useDrawerAutoClose'
  import { queryApprovalsPage } from '@/api/approvals'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const { canManageSystem } = usePermission()
  // 平台管理员和租户管理员拥有直接操作权限，重跑/补偿/暂停卡片直达操作页，仅租户用户走申请
  const canOperateDirectly = computed(
    () =>
      auth.hasPermission(AUTHORITY_ROLES.ADMIN) || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )

  /**
   * 卡片类型:
   * - view:点击 inline expand,只有 quota 用这个
   * - view-drawer:点击打开 drawer 显示只读列表(failedJobs / myAudits / notifSubs)
   * - request:点击打开 drawer 提交申请表单(quotaChange / rerun / compensation / triggerPause)
   * - link-out:点击 router.push 到其他路由(apiKey)
   */
  type CardKind = 'view' | 'view-drawer' | 'request' | 'link-out'
  type CardKey =
    | 'quota'
    | 'quotaChange'
    | 'rerun'
    | 'compensation'
    | 'apiKey'
    | 'failedJobs'
    | 'notifSubs'
    | 'myAudits'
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
    linkTo?: string
    linkQuery?: Record<string, string>
  }

  const cards = computed<ServiceCard[]>(() => [
    // --- 原 4 张 ---
    {
      key: 'quota',
      icon: DataAnalysis,
      title: t('selfServicePanel.tabQuota'),
      desc: t('selfServicePanel.descQuota'),
      kind: 'view',
      cta: { icon: ArrowDown, label: t('selfServicePanel.cardCtaView') },
    },
    {
      key: 'quotaChange',
      icon: EditPen,
      title: t('selfServicePanel.tabQuotaChange'),
      desc: t('selfServicePanel.descQuotaChange'),
      kind: 'request',
      cta: { icon: EditPen, label: t('selfServicePanel.cardCtaRequest') },
    },
    canOperateDirectly.value
      ? {
          key: 'rerun',
          icon: RefreshRight,
          title: t('selfServicePanel.tabRerun'),
          desc: t('selfServicePanel.descRerun'),
          kind: 'link-out',
          cta: { icon: RefreshRight, label: t('selfServicePanel.cardCtaDirectOperate') },
          linkTo: '/monitor/job-instances',
        }
      : {
          key: 'rerun',
          icon: RefreshRight,
          title: t('selfServicePanel.tabRerun'),
          desc: t('selfServicePanel.descRerun'),
          kind: 'request',
          selfServiceAction: 'RERUN',
          cta: { icon: RefreshRight, label: t('selfServicePanel.cardCtaRequest') },
        },
    canOperateDirectly.value
      ? {
          key: 'compensation',
          icon: SetUp,
          title: t('selfServicePanel.tabCompensation'),
          desc: t('selfServicePanel.descCompensation'),
          kind: 'link-out',
          cta: { icon: SetUp, label: t('selfServicePanel.cardCtaDirectOperate') },
          linkTo: '/monitor/job-instances',
        }
      : {
          key: 'compensation',
          icon: SetUp,
          title: t('selfServicePanel.tabCompensation'),
          desc: t('selfServicePanel.descCompensation'),
          kind: 'request',
          selfServiceAction: 'COMPENSATION',
          cta: { icon: SetUp, label: t('selfServicePanel.cardCtaRequest') },
        },
    // --- 第二批 5 张 ---
    {
      key: 'apiKey',
      icon: Key,
      title: t('selfServicePanel.tabApiKey'),
      desc: t('selfServicePanel.descApiKey'),
      kind: 'link-out',
      cta: { icon: Key, label: t('selfServicePanel.cardCtaApiKey') },
      linkTo: '/system/api-keys',
    },
    {
      key: 'failedJobs',
      icon: Warning,
      title: t('selfServicePanel.tabFailedJobs'),
      desc: t('selfServicePanel.descFailedJobs'),
      kind: 'link-out',
      cta: { icon: Warning, label: t('selfServicePanel.cardCtaFailedJobs') },
      linkTo: '/monitor/job-instances',
      linkQuery: { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' },
    },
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
    // 触发器暂停 / 恢复接口仅平台管理员可用，直接跳转到触发器页操作
    ...(canManageSystem.value
      ? [
          {
            key: 'triggerPause' as const,
            icon: Timer,
            title: t('selfServicePanel.tabTriggerPause'),
            desc: t('selfServicePanel.descTriggerPause'),
            kind: 'link-out' as const,
            cta: { icon: Timer, label: t('selfServicePanel.cardCtaDirectOperate') },
            linkTo: '/system/triggers',
          },
        ]
      : []),
  ])

  function kindTagType(kind: CardKind): 'info' | 'primary' | 'success' | 'warning' {
    if (kind === 'view' || kind === 'view-drawer') return 'info'
    if (kind === 'link-out') return 'success'
    return 'primary'
  }

  function kindLabel(kind: CardKind): string {
    if (kind === 'view' || kind === 'view-drawer') return t('selfServicePanel.badgeView')
    if (kind === 'link-out') return t('selfServicePanel.badgeView')
    return t('selfServicePanel.badgeRequest')
  }

  // dump 图标块四色轮转(accent/warning/success/danger),纯视觉
  const TONES = ['accent', 'warning', 'success', 'danger'] as const
  function toneOf(idx: number): (typeof TONES)[number] {
    return TONES[idx % TONES.length] ?? 'accent'
  }

  function ctaLabel(card: ServiceCard): string {
    if (card.kind === 'view') {
      return expandedKey.value === card.key ? t('selfServicePanel.cardCtaCollapse') : card.cta.label
    }
    return card.cta.label
  }

  // 内联展开(只有 quota 用)
  const expandedKey = ref<CardKey | null>(null)

  // 抽屉
  const drawerOpen = ref(false)
  useDrawerAutoClose(drawerOpen)
  const drawerKey = ref<CardKey | null>(null)
  const drawerTitle = computed(() => {
    switch (drawerKey.value) {
      case 'quotaChange':
        return t('selfServicePanel.drawerTitleQuotaChange')
      case 'rerun':
        return t('selfServicePanel.drawerTitleRerun')
      case 'compensation':
        return t('selfServicePanel.drawerTitleCompensation')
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

  function onCardClick(card: ServiceCard) {
    if (card.kind === 'view') {
      expandedKey.value = expandedKey.value === card.key ? null : card.key
      return
    }
    if (card.kind === 'link-out' && card.linkTo) {
      void router.push({ path: card.linkTo, ...(card.linkQuery ? { query: card.linkQuery } : {}) })
      return
    }
    // request 或 view-drawer
    drawerKey.value = card.key
    drawerOpen.value = true
    void router.replace({ query: { ...route.query, action: card.key } })
  }

  function onDrawerClosed() {
    drawerKey.value = null
    const q = { ...route.query }
    delete q.action
    delete q.jobCode
    delete q.bizDate
    void router.replace({ query: q })
    // 关闭 drawer 后顺手刷新一次徽章(用户可能刚提交单)
    void loadPendingCounts()
  }

  const myRequestsOpen = ref(false)
  useDrawerAutoClose(myRequestsOpen)
  function goMyApprovals() {
    if (!canOperateDirectly.value) {
      drawerOpen.value = false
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
    const a = route.query.action as CardKey | undefined
    if (a === 'failedJobs') {
      void router.replace({
        path: '/monitor/job-instances',
        query: { statuses: 'FAILED,PARTIAL_FAILED', range: 'all' },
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
    const drawerCards: CardKey[] = ['quotaChange', 'rerun', 'compensation', 'notifSubs', 'myAudits']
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

  watch(() => route.query.action, syncFromRoute)
  useTenantReload(() => {
    void loadPendingCounts()
  })
</script>

<style scoped>
  .service-catalog {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: var(--space-md);
  }

  /* ── 照 proto-selfservice dump:r12 padding 18 卡,列布局 gap 10,整卡可点 ── */
  .service-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 18px;
    border: 1px solid var(--color-border);
    border-radius: 12px;
    background: var(--color-bg-card);
    box-shadow: var(--shadow-card);
    cursor: pointer;
    transition:
      transform var(--motion-duration-sm) var(--motion-ease-emphasized),
      border-color var(--motion-duration-md) var(--motion-ease-standard),
      box-shadow var(--motion-duration-md) var(--motion-ease-standard);
  }

  .service-card:hover {
    transform: translateY(-1px);
    border-color: color-mix(in srgb, var(--color-border) 75%, var(--color-primary) 25%);
    box-shadow: 0 8px 20px rgb(15 23 42 / 8%);
  }

  .service-card.is-active {
    border-color: color-mix(in srgb, var(--color-primary) 35%, var(--color-border) 65%);
    background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-card) 95%);
  }

  /* 图标块:32px r9,tone 四色轮转(dump 内联值) */
  .service-card__icon {
    flex: 0 0 auto;
    width: 32px;
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 9px;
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
    width: 18px;
    height: 18px;
  }

  .service-card__title {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.35;
    color: var(--color-text-primary);
  }

  .service-card__desc {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  .service-card__meta {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }

  /* dump「发起 →」:底部 accent 12px 文本链接 */
  .service-card__go {
    margin-top: auto;
    padding-top: 6px;
    font-size: 12px;
    color: var(--color-primary);
  }

  .service-catalog__inline {
    margin-top: var(--page-section-gap);
    padding-top: var(--page-section-gap);
    border-top: 1px dashed var(--color-border-light);
  }

  @media (max-width: 640px) {
    .service-catalog {
      grid-template-columns: 1fr;
    }
  }
</style>

<template>
  <section
    v-if="!pageOnly || starters.length"
    class="ai-welcome"
    :class="{
      'ai-welcome--compact': compact,
      'ai-welcome--mobile': mobile,
      'ai-welcome--deck': useDeckLayout,
      'ai-welcome--page-only': pageOnly,
    }"
  >
    <div v-if="!pageOnly" class="ai-welcome__hero">
      <div class="ai-welcome__heading-group">
        <BatchMark
          class="ai-welcome__emblem"
          :size="mobile ? 28 : compact ? 28 : 34"
          :show-festive-pin="false"
        />
        <h2 class="ai-welcome__title">
          {{ compact ? t('aiChat.welcomeDrawerTitle') : t('aiChat.welcomeTitle') }}
        </h2>
      </div>
      <p class="ai-welcome__subtitle">
        {{ subtitleText }}
      </p>
      <span
        v-if="useDeckLayout && strategy.statusTone !== 'healthy'"
        class="ai-welcome__pulse"
        :class="`is-${strategy.statusTone}`"
      >
        <span class="ai-welcome__pulse-dot" aria-hidden="true" />
        <span>{{ livePulseLabel }}</span>
      </span>
    </div>
    <p v-else class="ai-welcome__section-label">
      {{ t('aiChat.drawerPageStartersLabel') }}
    </p>

    <!-- 桌面完整页：物理层叠卡组（固定 DOM 顺序 + 平滑深度过渡，丝滑切卡）+ 底部单行快捷胶囊 -->
    <template v-if="useDeckLayout">
      <div class="ai-deck">
        <div class="ai-deck__stage" :class="{ 'is-single': deckItems.length <= 1 }">
          <button
            v-for="(item, idx) in deckItems"
            :key="item.key"
            type="button"
            class="ai-deck-card"
            :class="[
              deckDepthClass(idx),
              `is-${item.severity}`,
              { 'is-front': idx === activeDeckIndex },
            ]"
            :tabindex="idx === activeDeckIndex ? 0 : -1"
            :aria-hidden="idx !== activeDeckIndex ? 'true' : undefined"
            @click="onDeckCardClick(idx, item.key, item.prompt)"
          >
            <div class="ai-deck-card__top">
              <div class="ai-deck-card__tags">
                <span class="ai-deck-card__severity" :class="`is-${item.severity}`">
                  <component :is="item.icon" :size="13" aria-hidden="true" />
                  <span>{{ item.tag }}</span>
                </span>
                <span v-if="item.badge" class="ai-deck-card__metric">
                  {{ item.badge }}
                </span>
              </div>
              <span class="ai-deck-card__cta">
                <span>{{ t('aiChat.liveCta') }}</span>
                <ArrowUpRight :size="14" aria-hidden="true" />
              </span>
            </div>
            <div class="ai-deck-card__body">
              <strong class="ai-deck-card__title">{{ item.title }}</strong>
              <p class="ai-deck-card__desc">{{ item.desc }}</p>
            </div>
          </button>
        </div>

        <div v-if="deckItems.length > 1" class="ai-deck__controls">
          <button
            type="button"
            class="ai-deck__nav-btn"
            :aria-label="t('aiChat.liveDeckPrev')"
            @click="stepDeck(-1)"
          >
            <ChevronLeft :size="14" aria-hidden="true" />
          </button>
          <div class="ai-deck__dots" role="tablist" :aria-label="t('aiChat.quickPillsLabel')">
            <button
              v-for="(item, idx) in deckItems"
              :key="item.key"
              type="button"
              role="tab"
              class="ai-deck__dot"
              :class="{ 'is-active': idx === activeDeckIndex }"
              :aria-selected="idx === activeDeckIndex"
              :aria-label="item.title"
              @click="selectDeck(idx)"
            />
          </div>
          <button
            type="button"
            class="ai-deck__nav-btn"
            :aria-label="t('aiChat.liveDeckNext')"
            @click="stepDeck(1)"
          >
            <ChevronRight :size="14" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div class="ai-quick-pills" :aria-label="t('aiChat.quickPillsLabel')">
        <button
          v-for="pill in quickPills"
          :key="pill.key"
          type="button"
          class="ai-quick-pill"
          @click="emit('select', pill.prompt)"
        >
          <component :is="pill.icon" :size="13" class="ai-quick-pill__icon" aria-hidden="true" />
          <span class="ai-quick-pill__label">{{ pill.title }}</span>
        </button>
      </div>
    </template>

    <!-- 抽屉紧凑模式 / 移动端 / 无实时信号测试回退：保持简洁卡片列表 -->
    <div v-else class="ai-welcome__grid">
      <button
        v-for="starter in starters"
        :key="starter.key"
        type="button"
        class="ai-starter-card"
        @click="emit('select', starter.prompt)"
      >
        <span class="ai-starter-card__icon" aria-hidden="true">
          <component :is="starter.icon" :size="15" />
        </span>
        <span class="ai-starter-card__copy">
          <strong class="ai-starter-card__title">{{ starter.title }}</strong>
          <span v-if="!mobile" class="ai-starter-card__desc">{{ starter.desc }}</span>
        </span>
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
  /**
   * 空会话欢迎态与实时策略推送卡组（点击仅填入并聚焦输入框，不自动扣减模型配额）。
   */
  import { computed, ref, watch, type Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    Activity,
    TriangleAlert,
    ArrowUpRight,
    BellRing,
    BookOpen,
    ChevronLeft,
    ChevronRight,
    Clock,
    Compass,
    Cpu,
    FileWarning,
    GitBranch,
    Inbox,
    ShieldAlert,
    ShieldCheck,
    Stamp,
  } from '@lucide/vue'
  import BatchMark from '@/components/common/BatchMark.vue'
  import type { AiGuideScene } from '@/utils/aiPageContext'
  import {
    buildLiveStarterStrategy,
    type AiStarterLiveSignals,
    type StarterIconKind,
    type StarterSeverity,
  } from '@/utils/aiStarterStrategy'

  interface StarterItem {
    key: string
    icon: Component
    title: string
    desc: string
    prompt: string
  }

  interface DeckCardItem extends StarterItem {
    severity: StarterSeverity
    tag: string
    badge?: string
  }

  const ICON_MAP: Record<StarterIconKind, Component> = {
    outage: ShieldAlert,
    job: TriangleAlert,
    alert: BellRing,
    sla: Clock,
    worker: Cpu,
    outbox: Inbox,
    approval: Stamp,
    health: ShieldCheck,
    trace: GitBranch,
    window: Clock,
  }

  const props = withDefaults(
    defineProps<{
      compact?: boolean
      mobile?: boolean
      pageOnly?: boolean
      pageLabel?: string
      scene?: AiGuideScene
      runId?: number
      liveSignals?: AiStarterLiveSignals | null
    }>(),
    {
      compact: false,
      mobile: false,
      pageOnly: false,
      pageLabel: '',
      scene: undefined,
      runId: undefined,
      liveSignals: null,
    },
  )

  const emit = defineEmits<{ select: [prompt: string] }>()
  const { t } = useI18n({ useScope: 'global' })

  const CLICKED_STORAGE_KEY = 'ai:starter:clicked:v1'

  function loadClickedStarterKeys(): string[] {
    try {
      const raw = globalThis.sessionStorage?.getItem(CLICKED_STORAGE_KEY)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string')
        : []
    } catch {
      return []
    }
  }

  const recentlyClickedKeys = ref<string[]>(loadClickedStarterKeys())
  const activeDeckIndex = ref(0)

  const strategy = computed(() =>
    buildLiveStarterStrategy(
      props.liveSignals
        ? {
            ...props.liveSignals,
            scene: props.liveSignals.scene ?? props.scene,
            recentlyClickedKeys: props.liveSignals.recentlyClickedKeys ?? recentlyClickedKeys.value,
          }
        : null,
    ),
  )

  // 仅在桌面完整页且挂载实时信号时启用优先级堆叠卡组，保持抽屉/移动端/既有单测契约不变
  const useDeckLayout = computed(() => !props.compact && !props.mobile && props.liveSignals != null)

  const subtitleText = computed(() => {
    if (props.scene === 'workflow-run' && props.runId) {
      return t('aiChat.welcomeWorkflowRunSubtitle', { id: props.runId })
    }
    return props.compact ? t('aiChat.welcomeDrawerSubtitle') : t('aiChat.welcomeSubtitle')
  })

  const livePulseLabel = computed(() => {
    const tenant = props.liveSignals?.tenantId
    if (!tenant || !strategy.value.hasLiveData) {
      return t('aiChat.livePulseDefault')
    }
    if (strategy.value.liveIssueCount > 0) {
      return t('aiChat.livePulseIssues', {
        tenant,
        count: strategy.value.liveIssueCount,
      })
    }
    return t('aiChat.livePulseHealthy', { tenant })
  })

  function sceneStarters(): StarterItem[] {
    switch (props.scene) {
      case 'workflow-run': {
        const idText = props.runId ? `#${props.runId}` : ''
        return [
          {
            key: 'wf-why',
            icon: TriangleAlert,
            title: t('aiChat.starterWfWhyTitle'),
            desc: t('aiChat.starterWfWhyDesc'),
            prompt: idText
              ? t('aiChat.starterWfWhyPromptWithId', { id: idText })
              : t('aiChat.starterWfWhyPrompt'),
          },
          {
            key: 'wf-impact',
            icon: GitBranch,
            title: t('aiChat.starterWfImpactTitle'),
            desc: t('aiChat.starterWfImpactDesc'),
            prompt: idText
              ? t('aiChat.starterWfImpactPromptWithId', { id: idText })
              : t('aiChat.starterWfImpactPrompt'),
          },
          {
            key: 'wf-timeline',
            icon: Clock,
            title: t('aiChat.starterWfTimelineTitle'),
            desc: t('aiChat.starterWfTimelineDesc'),
            prompt: idText
              ? t('aiChat.starterWfTimelinePromptWithId', { id: idText })
              : t('aiChat.starterWfTimelinePrompt'),
          },
        ]
      }
      case 'import-preflight':
      case 'files':
        return [
          {
            key: 'file-fix',
            icon: FileWarning,
            title: t('aiChat.starterFileFixTitle'),
            desc: t('aiChat.starterFileFixDesc'),
            prompt: t('aiChat.starterFileFixPrompt'),
          },
          {
            key: 'file-arrival',
            icon: Clock,
            title: t('aiChat.starterFileArrivalTitle'),
            desc: t('aiChat.starterFileArrivalDesc'),
            prompt: t('aiChat.starterFileArrivalPrompt'),
          },
        ]
      case 'job-instance':
        return [
          {
            key: 'job-fail',
            icon: TriangleAlert,
            title: t('aiChat.starterJobFailTitle'),
            desc: t('aiChat.starterJobFailDesc'),
            prompt: t('aiChat.starterJobFailPrompt'),
          },
          {
            key: 'job-log',
            icon: Activity,
            title: t('aiChat.starterJobLogTitle'),
            desc: t('aiChat.starterJobLogDesc'),
            prompt: t('aiChat.starterJobLogPrompt'),
          },
        ]
      case 'ops-summary':
        return [
          {
            key: 'ops-incomplete',
            icon: Activity,
            title: t('aiChat.starterTodayTitle'),
            desc: t('aiChat.starterTodayDesc'),
            prompt: t('aiChat.starterTodayPrompt'),
          },
          {
            key: 'ops-backlog',
            icon: Clock,
            title: t('aiChat.starterWindowTitle'),
            desc: t('aiChat.starterWindowDesc'),
            prompt: t('aiChat.starterWindowPrompt'),
          },
        ]
      case 'workflow-definition':
        return [
          {
            key: 'wf-def',
            icon: GitBranch,
            title: t('aiChat.starterWfDefTitle'),
            desc: t('aiChat.starterWfDefDesc'),
            prompt: t('aiChat.starterWfDefPrompt'),
          },
        ]
      case 'trace':
        return [
          {
            key: 'trace-stage',
            icon: Compass,
            title: t('aiChat.starterTraceTitle'),
            desc: t('aiChat.starterTraceDesc'),
            prompt: t('aiChat.starterTracePrompt'),
          },
        ]
      case 'alerts':
        return [
          {
            key: 'alert-triage',
            icon: BellRing,
            title: t('aiChat.starterAlertTriageTitle'),
            desc: t('aiChat.starterAlertTriageDesc'),
            prompt: t('aiChat.starterAlertTriagePrompt'),
          },
          {
            key: 'alert-noise',
            icon: Activity,
            title: t('aiChat.starterAlertNoiseTitle'),
            desc: t('aiChat.starterAlertNoiseDesc'),
            prompt: t('aiChat.starterAlertNoisePrompt'),
          },
        ]
      case 'outbox':
        return [
          {
            key: 'outbox-fail',
            icon: Inbox,
            title: t('aiChat.starterOutboxFailTitle'),
            desc: t('aiChat.starterOutboxFailDesc'),
            prompt: t('aiChat.starterOutboxFailPrompt'),
          },
          {
            key: 'outbox-backlog',
            icon: Clock,
            title: t('aiChat.starterOutboxBacklogTitle'),
            desc: t('aiChat.starterOutboxBacklogDesc'),
            prompt: t('aiChat.starterOutboxBacklogPrompt'),
          },
        ]
      default:
        return []
    }
  }

  const deckItems = computed<DeckCardItem[]>(() => {
    const sceneItems = sceneStarters().map<DeckCardItem>((item) => ({
      ...item,
      severity: 'info',
      tag: t('aiChat.liveTagRoutine'),
    }))
    const liveItems = strategy.value.deck.map<DeckCardItem>((candidate) => ({
      key: candidate.key,
      icon: ICON_MAP[candidate.icon],
      severity: candidate.severity,
      tag: t(candidate.tagKey),
      badge: candidate.badgeKey ? t(candidate.badgeKey, candidate.badgeParams ?? {}) : undefined,
      title: t(candidate.titleKey, candidate.titleParams ?? {}),
      desc: t(candidate.descKey, candidate.descParams ?? {}),
      prompt: t(candidate.promptKey, candidate.promptParams ?? {}),
    }))
    return sceneItems.length > 0 ? [...sceneItems, ...liveItems].slice(0, 5) : liveItems
  })

  watch(
    () => deckItems.value.map((item) => item.key).join('|'),
    () => {
      if (activeDeckIndex.value >= deckItems.value.length) {
        activeDeckIndex.value = 0
      }
    },
  )

  function deckDepth(index: number): number {
    const total = deckItems.value.length
    if (total === 0) return 0
    return (index - activeDeckIndex.value + total) % total
  }

  function deckDepthClass(index: number): string {
    const depth = deckDepth(index)
    if (depth === 0) return 'is-depth-0'
    if (depth === 1) return 'is-depth-1'
    if (depth === 2) return 'is-depth-2'
    return 'is-depth-hidden'
  }

  function stepDeck(delta: number) {
    const total = deckItems.value.length
    if (total <= 1) return
    activeDeckIndex.value = (activeDeckIndex.value + delta + total) % total
  }

  function selectDeck(index: number) {
    if (index === activeDeckIndex.value) return
    activeDeckIndex.value = index
  }

  function onDeckCardClick(index: number, key: string, prompt: string) {
    if (index !== activeDeckIndex.value) {
      activeDeckIndex.value = index
      return
    }
    const nextClicked = [key, ...recentlyClickedKeys.value.filter((item) => item !== key)].slice(
      0,
      6,
    )
    recentlyClickedKeys.value = nextClicked
    try {
      globalThis.sessionStorage?.setItem(CLICKED_STORAGE_KEY, JSON.stringify(nextClicked))
    } catch {
      // sessionStorage 不可用时仅在内存内维持降权
    }
    emit('select', prompt)
  }

  const quickPills = computed<StarterItem[]>(() => [
    {
      key: 'pill-job',
      icon: TriangleAlert,
      title: t('aiChat.starterJobTitle'),
      desc: t('aiChat.starterJobDesc'),
      prompt: t('aiChat.starterJobPrompt'),
    },
    {
      key: 'pill-trace',
      icon: GitBranch,
      title: t('aiChat.starterTraceTitle'),
      desc: t('aiChat.starterTraceDesc'),
      prompt: t('aiChat.starterTracePrompt'),
    },
    {
      key: 'pill-window',
      icon: Clock,
      title: t('aiChat.starterWindowTitle'),
      desc: t('aiChat.starterWindowDesc'),
      prompt: t('aiChat.starterWindowPrompt'),
    },
  ])

  const starters = computed<StarterItem[]>(() => {
    const items: StarterItem[] = [...sceneStarters()]
    if (!items.length && props.pageLabel) {
      items.push({
        key: 'page',
        icon: Compass,
        title: t('aiChat.starterPageTitle', { page: props.pageLabel }),
        desc: t('aiChat.starterPageDesc'),
        prompt: t('aiChat.starterPagePrompt', { page: props.pageLabel }),
      })
    }
    // 所有业务页面均提供一张「本页怎么用」定向指引卡，契合「使用助手 + 排查故障助手」双定位
    if (props.pageLabel && items.length < 3) {
      items.push({
        key: 'page-usage',
        icon: BookOpen,
        title: t('aiChat.starterPageUsageTitle', { page: props.pageLabel }),
        desc: t('aiChat.starterPageUsageDesc'),
        prompt: t('aiChat.starterPageUsagePrompt', { page: props.pageLabel }),
      })
    }
    const defaults: StarterItem[] = [
      {
        key: 'today',
        icon: Activity,
        title: t('aiChat.starterTodayTitle'),
        desc: t('aiChat.starterTodayDesc'),
        prompt: t('aiChat.starterTodayPrompt'),
      },
      {
        key: 'job',
        icon: TriangleAlert,
        title: t('aiChat.starterJobTitle'),
        desc: t('aiChat.starterJobDesc'),
        prompt: t('aiChat.starterJobPrompt'),
      },
      {
        key: 'trace',
        icon: GitBranch,
        title: t('aiChat.starterTraceTitle'),
        desc: t('aiChat.starterTraceDesc'),
        prompt: t('aiChat.starterTracePrompt'),
      },
      {
        key: 'window',
        icon: Clock,
        title: t('aiChat.starterWindowTitle'),
        desc: t('aiChat.starterWindowDesc'),
        prompt: t('aiChat.starterWindowPrompt'),
      },
    ]
    if (props.pageOnly) {
      return items.slice(0, 3)
    }
    const seenKeys = new Set(items.map((item) => item.key))
    const seenTitles = new Set(items.map((item) => item.title))
    for (const fallback of defaults) {
      if (!seenKeys.has(fallback.key) && !seenTitles.has(fallback.title)) {
        items.push(fallback)
        seenKeys.add(fallback.key)
        seenTitles.add(fallback.title)
      }
    }
    if (props.mobile) return items.slice(0, 3)
    return props.compact ? items.slice(0, 3) : items.slice(0, 4)
  })
</script>

<style scoped>
  .ai-welcome {
    display: grid;
    gap: 20px;
    align-content: center;
    width: 100%;
    max-width: 720px;
    margin: auto;
    padding: 20px 8px;
  }

  .ai-welcome--deck {
    max-width: 660px;
    gap: 18px;
    padding: 12px 8px 16px;
  }

  .ai-welcome--compact {
    gap: 14px;
    padding: 12px 2px;
  }

  .ai-welcome--page-only {
    max-width: none;
    margin: 0;
    align-content: start;
    gap: 10px;
    padding: 2px 0 8px;
  }

  .ai-welcome--page-only .ai-welcome__grid {
    grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  }

  .ai-welcome__section-label {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-tertiary);
    padding-left: 2px;
  }

  .ai-welcome__hero {
    display: grid;
    justify-items: center;
    text-align: center;
    gap: 8px;
  }

  .ai-welcome__heading-group {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
  }

  .ai-welcome__emblem {
    flex: 0 0 auto;
  }

  .ai-welcome__title {
    margin: 0;
    font-size: var(--font-size-xl);
    font-weight: 600;
    letter-spacing: -0.015em;
    color: var(--color-text-primary);
  }

  .ai-welcome--compact .ai-welcome__title {
    font-size: var(--font-size-lg);
  }

  /* 仅在存在异常/待处理项时展示克制状态胶囊，运行平稳时静默不打扰 */
  .ai-welcome__pulse {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 2px 10px;
    border-radius: var(--radius-pill);
    font-size: 11.5px;
    font-weight: 500;
    --pulse-accent: var(--color-warning);
    color: var(--color-text-secondary);
    background: color-mix(in srgb, var(--pulse-accent) 7%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--pulse-accent) 22%, var(--color-border-light));
  }

  .ai-welcome__pulse.is-warning {
    --pulse-accent: var(--color-warning);
  }

  .ai-welcome__pulse.is-danger {
    --pulse-accent: var(--color-danger);
    color: var(--color-danger-text);
  }

  .ai-welcome__pulse-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--pulse-accent);
  }

  .ai-welcome__subtitle {
    margin: 0;
    max-width: 540px;
    font-size: var(--font-size-sm);
    line-height: 1.55;
    color: var(--color-text-secondary);
    text-wrap: balance;
  }

  /* ── 物理层叠卡组（固定 DOM 顺序 + 丝滑深度过渡，不重排节点避免闪跳） ── */
  .ai-deck {
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 100%;
  }

  .ai-deck__stage {
    position: relative;
    display: grid;
    width: 100%;
    padding-bottom: 20px;
  }

  .ai-deck__stage.is-single {
    padding-bottom: 0;
  }

  .ai-deck-card {
    grid-area: 1 / 1;
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    padding: 16px 18px;
    border-radius: 14px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    text-align: left;
    cursor: pointer;
    transform-origin: center bottom;
    will-change: transform, opacity;
    transition:
      transform 320ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 260ms cubic-bezier(0.22, 1, 0.36, 1),
      border-color 220ms var(--motion-ease-standard),
      box-shadow 260ms var(--motion-ease-standard),
      background-color 220ms var(--motion-ease-standard);
  }

  .ai-deck-card > * {
    transition: opacity 200ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .ai-deck-card.is-depth-0 {
    z-index: 3;
    transform: translate3d(0, 0, 0) scale(1);
    opacity: 1;
    box-shadow: var(--shadow-surface);
  }

  .ai-deck-card.is-depth-0.is-danger {
    border-color: color-mix(in srgb, var(--color-danger) 28%, var(--color-border-light));
  }

  .ai-deck-card.is-depth-0.is-warning {
    border-color: color-mix(in srgb, var(--color-warning) 28%, var(--color-border-light));
  }

  .ai-deck-card.is-depth-0:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border-light));
    box-shadow: var(--shadow-surface-hover);
  }

  .ai-deck-card:not(.is-front) > * {
    opacity: 0;
    pointer-events: none;
  }

  .ai-deck-card.is-depth-1 {
    z-index: 2;
    transform: translate3d(0, 10px, 0) scale(0.968);
    opacity: 0.92;
    border-color: var(--color-border);
    background: color-mix(in srgb, var(--color-bg-subtle) 55%, var(--color-bg-card));
  }

  .ai-deck-card.is-depth-1:hover {
    opacity: 1;
    transform: translate3d(0, 12px, 0) scale(0.974);
  }

  .ai-deck-card.is-depth-2 {
    z-index: 1;
    transform: translate3d(0, 19px, 0) scale(0.936);
    opacity: 0.62;
    border-color: var(--color-border);
    background: color-mix(in srgb, var(--color-bg-subtle) 82%, var(--color-bg-card));
  }

  .ai-deck-card.is-depth-hidden {
    z-index: 0;
    transform: translate3d(0, 24px, 0) scale(0.9);
    opacity: 0;
    pointer-events: none;
  }

  .ai-deck-card:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-deck-card__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .ai-deck-card__tags {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .ai-deck-card__severity {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    font-size: 11.5px;
    font-weight: 550;
    --sev-color: var(--color-text-secondary);
    color: var(--sev-color);
    background: var(--surface-recessed);
    border: 1px solid var(--color-border-light);
  }

  .ai-deck-card__severity.is-danger {
    --sev-color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 9%, var(--color-bg-card));
    border-color: color-mix(in srgb, var(--color-danger) 24%, var(--color-border-light));
  }

  .ai-deck-card__severity.is-warning {
    --sev-color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 9%, var(--color-bg-card));
    border-color: color-mix(in srgb, var(--color-warning) 24%, var(--color-border-light));
  }

  .ai-deck-card__severity.is-healthy {
    --sev-color: var(--color-text-secondary);
  }

  .ai-deck-card__metric {
    padding: 2px 8px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-size: 11.5px;
    font-weight: 550;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
  }

  .ai-deck-card__cta {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
    font-weight: 550;
    color: var(--color-primary-text);
    opacity: 0.85;
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-deck-card.is-depth-0:hover .ai-deck-card__cta {
    opacity: 1;
    transform: translateX(2px);
  }

  .ai-deck-card__body {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .ai-deck-card__title {
    font-size: 15px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.35;
  }

  .ai-deck-card__desc {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    line-height: 1.5;
  }

  .ai-deck__controls {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  .ai-deck__nav-btn {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 7px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-deck__nav-btn:hover {
    color: var(--color-text-primary);
    background: var(--surface-recessed);
  }

  .ai-deck__dots {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .ai-deck__dot {
    width: 6px;
    height: 6px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: var(--color-border);
    cursor: pointer;
    transition:
      width var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-deck__dot.is-active {
    width: 18px;
    background: var(--color-primary);
  }

  .ai-deck__counter {
    font-size: 11.5px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary);
    min-width: 30px;
    text-align: center;
  }

  /* ── 底部单行快捷胶囊 ── */
  .ai-quick-pills {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .ai-quick-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 60%, var(--color-bg-card));
    color: var(--color-text-secondary);
    font: inherit;
    font-size: var(--font-size-xs);
    font-weight: 500;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-quick-pill:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border-light));
    color: var(--color-text-primary);
    background: var(--color-primary-soft);
  }

  .ai-quick-pill:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-quick-pill__icon {
    color: var(--color-primary-text);
    flex-shrink: 0;
  }

  .ai-quick-pill__label {
    white-space: nowrap;
  }

  /* ── 抽屉紧凑 / 移动端回退卡片 ── */
  .ai-welcome__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .ai-welcome--compact .ai-welcome__grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }

  .ai-starter-card {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    padding: 12px 14px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    text-align: left;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-starter-card:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
    background: color-mix(in srgb, var(--color-primary-soft) 55%, var(--color-bg-card));
    box-shadow: var(--shadow-sm);
  }

  .ai-starter-card:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-starter-card__icon {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex: none;
    border-radius: var(--radius-control);
    background: var(--surface-recessed);
    color: var(--color-primary-text);
  }

  .ai-starter-card__copy {
    display: grid;
    gap: 3px;
    min-width: 0;
  }

  .ai-starter-card__title {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.35;
  }

  .ai-starter-card__desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    line-height: 1.45;
    text-wrap: pretty;
  }

  /* 手机端对标 Claude / ChatGPT App：顶部留白居中问候 + 底部拇指区横向可滑动快捷提问胶囊 */
  .ai-welcome--mobile {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    flex: 1 0 auto;
    min-height: 100%;
    padding: 28px 0 4px;
    gap: 20px;
  }

  .ai-welcome--mobile .ai-welcome__hero {
    margin: auto 0;
    padding: 0 12px;
  }

  .ai-welcome--mobile .ai-welcome__emblem {
    width: 44px;
    height: 44px;
    border-radius: 14px;
  }

  .ai-welcome--mobile .ai-welcome__grid {
    display: flex;
    flex-wrap: nowrap;
    gap: 8px;
    overflow-x: auto;
    scroll-snap-type: x proximity;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    padding: 2px 2px 4px;
  }

  .ai-welcome--mobile .ai-welcome__grid::-webkit-scrollbar {
    display: none;
  }

  .ai-welcome--mobile .ai-starter-card {
    flex: 0 0 auto;
    width: auto;
    max-width: 230px;
    align-items: center;
    padding: 9px 13px;
    border-radius: 16px;
    background: var(--surface-recessed);
    scroll-snap-align: start;
  }

  .ai-welcome--mobile .ai-starter-card:active {
    transform: scale(0.97);
  }

  .ai-welcome--mobile .ai-starter-card__icon {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--color-bg-card);
  }

  @media (prefers-reduced-motion: reduce) {
    .ai-deck-card,
    .ai-deck-card > *,
    .ai-deck__dot {
      transition: none;
    }
  }

  @media (max-height: 760px) {
    .ai-welcome--deck {
      gap: 10px;
      padding: 4px 6px 8px;
    }

    .ai-welcome--deck .ai-welcome__hero {
      gap: 5px;
    }

    .ai-welcome--deck .ai-deck {
      gap: 8px;
    }

    .ai-welcome--deck .ai-deck__stage {
      padding-bottom: 14px;
    }

    .ai-welcome--deck .ai-deck-card {
      padding: 11px 14px;
      gap: 6px;
    }
  }

  @media (max-width: 720px) {
    .ai-welcome:not(.ai-welcome--mobile) .ai-welcome__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

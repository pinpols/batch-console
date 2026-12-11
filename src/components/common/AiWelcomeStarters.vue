<template>
  <section
    class="ai-welcome"
    :class="{ 'ai-welcome--compact': compact, 'ai-welcome--mobile': mobile }"
  >
    <div class="ai-welcome__hero">
      <div class="ai-welcome__emblem" aria-hidden="true">
        <Sparkles :size="mobile ? 20 : compact ? 18 : 22" />
      </div>
      <h2 class="ai-welcome__title">
        {{ compact ? t('aiChat.welcomeDrawerTitle') : t('aiChat.welcomeTitle') }}
      </h2>
      <p class="ai-welcome__subtitle">
        {{ subtitleText }}
      </p>
    </div>

    <div class="ai-welcome__grid">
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
   * 空会话欢迎态与快捷提问卡片（点击仅填入并聚焦输入框，不自动扣减模型配额）。
   */
  import { computed, type Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    Activity,
    AlertTriangle,
    Clock,
    Compass,
    FileWarning,
    GitBranch,
    Sparkles,
  } from '@lucide/vue'
  import type { AiGuideScene } from '@/utils/aiPageContext'

  interface StarterItem {
    key: string
    icon: Component
    title: string
    desc: string
    prompt: string
  }

  const props = withDefaults(
    defineProps<{
      compact?: boolean
      mobile?: boolean
      pageLabel?: string
      scene?: AiGuideScene
      runId?: number
    }>(),
    { compact: false, mobile: false, pageLabel: '', scene: undefined, runId: undefined },
  )

  const emit = defineEmits<{ select: [prompt: string] }>()
  const { t } = useI18n({ useScope: 'global' })

  const subtitleText = computed(() => {
    if (props.scene === 'workflow-run' && props.runId) {
      return t('aiChat.welcomeWorkflowRunSubtitle', { id: props.runId })
    }
    return props.compact ? t('aiChat.welcomeDrawerSubtitle') : t('aiChat.welcomeSubtitle')
  })

  function sceneStarters(): StarterItem[] {
    switch (props.scene) {
      case 'workflow-run': {
        const idText = props.runId ? `#${props.runId}` : ''
        return [
          {
            key: 'wf-why',
            icon: AlertTriangle,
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
            icon: AlertTriangle,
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
      default:
        return []
    }
  }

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
        icon: AlertTriangle,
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
    const seen = new Set(items.map((item) => item.key))
    for (const fallback of defaults) {
      if (!seen.has(fallback.key)) items.push(fallback)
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

  .ai-welcome--compact {
    gap: 14px;
    padding: 12px 2px;
  }

  .ai-welcome__hero {
    display: grid;
    justify-items: center;
    text-align: center;
    gap: 8px;
  }

  .ai-welcome__emblem {
    display: inline-grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 14px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .ai-welcome--compact .ai-welcome__emblem {
    width: 36px;
    height: 36px;
    border-radius: 11px;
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

  .ai-welcome__subtitle {
    margin: 0;
    max-width: 520px;
    font-size: var(--font-size-sm);
    line-height: 1.55;
    color: var(--color-text-secondary);
  }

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

  @media (max-width: 720px) {
    .ai-welcome:not(.ai-welcome--mobile) .ai-welcome__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

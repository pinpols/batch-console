<template>
  <div v-if="visibleSteps.length" class="ai-stream-steps" :class="{ 'is-streaming': streaming }">
    <template v-if="streaming">
      <div class="ai-stream-steps__live" role="status" aria-live="polite">
        <span class="ai-stream-steps__pulse" aria-hidden="true" />
        <span class="ai-stream-steps__live-text">{{ stepLabel(currentStep) }}</span>
        <span v-if="elapsedLabel" class="ai-stream-steps__elapsed">{{ elapsedLabel }}</span>
      </div>
      <ul v-if="completedLiveSteps.length" class="ai-stream-steps__list">
        <li
          v-for="(item, idx) in completedLiveSteps"
          :key="`${item.phase}-${item.step}-${idx}`"
          class="ai-stream-steps__item is-done"
        >
          <Check :size="12" aria-hidden="true" />
          <span>{{ stepLabel(item) }}</span>
        </li>
      </ul>
    </template>

    <template v-else-if="realSteps.length">
      <button
        type="button"
        class="ai-stream-steps__toggle"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <CheckCircle2 :size="13" aria-hidden="true" />
        <span>{{ t('aiChat.stepsSummary', { count: realSteps.length }) }}</span>
        <span v-if="elapsedLabel" class="ai-stream-steps__elapsed">{{ elapsedLabel }}</span>
        <ChevronDown :size="13" :class="{ 'is-open': expanded }" aria-hidden="true" />
      </button>
      <ul v-if="expanded" class="ai-stream-steps__list">
        <li
          v-for="(item, idx) in realSteps"
          :key="`${item.phase}-${item.step}-${idx}`"
          class="ai-stream-steps__item is-done"
        >
          <Check :size="12" aria-hidden="true" />
          <span>{{ stepLabel(item) }}</span>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, CheckCircle2, ChevronDown } from '@lucide/vue'
  import type { AiStreamStatusEvent } from '@/api/aiStream'

  const props = withDefaults(
    defineProps<{
      steps: AiStreamStatusEvent[]
      streaming?: boolean
    }>(),
    { streaming: false },
  )

  const { t, te } = useI18n({ useScope: 'global' })
  const expanded = ref(false)
  const elapsedMs = ref(0)
  let startedAtMs: number | null = null
  let timer: ReturnType<typeof setInterval> | null = null

  function clearTimer() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  watch(
    () => props.streaming,
    (active) => {
      if (active) {
        startedAtMs = Date.now()
        elapsedMs.value = 0
        clearTimer()
        timer = setInterval(() => {
          if (startedAtMs !== null) {
            elapsedMs.value = Date.now() - startedAtMs
          }
        }, 200)
      } else {
        if (startedAtMs !== null) {
          elapsedMs.value = Date.now() - startedAtMs
          startedAtMs = null
        }
        clearTimer()
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(clearTimer)

  const elapsedLabel = computed(() => {
    if (elapsedMs.value < 300) return ''
    return t('aiChat.stepsElapsed', { seconds: (elapsedMs.value / 1000).toFixed(1) })
  })

  const realSteps = computed(() => props.steps.filter((item) => item.phase !== 'CONNECTING'))
  const visibleSteps = computed(() => (props.streaming ? props.steps : realSteps.value))
  const currentStep = computed(() => props.steps[props.steps.length - 1])
  const completedLiveSteps = computed(() =>
    props.steps.slice(0, -1).filter((item) => item.phase !== 'CONNECTING'),
  )

  function stepLabel(step: AiStreamStatusEvent | undefined): string {
    if (!step) return t('aiChat.step.connecting')
    if (step.step === 'resolveObjectContext' && step.targetType && step.targetId) {
      const targetKey = `aiChat.stepTarget.${step.targetType}`
      const targetName = te(targetKey) ? t(targetKey) : step.targetType
      return t('aiChat.step.resolveObjectContext', { target: targetName, id: step.targetId })
    }
    const key = `aiChat.step.${step.step}`
    if (te(key)) {
      return step.targetId ? t(key, { id: step.targetId }) : t(key)
    }
    return t('aiChat.step.generatingAnswer')
  }
</script>

<style scoped>
  .ai-stream-steps {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: var(--space-xs);
  }

  .ai-stream-steps__live {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 10px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
    font-size: var(--font-size-xs);
    color: var(--color-text-primary);
    width: fit-content;
    max-width: 100%;
  }

  .ai-stream-steps__pulse {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: none;
    background: var(--color-primary);
    animation: ai-step-pulse 1.3s ease-in-out infinite;
  }

  .ai-stream-steps__live-text {
    font-weight: 500;
  }

  .ai-stream-steps__elapsed {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .ai-stream-steps__toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: fit-content;
    padding: 3px 9px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-stream-steps__toggle:hover {
    border-color: var(--color-primary);
    color: var(--color-primary-text);
  }

  .ai-stream-steps__toggle:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-stream-steps__toggle .is-open {
    transform: rotate(180deg);
  }

  .ai-stream-steps__list {
    list-style: none;
    margin: 0;
    padding: 4px 10px;
    border-left: 2px solid var(--color-border-light);
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .ai-stream-steps__item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .ai-stream-steps__item.is-done {
    color: var(--color-text-secondary);
  }

  @keyframes ai-step-pulse {
    0%,
    100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.4;
      transform: scale(0.8);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ai-stream-steps__pulse {
      animation: none;
    }
  }
</style>

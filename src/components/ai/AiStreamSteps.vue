<template>
  <div v-if="shouldRender" class="ai-stream-steps" :class="`is-${runState}`">
    <!-- 等待首字输出阶段：Claude 风格流光进行态 + 实时已完结步骤时间线 -->
    <template v-if="isWaiting">
      <div class="ai-stream-steps__live" role="status" aria-live="polite">
        <span class="ai-stream-steps__beacon" aria-hidden="true">
          <span class="ai-stream-steps__beacon-ring" />
          <span class="ai-stream-steps__beacon-core" />
        </span>
        <span class="ai-stream-steps__live-text">{{ activeStepLabel(currentStep) }}</span>
        <span v-if="elapsedText" class="ai-stream-steps__elapsed">
          <Timer :size="11" class="ai-stream-steps__timer-ico" aria-hidden="true" />
          <span>{{ elapsedText }}</span>
        </span>
      </div>
      <ul v-if="completedLiveSteps.length" class="ai-stream-steps__timeline">
        <li
          v-for="(item, idx) in completedLiveSteps"
          :key="`${item.phase}-${item.step}-${idx}`"
          class="ai-stream-steps__node is-done"
        >
          <span class="ai-stream-steps__node-dot" aria-hidden="true">
            <Check :size="10" />
          </span>
          <span class="ai-stream-steps__node-label">{{ completedStepLabel(item) }}</span>
        </li>
      </ul>
      <div class="ai-stream-steps__skeleton" aria-hidden="true">
        <span class="ai-stream-steps__skel-line is-long" />
        <span class="ai-stream-steps__skel-line is-short" />
      </div>
    </template>

    <!-- 正文流式生成中 / 已完成 / 用户已终止 / 失败：统一可折叠 Claude 风格状态胶囊与步骤轨道 -->
    <template v-else-if="realSteps.length">
      <button
        type="button"
        class="ai-stream-steps__toggle"
        :class="`is-${runState}`"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        <span v-if="runState === 'running'" class="ai-stream-steps__beacon" aria-hidden="true">
          <span class="ai-stream-steps__beacon-ring" />
          <span class="ai-stream-steps__beacon-core" />
        </span>
        <CircleCheck
          v-else-if="runState === 'done'"
          :size="13"
          class="ai-stream-steps__state-ico"
          aria-hidden="true"
        />
        <Square
          v-else-if="runState === 'stopped'"
          :size="11"
          class="ai-stream-steps__state-ico"
          aria-hidden="true"
        />
        <CircleX v-else :size="13" class="ai-stream-steps__state-ico" aria-hidden="true" />
        <span :class="{ 'ai-stream-steps__live-text': runState === 'running' }">
          {{ summaryLabel }}
        </span>
        <span v-if="elapsedText" class="ai-stream-steps__toggle-time">
          <Timer :size="11" class="ai-stream-steps__timer-ico" aria-hidden="true" />
          <span>{{ elapsedText }}</span>
        </span>
        <ChevronDown
          :size="13"
          class="ai-stream-steps__chevron"
          :class="{ 'is-open': expanded }"
          aria-hidden="true"
        />
      </button>

      <ul v-if="expanded" class="ai-stream-steps__timeline">
        <li
          v-for="(item, idx) in realSteps"
          :key="`${item.phase}-${item.step}-${idx}`"
          class="ai-stream-steps__node"
          :class="`is-${stepNodeState(idx)}`"
        >
          <span class="ai-stream-steps__node-dot" aria-hidden="true">
            <Loader2
              v-if="stepNodeState(idx) === 'running'"
              :size="10"
              class="ai-stream-steps__spin"
            />
            <Square v-else-if="stepNodeState(idx) === 'stopped'" :size="8" />
            <X v-else-if="stepNodeState(idx) === 'failed'" :size="10" />
            <Check v-else :size="10" />
          </span>
          <span class="ai-stream-steps__node-label">
            {{
              stepNodeState(idx) === 'running' ? activeStepLabel(item) : completedStepLabel(item)
            }}
          </span>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, CircleCheck, ChevronDown, Loader2, Square, Timer, X, CircleX } from '@lucide/vue'
  import type { AiStreamStatusEvent } from '@/api/aiStream'

  type RunState = 'running' | 'done' | 'stopped' | 'failed'

  const props = withDefaults(
    defineProps<{
      steps: AiStreamStatusEvent[]
      streaming?: boolean
      hasContent?: boolean
      failed?: boolean
      stoppedByUser?: boolean
      startedAt?: number
    }>(),
    { streaming: false, hasContent: false, failed: false, stoppedByUser: false },
  )

  const { t, te } = useI18n({ useScope: 'global' })
  const expanded = ref(true)
  const elapsedMs = ref(0)
  let startedAt = 0
  let timer: ReturnType<typeof setInterval> | null = null

  const runState = computed<RunState>(() => {
    if (props.stoppedByUser) return 'stopped'
    if (props.failed) return 'failed'
    if (props.streaming) return 'running'
    return 'done'
  })

  const isWaiting = computed(() => runState.value === 'running' && !props.hasContent)
  const realSteps = computed(() => props.steps.filter((item) => item.phase !== 'CONNECTING'))
  const shouldRender = computed(() => isWaiting.value || realSteps.value.length > 0)
  const currentStep = computed(() => props.steps[props.steps.length - 1])
  const completedLiveSteps = computed(() =>
    props.steps.slice(0, -1).filter((item) => item.phase !== 'CONNECTING'),
  )

  const elapsedText = computed(() => {
    if (elapsedMs.value < 500) return ''
    return `${(elapsedMs.value / 1000).toFixed(1)}s`
  })

  const summaryLabel = computed(() => {
    const count = realSteps.value.length
    switch (runState.value) {
      case 'running':
        return t('aiChat.stepsGenerating', { count })
      case 'stopped':
        return t('aiChat.stepsStopped', { count })
      case 'failed':
        return t('aiChat.stepsFailed', { count })
      default:
        return t('aiChat.stepsSummary', { count })
    }
  })

  function stepNodeState(index: number): RunState {
    const isLast = index === realSteps.value.length - 1
    if (!isLast) return 'done'
    if (runState.value === 'stopped') return 'stopped'
    if (runState.value === 'failed') return 'failed'
    if (runState.value === 'running' && !props.hasContent) return 'running'
    return 'done'
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  watch(
    () => runState.value === 'running',
    (running) => {
      if (running) {
        if (!startedAt) startedAt = props.startedAt || Date.now()
        elapsedMs.value = Math.max(0, Date.now() - startedAt)
        stopTimer()
        timer = setInterval(() => {
          elapsedMs.value = Date.now() - startedAt
        }, 200)
      } else {
        if (startedAt) {
          elapsedMs.value = Math.max(elapsedMs.value, Date.now() - startedAt)
        }
        stopTimer()
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(stopTimer)

  function activeStepLabel(step: AiStreamStatusEvent | undefined): string {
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

  // 已完结步骤自动转为完成态措辞，避免出现“✓ 正在检索...”的时态割裂
  function completedStepLabel(step: AiStreamStatusEvent | undefined): string {
    const raw = activeStepLabel(step)
      .replace(/(?:\.{3}|…)+$/, '')
      .trim()
    if (raw.startsWith('正在')) {
      return `已${raw.slice(2)}`
    }
    if (raw.includes('正在整理回答')) {
      return raw.replace('，正在整理回答', '并开始生成回答')
    }
    return raw
  }
</script>

<style scoped>
  .ai-stream-steps {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 4px;
  }

  .ai-stream-steps__live {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 2px 0;
    font-size: var(--font-size-sm);
    width: fit-content;
    max-width: 100%;
  }

  .ai-stream-steps__beacon {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 12px;
    height: 12px;
    flex: none;
  }

  .ai-stream-steps__beacon-ring {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: color-mix(in srgb, var(--color-primary) 28%, transparent);
    animation: live-beacon-ring 1.8s var(--motion-ease-standard) infinite;
  }

  .ai-stream-steps__beacon-core {
    position: relative;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-primary);
    animation: live-beacon-core 1.8s var(--motion-ease-standard) infinite;
  }

  .ai-stream-steps__live-text {
    font-weight: 500;
    color: var(--color-text-secondary);
    background: linear-gradient(
      90deg,
      var(--color-text-tertiary) 0%,
      var(--color-text-primary) 45%,
      var(--color-text-tertiary) 90%
    );
    background-size: 220% 100%;
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: ai-text-shimmer 2s linear infinite;
  }

  .ai-stream-steps__elapsed {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    border: 1px solid color-mix(in srgb, var(--color-border-light) 80%, transparent);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary);
    flex: none;
  }

  .ai-stream-steps__timer-ico {
    flex: none;
    opacity: 0.78;
  }

  .ai-stream-steps__skeleton {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding-top: 2px;
    max-width: 340px;
  }

  .ai-stream-steps__skel-line {
    display: block;
    height: 8px;
    border-radius: 999px;
    background: linear-gradient(
      90deg,
      var(--color-bg-subtle) 0%,
      color-mix(in srgb, var(--color-border-light) 78%, var(--color-bg-card)) 50%,
      var(--color-bg-subtle) 100%
    );
    background-size: 200% 100%;
    animation: ai-text-shimmer 1.8s ease-in-out infinite;
  }

  .ai-stream-steps__skel-line.is-long {
    width: 82%;
  }

  .ai-stream-steps__skel-line.is-short {
    width: 54%;
  }

  .ai-stream-steps__toggle {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    width: fit-content;
    height: 26px;
    padding: 0 10px;
    border-radius: var(--radius-pill);
    border: 1px solid color-mix(in srgb, var(--color-border-light) 90%, transparent);
    background: color-mix(in srgb, var(--surface-recessed) 66%, var(--color-bg-card));
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-stream-steps__toggle.is-running {
    border-color: color-mix(in srgb, var(--color-primary) 26%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary-soft) 55%, var(--color-bg-card));
  }

  .ai-stream-steps__toggle.is-done .ai-stream-steps__state-ico {
    color: var(--color-success);
  }

  .ai-stream-steps__toggle.is-stopped {
    color: var(--color-text-secondary);
  }

  .ai-stream-steps__toggle.is-stopped .ai-stream-steps__state-ico {
    color: var(--color-text-tertiary);
  }

  .ai-stream-steps__toggle.is-failed {
    border-color: color-mix(in srgb, var(--color-danger) 28%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger-light) 55%, var(--color-bg-card));
    color: var(--color-danger-text);
  }

  .ai-stream-steps__toggle.is-failed .ai-stream-steps__state-ico {
    color: var(--color-danger);
  }

  .ai-stream-steps__toggle:hover {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border-light));
    color: var(--color-text-primary);
  }

  .ai-stream-steps__toggle:focus {
    outline: none; /* focus-ring-override: 焦点环在紧随的 :focus-visible 规则统一提供 */
  }

  .ai-stream-steps__toggle:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-stream-steps__toggle-time {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-tertiary);
  }

  .ai-stream-steps__chevron {
    color: var(--color-text-tertiary);
    transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-stream-steps__chevron.is-open {
    transform: rotate(180deg);
  }

  /* ── Claude 风格垂直连接步骤时间线 ── */
  .ai-stream-steps__timeline {
    list-style: none;
    margin: 2px 0 2px 4px;
    padding: 2px 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ai-stream-steps__node {
    position: relative;
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    line-height: 1.45;
    color: var(--color-text-secondary);
  }

  .ai-stream-steps__node:not(:last-child)::before {
    content: '';
    position: absolute;
    left: 7.5px;
    top: 17px;
    bottom: -7px;
    width: 1px;
    background: color-mix(in srgb, var(--color-border) 68%, transparent);
  }

  .ai-stream-steps__node-dot {
    position: relative;
    z-index: 1;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    flex: none;
    display: inline-grid;
    place-items: center;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-tertiary);
  }

  .ai-stream-steps__node.is-done .ai-stream-steps__node-dot {
    border-color: color-mix(in srgb, var(--color-success) 32%, transparent);
    background: color-mix(in srgb, var(--color-success-light) 75%, var(--color-bg-card));
    color: var(--color-success);
  }

  .ai-stream-steps__node.is-running .ai-stream-steps__node-dot {
    border-color: color-mix(in srgb, var(--color-primary) 36%, transparent);
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  .ai-stream-steps__node.is-running .ai-stream-steps__node-label {
    color: var(--color-text-primary);
    font-weight: 500;
  }

  .ai-stream-steps__node.is-stopped .ai-stream-steps__node-dot {
    border-color: var(--color-border);
    background: var(--surface-recessed);
    color: var(--color-text-tertiary);
  }

  .ai-stream-steps__node.is-failed .ai-stream-steps__node-dot {
    border-color: color-mix(in srgb, var(--color-danger) 36%, transparent);
    background: var(--color-danger-light);
    color: var(--color-danger);
  }

  .ai-stream-steps__node.is-failed .ai-stream-steps__node-label {
    color: var(--color-danger-text);
  }

  .ai-stream-steps__spin {
    animation: ai-step-spin 1s linear infinite;
  }

  @keyframes ai-step-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes ai-text-shimmer {
    0% {
      background-position: 100% 0;
    }

    100% {
      background-position: -100% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ai-stream-steps__beacon-ring,
    .ai-stream-steps__beacon-core,
    .ai-stream-steps__live-text,
    .ai-stream-steps__skel-line,
    .ai-stream-steps__spin {
      animation: none;
    }

    .ai-stream-steps__live-text {
      background: none;
      -webkit-text-fill-color: currentColor;
    }
  }
</style>

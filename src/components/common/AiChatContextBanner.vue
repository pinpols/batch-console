<template>
  <div v-if="reference || sourcePath" class="ai-chat-context">
    <div class="ai-chat-context__bar">
      <div class="ai-chat-context__info">
        <span class="ai-chat-context__badge" :class="`is-${referenceTone}`">
          <component
            :is="referenceIcon"
            :size="13"
            class="ai-chat-context__icon"
            aria-hidden="true"
          />
          <span class="ai-chat-context__label">{{ displayLabel }}</span>
        </span>
      </div>
      <div class="ai-chat-context__actions">
        <button
          v-if="hasDiagnosis"
          type="button"
          class="ai-chat-context__diag-toggle"
          :class="[`is-${diagnosisTone}`, { 'is-open': diagnosisOpen }]"
          :aria-expanded="diagnosisOpen"
          :title="diagnosisOpen ? t('aiPanel.collapseDiagnosis') : t('aiPanel.expandDiagnosis')"
          @click="emit('toggle-diagnosis')"
        >
          <span class="ai-chat-context__diag-dot" aria-hidden="true" />
          <span>
            {{ diagnosisOpen ? t('aiPanel.collapseDiagnosis') : t('aiPanel.expandDiagnosis') }}
          </span>
          <ChevronDown
            :size="13"
            class="ai-chat-context__diag-chevron"
            :class="{ 'is-open': diagnosisOpen }"
            aria-hidden="true"
          />
        </button>
        <el-tooltip
          v-if="targetRoute"
          :content="t('aiPanel.openTargetObject')"
          :trigger-keys="[]"
          placement="bottom"
        >
          <button
            type="button"
            class="ai-chat-context__icon-btn is-primary"
            :aria-label="t('aiPanel.openTargetObject')"
            @click="emit('navigate', targetRoute)"
          >
            <ArrowUpRight :size="14" aria-hidden="true" />
          </button>
        </el-tooltip>
        <el-tooltip
          v-if="sourcePath && sourcePath !== targetRoute"
          :content="t('aiPanel.backToSourcePage')"
          :trigger-keys="[]"
          placement="bottom"
        >
          <button
            type="button"
            class="ai-chat-context__icon-btn"
            :aria-label="t('aiPanel.backToSourcePage')"
            @click="emit('navigate', sourcePath)"
          >
            <ArrowLeft :size="14" aria-hidden="true" />
          </button>
        </el-tooltip>
        <el-tooltip :content="t('common.close')" :trigger-keys="[]" placement="bottom">
          <button
            type="button"
            class="ai-chat-context__icon-btn"
            :aria-label="t('common.close')"
            @click="emit('clear')"
          >
            <X :size="14" aria-hidden="true" />
          </button>
        </el-tooltip>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    AlertTriangle,
    ArrowLeft,
    ArrowUpRight,
    BellRing,
    ChevronDown,
    Compass,
    Cpu,
    FileCode2,
    FileText,
    GitBranch,
    Inbox,
    Layers,
    Server,
    SlidersHorizontal,
    Stamp,
    X,
  } from '@lucide/vue'
  import { resolveAiReferenceRoute, type AiObjectReference } from '@/stores/aiAssistant'
  import type { LinkedDiagnosisTone } from '@/composables/useAiLinkedDiagnosis'

  const props = withDefaults(
    defineProps<{
      reference: AiObjectReference | null
      sourcePath?: string
      sourceLabel?: string
      hasDiagnosis?: boolean
      diagnosisOpen?: boolean
      diagnosisTone?: LinkedDiagnosisTone
    }>(),
    {
      hasDiagnosis: false,
      diagnosisOpen: false,
      diagnosisTone: 'ok',
    },
  )

  const emit = defineEmits<{
    navigate: [to: string]
    'toggle-diagnosis': []
    clear: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const targetRoute = computed(() => resolveAiReferenceRoute(props.reference, false))

  const displayLabel = computed(
    () => props.reference?.label || props.sourceLabel || props.sourcePath || '',
  )

  const referenceIcon = computed(() => {
    switch (props.reference?.objectType) {
      case 'WORKFLOW_RUN':
        return GitBranch
      case 'JOB_INSTANCE':
        return Cpu
      case 'DEAD_LETTER':
        return AlertTriangle
      case 'ALERT':
        return BellRing
      case 'FILE':
        return FileText
      case 'OUTBOX':
        return Inbox
      case 'JOB_DEFINITION':
        return SlidersHorizontal
      case 'APPROVAL':
        return Stamp
      case 'WORKER':
        return Server
      case 'QUEUE':
        return Layers
      case 'FILE_TEMPLATE':
        return FileCode2
      default:
        return Compass
    }
  })

  const referenceTone = computed<'danger' | 'primary'>(() =>
    props.reference?.objectType === 'DEAD_LETTER' || props.reference?.objectType === 'ALERT'
      ? 'danger'
      : 'primary',
  )
</script>

<style scoped>
  .ai-chat-context {
    flex: none;
    padding: 6px 16px;
    border-bottom: 1px solid color-mix(in srgb, var(--color-border-light) 85%, transparent);
    background: color-mix(in srgb, var(--surface-recessed) 48%, transparent);
  }

  .ai-chat-context__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    font-size: var(--font-size-xs);
  }

  .ai-chat-context__info {
    display: inline-flex;
    align-items: center;
    min-width: 0;
  }

  .ai-chat-context__badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    padding: 2px 9px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border-light));
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .ai-chat-context__badge.is-danger {
    border-color: color-mix(in srgb, var(--color-danger) 28%, var(--color-border-light));
    background: var(--color-danger-light);
    color: var(--color-danger-text);
  }

  .ai-chat-context__icon {
    flex: none;
  }

  .ai-chat-context__label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 550;
  }

  .ai-chat-context__actions {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: none;
  }

  .ai-chat-context__icon-btn {
    display: inline-grid;
    place-items: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-chat-context__icon-btn:hover {
    background: var(--color-bg-card);
    border-color: var(--color-border-light);
    color: var(--color-text-primary);
  }

  .ai-chat-context__icon-btn.is-primary {
    color: var(--color-primary-text);
  }

  .ai-chat-context__icon-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-chat-context__diag-toggle {
    --diag-accent: var(--color-primary);
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 24px;
    padding: 0 9px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--diag-accent) 32%, var(--color-border-light));
    background: color-mix(in srgb, var(--diag-accent) 9%, var(--color-bg-card));
    color: var(--color-text-primary);
    font: inherit;
    font-size: 11.5px;
    font-weight: 550;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-chat-context__diag-toggle.is-danger {
    --diag-accent: var(--color-danger);
  }

  .ai-chat-context__diag-toggle.is-warn {
    --diag-accent: var(--color-warning);
  }

  .ai-chat-context__diag-toggle.is-ok {
    --diag-accent: var(--color-success);
  }

  .ai-chat-context__diag-toggle:hover {
    background: color-mix(in srgb, var(--diag-accent) 16%, var(--color-bg-card));
    border-color: color-mix(in srgb, var(--diag-accent) 48%, var(--color-border-light));
  }

  .ai-chat-context__diag-toggle:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ai-chat-context__diag-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--diag-accent);
  }

  .ai-chat-context__diag-chevron {
    color: var(--color-text-tertiary);
    transition: transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ai-chat-context__diag-chevron.is-open {
    transform: rotate(180deg);
  }
</style>

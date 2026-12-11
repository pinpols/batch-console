<template>
  <section
    class="ai-server-diag"
    :class="[`ai-server-diag--${tone}`, { 'ai-server-diag--mobile': mobile }]"
    :aria-label="t('aiDiag.serverCardAria')"
  >
    <header class="ai-server-diag__head">
      <div class="ai-server-diag__title-row">
        <span class="ai-server-diag__badge">{{ categoryLabel }}</span>
        <span class="ai-server-diag__object">{{ objectChip }}</span>
      </div>
      <span v-if="collectedAtText" class="ai-server-diag__time">
        {{ t('aiDiag.collectedAt', { time: collectedAtText }) }}
      </span>
    </header>

    <div v-if="diagnosis.confirmedReason" class="ai-server-diag__headline">
      {{ diagnosis.confirmedReason }}
    </div>

    <div
      v-if="blockedNodes.length || impactedCount > 0 || diagnosis.bizDate || diagnosis.status"
      class="ai-server-diag__facts"
    >
      <span v-if="diagnosis.bizDate" class="ai-server-diag__fact">
        {{ t('aiDiag.bizDate') }}: <strong>{{ diagnosis.bizDate }}</strong>
      </span>
      <span v-if="diagnosis.status" class="ai-server-diag__fact">
        {{ t('aiDiag.runStatusLabel') }}: <strong>{{ diagnosis.status }}</strong>
      </span>
      <span v-if="blockedNodes.length" class="ai-server-diag__fact">
        {{ t('aiDiag.blockedNodes') }}: <strong>{{ blockedNodes.join(', ') }}</strong>
      </span>
      <span v-if="impactedCount > 0" class="ai-server-diag__fact">
        {{ t('aiDiag.impactCount', { count: impactedCount }) }}
      </span>
    </div>

    <div v-if="visibleEvidences.length" class="ai-server-diag__evidences">
      <template v-for="(ev, idx) in visibleEvidences" :key="`${ev.kind}-${idx}`">
        <button
          v-if="ev.route"
          type="button"
          class="ai-server-diag__evidence-link"
          @click="emit('navigate', ev.route)"
        >
          <span>{{ ev.label }}</span>
          <ArrowUpRight :size="12" aria-hidden="true" />
        </button>
        <span v-else class="ai-server-diag__evidence-tag">{{ ev.label }}</span>
      </template>
    </div>

    <div v-if="visibleActions.length" class="ai-server-diag__actions">
      <el-button
        v-for="(action, idx) in visibleActions"
        :key="`${action.kind}-${idx}`"
        size="small"
        :type="idx === 0 ? 'primary' : 'default'"
        :plain="idx > 0"
        @click="triggerAction(action)"
      >
        {{ action.label }}
      </el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ArrowUpRight } from '@lucide/vue'
  import type { components } from '@/types/api.generated'
  import { resolveAiDiagnosisTargetRoute } from '@/stores/aiAssistant'

  export type ServerDiagnosisSummary = components['schemas']['AiDiagnosisSummaryResponse']
  type ServerDiagnosisAction = components['schemas']['AiDiagnosisActionResponse']

  const props = withDefaults(
    defineProps<{
      diagnosis: ServerDiagnosisSummary
      mobile?: boolean
    }>(),
    { mobile: false },
  )

  const emit = defineEmits<{
    navigate: [to: string]
    prompt: [value: string]
  }>()

  const { t, te } = useI18n({ useScope: 'global' })

  const tone = computed<'danger' | 'warning' | 'success' | 'info'>(() => {
    const cat = (props.diagnosis.category ?? '').toUpperCase()
    if (cat.includes('FAIL') || cat.includes('DEAD_LETTER') || cat.includes('ERROR'))
      return 'danger'
    if (
      cat.includes('WAIT') ||
      cat.includes('BLOCK') ||
      cat.includes('QUEUE') ||
      cat.includes('DEPENDENCY')
    ) {
      return 'warning'
    }
    if (cat.includes('COMPLETE') || cat.includes('SUCCESS')) return 'success'
    return 'info'
  })

  const categoryLabel = computed(() => {
    const raw = props.diagnosis.category ?? ''
    const key = `aiDiag.cat.${raw}`
    if (raw && te(key)) return t(key)
    const serverKey = `aiDiag.serverCat.${raw}`
    if (raw && te(serverKey)) return t(serverKey)
    return raw || t('aiDiag.serverCardBadge')
  })

  const objectChip = computed(() => {
    const id = props.diagnosis.objectId ?? ''
    const type = (props.diagnosis.objectType ?? '').toUpperCase()
    if (type === 'WORKFLOW_RUN' && id) return t('aiDiag.evWorkflowRun', { id })
    if (type === 'JOB_INSTANCE' && id) return t('aiPanel.entityJobInstance', { id })
    if (type === 'DEAD_LETTER' && id) return t('aiPanel.entityDeadLetter', { id })
    return id ? `#${id}` : t('aiDiag.serverCardBadge')
  })

  function formatCollectedAt(iso: string): string {
    const normalized = iso.replace('T', ' ').replace(/\.\d+/, '').replace(/Z$/, '')
    return normalized.length >= 19 ? normalized.slice(5, 19) : normalized
  }

  const blockedNodes = computed(() =>
    (props.diagnosis.blockedNodes ?? []).filter(Boolean).slice(0, 4),
  )
  const impactedCount = computed(() => props.diagnosis.impactedCount ?? 0)
  const collectedAtText = computed(() =>
    props.diagnosis.collectedAt ? formatCollectedAt(props.diagnosis.collectedAt) : '',
  )

  const visibleEvidences = computed(() => {
    const raw = props.diagnosis.evidences ?? []
    const limited = props.mobile ? raw.slice(0, 2) : raw.slice(0, 4)
    return limited.map((item) => ({
      kind: item.kind,
      label: item.label || item.kind,
      route: resolveAiDiagnosisTargetRoute(item.kind, item.targetId, props.mobile),
    }))
  })

  const visibleActions = computed(() => {
    const raw = props.diagnosis.suggestedActions ?? []
    return (props.mobile ? raw.slice(0, 2) : raw.slice(0, 3)).filter((item) => {
      if (item.kind === 'NAVIGATE') {
        return Boolean(resolveAiDiagnosisTargetRoute(item.targetKind, item.targetId, props.mobile))
      }
      return Boolean(item.prompt?.trim())
    })
  })

  function triggerAction(action: ServerDiagnosisAction) {
    if (action.kind === 'NAVIGATE') {
      const route = resolveAiDiagnosisTargetRoute(action.targetKind, action.targetId, props.mobile)
      if (route) emit('navigate', route)
      return
    }
    if (action.prompt?.trim()) {
      emit('prompt', action.prompt.trim())
    }
  }
</script>

<style scoped>
  .ai-server-diag {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
    margin-bottom: var(--space-sm);
    padding: var(--space-sm) var(--space-md);
    border-radius: var(--radius-card);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .ai-server-diag--danger {
    border-color: color-mix(in srgb, var(--color-danger) 35%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-danger) 5%, var(--color-bg-card));
  }

  .ai-server-diag--warning {
    border-color: color-mix(in srgb, var(--color-warning) 38%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-warning) 6%, var(--color-bg-card));
  }

  .ai-server-diag--success {
    border-color: color-mix(in srgb, var(--color-success) 35%, var(--color-border-light));
  }

  .ai-server-diag__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-xs);
    flex-wrap: wrap;
  }

  .ai-server-diag__title-row {
    display: flex;
    align-items: center;
    gap: var(--space-xs);
    flex-wrap: wrap;
  }

  .ai-server-diag__badge {
    font-size: var(--font-size-xs);
    font-weight: 600;
    padding: 2px 8px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }

  .ai-server-diag--danger .ai-server-diag__badge {
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger);
  }

  .ai-server-diag--warning .ai-server-diag__badge {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning);
  }

  .ai-server-diag__object {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .ai-server-diag__time {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .ai-server-diag__headline {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.45;
  }

  .ai-server-diag__facts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px var(--space-sm);
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .ai-server-diag__evidences {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .ai-server-diag__evidence-link,
  .ai-server-diag__evidence-tag {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: var(--font-size-xs);
    padding: 3px 8px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
  }

  .ai-server-diag__evidence-link {
    cursor: pointer;
    color: var(--color-primary);
  }

  .ai-server-diag__evidence-link:hover {
    border-color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  }

  .ai-server-diag__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-xs);
    padding-top: 2px;
  }

  .ai-server-diag--mobile {
    padding: var(--space-xs) var(--space-sm);
  }
</style>

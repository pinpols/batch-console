<template>
  <section
    class="ai-diag-card"
    :class="[`ai-diag-card--${tone}`, { 'ai-diag-card--mobile': mobile }]"
    aria-label="Workflow run diagnosis"
  >
    <header class="ai-diag-card__head">
      <div class="ai-diag-card__title-group">
        <span class="ai-diag-card__badge">{{ t(`aiDiag.cat.${diagnosis.primaryCategory}`) }}</span>
        <strong class="ai-diag-card__title">
          {{ t('aiDiag.cardTitle', { id: diagnosis.workflowRunId }) }}
        </strong>
      </div>
      <div class="ai-diag-card__meta">
        <span class="ai-diag-card__time" :title="t('aiDiag.collectedAtLabel')">
          <Clock :size="12" aria-hidden="true" />
          {{ formattedCollectedAt }}
        </span>
        <button
          type="button"
          class="ai-diag-card__refresh"
          :disabled="loading"
          :aria-label="t('common.refresh')"
          @click="emit('refresh')"
        >
          <RefreshCw :size="12" :class="{ 'is-spinning': loading }" aria-hidden="true" />
        </button>
      </div>
    </header>

    <!-- 首屏核心三问：卡在哪里 + 影响范围 + 已确认原因 -->
    <div class="ai-diag-card__facts">
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldBizDate') }}</span>
        <span class="ai-diag-fact__val">{{ diagnosis.bizDate || '—' }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldStatus') }}</span>
        <span class="ai-diag-fact__val">{{ diagnosis.runStatus }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldBlocked') }}</span>
        <span class="ai-diag-fact__val ai-diag-fact__val--emphasis">{{ blockedSummary }}</span>
      </div>
      <div class="ai-diag-fact">
        <span class="ai-diag-fact__label">{{ t('aiDiag.fieldImpact') }}</span>
        <span class="ai-diag-fact__val">
          {{
            diagnosis.impactedDownstreamCodes.length
              ? t('aiDiag.impactCount', { count: diagnosis.impactedDownstreamCodes.length })
              : t('aiDiag.impactNone')
          }}
        </span>
      </div>
    </div>

    <p class="ai-diag-card__reason">
      <AlertCircle
        v-if="tone === 'danger'"
        :size="14"
        class="ai-diag-card__reason-ico"
        aria-hidden="true"
      />
      <AlertTriangle
        v-else-if="tone === 'warn'"
        :size="14"
        class="ai-diag-card__reason-ico"
        aria-hidden="true"
      />
      <CheckCircle2 v-else :size="14" class="ai-diag-card__reason-ico" aria-hidden="true" />
      <span>{{ t(diagnosis.reasonKey, diagnosis.reasonParams) }}</span>
    </p>

    <!-- L3 收敛下一步：手机端优先展示最相关的 2-3 项（业务直达 + 精准追问） -->
    <div v-if="visibleActions.length" class="ai-diag-card__actions">
      <span class="ai-diag-card__section-label">{{ t('aiDiag.nextStepsTitle') }}</span>
      <div class="ai-diag-actions__list">
        <button
          v-for="action in visibleActions"
          :key="action.id"
          type="button"
          class="ai-diag-action"
          :class="{ 'ai-diag-action--primary': action.kind === 'navigate' }"
          @click="handleAction(action)"
        >
          <ExternalLink v-if="action.kind === 'navigate'" :size="12" aria-hidden="true" />
          <CornerDownRight v-else :size="12" aria-hidden="true" />
          <span>{{ t(action.labelKey, action.params ?? {}) }}</span>
        </button>
      </div>
    </div>

    <!-- P0 关键事件时间线（桌面默认展开、手机可一键折叠展开） -->
    <div v-if="diagnosis.timeline.length" class="ai-diag-section">
      <button
        type="button"
        class="ai-diag-section__toggle"
        :aria-expanded="timelineOpen"
        @click="timelineOpen = !timelineOpen"
      >
        <span>{{ t('aiDiag.timelineTitle') }} ({{ diagnosis.timeline.length }})</span>
        <ChevronDown :size="13" :class="{ 'is-open': timelineOpen }" aria-hidden="true" />
      </button>
      <ol v-if="timelineOpen" class="ai-diag-timeline">
        <li
          v-for="event in diagnosis.timeline"
          :key="event.id"
          class="ai-diag-timeline__item"
          :class="`is-${event.tone}`"
        >
          <span class="ai-diag-timeline__dot" aria-hidden="true" />
          <div class="ai-diag-timeline__content">
            <div class="ai-diag-timeline__row">
              <span class="ai-diag-timeline__title">
                {{ t(event.titleKey, event.params ?? {}) }}
              </span>
              <time v-if="event.time" class="ai-diag-timeline__time">
                {{ formatTime(event.time) }}
              </time>
            </div>
            <p v-if="event.detailKey" class="ai-diag-timeline__detail">
              {{ t(event.detailKey, event.params ?? {}) }}
            </p>
          </div>
        </li>
      </ol>
    </div>

    <!-- L2 排查方向核对表：明确区分「已确认 / 待核实 / 已排除」 -->
    <div class="ai-diag-section">
      <button
        type="button"
        class="ai-diag-section__toggle"
        :aria-expanded="checksOpen"
        @click="checksOpen = !checksOpen"
      >
        <span>{{ t('aiDiag.checksTitle') }}</span>
        <ChevronDown :size="13" :class="{ 'is-open': checksOpen }" aria-hidden="true" />
      </button>
      <ul v-if="checksOpen" class="ai-diag-checks">
        <li v-for="item in diagnosis.checkDirections" :key="item.id" class="ai-diag-check">
          <span class="ai-diag-check__tag" :class="`is-${item.status}`">
            {{ t(`aiDiag.status.${item.status}`) }}
          </span>
          <div class="ai-diag-check__body">
            <strong class="ai-diag-check__title">{{ t(item.titleKey) }}</strong>
            <span class="ai-diag-check__cond">{{ t(item.conditionKey, item.params ?? {}) }}</span>
          </div>
        </li>
      </ul>
    </div>

    <!-- P0 证据链接（带采集时间，支持人工核实） -->
    <div v-if="visibleEvidences.length" class="ai-diag-evidences">
      <span class="ai-diag-card__section-label">{{ t('aiDiag.evidencesTitle') }}</span>
      <div class="ai-diag-evidences__list">
        <button
          v-for="ev in visibleEvidences"
          :key="ev.id"
          type="button"
          class="ai-diag-evidence-chip"
          @click="emit('navigate', ev.to)"
        >
          <Link2 :size="11" aria-hidden="true" />
          <span>{{ t(ev.labelKey, ev.params ?? {}) }}</span>
        </button>
      </div>
    </div>

    <!-- P1 关联依赖图（复用系统真实节点与状态：桌面有阻塞时默认展开，手机默认折叠） -->
    <AiMermaidBlock
      v-if="diagnosis.mermaidSource"
      :code="diagnosis.mermaidSource"
      :title="t('aiDiag.dependencyGraphTitle')"
      :mobile="mobile"
      :default-expanded="!mobile && diagnosis.blockedNodes.length > 0"
    />
  </section>
</template>

<script setup lang="ts">
  /**
   * 工作流运行详情实态故障诊断卡（桌面端 & 移动端共用）：
   * - 所有状态、时间与跳转地址全部源自系统已授权返回的实时快照，绝不依赖大模型编造；
   * - 桌面端展示完整诊断事实、时间线、排查核对表与可展开依赖图；
   * - 移动端优先聚焦阻塞节点与最相关的 2-3 个下一步入口，次级模块默认折叠释放阅读空间。
   */
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    ChevronDown,
    Clock,
    CornerDownRight,
    ExternalLink,
    Link2,
    RefreshCw,
  } from '@lucide/vue'
  import AiMermaidBlock from '@/components/common/AiMermaidBlock.vue'
  import type { DiagnosisNextAction, WorkflowRunDiagnosis } from '@/utils/aiWorkflowDiagnosis'

  const props = withDefaults(
    defineProps<{
      diagnosis: WorkflowRunDiagnosis
      loading?: boolean
      mobile?: boolean
    }>(),
    { loading: false, mobile: false },
  )

  const emit = defineEmits<{
    navigate: [to: string]
    prompt: [text: string]
    refresh: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  // 桌面端默认展开时间线，手机端默认折叠以先露出阻塞节点与下一步入口
  const timelineOpen = ref(!props.mobile)
  const checksOpen = ref(false)

  const tone = computed<'danger' | 'warn' | 'ok'>(() => {
    if (props.diagnosis.primaryCategory === 'NODE_FAILED') return 'danger'
    if (
      props.diagnosis.primaryCategory === 'CROSS_DAY_DEPENDENCY' ||
      props.diagnosis.primaryCategory === 'UPSTREAM_DEPENDENCY' ||
      props.diagnosis.primaryCategory === 'RESULT_UNCONFIRMED' ||
      props.diagnosis.primaryCategory === 'NOT_STARTED'
    ) {
      return 'warn'
    }
    return 'ok'
  })

  const blockedSummary = computed(() => {
    if (!props.diagnosis.blockedNodes.length) return t('aiDiag.blockedNone')
    const names = props.diagnosis.blockedNodes.slice(0, 2).map((n) => n.nodeName)
    const suffix =
      props.diagnosis.blockedNodes.length > 2 ? ` +${props.diagnosis.blockedNodes.length - 2}` : ''
    return `${names.join(', ')}${suffix}`
  })

  const visibleActions = computed(() =>
    props.mobile ? props.diagnosis.nextActions.slice(0, 3) : props.diagnosis.nextActions,
  )

  const visibleEvidences = computed(() =>
    props.mobile ? props.diagnosis.evidences.slice(0, 3) : props.diagnosis.evidences,
  )

  function formatTime(iso: string): string {
    if (!iso) return '—'
    const normalized = iso.replace('T', ' ').replace(/\.\d+/, '').replace(/Z$/, '')
    return normalized.length >= 19 ? normalized.slice(5, 19) : normalized
  }

  const formattedCollectedAt = computed(() => formatTime(props.diagnosis.collectedAt))

  function handleAction(action: DiagnosisNextAction) {
    if (action.kind === 'navigate' && action.to) {
      emit('navigate', action.to)
      return
    }
    if (action.kind === 'prompt' && action.promptKey) {
      emit('prompt', t(action.promptKey, action.params ?? {}))
    }
  }
</script>

<style scoped src="./AiWorkflowDiagnosisCard.css"></style>

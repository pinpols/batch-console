<template>
  <aside
    class="wiz-summary"
    :class="{ 'is-collapsed': collapsed }"
    :aria-label="t('jobDefinitionWizard.liveSummaryTitle')"
  >
    <div class="wiz-summary__section wiz-summary__section--steps">
      <div class="wiz-summary__bar">
        <span v-if="!collapsed" class="wiz-summary__section-label">
          {{ t('jobDefinitionWizard.liveSummarySteps') }}
        </span>
        <button
          type="button"
          class="wiz-summary__toggle"
          :aria-label="
            collapsed ? t('jobDefinitionWizard.railExpand') : t('jobDefinitionWizard.railCollapse')
          "
          :aria-expanded="!collapsed"
          :title="
            collapsed ? t('jobDefinitionWizard.railExpand') : t('jobDefinitionWizard.railCollapse')
          "
          @click="emit('toggle')"
        >
          <PanelLeftOpen v-if="collapsed" :size="15" aria-hidden="true" />
          <PanelLeftClose v-else :size="15" aria-hidden="true" />
        </button>
      </div>
      <ol class="wiz-summary__steps">
        <li v-for="(item, idx) in steps" :key="item.key">
          <button
            type="button"
            class="wiz-summary__step-btn"
            :class="{
              'is-done': idx < step,
              'is-current': idx === step,
              'is-upcoming': idx > step,
            }"
            :disabled="idx > step"
            :title="collapsed ? item.title : undefined"
            :aria-label="collapsed ? `${idx + 1}. ${item.title}` : undefined"
            :aria-current="idx === step ? 'step' : undefined"
            @click="idx < step && emit('jump', idx)"
          >
            <span class="wiz-summary__step-dot" aria-hidden="true">
              <Check v-if="idx < step" :size="11" />
              <template v-else>{{ idx + 1 }}</template>
            </span>
            <span v-if="!collapsed" class="wiz-summary__step-text">
              <span class="wiz-summary__step-title">{{ item.title }}</span>
              <span class="wiz-summary__step-desc">{{ item.desc }}</span>
            </span>
          </button>
        </li>
      </ol>
    </div>
    <div v-if="!collapsed" class="wiz-summary__section wiz-summary__section--fields">
      <div class="wiz-summary__section-label">{{ t('jobDefinitionWizard.liveSummaryFields') }}</div>
      <dl class="wiz-summary__dl">
        <div class="wiz-summary__row">
          <dt>{{ t('jobConfigBasic.fieldJobCode') }}</dt>
          <dd class="wiz-summary__mono" :class="{ 'is-empty': !jobCode }">
            {{ jobCode || t('jobDefinitionWizard.liveSummaryNotFilled') }}
          </dd>
        </div>
        <div class="wiz-summary__row">
          <dt>{{ t('jobConfigBasic.fieldJobName') }}</dt>
          <dd :class="{ 'is-empty': !jobName }">
            {{ jobName || t('jobDefinitionWizard.liveSummaryNotFilled') }}
          </dd>
        </div>
        <div class="wiz-summary__row">
          <dt>{{ t('jobConfigBasic.fieldJobType') }}</dt>
          <dd :class="{ 'is-empty': !jobType }">
            {{ jobType || t('jobDefinitionWizard.liveSummaryNotFilled') }}
          </dd>
        </div>
        <div class="wiz-summary__row">
          <dt>{{ t('jobConfigBasic.fieldExecutionMode') }}</dt>
          <dd>{{ executionMode || '—' }}</dd>
        </div>
        <div class="wiz-summary__row">
          <dt>{{ t('jobConfigBasic.fieldScheduleType') }}</dt>
          <dd class="wiz-summary__mono">
            {{ scheduleSummary }}
          </dd>
        </div>
        <div class="wiz-summary__row">
          <dt>{{ t('common.status') }}</dt>
          <dd>
            <span class="wiz-summary__pill" :class="enabled ? 'is-on' : 'is-off'">
              {{
                enabled ? t('common.enabled') : t('jobDefinitionWizard.liveSummaryDisabledDefault')
              }}
            </span>
          </dd>
        </div>
        <div class="wiz-summary__row">
          <dt>{{ t('jobDefinitionWizard.stepAssociationsTitle') }}</dt>
          <dd :class="{ 'is-empty': associationCount === 0 }">
            {{
              associationCount > 0
                ? t('jobDefinitionWizard.liveSummaryAssociationsCount', {
                    count: associationCount,
                  })
                : '—'
            }}
          </dd>
        </div>
      </dl>
    </div>
  </aside>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, PanelLeftClose, PanelLeftOpen } from '@lucide/vue'

  const props = defineProps<{
    step: number
    steps: ReadonlyArray<{ key: string; title: string; desc: string }>
    jobCode: string
    jobName: string
    jobType: string
    executionMode: string
    scheduleType: string
    cronExpr?: string
    enabled: boolean
    associationCount: number
    /** 收起态仅保留步骤序号圆点，供笔电/窄屏腾出主区宽度 */
    collapsed?: boolean
  }>()

  const emit = defineEmits<{
    jump: [index: number]
    toggle: []
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const scheduleSummary = computed(() => {
    if (!props.scheduleType) return '—'
    if (props.scheduleType === 'CRON' && props.cronExpr?.trim()) {
      return `CRON · ${props.cronExpr.trim()}`
    }
    return props.scheduleType
  })
</script>

<style scoped>
  .wiz-summary {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px 14px;
    border-right: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--surface-recessed) 64%, var(--color-bg-card));
    min-width: 0;
  }

  .wiz-summary.is-collapsed {
    padding: 12px 8px;
    align-items: center;
  }

  .wiz-summary__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .wiz-summary.is-collapsed .wiz-summary__bar {
    justify-content: center;
  }

  .wiz-summary__toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
  }

  .wiz-summary__toggle:hover {
    border-color: var(--color-border-light);
    background: var(--color-bg-card);
    color: var(--color-text-primary);
  }

  .wiz-summary__toggle:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .wiz-summary.is-collapsed .wiz-summary__step-btn {
    justify-content: center;
    width: 36px;
    padding: 6px 0;
  }

  .wiz-summary__section--fields {
    margin-top: auto;
  }

  .wiz-summary__section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .wiz-summary__section-label {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-tertiary);
    letter-spacing: 0.02em;
  }

  .wiz-summary__dl {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 10px 12px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .wiz-summary__row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    font-size: 12px;
    line-height: 1.4;
  }

  .wiz-summary__row dt {
    flex: 0 0 auto;
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .wiz-summary__row dd {
    margin: 0;
    min-width: 0;
    color: var(--color-text-primary);
    font-weight: 500;
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wiz-summary__row dd.is-empty {
    color: var(--color-text-placeholder);
    font-weight: 400;
  }

  .wiz-summary__mono {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
  }

  .wiz-summary__pill {
    display: inline-flex;
    align-items: center;
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .wiz-summary__pill.is-on {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 13%, transparent);
  }

  .wiz-summary__pill.is-off {
    color: var(--color-text-secondary);
    background: var(--surface-recessed);
  }

  .wiz-summary__steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .wiz-summary__step-btn {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 7px 8px;
    border: 1px solid transparent;
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 12.5px;
    text-align: left;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .wiz-summary__step-btn.is-done:hover {
    background: var(--color-bg-card);
    border-color: var(--color-border-light);
    color: var(--color-text-primary);
  }

  .wiz-summary__step-btn.is-current {
    background: var(--color-bg-card);
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--color-border-light));
    color: var(--color-primary-text);
    font-weight: 600;
    cursor: default;
  }

  .wiz-summary__step-btn.is-upcoming {
    color: var(--color-text-tertiary);
    opacity: 0.72;
    cursor: default;
  }

  .wiz-summary__step-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 1px;
  }

  .wiz-summary__step-dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
  }

  .wiz-summary__step-btn.is-done .wiz-summary__step-dot {
    border-color: color-mix(in srgb, var(--color-success) 40%, transparent);
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
    color: var(--color-success-text);
  }

  .wiz-summary__step-btn.is-current .wiz-summary__step-dot {
    border-color: var(--color-primary);
    /* solid-accent-ok: 圆形当前步骤序号点 */
    background: var(--color-primary);
    color: var(--color-bg-card);
  }

  .wiz-summary__step-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .wiz-summary__step-title,
  .wiz-summary__step-desc {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .wiz-summary__step-desc {
    font-size: var(--font-size-xs);
    font-weight: 400;
    color: var(--color-text-tertiary);
  }
</style>

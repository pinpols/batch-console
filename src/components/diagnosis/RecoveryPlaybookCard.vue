<template>
  <section
    v-if="displayItems.length > 0"
    class="recovery-playbook"
    :class="{ 'recovery-playbook--mobile': mobile }"
    :aria-label="t('recoveryPlaybook.sectionTitle')"
  >
    <div class="recovery-playbook__head">
      <h4 class="recovery-playbook__title">{{ t('recoveryPlaybook.sectionTitle') }}</h4>
      <span v-if="!mobile" class="recovery-playbook__sub">{{
        t('recoveryPlaybook.sectionSub')
      }}</span>
    </div>
    <ul class="recovery-playbook__list">
      <li
        v-for="item in displayItems"
        :key="item.code"
        class="recovery-playbook__item"
        :class="`recovery-playbook__item--${item.risk}`"
      >
        <div class="recovery-playbook__item-head">
          <strong class="recovery-playbook__item-title">{{ item.title }}</strong>
          <div class="recovery-playbook__tags">
            <template v-if="mobile">
              <span v-if="item.forbidBlindRetry" class="m-chip m-chip--danger">
                {{ t('recoveryPlaybook.forbidBlindRetry') }}
              </span>
              <span :class="['m-chip', mobileRiskChipClass(item.risk)]">
                {{ t(`recoveryPlaybook.risk.${item.risk}`) }}
              </span>
            </template>
            <template v-else>
              <el-tag v-if="item.forbidBlindRetry" size="small" type="danger" effect="light">
                {{ t('recoveryPlaybook.forbidBlindRetry') }}
              </el-tag>
              <el-tag size="small" :type="riskTagType(item.risk)" effect="plain">
                {{ t(`recoveryPlaybook.risk.${item.risk}`) }}
              </el-tag>
            </template>
          </div>
        </div>
        <dl class="recovery-playbook__dl">
          <dt>{{ t('recoveryPlaybook.labelVerifyFirst') }}</dt>
          <dd>{{ item.verifyFirst }}</dd>
          <dt>{{ t('recoveryPlaybook.labelAction') }}</dt>
          <dd>{{ item.action }}</dd>
          <dt>{{ t('recoveryPlaybook.labelImpact') }}</dt>
          <dd>{{ item.impact }}</dd>
        </dl>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import type { DiagnosisRecoveryGuidanceItem } from '@/api/aiDiagnosisHarness'
  import {
    RECOVERY_DECISION_RULES,
    matchRecoveryDecisionRules,
    type RecoveryRiskLevel,
  } from '@/utils/recoveryDecisionTable'

  const props = defineProps<{
    signals: ReadonlyArray<string | null | undefined>
    serverGuidance?: ReadonlyArray<DiagnosisRecoveryGuidanceItem>
    mobile?: boolean
  }>()

  const { t } = useI18n({ useScope: 'global' })

  interface DisplayGuidance {
    code: string
    risk: RecoveryRiskLevel
    forbidBlindRetry: boolean
    title: string
    verifyFirst: string
    action: string
    impact: string
  }

  function normalizeRisk(risk: string): RecoveryRiskLevel {
    const upper = risk.toUpperCase()
    if (upper === 'HIGH') return 'high'
    if (upper === 'MEDIUM') return 'medium'
    return 'low'
  }

  /** 优先消费后端权威下发的 recoveryGuidance（单一事实源），旧后端未返回该字段时回退本地匹配。 */
  const displayItems = computed<DisplayGuidance[]>(() => {
    if (props.serverGuidance !== undefined) {
      return props.serverGuidance.map((item) => {
        const local = RECOVERY_DECISION_RULES.find((r) => r.code === item.code)
        return {
          code: item.code,
          risk: normalizeRisk(item.risk),
          forbidBlindRetry: item.forbidBlindRetry,
          title: local ? t(local.titleKey) : item.code,
          verifyFirst: local ? t(local.verifyFirstKey) : item.verifyFirst,
          action: local ? t(local.actionKey) : item.recommendedAction,
          impact: local ? t(local.impactKey) : item.impactScope,
        }
      })
    }
    return matchRecoveryDecisionRules(props.signals).map((rule) => ({
      code: rule.code,
      risk: rule.risk,
      forbidBlindRetry: rule.forbidBlindRetry,
      title: t(rule.titleKey),
      verifyFirst: t(rule.verifyFirstKey),
      action: t(rule.actionKey),
      impact: t(rule.impactKey),
    }))
  })

  function riskTagType(risk: RecoveryRiskLevel): 'danger' | 'warning' | 'info' {
    if (risk === 'high') return 'danger'
    if (risk === 'medium') return 'warning'
    return 'info'
  }

  function mobileRiskChipClass(risk: RecoveryRiskLevel): string {
    if (risk === 'high') return 'm-chip--danger'
    if (risk === 'medium') return 'm-chip--warning'
    return 'm-chip--info'
  }
</script>

<style scoped>
  .recovery-playbook {
    margin-top: 12px;
    padding: 12px 14px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .recovery-playbook__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 10px;
  }

  .recovery-playbook__title {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .recovery-playbook__sub {
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .recovery-playbook__list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .recovery-playbook__item {
    padding: 10px 12px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .recovery-playbook__item--high {
    border-left: 3px solid var(--color-danger);
  }

  .recovery-playbook__item--medium {
    border-left: 3px solid var(--color-warning);
  }

  .recovery-playbook__item--low {
    border-left: 3px solid var(--color-primary);
  }

  .recovery-playbook__item-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }

  .recovery-playbook__item-title {
    font-size: 13px;
    color: var(--color-text-primary);
  }

  .recovery-playbook--mobile {
    margin-top: 4px;
    padding: 10px;
    border-radius: 14px;
    border: none;
    background: color-mix(
      in srgb,
      var(--ios-fill-quaternary, var(--color-bg-subtle)) 72%,
      transparent
    );
  }

  .recovery-playbook--mobile .recovery-playbook__head {
    margin-bottom: 6px;
  }

  .recovery-playbook--mobile .recovery-playbook__item {
    padding: 9px 10px;
    border-radius: 12px;
    border: 1px solid var(--ios-separator, var(--color-border-light));
    background: var(--ios-bg-elevated, var(--color-bg-card));
  }

  .recovery-playbook--mobile .recovery-playbook__dl {
    grid-template-columns: minmax(0, 1fr);
    gap: 2px;
  }

  .recovery-playbook__tags {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .recovery-playbook__dl {
    margin: 0;
    display: grid;
    grid-template-columns: 88px minmax(0, 1fr);
    gap: 4px 10px;
    font-size: 12px;
    line-height: 1.5;
  }

  .recovery-playbook__dl dt {
    color: var(--color-text-tertiary);
    font-weight: 500;
  }

  .recovery-playbook__dl dd {
    margin: 0;
    color: var(--color-text-secondary);
  }
</style>

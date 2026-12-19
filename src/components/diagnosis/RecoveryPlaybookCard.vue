<template>
  <section
    v-if="rules.length > 0"
    class="recovery-playbook"
    :aria-label="t('recoveryPlaybook.sectionTitle')"
  >
    <div class="recovery-playbook__head">
      <h4 class="recovery-playbook__title">{{ t('recoveryPlaybook.sectionTitle') }}</h4>
      <span class="recovery-playbook__sub">{{ t('recoveryPlaybook.sectionSub') }}</span>
    </div>
    <ul class="recovery-playbook__list">
      <li
        v-for="rule in rules"
        :key="rule.code"
        class="recovery-playbook__item"
        :class="`recovery-playbook__item--${rule.risk}`"
      >
        <div class="recovery-playbook__item-head">
          <strong class="recovery-playbook__item-title">{{ t(rule.titleKey) }}</strong>
          <div class="recovery-playbook__tags">
            <el-tag v-if="rule.forbidBlindRetry" size="small" type="danger" effect="light">
              {{ t('recoveryPlaybook.forbidBlindRetry') }}
            </el-tag>
            <el-tag size="small" :type="riskTagType(rule.risk)" effect="plain">
              {{ t(`recoveryPlaybook.risk.${rule.risk}`) }}
            </el-tag>
          </div>
        </div>
        <dl class="recovery-playbook__dl">
          <dt>{{ t('recoveryPlaybook.labelVerifyFirst') }}</dt>
          <dd>{{ t(rule.verifyFirstKey) }}</dd>
          <dt>{{ t('recoveryPlaybook.labelAction') }}</dt>
          <dd>{{ t(rule.actionKey) }}</dd>
          <dt>{{ t('recoveryPlaybook.labelImpact') }}</dt>
          <dd>{{ t(rule.impactKey) }}</dd>
        </dl>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { matchRecoveryDecisionRules, type RecoveryRiskLevel } from '@/utils/recoveryDecisionTable'

  const props = defineProps<{
    signals: ReadonlyArray<string | null | undefined>
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const rules = computed(() => matchRecoveryDecisionRules(props.signals))

  function riskTagType(risk: RecoveryRiskLevel): 'danger' | 'warning' | 'info' {
    if (risk === 'high') return 'danger'
    if (risk === 'medium') return 'warning'
    return 'info'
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

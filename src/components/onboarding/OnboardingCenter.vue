<template>
  <component
    :is="embedded ? 'div' : SectionCard"
    class="onboarding-center"
    :class="{
      'is-collapsed': collapsed,
      'onboarding-center--embedded': embedded,
    }"
    data-onboarding="onboarding-center"
  >
    <div v-if="collapsed" class="onboarding-center__compact">
      <div class="onboarding-center__compact-copy">
        <span class="onboarding-center__eyebrow">{{ t('onboardingCenter.eyebrow') }}</span>
        <strong>{{ compactTitle }}</strong>
        <span>{{ compactDescription }}</span>
      </div>
      <el-button type="primary" plain @click="setCollapsed(false)">
        {{ t('onboardingCenter.continue') }}
      </el-button>
    </div>

    <div v-else class="onboarding-center__layout">
      <section class="onboarding-center__hero">
        <div class="onboarding-center__header">
          <div class="onboarding-center__heading">
            <span v-if="!embedded" class="onboarding-center__eyebrow">{{
              t('onboardingCenter.eyebrow')
            }}</span>
            <h2>{{ title }}</h2>
            <p>{{ description }}</p>
          </div>
          <div v-if="!embedded" class="onboarding-center__header-actions">
            <el-button size="small" plain @click="onRemindLater">
              {{ t('onboardingCenter.remindLater') }}
            </el-button>
          </div>
        </div>

        <div class="onboarding-center__progress">
          <div class="onboarding-center__progress-copy">
            <span>
              {{
                t('onboardingCenter.progress', {
                  completed: checklist.completedCount,
                  total: checklist.totalCount,
                })
              }}
            </span>
            <strong>{{ progressPercentage }}%</strong>
          </div>
          <el-progress
            :percentage="progressPercentage"
            :stroke-width="8"
            :show-text="false"
            :status="checklist.activated ? 'success' : undefined"
          />
        </div>

        <el-alert
          v-if="evidence.failedSources.length"
          class="onboarding-center__partial"
          type="warning"
          :closable="false"
          show-icon
          :title="t('onboardingCenter.partialFailure')"
        />

        <div v-if="checklist.activated" class="onboarding-center__success" role="status">
          <el-icon aria-hidden="true"><CircleCheck /></el-icon>
          <div>
            <strong>{{ t('onboardingCenter.completedTitle') }}</strong>
            <p>{{ t('onboardingCenter.completedDescription') }}</p>
          </div>
        </div>
      </section>

      <ol class="onboarding-center__steps">
        <li
          v-for="(step, index) in checklist.steps"
          :key="step.id"
          class="onboarding-step"
          :class="`is-${step.status}`"
        >
          <div class="onboarding-step__marker" aria-hidden="true">
            <el-icon v-if="step.status === 'completed'"><Check /></el-icon>
            <el-icon v-else-if="step.status === 'blocked'"><TriangleAlert /></el-icon>
            <el-icon v-else-if="step.status === 'pending'"><Lock /></el-icon>
            <el-icon v-else-if="step.status === 'unavailable'"><CloudOff /></el-icon>
            <span v-else>{{ index + 1 }}</span>
          </div>

          <div class="onboarding-step__body">
            <div class="onboarding-step__copy">
              <div class="onboarding-step__title-row">
                <h3>{{ stepTitle(step) }}</h3>
                <el-tag :type="statusType(step.status)" size="small" effect="plain">
                  {{ t(`onboardingCenter.status.${step.status}`) }}
                </el-tag>
              </div>
              <p>{{ stepDescription(step) }}</p>

              <div
                v-if="step.blockingItems?.length"
                class="onboarding-step__blockers"
                role="status"
              >
                <strong>
                  {{ t('onboardingCenter.blockers', { count: step.blockingItems.length }) }}
                </strong>
                <ul>
                  <li
                    v-for="item in step.blockingItems.slice(0, 3)"
                    :key="blockerKey(item)"
                    :title="`${item.ref || item.item} ${item.hint || item.reason}`"
                  >
                    <span>{{ item.ref || item.item }}</span>
                    <span>{{ item.hint || item.reason }}</span>
                  </li>
                </ul>
                <span v-if="step.blockingItems.length > 3" class="onboarding-step__more">
                  {{ t('onboardingCenter.moreBlockers', { count: step.blockingItems.length - 3 }) }}
                </span>
              </div>
            </div>

            <div class="onboarding-step__actions button-row--gap">
              <el-button v-if="step.docKey" size="small" plain @click="openDocs(step)">
                <el-icon class="el-icon--left"><BookOpen /></el-icon>
                {{ t('onboardingCenter.viewGuide') }}
              </el-button>
              <el-button
                v-if="step.secondaryRoute"
                size="small"
                plain
                @click="go(step, step.secondaryRoute, 'secondary')"
              >
                {{ stepSecondaryAction(step) }}
              </el-button>
              <el-button
                v-if="step.route && step.status !== 'pending'"
                size="small"
                type="primary"
                :plain="step.status !== 'current' && step.status !== 'blocked'"
                @click="go(step, step.route, 'primary')"
              >
                {{ stepAction(step) }}
                <el-icon class="el-icon--right"><ArrowRight /></el-icon>
              </el-button>
            </div>
          </div>
        </li>
      </ol>
    </div>
  </component>

  <DocsDrawer v-model="docsOpen" :doc-key="activeDocKey" />
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, nextTick, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    ArrowRight,
    BookOpen,
    Check,
    CircleCheck,
    CloudOff,
    Lock,
    TriangleAlert,
  } from '@lucide/vue'
  import DocsDrawer from '@/components/common/DocsDrawer.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import {
    useOnboardingChecklist,
    type OnboardingChecklistState,
  } from '@/composables/useOnboardingChecklist'
  import type { OnboardingStep, OnboardingStepStatus } from '@/composables/onboardingModel'
  import type { TenantReadinessResult } from '@/api/tenants'

  const props = withDefaults(
    defineProps<{
      /** 可由父级注入共享状态，避免按钮角标与抽屉内容重复拉取证据 */
      state?: OnboardingChecklistState
      /** 嵌入抽屉时去掉外层卡片边框并采用更适配窄宽的纵向步骤排版 */
      embedded?: boolean
    }>(),
    {
      state: undefined,
      embedded: false,
    },
  )

  const emit = defineEmits<{
    navigate: []
    dismiss: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const {
    role,
    evidence,
    checklist,
    loading,
    collapsed,
    progressPercentage,
    load,
    setCollapsed,
    trackStepAction,
  } = props.state ?? useOnboardingChecklist()
  const docsOpen = ref(false)
  const activeDocKey = ref('first-tenant-config-quickstart')
  // 供首页顶部刷新按钮刷新当前页签
  defineExpose({ load, loading })

  const roleKey = computed(() => {
    if (role.value === AUTHORITY_ROLES.ADMIN) return 'admin'
    if (role.value === AUTHORITY_ROLES.AUDITOR) return 'auditor'
    if (role.value === AUTHORITY_ROLES.TENANT_ADMIN) return 'tenantAdmin'
    return 'tenantUser'
  })
  const title = computed(() => t(`onboardingCenter.role.${roleKey.value}.title`))
  const description = computed(() => t(`onboardingCenter.role.${roleKey.value}.description`))
  const compactTitle = computed(() =>
    checklist.value.activated ? t('onboardingCenter.completedTitle') : title.value,
  )
  const compactDescription = computed(() =>
    t('onboardingCenter.progress', {
      completed: checklist.value.completedCount,
      total: checklist.value.totalCount,
    }),
  )

  function stepTitle(step: OnboardingStep) {
    return t(`onboardingCenter.step.${step.id}.title`)
  }

  function stepDescription(step: OnboardingStep) {
    if (step.status === 'blocked' && !step.route) {
      return t(`onboardingCenter.step.${step.id}.blockedDescription`)
    }
    return t(`onboardingCenter.step.${step.id}.description`)
  }

  function stepAction(step: OnboardingStep) {
    return step.actionKey ? t(step.actionKey) : t(`onboardingCenter.step.${step.id}.action`)
  }

  function stepSecondaryAction(step: OnboardingStep) {
    return step.secondaryActionKey ? t(step.secondaryActionKey) : t('onboardingCenter.importConfig')
  }

  function onRemindLater() {
    if (props.embedded) {
      emit('dismiss')
      return
    }
    setCollapsed(true)
  }

  function statusType(status: OnboardingStepStatus) {
    if (status === 'completed') return 'success'
    if (status === 'blocked') return 'warning'
    if (status === 'current') return 'primary'
    if (status === 'unavailable') return 'warning'
    return 'info'
  }

  function blockerKey(item: TenantReadinessResult['blocking'][number]) {
    return `${item.item}:${item.ref}:${item.reason}`
  }

  async function go(step: OnboardingStep, path: string, action: 'primary' | 'secondary') {
    trackStepAction(step, action)
    emit('navigate')
    await nextTick()
    void router.push(path)
  }

  function openDocs(step: OnboardingStep) {
    if (!step.docKey) return
    trackStepAction(step, 'docs')
    activeDocKey.value = step.docKey
    docsOpen.value = true
  }
</script>

<style scoped>
  .onboarding-center {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    margin-bottom: 0;
  }

  .onboarding-center.is-collapsed {
    flex: 0 0 auto;
  }

  .onboarding-center :deep(> .el-card__body) {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    padding: 0;
  }

  .onboarding-center__layout {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
    gap: clamp(8px, 1.2dvh, 16px);
  }

  .onboarding-center__hero,
  .onboarding-center__compact {
    padding: clamp(11px, 1.5dvh, 18px) clamp(16px, 1.5vw, 24px);
    border: 1px solid color-mix(in srgb, var(--color-primary) 20%, var(--color-border-light));
    border-radius: var(--radius-content);
    background: linear-gradient(
      135deg,
      color-mix(in srgb, var(--color-primary) 7%, var(--color-bg-card)) 0%,
      var(--color-bg-card) 58%
    );
  }

  .onboarding-center__header,
  .onboarding-center__compact,
  .onboarding-step__body,
  .onboarding-step__title-row,
  .onboarding-center__progress-copy {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ops-section-gap);
  }

  .onboarding-center__heading {
    min-width: 0;
  }

  .onboarding-center__eyebrow {
    display: block;
    margin-bottom: 3px;
    color: var(--color-primary-text);
    font-size: var(--font-size-xs);
    font-weight: 650;
    letter-spacing: 0.03em;
  }

  .onboarding-center__heading h2 {
    margin: 0;
    color: var(--color-text-primary);
    font-size: clamp(16px, 1.85dvh, 20px);
    font-weight: 700;
    line-height: var(--line-height-tight);
  }

  .onboarding-center__heading p,
  .onboarding-center__success p,
  .onboarding-step__copy p {
    margin: 4px 0 0;
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
    line-height: 1.5;
  }

  .onboarding-center__header-actions,
  .onboarding-step__actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
    flex-shrink: 0;
  }

  .onboarding-step__actions :deep(.el-button) {
    min-width: 118px;
    justify-content: center;
  }

  .onboarding-center__progress {
    margin-top: clamp(8px, 1.15dvh, 14px);
  }

  .onboarding-center__progress-copy {
    margin-bottom: 6px;
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
  }

  .onboarding-center__progress-copy strong {
    font-family: var(--font-mono);
    font-size: clamp(14px, 1.65dvh, 17px);
    font-variant-numeric: tabular-nums;
    color: var(--color-text-primary);
  }

  .onboarding-center__partial,
  .onboarding-center__success {
    margin-top: var(--space-sm);
  }

  .onboarding-center__success {
    display: flex;
    align-items: flex-start;
    gap: var(--space-sm);
    padding: var(--space-sm) var(--space-md);
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-success) 24%, var(--color-border-light));
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 8%, transparent);
  }

  .onboarding-center__success p {
    color: var(--color-text-secondary);
  }

  /* 五步清单卡片化并纵向均分铺满，宽屏与 13 寸桌面均可稳定平衡呈现 */
  .onboarding-center__steps {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: clamp(6px, 0.9dvh, 12px);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .onboarding-step {
    position: relative;
    flex: 1 1 auto;
    display: grid;
    grid-template-columns: clamp(28px, 3.3dvh, 36px) minmax(0, 1fr);
    align-items: center;
    gap: clamp(12px, 1.3vw, 18px);
    min-height: clamp(54px, 7.2dvh, 96px);
    padding: clamp(8px, 1.15dvh, 16px) clamp(14px, 1.4vw, 22px);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background-color: var(--color-bg-card);
    --step-accent: var(--color-border);
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  /* 用内缩色条替代粗左边框，避免大圆角拐角挤压变形 */
  .onboarding-step::before {
    content: '';
    position: absolute;
    left: 0;
    top: 10px;
    bottom: 10px;
    width: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--step-accent);
  }

  .onboarding-step:hover {
    border-color: color-mix(in srgb, var(--color-primary) 28%, var(--color-border));
    background-color: color-mix(in srgb, var(--color-primary) 4%, var(--color-bg-card));
  }

  .onboarding-step.is-completed {
    --step-accent: var(--color-success);
    background-color: color-mix(in srgb, var(--color-success) 4%, var(--color-bg-card));
  }

  .onboarding-step.is-current {
    --step-accent: var(--color-primary);
    border-color: color-mix(in srgb, var(--color-primary) 32%, var(--color-border-light));
    background-color: color-mix(in srgb, var(--color-primary) 6%, var(--color-bg-card));
  }

  .onboarding-step.is-blocked,
  .onboarding-step.is-unavailable {
    --step-accent: var(--color-warning);
  }

  .onboarding-step__marker {
    display: grid;
    place-items: center;
    width: clamp(28px, 3.3dvh, 36px);
    height: clamp(28px, 3.3dvh, 36px);
    border: 1px solid var(--color-border);
    border-radius: 50%;
    color: var(--color-text-secondary);
    background: var(--color-bg-subtle);
    font-size: var(--font-size-sm);
    font-weight: 650;
  }

  .onboarding-step.is-completed .onboarding-step__marker {
    border-color: var(--color-success);
    color: var(--color-on-status);
    /* solid-accent-ok: 圆形步骤序号徽章 */
    background: var(--color-success);
  }

  .onboarding-step.is-current .onboarding-step__marker {
    border-color: var(--color-primary);
    color: var(--color-on-primary);
    /* solid-accent-ok: 圆形步骤序号徽章 */
    background: var(--color-primary);
  }

  .onboarding-step.is-blocked .onboarding-step__marker,
  .onboarding-step.is-unavailable .onboarding-step__marker {
    border-color: var(--color-warning);
    color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 10%, var(--color-bg-subtle));
  }

  .onboarding-step__body {
    align-items: center;
    min-width: 0;
  }

  .onboarding-step__copy {
    flex: 1;
    min-width: 0;
  }

  .onboarding-step__title-row {
    justify-content: flex-start;
    gap: var(--space-sm);
  }

  .onboarding-step__title-row h3 {
    margin: 0;
    color: var(--color-text-primary);
    font-size: clamp(14px, 1.55dvh, 15.5px);
    font-weight: 650;
  }

  .onboarding-step__blockers {
    margin-top: 6px;
    padding: 6px 10px;
    border: 1px solid color-mix(in srgb, var(--color-warning) 24%, transparent);
    border-radius: var(--radius-button);
    background: color-mix(in srgb, var(--color-warning) 7%, transparent);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
  }

  .onboarding-step__blockers ul {
    display: grid;
    gap: 2px;
    margin: 4px 0 0;
    padding-left: var(--space-lg);
  }

  .onboarding-step__blockers li {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .onboarding-step__blockers li span:first-child {
    margin-right: var(--space-xs);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
  }

  .onboarding-step__more {
    display: block;
    margin-top: var(--space-xs);
  }

  .onboarding-center__compact-copy {
    display: grid;
    min-width: 0;
  }

  .onboarding-center__compact-copy span:last-child {
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
  }

  .onboarding-center--embedded .onboarding-center__layout {
    gap: 10px;
  }

  .onboarding-center--embedded .onboarding-center__hero {
    padding: 12px 14px;
    background: var(--surface-recessed);
    border-color: var(--color-border-light);
  }

  .onboarding-center--embedded .onboarding-center__heading h2 {
    font-size: 15px;
  }

  .onboarding-center--embedded .onboarding-center__progress {
    margin-top: 10px;
  }

  .onboarding-center--embedded .onboarding-step {
    flex: 0 0 auto;
    align-items: flex-start;
    min-height: 0;
    padding: 12px 14px;
  }

  .onboarding-center--embedded .onboarding-step.is-completed {
    opacity: 0.72;
    padding: 10px 14px;
  }

  .onboarding-center--embedded .onboarding-step__body {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .onboarding-center--embedded .onboarding-step__actions {
    justify-content: flex-start;
  }

  .onboarding-center--embedded .onboarding-step__actions :deep(.el-button) {
    min-width: 118px;
    padding-inline: 10px;
  }

  @media (max-width: 900px) {
    .onboarding-step {
      align-items: flex-start;
    }

    .onboarding-center__header,
    .onboarding-center__compact,
    .onboarding-step__body {
      align-items: stretch;
      flex-direction: column;
    }

    .onboarding-center__header-actions,
    .onboarding-step__actions {
      justify-content: flex-start;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .onboarding-step {
      transition: none;
    }
  }
</style>

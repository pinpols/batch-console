<template>
  <section class="session-card" aria-labelledby="session-security-title">
    <header class="session-card__header">
      <div class="session-card__title-group">
        <span class="session-card__badge" :class="`is-${authLevelTag.type}`" aria-hidden="true">
          <ShieldCheck :size="15" />
        </span>
        <h2 id="session-security-title" class="session-card__title">
          {{ t('myAccount.sessionSecurityTitle') }}
        </h2>
      </div>
      <div class="session-card__methods">
        <el-tag
          size="small"
          effect="plain"
          :type="authLevelTag.type"
          class="session-card__pill"
          :class="`is-${authLevelTag.type}`"
        >
          {{ authLevelTag.label }}
        </el-tag>
        <el-tag
          v-for="method in resolvedMethods"
          :key="method"
          size="small"
          effect="plain"
          type="info"
          class="session-card__pill is-method"
        >
          {{ methodLabel(method) }}
        </el-tag>
      </div>
    </header>

    <!-- 三列紧凑时间条：均分三列加竖向细分隔线，避免视觉留白不均 -->
    <dl class="session-card__times">
      <div class="session-card__time-item">
        <dt>{{ t('myAccount.sessionCreatedAtLabel') }}</dt>
        <dd>{{ formattedSessionCreatedAt }}</dd>
      </div>
      <div class="session-card__time-item">
        <dt>{{ t('myAccount.sessionAuthTimeLabel') }}</dt>
        <dd>{{ formattedAuthTime }}</dd>
      </div>
      <div class="session-card__time-item">
        <dt class="session-card__time-label">
          <span>{{ t('myAccount.lastStrongAuthLabel') }}</span>
          <el-tooltip
            :content="t('myAccount.strongAuthTooltip')"
            placement="top"
            :trigger-keys="[]"
          >
            <button
              type="button"
              class="session-card__hint-btn"
              :aria-label="t('myAccount.strongAuthTooltip')"
            >
              <CircleHelp :size="12" aria-hidden="true" />
            </button>
          </el-tooltip>
        </dt>
        <dd class="session-card__strong-val" :class="{ 'is-muted': !props.lastStrongAuthAt }">
          <span
            class="session-card__status-dot"
            :class="props.lastStrongAuthAt ? 'is-verified' : 'is-pending'"
            aria-hidden="true"
          />
          <span>{{ formattedLastStrongAuthAt }}</span>
        </dd>
      </div>
    </dl>

    <!-- 严格区分“平台支持 / 本人绑定 / 本次登录使用”三层语义，状态列居中对齐并以语义色区分已启用与未启用 -->
    <div v-if="capabilities" class="session-card__matrix" role="table">
      <div class="session-card__row session-card__row--head" role="row">
        <span role="columnheader">{{ t('myAccount.matrixColMethod') }}</span>
        <span class="session-card__col-center" role="columnheader">{{
          t('myAccount.matrixColPlatform')
        }}</span>
        <span class="session-card__col-center" role="columnheader">{{
          t('myAccount.matrixColEnrolled')
        }}</span>
        <span class="session-card__col-center" role="columnheader">{{
          t('myAccount.matrixColUsedNow')
        }}</span>
      </div>
      <div v-for="row in factorRows" :key="row.key" class="session-card__row" role="row">
        <span class="session-card__cell-name" role="cell">
          <component :is="row.icon" :size="13" class="session-card__row-icon" aria-hidden="true" />
          <span>{{ row.label }}</span>
        </span>
        <span
          class="session-card__col-center"
          :class="row.platformSupported ? 'is-positive' : 'is-muted'"
          role="cell"
        >
          {{
            row.platformSupported
              ? t('myAccount.platformSupported')
              : t('myAccount.platformUnsupported')
          }}
        </span>
        <span
          class="session-card__col-center"
          :class="row.enrolledPositive ? 'is-positive' : 'is-muted'"
          role="cell"
        >
          {{ row.enrolledLabel }}
        </span>
        <span class="session-card__col-center" role="cell">
          <span class="session-card__used-pill" :class="row.usedNow ? 'is-active' : 'is-muted'">
            {{ row.usedNowLabel }}
          </span>
        </span>
      </div>
    </div>

    <!-- 近期登录记录（近 10 次）：利用右栏底部自然空间，内部滚动不撑高一屏 -->
    <div v-if="loginHistoryState === 'loaded'" class="session-history">
      <div class="session-history__head">
        <span>{{ t('myAccount.loginHistoryTitle') }}</span>
        <span class="session-history__count">{{ loginHistory.length }}</span>
      </div>
      <p v-if="loginHistory.length === 0" class="session-history__empty">
        {{ t('myAccount.loginHistoryEmpty') }}
      </p>
      <ul v-else class="session-history__list">
        <li v-for="ev in loginHistory" :key="ev.id" class="session-history__item">
          <span class="session-history__action">
            <component
              :is="historyActionIcon(ev.action)"
              :size="13"
              class="session-history__icon"
              aria-hidden="true"
            />
            <span>{{ historyActionLabel(ev.action) }}</span>
          </span>
          <span class="session-history__meta" :title="historyClientSummary(ev)">
            {{ historyClientSummary(ev) }}
          </span>
          <span class="session-history__right">
            <span class="session-history__time">{{ fmtDatetime(ev.occurredAt) }}</span>
            <span
              class="session-history__status"
              :class="ev.result === 'SUCCESS' ? 'is-ok' : 'is-fail'"
            >
              {{
                ev.result === 'SUCCESS'
                  ? t('myAccount.loginHistorySuccess')
                  : t('myAccount.loginHistoryFailed')
              }}
            </span>
          </span>
        </li>
      </ul>
    </div>

    <div v-if="$slots.footer" class="session-card__footer">
      <slot name="footer" />
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed, onMounted, watch, type Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    Building2,
    CircleHelp,
    Fingerprint,
    KeyRound,
    Laptop,
    ShieldCheck,
    Smartphone,
  } from '@lucide/vue'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import type { ConsoleAuthLevel } from '@/types'
  import { fmtDatetime } from '@/utils/datetime'
  import { useAccountSecurityState } from '@/composables/useAccountSecurityState'

  const props = defineProps<{
    sessionCreatedAt?: string | null
    authenticatedAt?: string | null
    lastStrongAuthAt?: string | null
    authMethods?: string[]
    authLevel?: ConsoleAuthLevel | null
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const {
    capabilities,
    passkeys,
    passkeysState,
    totpStatus,
    totpState,
    trustedDevices,
    devicesState,
    oidcIdentities,
    oidcState,
    loginHistory,
    loginHistoryState,
    refreshAll,
  } = useAccountSecurityState()

  const HISTORY_ACTION_I18N: Record<string, string> = {
    'auth.login': 'myAccount.authMethodPassword',
    'auth.login.mfa_challenge': 'myAccount.loginHistoryActionChallenge',
    'auth.mfa.verify': 'myAccount.loginHistoryActionMfa',
    'auth.passkey.login': 'myAccount.authMethodPasskey',
    'auth.oidc.login': 'myAccount.authMethodOidc',
  }

  const HISTORY_ACTION_ICON: Record<string, Component> = {
    'auth.passkey.login': Fingerprint,
    'auth.mfa.verify': Smartphone,
    'auth.oidc.login': Building2,
  }

  const METHOD_LABEL_I18N: Record<string, string> = {
    pwd: 'myAccount.authMethodPassword',
    oidc: 'myAccount.authMethodOidc',
    passkey: 'myAccount.authMethodPasskey',
    totp: 'myAccount.authMethodTotp',
    recovery_code: 'myAccount.authMethodRecoveryCode',
    trusted_device: 'myAccount.authMethodTrustedDevice',
    unknown: 'myAccount.authMethodUnknown',
  }

  function historyActionLabel(action: string): string {
    const key = HISTORY_ACTION_I18N[action]
    return key ? t(key) : action
  }

  function historyActionIcon(action: string): Component {
    return HISTORY_ACTION_ICON[action] ?? KeyRound
  }

  function historyClientSummary(ev: { deviceLabel?: string; clientIp?: string }): string {
    const device = ev.deviceLabel?.trim() || t('myAccount.loginHistoryUnknownDevice')
    const ip = ev.clientIp?.trim() || t('myAccount.loginHistoryUnknownIp')
    return `${device} · ${ip}`
  }

  const scopeKey = computed(() => `${auth.userInfo?.username ?? ''}::${tenant.tenantId ?? ''}`)
  const hasKnownMethods = computed(() => Boolean(props.authMethods && props.authMethods.length > 0))
  const resolvedMethods = computed(() =>
    hasKnownMethods.value && props.authMethods ? props.authMethods : ['unknown'],
  )

  const authLevelTag = computed(() => {
    if (props.authLevel === 'STRONG') {
      return { type: 'success' as const, label: t('myAccount.authLevelStrong') }
    }
    if (props.authLevel === 'STANDARD') {
      return { type: 'primary' as const, label: t('myAccount.authLevelStandard') }
    }
    return { type: 'info' as const, label: t('myAccount.authLevelUnknown') }
  })

  const formattedSessionCreatedAt = computed(() =>
    props.sessionCreatedAt ? fmtDatetime(props.sessionCreatedAt) : t('myAccount.valueUnknown'),
  )

  const formattedAuthTime = computed(() =>
    props.authenticatedAt ? fmtDatetime(props.authenticatedAt) : t('myAccount.valueUnknown'),
  )

  const formattedLastStrongAuthAt = computed(() =>
    props.lastStrongAuthAt
      ? fmtDatetime(props.lastStrongAuthAt)
      : t('myAccount.strongAuthNotCompleted'),
  )

  function methodLabel(method: string): string {
    const key = METHOD_LABEL_I18N[method]
    return key ? t(key) : method
  }

  function usedLabel(amr: string): string {
    if (!hasKnownMethods.value) return t('myAccount.valueUnknown')
    return props.authMethods?.includes(amr) ? t('myAccount.usedYes') : t('myAccount.usedNo')
  }

  const passkeyEnrolledLabel = computed(() => {
    if (!capabilities.value?.passkeyEnabled) return t('myAccount.platformUnsupported')
    if (passkeysState.value === 'loading') return t('common.loading')
    if (passkeysState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (passkeysState.value === 'loaded' && passkeys.value.length > 0) {
      return t('myAccount.enrolledPasskeyCount', { count: passkeys.value.length })
    }
    return t('myAccount.enrolledNotBound')
  })

  const totpEnrolledLabel = computed(() => {
    if (!capabilities.value?.totpEnabled) return t('myAccount.platformUnsupported')
    if (totpState.value === 'loading') return t('common.loading')
    if (totpState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (totpState.value === 'loaded' && totpStatus.value?.enabled) {
      return t('myAccount.enrolledBound')
    }
    return t('myAccount.enrolledNotBound')
  })

  const trustedDeviceEnrolledLabel = computed(() => {
    if (!capabilities.value?.trustedDeviceEnabled) return t('myAccount.platformUnsupported')
    if (devicesState.value === 'loading') return t('common.loading')
    if (devicesState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (devicesState.value === 'loaded' && trustedDevices.value) {
      if (!trustedDevices.value.eligible) return t('myAccount.trustedDevicePolicyBlocked')
      const count = trustedDevices.value.items.length
      return count > 0
        ? t('myAccount.trustedDeviceActiveCount', { count })
        : t('myAccount.enrolledNotBound')
    }
    return t('myAccount.enrolledNotBound')
  })

  const oidcEnrolledLabel = computed(() => {
    if (!capabilities.value?.oidcEnabled) return t('myAccount.platformUnsupported')
    if (oidcState.value === 'loading') return t('common.loading')
    if (oidcState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (oidcState.value === 'loaded' && oidcIdentities.value.length > 0) {
      return t('myAccount.enrolledBound')
    }
    return t('myAccount.enrolledNotBound')
  })

  const factorRows = computed(() => {
    if (!capabilities.value) return []
    const isUsed = (amr: string) =>
      Boolean(hasKnownMethods.value && props.authMethods?.includes(amr))
    return [
      {
        key: 'pwd',
        icon: KeyRound,
        label: t('myAccount.authMethodPassword'),
        platformSupported: capabilities.value.passwordEnabled,
        enrolledLabel: t('myAccount.enrolledConfigured'),
        enrolledPositive: true,
        usedNow: isUsed('pwd'),
        usedNowLabel: usedLabel('pwd'),
      },
      {
        key: 'passkey',
        icon: Fingerprint,
        label: t('myAccount.factorPasskey'),
        platformSupported: capabilities.value.passkeyEnabled,
        enrolledLabel: passkeyEnrolledLabel.value,
        enrolledPositive: passkeysState.value === 'loaded' && passkeys.value.length > 0,
        usedNow: isUsed('passkey'),
        usedNowLabel: usedLabel('passkey'),
      },
      {
        key: 'totp',
        icon: Smartphone,
        label: t('myAccount.factorTotp'),
        platformSupported: capabilities.value.totpEnabled,
        enrolledLabel: totpEnrolledLabel.value,
        enrolledPositive: totpState.value === 'loaded' && Boolean(totpStatus.value?.enabled),
        usedNow: isUsed('totp'),
        usedNowLabel: usedLabel('totp'),
      },
      {
        key: 'trusted_device',
        icon: Laptop,
        label: t('myAccount.factorTrustedDevice'),
        platformSupported: capabilities.value.trustedDeviceEnabled,
        enrolledLabel: trustedDeviceEnrolledLabel.value,
        enrolledPositive:
          devicesState.value === 'loaded' && (trustedDevices.value?.items.length ?? 0) > 0,
        usedNow: isUsed('trusted_device'),
        usedNowLabel: usedLabel('trusted_device'),
      },
      {
        key: 'oidc',
        icon: Building2,
        label: t('myAccount.authMethodOidc'),
        platformSupported: capabilities.value.oidcEnabled,
        enrolledLabel: oidcEnrolledLabel.value,
        enrolledPositive: oidcState.value === 'loaded' && oidcIdentities.value.length > 0,
        usedNow: isUsed('oidc'),
        usedNowLabel: usedLabel('oidc'),
      },
    ]
  })

  onMounted(() => {
    void refreshAll(scopeKey.value)
  })

  watch(scopeKey, (next, prev) => {
    if (next !== prev) void refreshAll(next)
  })
</script>

<style scoped>
  .session-card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    height: 100%;
    padding: 14px 16px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    overflow: hidden;
    box-sizing: border-box;
  }

  .session-card__header {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .session-card__title-group {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .session-card__badge {
    flex: none;
    width: 30px;
    height: 30px;
    border-radius: 8px;
    display: inline-grid;
    place-items: center;
    color: var(--color-text-secondary);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
  }

  .session-card__badge.is-primary {
    color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
    border-color: color-mix(in srgb, var(--color-primary) 22%, transparent);
  }

  .session-card__badge.is-success {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 12%, transparent);
    border-color: color-mix(in srgb, var(--color-success) 26%, transparent);
  }

  .session-card__title {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .session-card__methods {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .session-card__pill {
    display: inline-flex;
    align-items: center;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.5;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
  }

  .session-card__pill.is-primary {
    color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
    border-color: color-mix(in srgb, var(--color-primary) 26%, transparent);
  }

  .session-card__pill.is-success {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 12%, transparent);
    border-color: color-mix(in srgb, var(--color-success) 28%, transparent);
  }

  .session-card__pill.is-method {
    color: var(--color-text-secondary);
    background: var(--color-bg-subtle);
    border-color: var(--color-border-light);
  }

  .session-card__times {
    flex-shrink: 0;
    margin: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0;
    padding: 8px 12px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
  }

  .session-card__time-item {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    padding-right: 12px;
  }

  .session-card__time-item + .session-card__time-item {
    padding-left: 12px;
    border-left: 1px solid var(--color-border-light);
  }

  .session-card__time-item:last-child {
    padding-right: 0;
  }

  .session-card__time-item dt {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
  }

  .session-card__time-label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .session-card__hint-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    line-height: 1;
  }

  .session-card__hint-btn:hover {
    color: var(--color-text-secondary);
  }

  .session-card__time-item dd {
    margin: 0;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-text-primary);
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .session-card__time-item dd.is-muted {
    color: var(--color-text-tertiary);
    font-weight: 400;
  }

  .session-card__strong-val {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .session-card__status-dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .session-card__status-dot.is-verified {
    background: var(--color-success);
  }

  .session-card__status-dot.is-pending {
    background: color-mix(in srgb, var(--color-text-tertiary) 60%, transparent);
  }

  .session-card__matrix {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
  }

  .session-card__row {
    display: grid;
    grid-template-columns: minmax(0, 1.35fr) repeat(3, minmax(0, 0.9fr));
    gap: 8px;
    padding: 6px 6px;
    font-size: 12.5px;
    color: var(--color-text-secondary);
    align-items: center;
    border-bottom: 1px solid color-mix(in srgb, var(--color-border-light) 70%, transparent);
  }

  .session-card__row:last-child {
    border-bottom: none;
    padding-bottom: 2px;
  }

  .session-card__row--head {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--color-text-tertiary);
    border-bottom: 1px solid var(--color-border-light);
    padding: 2px 6px 6px;
  }

  .session-card__col-center {
    text-align: center;
  }

  .session-card__col-center.is-positive {
    color: var(--color-text-primary);
    font-weight: 500;
  }

  .session-card__col-center.is-muted {
    color: var(--color-text-tertiary);
  }

  .session-card__used-pill {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 34px;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 11.5px;
    font-weight: 500;
  }

  .session-card__used-pill.is-active {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
    border: 1px solid color-mix(in srgb, var(--color-success) 26%, transparent);
  }

  .session-card__used-pill.is-muted {
    color: var(--color-text-tertiary);
  }

  .session-card__cell-name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--color-text-primary);
    font-weight: 500;
    min-width: 0;
  }

  .session-card__row-icon {
    flex: none;
    color: var(--color-text-tertiary);
  }

  .session-history {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1 1 auto;
    min-height: 0;
    padding-top: 8px;
    border-top: 1px solid var(--color-border-light);
    overflow: hidden;
  }

  .session-history__head {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  .session-history__count {
    font-size: 11px;
    font-weight: 500;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .session-history__empty {
    margin: 0;
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  .session-history__list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }

  .session-history__item {
    display: grid;
    grid-template-columns: minmax(112px, 1.05fr) minmax(0, 1.35fr) auto;
    align-items: center;
    gap: 12px;
    padding: 5px 4px;
    font-size: 12px;
    border-bottom: 1px solid color-mix(in srgb, var(--color-border-light) 55%, transparent);
  }

  .session-history__item:last-child {
    border-bottom: none;
  }

  .session-history__action {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--color-text-primary);
    white-space: nowrap;
  }

  .session-history__icon {
    flex: none;
    color: var(--color-text-tertiary);
  }

  .session-history__meta {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }

  .session-history__right {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .session-history__time {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .session-history__status {
    font-size: 11px;
    font-weight: 500;
    padding: 1px 6px;
    border-radius: 999px;
  }

  .session-history__status.is-ok {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 13%, transparent);
  }

  .session-history__status.is-fail {
    color: var(--color-danger-text);
    background: color-mix(in srgb, var(--color-danger) 13%, transparent);
  }

  @media (max-width: 1024px) {
    .session-history__list {
      max-height: 180px;
    }
  }

  @media (max-width: 640px) {
    .session-card__times {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }

    .session-card__time-item + .session-card__time-item {
      padding-left: 0;
      border-left: none;
      padding-top: 8px;
      border-top: 1px solid var(--color-border-light);
    }
  }
</style>

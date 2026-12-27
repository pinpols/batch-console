<template>
  <div class="m-session-stack">
    <!-- 模块 1：当前会话与认证状态（紧凑行距） -->
    <section class="m-card m-session-card" aria-labelledby="m-session-security-title">
      <div class="m-sec__head">
        <div class="m-sec__title-group">
          <ShieldCheck :size="16" aria-hidden="true" />
          <h2 id="m-session-security-title">{{ t('myAccount.sessionSecurityTitle') }}</h2>
        </div>
        <span class="m-chip" :class="authLevelChipClass">{{ authLevelLabel }}</span>
      </div>

      <dl class="m-sec__meta">
        <div class="m-sec__meta-row">
          <dt>{{ t('myAccount.sessionMethodsLabel') }}</dt>
          <dd class="m-sec__methods">
            <span
              v-for="method in resolvedMethods"
              :key="method"
              class="m-chip"
              :class="method === 'unknown' ? '' : 'm-chip--success'"
            >
              {{ methodLabel(method) }}
            </span>
          </dd>
        </div>
        <div class="m-sec__meta-row">
          <dt>{{ t('myAccount.sessionCreatedAtLabel') }}</dt>
          <dd class="m-sec__mono">{{ formattedSessionCreatedAt }}</dd>
        </div>
        <div class="m-sec__meta-row">
          <dt>{{ t('myAccount.sessionAuthTimeLabel') }}</dt>
          <dd class="m-sec__mono">{{ formattedAuthTime }}</dd>
        </div>
        <div class="m-sec__meta-row">
          <dt>{{ t('myAccount.lastStrongAuthLabel') }}</dt>
          <dd class="m-sec__mono">{{ formattedLastStrongAuthAt }}</dd>
        </div>
      </dl>

      <!-- 区分平台支持 / 本人绑定 / 本次使用，适配 375px 窄屏无横向溢出 -->
      <ul v-if="factorRows.length > 0" class="m-sec__matrix">
        <li v-for="row in factorRows" :key="row.key" class="m-sec__matrix-row">
          <div class="m-sec__matrix-main">
            <span class="m-sec__matrix-name">{{ row.label }}</span>
            <span class="m-sec__matrix-sub">
              {{
                row.platformSupported
                  ? t('myAccount.platformSupported')
                  : t('myAccount.platformUnsupported')
              }}
              · {{ row.enrolledLabel }}
            </span>
          </div>
          <span class="m-chip" :class="row.usedNow ? 'm-chip--success' : ''">
            {{ t('myAccount.matrixColUsedNow') }}: {{ row.usedNowLabel }}
          </span>
        </li>
      </ul>
    </section>

    <!-- 模块 2：近期登录记录（移动端精简展示近 3 次，避免拉长滚动） -->
    <section
      v-if="loginHistoryState === 'loaded'"
      class="m-card m-session-card"
      aria-labelledby="m-login-history-title"
    >
      <div class="m-sec__history-head">
        <h2 id="m-login-history-title" class="m-sec__history-title">
          {{ t('myAccount.loginHistoryMobileTitle') }}
        </h2>
        <span class="m-sec__history-count">{{ recentLoginHistory.length }}</span>
      </div>
      <p v-if="recentLoginHistory.length === 0" class="m-sec__history-empty">
        {{ t('myAccount.loginHistoryEmpty') }}
      </p>
      <ul v-else class="m-sec__history-list">
        <li v-for="ev in recentLoginHistory" :key="ev.id" class="m-sec__history-item">
          <div class="m-sec__history-main">
            <span class="m-sec__history-action">
              <component
                :is="historyActionIcon(ev.action)"
                :size="13"
                class="m-sec__history-icon"
                aria-hidden="true"
              />
              <span>{{ historyActionLabel(ev.action) }}</span>
            </span>
            <span class="m-sec__history-sub">
              {{ historyClientSummary(ev) }} · <MRelativeTime :value="ev.occurredAt" />
            </span>
          </div>
          <span
            class="m-chip"
            :class="ev.result === 'SUCCESS' ? 'm-chip--success' : 'm-chip--danger'"
          >
            {{
              ev.result === 'SUCCESS'
                ? t('myAccount.loginHistorySuccess')
                : t('myAccount.loginHistoryFailed')
            }}
          </span>
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { computed, type Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Building2, Fingerprint, KeyRound, ShieldCheck, Smartphone } from '@lucide/vue'
  import { useAuthStore } from '@/stores/auth'
  import { useAccountSecurityState } from '@/composables/useAccountSecurityState'
  import { fmtDatetime } from '@/utils/datetime'
  import MRelativeTime from '@/layout-mobile/MRelativeTime.vue'

  const { t } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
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
  } = useAccountSecurityState()

  const MOBILE_LOGIN_HISTORY_LIMIT = 3
  const recentLoginHistory = computed(() => loginHistory.value.slice(0, MOBILE_LOGIN_HISTORY_LIMIT))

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

  const authMethods = computed(() => auth.userInfo?.authMethods ?? [])
  const hasKnownMethods = computed(() => authMethods.value.length > 0)
  const resolvedMethods = computed(() => (hasKnownMethods.value ? authMethods.value : ['unknown']))

  const authLevelChipClass = computed(() => {
    const level = auth.userInfo?.authLevel
    if (level === 'STRONG') return 'm-chip--success'
    if (level === 'STANDARD') return 'm-chip--info'
    return ''
  })

  const authLevelLabel = computed(() => {
    const level = auth.userInfo?.authLevel
    if (level === 'STRONG') return t('myAccount.authLevelStrong')
    if (level === 'STANDARD') return t('myAccount.authLevelStandard')
    return t('myAccount.authLevelUnknown')
  })

  const formattedSessionCreatedAt = computed(() =>
    auth.userInfo?.sessionCreatedAt
      ? fmtDatetime(auth.userInfo.sessionCreatedAt)
      : t('myAccount.valueUnknown'),
  )

  const formattedAuthTime = computed(() =>
    auth.userInfo?.authenticatedAt
      ? fmtDatetime(auth.userInfo.authenticatedAt)
      : t('myAccount.valueUnknown'),
  )

  const formattedLastStrongAuthAt = computed(() =>
    auth.userInfo?.lastStrongAuthAt
      ? fmtDatetime(auth.userInfo.lastStrongAuthAt)
      : t('myAccount.strongAuthNotCompleted'),
  )

  const METHOD_LABEL_I18N: Record<string, string> = {
    pwd: 'myAccount.authMethodPassword',
    oidc: 'myAccount.authMethodOidc',
    passkey: 'myAccount.authMethodPasskey',
    totp: 'myAccount.authMethodTotp',
    recovery_code: 'myAccount.authMethodRecoveryCode',
    trusted_device: 'myAccount.authMethodTrustedDevice',
    unknown: 'myAccount.authMethodUnknown',
  }

  function methodLabel(method: string): string {
    const key = METHOD_LABEL_I18N[method]
    return key ? t(key) : method
  }

  function usedNowState(amr: string): { usedNow: boolean; label: string } {
    if (!hasKnownMethods.value) {
      return { usedNow: false, label: t('myAccount.valueUnknown') }
    }
    const usedNow = authMethods.value.includes(amr)
    return { usedNow, label: usedNow ? t('myAccount.usedYes') : t('myAccount.usedNo') }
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
    const pwdState = usedNowState('pwd')
    const passkeyState = usedNowState('passkey')
    const totpUsed = usedNowState('totp')
    const deviceState = usedNowState('trusted_device')
    const oidcUsed = usedNowState('oidc')
    return [
      {
        key: 'pwd',
        label: t('myAccount.authMethodPassword'),
        platformSupported: capabilities.value.passwordEnabled,
        enrolledLabel: t('myAccount.enrolledConfigured'),
        usedNow: pwdState.usedNow,
        usedNowLabel: pwdState.label,
      },
      {
        key: 'passkey',
        label: t('myAccount.factorPasskey'),
        platformSupported: capabilities.value.passkeyEnabled,
        enrolledLabel: passkeyEnrolledLabel.value,
        usedNow: passkeyState.usedNow,
        usedNowLabel: passkeyState.label,
      },
      {
        key: 'totp',
        label: t('myAccount.factorTotp'),
        platformSupported: capabilities.value.totpEnabled,
        enrolledLabel: totpEnrolledLabel.value,
        usedNow: totpUsed.usedNow,
        usedNowLabel: totpUsed.label,
      },
      {
        key: 'trusted_device',
        label: t('myAccount.factorTrustedDevice'),
        platformSupported: capabilities.value.trustedDeviceEnabled,
        enrolledLabel: trustedDeviceEnrolledLabel.value,
        usedNow: deviceState.usedNow,
        usedNowLabel: deviceState.label,
      },
      {
        key: 'oidc',
        label: t('myAccount.authMethodOidc'),
        platformSupported: capabilities.value.oidcEnabled,
        enrolledLabel: oidcEnrolledLabel.value,
        usedNow: oidcUsed.usedNow,
        usedNowLabel: oidcUsed.label,
      },
    ]
  })
</script>

<style scoped>
  .m-session-stack {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .m-session-card {
    padding: 11px 13px;
  }

  .m-sec__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .m-sec__title-group {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--ios-label);
    min-width: 0;
  }

  .m-sec__title-group h2 {
    margin: 0;
    font-family: var(--m-font-sans);
    font-size: 13.5px;
    font-weight: 600;
    line-height: 1.3;
    color: var(--ios-label-primary);
  }

  .m-sec__meta {
    margin: 8px 0 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .m-sec__meta-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 12px;
    line-height: 1.35;
  }

  .m-sec__meta-row dt {
    color: var(--ios-label-secondary);
    flex-shrink: 0;
  }

  .m-sec__meta-row dd {
    margin: 0;
    color: var(--ios-label);
    text-align: right;
    min-width: 0;
  }

  .m-sec__mono {
    font-variant-numeric: tabular-nums;
  }

  .m-sec__methods {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 4px;
  }

  .m-sec__matrix {
    list-style: none;
    margin: 8px 0 0;
    padding: 8px 0 0;
    border-top: 1px solid color-mix(in srgb, var(--m-border) 68%, transparent);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .m-sec__matrix-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .m-sec__matrix-main {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .m-sec__matrix-name {
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.3;
    color: var(--ios-label);
  }

  .m-sec__matrix-sub {
    font-size: 11.5px;
    color: var(--ios-label-tertiary);
    line-height: 1.3;
  }

  .m-sec__history-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 6px;
  }

  .m-sec__history-title {
    margin: 0;
    font-family: var(--m-font-sans);
    font-size: 13.5px;
    font-weight: 600;
    line-height: 1.3;
    color: var(--ios-label-primary);
  }

  .m-sec__history-count {
    font-size: 11.5px;
    font-weight: 500;
    color: var(--ios-label-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .m-sec__history-empty {
    margin: 0;
    font-size: 12px;
    color: var(--ios-label-tertiary);
  }

  .m-sec__history-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .m-sec__history-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-bottom: 6px;
    border-bottom: 1px solid color-mix(in srgb, var(--m-border) 50%, transparent);
  }

  .m-sec__history-item:last-child {
    padding-bottom: 0;
    border-bottom: none;
  }

  .m-sec__history-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }

  .m-sec__history-action {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--ios-label);
  }

  .m-sec__history-icon {
    flex: none;
    color: var(--ios-label-tertiary);
  }

  .m-sec__history-sub {
    font-size: 11.5px;
    color: var(--ios-label-tertiary);
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

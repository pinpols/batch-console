<template>
  <div class="m-sec-stack">
    <MAccountSessionCard
      id="m-account-panel-session"
      v-show="section !== 'factors'"
      role="tabpanel"
      aria-labelledby="m-account-tab-session"
    />

    <!-- 卡片 2：密码、通行密钥、身份验证器与可信设备管理（使用 v-show 避免切 Tab 重挂载抖动） -->
    <section
      v-if="showAnyFactor || showPasswordRow"
      id="m-account-panel-factors"
      v-show="section !== 'session'"
      role="tabpanel"
      aria-labelledby="m-account-tab-factors"
      class="m-card"
    >
      <div class="m-sec__head">
        <div class="m-sec__title-group">
          <LockKeyhole :size="16" aria-hidden="true" />
          <h2 id="m-security-factors-title">{{ t('myAccount.factorsTitle') }}</h2>
        </div>
      </div>
      <p class="m-sec__desc">{{ t('myAccount.factorsDesc') }}</p>

      <!-- 密码登录行：iOS 设置整行可点击入口（44px 触控高度） -->
      <div v-if="showPasswordRow" class="m-sec__block">
        <button type="button" class="m-sec__settings-row" @click="emit('changePassword')">
          <span class="m-sec__block-title">
            <KeyRound :size="15" class="m-sec__block-icon" aria-hidden="true" />
            <span>{{ t('myAccount.changePasswordTitle') }}</span>
            <span v-if="passwordWarn" class="m-sec__warn-tag">
              {{ t('myAccount.passwordStatusMustChange') }}
            </span>
          </span>
          <ChevronRight :size="16" class="m-sec__row-chevron" aria-hidden="true" />
        </button>
      </div>

      <!-- Passkey 多凭证管理 -->
      <div v-if="capabilities?.passkeyEnabled" class="m-sec__block">
        <div class="m-sec__block-head">
          <span class="m-sec__block-title">
            <Fingerprint :size="14" class="m-sec__block-icon" aria-hidden="true" />
            <span>{{ t('myAccount.passkeySectionTitle') }}</span>
          </span>
          <button
            type="button"
            class="m-sec__text-btn m-sec__text-btn--primary"
            :disabled="passkeyBusy || !webAuthnReady"
            @click="handleRegisterPasskey"
          >
            {{ passkeyBusy ? t('common.loading') : t('myAccount.btnAddPasskey') }}
          </button>
        </div>

        <div v-if="passkeysState === 'error'" class="m-sec__inline-state">
          <span class="m-sec__empty">{{ t('myAccount.enrolledLoadFailed') }}</span>
          <button
            type="button"
            class="m-sec__text-btn m-sec__text-btn--primary"
            @click="refreshPasskeys"
          >
            {{ t('common.retry') }}
          </button>
        </div>
        <p v-else-if="passkeys.length === 0" class="m-sec__empty">
          {{ t('myAccount.passkeyEmpty') }}
        </p>
        <ul v-else class="m-sec__list">
          <li v-for="item in passkeys" :key="item.id" class="m-sec__item">
            <div class="m-sec__item-info">
              <span class="m-sec__item-title">{{ item.label }}</span>
              <span class="m-sec__item-meta">
                {{
                  item.lastUsedAt ? fmtDatetime(item.lastUsedAt) : t('myAccount.passkeyNeverUsed')
                }}
              </span>
            </div>
            <div class="m-sec__item-actions">
              <button
                type="button"
                class="m-sec__text-btn m-sec__text-btn--primary"
                @click="handleRenamePasskey(item)"
              >
                {{ t('myAccount.btnRenamePasskey') }}
              </button>
              <button
                type="button"
                class="m-sec__text-btn m-sec__text-btn--danger"
                @click="handleDeletePasskey(item)"
              >
                {{ t('common.delete') }}
              </button>
            </div>
          </li>
        </ul>
      </div>

      <!-- TOTP 身份验证器与恢复码 -->
      <div v-if="capabilities?.totpEnabled" class="m-sec__block">
        <div class="m-sec__block-head">
          <span class="m-sec__block-title">
            <Smartphone :size="14" class="m-sec__block-icon" aria-hidden="true" />
            <span>{{ t('myAccount.totpSectionTitle') }}</span>
          </span>
          <button
            v-if="totpState === 'error'"
            type="button"
            class="m-sec__text-btn m-sec__text-btn--primary"
            :disabled="totpBusy"
            @click="refreshTotp"
          >
            {{ t('common.retry') }}
          </button>
          <button
            v-else-if="totpState === 'loaded' && totpStatus?.enabled === false && !pendingSetup"
            type="button"
            class="m-sec__text-btn m-sec__text-btn--primary"
            :disabled="totpBusy"
            @click="handleStartTotpSetup"
          >
            {{ t('myAccount.btnEnableTotp') }}
          </button>
          <button
            v-else-if="totpState === 'loaded' && totpStatus?.enabled"
            type="button"
            class="m-sec__text-btn m-sec__text-btn--primary"
            :disabled="totpBusy"
            @click="handleRegenerateRecovery"
          >
            {{ t('myAccount.btnRegenerateRecovery') }}
          </button>
          <span v-else class="m-sec__empty">
            {{ totpTagLabel }}
          </span>
        </div>

        <div v-if="pendingSetup" class="m-sec__setup">
          <div class="m-sec__setup-top">
            <p class="m-sec__empty">{{ t('myAccount.totpSetupHint') }}</p>
            <button type="button" class="m-inline-pill" @click="clearSensitiveState">
              {{ t('common.cancel') }}
            </button>
          </div>
          <div class="m-sec__qr-box">
            <TotpQrCode :uri="pendingSetup.otpauthUri" :label="t('myAccount.totpQrAria')" />
            <a class="m-sec__open-link" :href="pendingSetup.otpauthUri">
              {{ t('myAccount.totpOpenAuthenticator') }}
            </a>
          </div>
          <div class="m-sec__secret-row">
            <code class="m-sec__secret-code">{{ pendingSetup.secret }}</code>
            <button type="button" class="m-inline-pill" @click="copySecret(pendingSetup.secret)">
              {{ t('common.copy') }}
            </button>
          </div>
          <div class="m-sec__confirm-row">
            <div class="m-sec__input-box">
              <input
                v-model="totpCode"
                type="text"
                maxlength="6"
                inputmode="numeric"
                autocomplete="one-time-code"
                class="m-sec__input"
                :placeholder="t('myAccount.totpCodePlaceholder')"
              />
            </div>
            <button
              type="button"
              class="m-btn m-btn--primary m-sec__pill"
              :disabled="totpBusy || !totpCode.trim()"
              @click="handleConfirmTotpSetup"
            >
              {{ t('myAccount.btnConfirmTotp') }}
            </button>
          </div>
        </div>

        <ul v-if="totpState === 'loaded' && totpStatus?.enabled" class="m-sec__list">
          <li class="m-sec__item">
            <div class="m-sec__item-info">
              <span class="m-sec__item-title">{{ t('myAccount.authMethodTotp') }}</span>
              <span class="m-sec__item-meta">{{ totpTagLabel }}</span>
            </div>
            <div class="m-sec__item-actions">
              <button
                type="button"
                class="m-sec__text-btn m-sec__text-btn--danger"
                :disabled="totpBusy"
                @click="handleDisableTotp"
              >
                {{ t('myAccount.btnDisableTotp') }}
              </button>
            </div>
          </li>
        </ul>

        <div v-if="issuedRecoveryCodes.length > 0" class="m-sec__recovery">
          <div class="m-sec__recovery-head">
            <span class="m-sec__recovery-hint">{{ t('myAccount.recoveryCodesOnceHint') }}</span>
            <div class="m-sec__recovery-actions">
              <button type="button" class="m-inline-pill" @click="copyRecoveryCodes">
                {{ t('common.copy') }}
              </button>
              <button type="button" class="m-inline-pill" @click="clearSensitiveState">
                {{ t('myAccount.btnDismissRecoveryCodes') }}
              </button>
            </div>
          </div>
          <div class="m-sec__recovery-grid">
            <code v-for="code in issuedRecoveryCodes" :key="code">{{ code }}</code>
          </div>
        </div>
      </div>

      <!-- 可信设备管理 -->
      <div v-if="capabilities?.trustedDeviceEnabled" class="m-sec__block">
        <div class="m-sec__block-head">
          <span class="m-sec__block-title">
            <Laptop :size="14" class="m-sec__block-icon" aria-hidden="true" />
            <span>{{ t('myAccount.trustedDevicesSectionTitle') }}</span>
          </span>
          <button
            v-if="devicesState === 'loaded' && (trustedDevices?.items.length ?? 0) > 0"
            type="button"
            class="m-sec__text-btn m-sec__text-btn--danger"
            :disabled="deviceBusy"
            @click="handleRevokeAllDevices"
          >
            {{ t('myAccount.btnRevokeAllDevices') }}
          </button>
        </div>

        <p v-if="devicesState === 'loading'" class="m-sec__empty">{{ t('common.loading') }}</p>
        <div v-else-if="devicesState === 'error'" class="m-sec__inline-state">
          <span class="m-sec__empty">{{ t('myAccount.enrolledLoadFailed') }}</span>
          <button
            type="button"
            class="m-sec__text-btn m-sec__text-btn--primary"
            @click="refreshDevices"
          >
            {{ t('common.retry') }}
          </button>
        </div>
        <p
          v-else-if="devicesState === 'loaded' && trustedDevices && !trustedDevices.eligible"
          class="m-sec__empty"
        >
          {{ t('myAccount.trustedDeviceAdminBlockedHint') }}
        </p>
        <p
          v-else-if="devicesState === 'loaded' && (trustedDevices?.items.length ?? 0) === 0"
          class="m-sec__empty"
        >
          {{ t('myAccount.trustedDevicesEmpty') }}
        </p>
        <ul v-else-if="devicesState === 'loaded' && trustedDevices" class="m-sec__list">
          <li v-for="dev in trustedDevices.items" :key="dev.id" class="m-sec__item">
            <div class="m-sec__item-info">
              <div class="m-sec__item-title-row">
                <span class="m-sec__item-title">{{ dev.deviceName }}</span>
                <span v-if="dev.currentDevice" class="m-chip m-chip--success">
                  {{ t('myAccount.trustedDeviceCurrentTag') }}
                </span>
              </div>
              <span class="m-sec__item-meta">
                {{
                  dev.lastUsedAt
                    ? t('myAccount.trustedDeviceLastUsed', { time: fmtDatetime(dev.lastUsedAt) })
                    : t('myAccount.valueUnknown')
                }}
                <template v-if="dev.lastIp"> · {{ formatDeviceIp(dev.lastIp) }}</template>
              </span>
            </div>
            <div class="m-sec__item-actions">
              <button
                type="button"
                class="m-sec__text-btn m-sec__text-btn--danger"
                :disabled="deviceBusy"
                @click="handleRevokeDevice(dev)"
              >
                {{
                  dev.currentDevice
                    ? t('myAccount.btnUntrustCurrentDevice')
                    : t('myAccount.btnRevokeDevice')
                }}
              </button>
            </div>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { ChevronRight, Fingerprint, KeyRound, Laptop, LockKeyhole, Smartphone } from '@lucide/vue'
  import TotpQrCode from '@/components/common/TotpQrCode.vue'
  import MAccountSessionCard from './MAccountSessionCard.vue'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import {
    passkeyApi,
    totpApi,
    trustedDeviceApi,
    type ConsolePasskeySummary,
    type ConsoleTotpSetup,
    type ConsoleTrustedDeviceSummary,
  } from '@/api/authFactors'
  import { useAccountSecurityState } from '@/composables/useAccountSecurityState'
  import { confirmActionSheet } from '@/layout-mobile/MActionSheet'
  import { copyText } from '@/utils/clipboard'
  import { fmtDatetime } from '@/utils/datetime'
  import {
    createPasskeyCredential,
    inferDefaultPasskeyLabel,
    isWebAuthnCancelError,
    isWebAuthnSupported,
    isWebAuthnUnsupportedError,
  } from '@/utils/webauthn'

  const props = withDefaults(
    defineProps<{
      section?: 'all' | 'factors' | 'session'
      showPasswordRow?: boolean
      passwordWarn?: boolean
    }>(),
    { section: 'all', showPasswordRow: false, passwordWarn: false },
  )

  const emit = defineEmits<{
    changePassword: []
  }>()

  const LOOPBACK_IPV6 = new Set(['::1', '0:0:0:0:0:0:0:1'])

  function formatDeviceIp(rawIp: string): string {
    const trimmed = rawIp.trim()
    return LOOPBACK_IPV6.has(trimmed) ? '127.0.0.1' : trimmed
  }

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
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
    refreshAll,
    refreshPasskeys,
    refreshTotp,
    refreshDevices,
    resetAccountSecurityState,
  } = useAccountSecurityState()

  const pendingSetup = ref<ConsoleTotpSetup | null>(null)
  const issuedRecoveryCodes = ref<string[]>([])
  const recoveryCodesCopied = ref(false)
  const totpCode = ref('')
  const passkeyBusy = ref(false)
  const totpBusy = ref(false)
  const deviceBusy = ref(false)
  const webAuthnReady = isWebAuthnSupported()

  const hasUnsavedRecoveryCodes = computed(
    () => issuedRecoveryCodes.value.length > 0 && !recoveryCodesCopied.value,
  )

  let sensitiveGeneration = 0
  let componentActive = true

  const scopeKey = computed(() => `${auth.userInfo?.username ?? ''}::${tenant.tenantId ?? ''}`)

  const showAnyFactor = computed(() =>
    Boolean(
      capabilities.value?.passkeyEnabled ||
      capabilities.value?.totpEnabled ||
      capabilities.value?.trustedDeviceEnabled,
    ),
  )

  const totpTagLabel = computed(() => {
    if (totpState.value === 'loading') return t('common.loading')
    if (totpState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (totpState.value === 'loaded' && totpStatus.value?.enabled) {
      return t('myAccount.totpStatusEnabled', { count: totpStatus.value.remainingRecoveryCodes })
    }
    return t('myAccount.enrolledNotBound')
  })

  function clearSensitiveState() {
    ++sensitiveGeneration
    pendingSetup.value = null
    issuedRecoveryCodes.value = []
    recoveryCodesCopied.value = false
    totpCode.value = ''
  }

  function isLifecycleValid(expectedScope: string, expectedGen: number): boolean {
    return (
      componentActive &&
      props.section !== 'session' &&
      scopeKey.value === expectedScope &&
      sensitiveGeneration === expectedGen
    )
  }

  async function handleRegisterPasskey() {
    if (passkeyBusy.value) return
    const startScope = scopeKey.value
    const startGen = sensitiveGeneration
    const defaultLabel = inferDefaultPasskeyLabel()
    passkeyBusy.value = true
    try {
      const options = await passkeyApi.beginRegister()
      if (!isLifecycleValid(startScope, startGen)) return
      const verifyReq = await createPasskeyCredential(options, defaultLabel)
      if (!isLifecycleValid(startScope, startGen)) return
      await passkeyApi.finishRegister(verifyReq)
      if (!isLifecycleValid(startScope, startGen)) return
      ElMessage.success(t('myAccount.passkeyAdded'))
      await refreshPasskeys()
    } catch (err) {
      if (!isLifecycleValid(startScope, startGen)) return
      if (isWebAuthnCancelError(err)) {
        ElMessage.info(t('myAccount.passkeyCancelled'))
        return
      }
      if (isWebAuthnUnsupportedError(err)) {
        ElMessage.warning(t('myAccount.passkeyUnsupported'))
        return
      }
      const alreadyToasted =
        Boolean(
          err &&
          typeof err === 'object' &&
          (err as { isAxiosError?: unknown }).isAxiosError === true,
        ) && (err as { silenced?: unknown }).silenced !== true
      if (!alreadyToasted) {
        ElMessage.error(t('myAccount.passkeyFailed'))
      }
    } finally {
      passkeyBusy.value = false
    }
  }

  async function handleRenamePasskey(item: ConsolePasskeySummary) {
    const startScope = scopeKey.value
    const startGen = sensitiveGeneration
    try {
      const prompt = await ElMessageBox.prompt(
        t('myAccount.passkeyLabelPrompt'),
        t('myAccount.btnRenamePasskey'),
        { inputValue: item.label },
      )
      const next = prompt.value.trim()
      if (!next || next === item.label || !isLifecycleValid(startScope, startGen)) return
      await passkeyApi.rename(item.id, next)
      if (!isLifecycleValid(startScope, startGen)) return
      await refreshPasskeys()
    } catch {
      // 用户取消或失败由全局拦截器提示
    }
  }

  async function handleDeletePasskey(item: ConsolePasskeySummary) {
    const startScope = scopeKey.value
    const startGen = sensitiveGeneration
    try {
      await confirmActionSheet(
        t('myAccount.passkeyDeleteConfirm', { label: item.label }),
        t('common.delete'),
        { type: 'warning' },
      )
      if (!isLifecycleValid(startScope, startGen)) return
      await passkeyApi.remove(item.id)
      if (!isLifecycleValid(startScope, startGen)) return
      await refreshPasskeys()
    } catch {
      // 用户取消
    }
  }

  async function handleStartTotpSetup() {
    if (totpBusy.value || totpState.value !== 'loaded' || totpStatus.value?.enabled !== false) {
      return
    }
    const startScope = scopeKey.value
    const gen = ++sensitiveGeneration
    totpBusy.value = true
    try {
      const setup = await totpApi.setup()
      if (!isLifecycleValid(startScope, gen)) return
      pendingSetup.value = setup
      totpCode.value = ''
    } finally {
      totpBusy.value = false
    }
  }

  async function handleConfirmTotpSetup() {
    if (totpBusy.value || !totpCode.value.trim()) return
    const startScope = scopeKey.value
    const gen = sensitiveGeneration
    totpBusy.value = true
    try {
      const res = await totpApi.confirm(totpCode.value.trim())
      await refreshTotp()
      if (!isLifecycleValid(startScope, gen)) return
      issuedRecoveryCodes.value = res.recoveryCodes
      recoveryCodesCopied.value = false
      pendingSetup.value = null
      totpCode.value = ''
      ElMessage.success(t('myAccount.totpEnabledSuccess'))
    } finally {
      totpBusy.value = false
    }
  }

  async function handleRegenerateRecovery() {
    if (totpBusy.value) return
    const startScope = scopeKey.value
    const startGen = sensitiveGeneration
    let password = ''
    try {
      const prompt = await ElMessageBox.prompt(
        t('myAccount.currentPasswordPrompt'),
        t('myAccount.btnRegenerateRecovery'),
        { inputType: 'password' },
      )
      password = prompt.value
    } catch {
      return
    }
    if (!isLifecycleValid(startScope, startGen)) return
    const gen = ++sensitiveGeneration
    totpBusy.value = true
    try {
      const res = await totpApi.regenerateRecoveryCodes(password)
      await refreshTotp()
      if (!isLifecycleValid(startScope, gen)) return
      issuedRecoveryCodes.value = res.recoveryCodes
      recoveryCodesCopied.value = false
      ElMessage.success(t('myAccount.recoveryRegenerated'))
    } finally {
      totpBusy.value = false
    }
  }

  async function handleDisableTotp() {
    if (totpBusy.value) return
    const startScope = scopeKey.value
    const startGen = sensitiveGeneration
    try {
      const pwd = await ElMessageBox.prompt(
        t('myAccount.currentPasswordPrompt'),
        t('myAccount.btnDisableTotp'),
        { inputType: 'password' },
      )
      if (!isLifecycleValid(startScope, startGen)) return
      const code = await ElMessageBox.prompt(
        t('myAccount.totpCodePlaceholder'),
        t('myAccount.btnDisableTotp'),
      )
      if (!isLifecycleValid(startScope, startGen)) return
      totpBusy.value = true
      const disableResult = await totpApi.disable(pwd.value, code.value.trim())
      if (!isLifecycleValid(startScope, startGen)) return
      clearSensitiveState()
      if (disableResult?.reauthenticationRequired) {
        ElMessage.success(t('myAccount.totpDisabledReauth'))
        const applied = await auth.logout()
        if (!applied) return
        resetAccountSecurityState()
        void router.replace('/login')
        return
      }
      await refreshTotp()
      ElMessage.success(t('myAccount.totpDisabledKeepSession'))
    } catch {
      // 用户取消
    } finally {
      totpBusy.value = false
    }
  }

  async function handleRevokeDevice(device: ConsoleTrustedDeviceSummary) {
    if (deviceBusy.value) return
    const startScope = scopeKey.value
    const startGen = sensitiveGeneration
    try {
      await confirmActionSheet(
        t('myAccount.trustedDeviceRevokeConfirm', { name: device.deviceName }),
        t('myAccount.trustedDevicesSectionTitle'),
        { type: 'warning' },
      )
      if (!isLifecycleValid(startScope, startGen)) return
      deviceBusy.value = true
      await trustedDeviceApi.revokeOne(device.id)
      if (!isLifecycleValid(startScope, startGen)) return
      await refreshDevices()
      ElMessage.success(t('myAccount.trustedDeviceRevoked'))
    } catch {
      // 用户取消
    } finally {
      deviceBusy.value = false
    }
  }

  async function handleRevokeAllDevices() {
    if (deviceBusy.value) return
    const startScope = scopeKey.value
    const startGen = sensitiveGeneration
    try {
      await confirmActionSheet(
        t('myAccount.trustedDeviceRevokeAllConfirm'),
        t('myAccount.btnRevokeAllDevices'),
        { type: 'warning' },
      )
      if (!isLifecycleValid(startScope, startGen)) return
      deviceBusy.value = true
      await trustedDeviceApi.revokeAll()
      if (!isLifecycleValid(startScope, startGen)) return
      await refreshDevices()
      ElMessage.success(t('myAccount.trustedDeviceRevokedAll'))
    } catch {
      // 用户取消
    } finally {
      deviceBusy.value = false
    }
  }

  async function copySecret(secret: string) {
    if (await copyText(secret)) ElMessage.success(t('common.copied'))
  }

  async function copyRecoveryCodes() {
    if (await copyText(issuedRecoveryCodes.value.join('\n'))) {
      recoveryCodesCopied.value = true
      ElMessage.success(t('common.copied'))
    }
  }

  onMounted(() => {
    componentActive = true
    void refreshAll(scopeKey.value)
  })

  onActivated(() => {
    componentActive = true
    void refreshAll(scopeKey.value)
  })

  onDeactivated(() => {
    componentActive = false
    clearSensitiveState()
  })

  onBeforeUnmount(() => {
    componentActive = false
    clearSensitiveState()
  })

  watch(scopeKey, (next, prev) => {
    if (next !== prev) {
      clearSensitiveState()
      void refreshAll(next)
    }
  })

  watch(
    () => props.section,
    (next) => {
      if (next === 'session') {
        clearSensitiveState()
      }
    },
  )

  defineExpose({
    hasUnsavedRecoveryCodes,
    clearSensitiveState,
  })
</script>

<style scoped>
  .m-sec-stack {
    display: flex;
    flex-direction: column;
    gap: 8px;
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
    gap: 7px;
    color: var(--ios-label);
    min-width: 0;
  }

  .m-sec__title-group h2 {
    margin: 0;
    font-family: var(--m-font-sans);
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--ios-label-primary);
  }

  .m-sec__desc {
    margin: 6px 0 0;
    font-size: 12.5px;
    color: var(--ios-label-secondary);
    line-height: 1.5;
  }

  .m-sec__block {
    --m-sec-action-w: 116px;
    margin-top: 10px;
    padding-top: 10px;
    border-top: 1px solid color-mix(in srgb, var(--m-border) 68%, transparent);
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  .m-sec__settings-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    min-height: var(--m-touch-primary, 44px);
    padding: 4px 2px;
    border: 0;
    background: transparent;
    color: var(--ios-label-primary);
    font-family: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .m-sec__settings-row:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--ios-blue) 55%, transparent);
    outline-offset: 2px;
    border-radius: 8px;
  }

  .m-sec__row-chevron {
    color: var(--ios-label-tertiary);
    flex-shrink: 0;
  }

  .m-sec__block-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-width: 0;
  }

  .m-sec__block-title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1;
    font-size: 13px;
    font-weight: 600;
    line-height: 1.35;
    color: var(--ios-label);
  }

  .m-sec__block-icon {
    flex: none;
    color: var(--ios-label-secondary);
  }

  .m-sec__warn-tag {
    font-size: 11.5px;
    font-weight: 500;
    color: var(--color-warning-text);
  }

  .m-sec__empty {
    margin: 0;
    font-size: 12px;
    color: var(--ios-label-tertiary);
    line-height: 1.4;
  }

  .m-sec__inline-state,
  .m-sec__actions,
  .m-sec__item-actions,
  .m-sec__recovery-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
  }

  .m-sec__actions,
  .m-sec__item-actions {
    justify-content: flex-end;
    flex-shrink: 0;
  }

  /* 移动端安全操作按钮：统一右侧操作列宽（116px）与 40px 易触高度，单/双按钮左右边缘齐平 */
  .m-sec__text-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    min-width: var(--m-sec-action-w);
    min-height: var(--m-touch-min, 40px);
    height: auto;
    padding: 0 10px;
    border-radius: 10px;
    border: 1px solid color-mix(in srgb, var(--m-border) 80%, transparent);
    background: color-mix(in srgb, var(--ios-fill) 45%, transparent);
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.2;
    white-space: nowrap;
    cursor: pointer;
    box-sizing: border-box;
    -webkit-tap-highlight-color: transparent;
  }

  .m-sec__item-actions:has(.m-sec__text-btn:nth-child(2)) {
    min-width: var(--m-sec-action-w);
  }

  .m-sec__item-actions:has(.m-sec__text-btn:nth-child(2)) .m-sec__text-btn {
    min-width: 0;
    flex: 1 1 0;
    padding: 0 6px;
  }

  .m-sec__text-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .m-sec__text-btn--primary {
    color: var(--ios-blue);
    background: color-mix(in srgb, var(--ios-blue) 7%, transparent);
    border-color: color-mix(in srgb, var(--ios-blue) 20%, transparent);
  }

  .m-sec__text-btn--danger {
    color: color-mix(in srgb, var(--ios-red) 82%, var(--ios-label-secondary));
    background: color-mix(in srgb, var(--ios-red) 6%, transparent);
    border-color: color-mix(in srgb, var(--ios-red) 18%, transparent);
  }

  .m-sec__pill {
    flex: 0 0 auto;
    width: auto;
    min-height: var(--m-touch-min, 40px);
    height: auto;
    padding: 0 14px;
    font-size: 13px;
    white-space: nowrap;
  }

  .m-sec__list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }

  .m-sec__item {
    display: flex;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--m-border) 48%, transparent);
  }

  .m-sec__item:last-child {
    padding-bottom: 0;
    border-bottom: none;
  }

  .m-sec__item-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }

  .m-sec__item-title-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .m-sec__item-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--ios-label);
    overflow-wrap: anywhere;
  }

  .m-sec__item-meta {
    font-size: 12px;
    color: var(--ios-label-tertiary);
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }

  .m-sec__setup {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .m-sec__setup-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }

  .m-sec__qr-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    padding: 10px;
    border-radius: 12px;
    border: 1px solid var(--m-border);
    background: color-mix(in srgb, var(--ios-fill) 40%, transparent);
  }

  .m-sec__open-link {
    font-size: 13px;
    font-weight: 600;
    color: var(--ios-blue);
    text-decoration: none;
  }

  .m-sec__secret-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 10px;
    border: 1px solid var(--m-border);
    background: color-mix(in srgb, var(--ios-fill) 45%, transparent);
  }

  .m-sec__secret-code {
    font-family: var(--font-mono);
    font-size: 12.5px;
    color: var(--ios-label);
    overflow-wrap: anywhere;
  }

  .m-sec__confirm-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .m-sec__input-box {
    flex: 1;
    min-width: 0;
    height: 38px;
    padding: 0 12px;
    border-radius: 10px;
    border: 1px solid var(--m-border);
    background: color-mix(in srgb, var(--ios-bg-elevated) 88%, transparent);
    display: flex;
    align-items: center;
  }

  .m-sec__input-box:focus-within {
    border-color: color-mix(in srgb, var(--ios-blue) 68%, transparent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-blue) 18%, transparent);
  }

  .m-sec__input {
    width: 100%;
    border: none;
    /* focus-ring-override: 焦点环由外层 .m-sec__input-box:focus-within 呈现 */
    outline: none;
    background: transparent;
    color: var(--ios-label);
    font-size: 16px;
    line-height: 1.4;
  }

  .m-sec__recovery {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--m-border);
    background: color-mix(in srgb, var(--ios-fill) 45%, transparent);
  }

  .m-sec__recovery-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .m-sec__recovery-hint {
    font-size: 12px;
    color: var(--ios-orange);
    font-weight: 500;
  }

  .m-sec__recovery-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 10px;
    font-family: var(--font-mono);
    font-size: 12.5px;
    color: var(--ios-label);
  }
</style>

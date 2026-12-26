<template>
  <section
    v-if="showAnyFactor || $slots.top"
    class="factors-card"
    aria-labelledby="security-factors-title"
  >
    <header class="factors-card__header">
      <span class="factors-card__badge" aria-hidden="true">
        <LockKeyhole :size="15" />
      </span>
      <h2 id="security-factors-title" class="factors-card__title">
        {{ t('myAccount.factorsTitle') }}
      </h2>
    </header>

    <!-- 统一横向设置列表：左（标题 + 状态标签 + 摘要），右（等宽对齐操作按钮），彻底消除参差错位 -->
    <div class="factors-rows">
      <slot name="top" />
      <!-- 1. Passkey 多凭证管理：一键直接唤起系统认证器，自动命名设备，后续可重命名/删除 -->
      <div v-if="capabilities?.passkeyEnabled" class="factor-row">
        <div class="factor-row__head">
          <div class="factor-row__info">
            <div class="factor-row__title-line">
              <span class="factor-row__title">{{ t('myAccount.passkeySectionTitle') }}</span>
              <el-tag size="small" effect="plain" :type="passkeys.length > 0 ? 'success' : 'info'">
                {{ passkeyCountTag }}
              </el-tag>
            </div>
            <p v-if="passkeysState === 'error'" class="factor-row__sub">
              {{ t('myAccount.enrolledLoadFailed') }}
            </p>
            <p v-else-if="passkeys.length === 0" class="factor-row__sub">
              {{ t('myAccount.passkeyEmpty') }}
            </p>
          </div>
          <div class="factor-row__actions">
            <el-button
              v-if="passkeysState === 'error'"
              size="small"
              :loading="passkeyBusy"
              @click="refreshPasskeys"
            >
              {{ t('common.retry') }}
            </el-button>
            <el-button
              size="small"
              type="primary"
              :icon="Fingerprint"
              :loading="passkeyBusy"
              :disabled="!webAuthnReady"
              @click="handleRegisterPasskey"
            >
              {{ t('myAccount.btnAddPasskey') }}
            </el-button>
          </div>
        </div>

        <ul v-if="passkeys.length > 0" class="factor-list">
          <li v-for="item in passkeys" :key="item.id" class="factor-list__item">
            <div class="factor-list__meta">
              <span class="factor-list__label">
                <Fingerprint :size="13" class="factor-list__icon" aria-hidden="true" />
                {{ item.label }}
              </span>
              <span class="factor-list__time">
                {{
                  item.lastUsedAt ? fmtDatetime(item.lastUsedAt) : t('myAccount.passkeyNeverUsed')
                }}
              </span>
            </div>
            <div class="factor-list__ops">
              <el-button link type="primary" size="small" @click="handleRenamePasskey(item)">
                {{ t('myAccount.btnRenamePasskey') }}
              </el-button>
              <el-button link type="danger" size="small" @click="handleDeletePasskey(item)">
                {{ t('common.delete') }}
              </el-button>
            </div>
          </li>
        </ul>
      </div>

      <!-- 2. TOTP 身份验证器与恢复码：按钮严格右对齐，扫码与恢复码在独立弹窗中完成，不破坏一屏布局 -->
      <div v-if="capabilities?.totpEnabled" class="factor-row">
        <div class="factor-row__head">
          <div class="factor-row__info">
            <div class="factor-row__title-line">
              <span class="factor-row__title">{{ t('myAccount.totpSectionTitle') }}</span>
              <el-tag
                size="small"
                effect="plain"
                :type="totpState === 'loaded' && totpStatus?.enabled ? 'success' : 'info'"
              >
                {{ totpTagLabel }}
              </el-tag>
            </div>
            <p v-if="!(totpState === 'loaded' && totpStatus?.enabled)" class="factor-row__sub">
              {{ totpSummaryText }}
            </p>
          </div>
          <div class="factor-row__actions">
            <el-button
              v-if="totpState === 'error'"
              size="small"
              :loading="totpBusy"
              @click="refreshTotp"
            >
              {{ t('common.retry') }}
            </el-button>
            <el-button
              v-else-if="totpState === 'loaded' && totpStatus?.enabled === false"
              size="small"
              type="primary"
              :icon="QrCode"
              :loading="totpBusy"
              @click="handleStartTotpSetup"
            >
              {{ t('myAccount.btnEnableTotp') }}
            </el-button>
            <el-button
              v-else-if="totpState === 'loaded' && totpStatus?.enabled"
              size="small"
              :icon="RefreshCw"
              :loading="totpBusy"
              @click="handleRegenerateRecovery"
            >
              {{ t('myAccount.btnRegenerateRecovery') }}
            </el-button>
          </div>
        </div>

        <ul v-if="totpState === 'loaded' && totpStatus?.enabled" class="factor-list">
          <li class="factor-list__item">
            <div class="factor-list__meta">
              <span class="factor-list__label">
                <Smartphone :size="13" class="factor-list__icon" aria-hidden="true" />
                {{ t('myAccount.authMethodTotp') }}
              </span>
              <span class="factor-list__time">{{ totpTagLabel }}</span>
            </div>
            <div class="factor-list__ops">
              <el-button
                link
                type="danger"
                size="small"
                :disabled="totpBusy"
                @click="handleDisableTotp"
              >
                {{ t('myAccount.btnDisableTotp') }}
              </el-button>
            </div>
          </li>
        </ul>
      </div>

      <!-- 3. 可信设备管理 -->
      <div v-if="capabilities?.trustedDeviceEnabled" class="factor-row">
        <div class="factor-row__head">
          <div class="factor-row__info">
            <div class="factor-row__title-line">
              <span class="factor-row__title">{{ t('myAccount.trustedDevicesSectionTitle') }}</span>
              <el-tag
                size="small"
                effect="plain"
                :type="(trustedDevices?.items.length ?? 0) > 0 ? 'success' : 'info'"
              >
                {{ trustedDeviceTag }}
              </el-tag>
            </div>
            <p v-if="devicesState === 'error'" class="factor-row__sub">
              {{ t('myAccount.enrolledLoadFailed') }}
            </p>
            <p
              v-else-if="devicesState === 'loaded' && trustedDevices && !trustedDevices.eligible"
              class="factor-row__sub"
            >
              {{ t('myAccount.trustedDeviceAdminBlockedHint') }}
            </p>
            <p
              v-else-if="devicesState === 'loaded' && (trustedDevices?.items.length ?? 0) === 0"
              class="factor-row__sub"
            >
              {{ t('myAccount.trustedDevicesEmpty') }}
            </p>
          </div>
          <div class="factor-row__actions">
            <el-button
              v-if="devicesState === 'error'"
              size="small"
              :loading="deviceBusy"
              @click="refreshDevices"
            >
              {{ t('common.retry') }}
            </el-button>
            <el-button
              v-else-if="devicesState === 'loaded' && (trustedDevices?.items.length ?? 0) > 0"
              size="small"
              type="danger"
              plain
              :icon="Trash2"
              :loading="deviceBusy"
              @click="handleRevokeAllDevices"
            >
              {{ t('myAccount.btnRevokeAllDevices') }}
            </el-button>
          </div>
        </div>

        <ul
          v-if="devicesState === 'loaded' && (trustedDevices?.items.length ?? 0) > 0"
          class="factor-list"
        >
          <li v-for="dev in trustedDevices?.items ?? []" :key="dev.id" class="factor-list__item">
            <div class="factor-list__meta">
              <span class="factor-list__label">
                <Laptop :size="13" class="factor-list__icon" aria-hidden="true" />
                {{ dev.deviceName }}
                <el-tag v-if="dev.currentDevice" size="small" effect="plain" type="success">
                  {{ t('myAccount.trustedDeviceCurrentTag') }}
                </el-tag>
              </span>
              <span class="factor-list__time">
                {{
                  dev.lastUsedAt
                    ? t('myAccount.trustedDeviceLastUsed', { time: fmtDatetime(dev.lastUsedAt) })
                    : t('myAccount.valueUnknown')
                }}
                <template v-if="dev.lastIp"> · {{ formatDeviceIp(dev.lastIp) }}</template>
              </span>
            </div>
            <div class="factor-list__ops">
              <el-button
                link
                type="danger"
                size="small"
                :disabled="deviceBusy"
                @click="handleRevokeDevice(dev)"
              >
                {{
                  dev.currentDevice
                    ? t('myAccount.btnUntrustCurrentDevice')
                    : t('myAccount.btnRevokeDevice')
                }}
              </el-button>
            </div>
          </li>
        </ul>
      </div>

      <!-- 企业单点登录（OIDC）绑定记录（只读，由管理员维护） -->
      <div v-if="capabilities?.oidcEnabled" class="factor-row">
        <div class="factor-row__head">
          <div class="factor-row__info">
            <div class="factor-row__title-line">
              <span class="factor-row__title">{{ t('myAccount.authMethodOidc') }}</span>
              <el-tag
                size="small"
                effect="plain"
                :type="oidcState === 'loaded' && oidcIdentities.length > 0 ? 'success' : 'info'"
              >
                {{ oidcTagLabel }}
              </el-tag>
            </div>
            <p v-if="oidcState === 'error'" class="factor-row__sub">
              {{ t('myAccount.enrolledLoadFailed') }}
            </p>
            <p
              v-else-if="oidcState === 'loaded' && oidcIdentities.length === 0"
              class="factor-row__sub"
            >
              {{ t('myAccount.oidcUnboundHint') }}
            </p>
          </div>
          <div class="factor-row__actions">
            <el-button v-if="oidcState === 'error'" size="small" @click="refreshOidcIdentities">
              {{ t('common.retry') }}
            </el-button>
          </div>
        </div>

        <ul v-if="oidcState === 'loaded' && oidcIdentities.length > 0" class="factor-list">
          <li v-for="item in oidcIdentities" :key="item.id" class="factor-list__item">
            <div class="factor-list__meta">
              <span class="factor-list__label">
                <Building2 :size="13" class="factor-list__icon" aria-hidden="true" />
                {{ item.subject }}
              </span>
              <span class="factor-list__time">
                {{ item.issuer }}
                <template v-if="item.linkedAt">
                  · {{ t('myAccount.oidcLinkedAt', { time: fmtDatetime(item.linkedAt) }) }}
                </template>
              </span>
            </div>
            <div class="factor-list__ops">
              <span class="factor-list__time">{{ t('myAccount.oidcManagedByAdmin') }}</span>
            </div>
          </li>
        </ul>
      </div>
    </div>

    <!-- TOTP 扫码绑定与恢复码弹窗：纯本地 QR 二维码 + 一键唤起系统密码/验证器 + 折叠手动密钥 -->
    <el-dialog
      v-model="totpDialogVisible"
      :title="totpDialogTitle"
      width="460px"
      :teleported="false"
      :close-on-click-modal="false"
      @close="clearSensitiveState"
    >
      <div v-if="pendingSetup" class="totp-modal">
        <p class="totp-modal__hint">{{ t('myAccount.totpSetupHint') }}</p>
        <div class="totp-modal__qr-area">
          <TotpQrCode :uri="pendingSetup.otpauthUri" :label="t('myAccount.totpQrAria')" />
          <div class="totp-modal__quick-links">
            <a class="totp-modal__open-link" :href="pendingSetup.otpauthUri">
              <ExternalLink :size="13" aria-hidden="true" />
              <span>{{ t('myAccount.totpOpenAuthenticator') }}</span>
            </a>
            <el-button link type="info" size="small" @click="showManualSecret = !showManualSecret">
              {{ t('myAccount.totpManualToggle') }}
            </el-button>
          </div>
        </div>

        <div v-if="showManualSecret" class="totp-modal__secret">
          <code>{{ pendingSetup.secret }}</code>
          <el-button link type="primary" size="small" @click="copySecret(pendingSetup.secret)">
            {{ t('common.copy') }}
          </el-button>
        </div>

        <div class="totp-modal__confirm">
          <el-input
            v-model="totpCode"
            maxlength="6"
            autocomplete="one-time-code"
            :placeholder="t('myAccount.totpCodePlaceholder')"
            @keyup.enter="handleConfirmTotpSetup"
          />
          <el-button
            type="primary"
            :loading="totpBusy"
            :disabled="!totpCode.trim()"
            @click="handleConfirmTotpSetup"
          >
            {{ t('myAccount.btnConfirmTotp') }}
          </el-button>
        </div>
      </div>

      <div v-else-if="issuedRecoveryCodes.length > 0" class="recovery-modal">
        <p class="recovery-modal__hint">{{ t('myAccount.recoveryCodesOnceHint') }}</p>
        <div class="recovery-modal__grid">
          <code v-for="code in issuedRecoveryCodes" :key="code">{{ code }}</code>
        </div>
        <div class="recovery-modal__footer">
          <el-button size="small" @click="copyRecoveryCodes">
            {{ t('common.copy') }}
          </el-button>
          <el-button
            size="small"
            type="primary"
            class="recovery-box__dismiss"
            @click="clearSensitiveState"
          >
            {{ t('myAccount.btnDismissRecoveryCodes') }}
          </el-button>
        </div>
      </div>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
  import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import {
    Building2,
    ExternalLink,
    Fingerprint,
    Laptop,
    LockKeyhole,
    QrCode,
    RefreshCw,
    Smartphone,
    Trash2,
  } from '@lucide/vue'
  import TotpQrCode from '@/components/common/TotpQrCode.vue'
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
  import { copyText } from '@/utils/clipboard'
  import { fmtDatetime } from '@/utils/datetime'
  import {
    createPasskeyCredential,
    inferDefaultPasskeyLabel,
    isWebAuthnCancelError,
    isWebAuthnSupported,
    isWebAuthnTimeoutError,
    isWebAuthnUnsupportedError,
  } from '@/utils/webauthn'
  import { useAccountSecurityState } from '@/composables/useAccountSecurityState'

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
    oidcIdentities,
    oidcState,
    refreshAll,
    refreshPasskeys,
    refreshTotp,
    refreshDevices,
    refreshOidcIdentities,
    resetAccountSecurityState,
  } = useAccountSecurityState()

  const pendingSetup = ref<ConsoleTotpSetup | null>(null)
  const issuedRecoveryCodes = ref<string[]>([])
  const showManualSecret = ref(false)
  const totpCode = ref('')
  const passkeyBusy = ref(false)
  const totpBusy = ref(false)
  const deviceBusy = ref(false)
  const webAuthnReady = isWebAuthnSupported()

  // 敏感展示生命周期代数：页面失活、卸载、手动关闭或身份切换时递增，阻止迟到响应重新回填密钥/恢复码
  let sensitiveGeneration = 0
  let componentActive = true

  const scopeKey = computed(() => `${auth.userInfo?.username ?? ''}::${tenant.tenantId ?? ''}`)

  const showAnyFactor = computed(() =>
    Boolean(
      capabilities.value?.passkeyEnabled ||
      capabilities.value?.totpEnabled ||
      capabilities.value?.trustedDeviceEnabled ||
      capabilities.value?.oidcEnabled,
    ),
  )

  const oidcTagLabel = computed(() => {
    if (oidcState.value === 'loading') return t('common.loading')
    if (oidcState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (oidcState.value === 'loaded' && oidcIdentities.value.length > 0) {
      return t('myAccount.enrolledBound')
    }
    return t('myAccount.enrolledNotBound')
  })

  function formatDeviceIp(ip: string): string {
    const trimmed = ip.trim()
    if (trimmed === '0:0:0:0:0:0:0:1') return '::1'
    return trimmed
  }

  const totpDialogVisible = computed({
    get: () => Boolean(pendingSetup.value || issuedRecoveryCodes.value.length > 0),
    set: (open: boolean) => {
      if (!open) clearSensitiveState()
    },
  })

  const totpDialogTitle = computed(() =>
    issuedRecoveryCodes.value.length > 0
      ? t('myAccount.recoveryCodesOnceHint')
      : t('myAccount.totpSectionTitle'),
  )

  const passkeyCountTag = computed(() => {
    if (passkeysState.value === 'loading') return t('common.loading')
    if (passkeysState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (passkeys.value.length > 0) {
      return t('myAccount.enrolledPasskeyCount', { count: passkeys.value.length })
    }
    return t('myAccount.enrolledNotBound')
  })

  const totpTagLabel = computed(() => {
    if (totpState.value === 'loading') return t('common.loading')
    if (totpState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (totpState.value === 'loaded' && totpStatus.value?.enabled) {
      return t('myAccount.totpStatusEnabled', { count: totpStatus.value.remainingRecoveryCodes })
    }
    return t('myAccount.enrolledNotBound')
  })

  const totpSummaryText = computed(() => {
    if (totpState.value === 'error') return t('myAccount.enrolledLoadFailed')
    if (totpState.value === 'loaded' && totpStatus.value?.enabled) {
      return t('myAccount.enrolledBound')
    }
    return t('myAccount.totpSetupHint').replace(/[：:]\s*$/, '')
  })

  const trustedDeviceTag = computed(() => {
    if (devicesState.value === 'loading') return t('common.loading')
    if (devicesState.value === 'error') return t('myAccount.enrolledLoadFailed')
    const count = trustedDevices.value?.items.length ?? 0
    return count > 0
      ? t('myAccount.trustedDeviceActiveCount', { count })
      : t('myAccount.enrolledNotBound')
  })

  function clearSensitiveState() {
    ++sensitiveGeneration
    pendingSetup.value = null
    issuedRecoveryCodes.value = []
    showManualSecret.value = false
    totpCode.value = ''
  }

  function isLifecycleValid(expectedScope: string, expectedGen: number): boolean {
    return (
      componentActive && scopeKey.value === expectedScope && sensitiveGeneration === expectedGen
    )
  }

  /** 一键直连系统通行密钥认证器（Touch ID / Face ID / Windows Hello），自动命名设备。 */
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
      if (isWebAuthnTimeoutError(err)) {
        ElMessage.warning(t('myAccount.passkeyTimeout'))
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
      await ElMessageBox.confirm(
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
    const gen = ++sensitiveGeneration
    totpBusy.value = true
    try {
      const setup = await totpApi.setup()
      if (!componentActive || gen !== sensitiveGeneration) return
      pendingSetup.value = setup
      showManualSecret.value = false
      totpCode.value = ''
    } finally {
      totpBusy.value = false
    }
  }

  async function handleConfirmTotpSetup() {
    if (totpBusy.value || !totpCode.value.trim()) return
    const gen = sensitiveGeneration
    totpBusy.value = true
    try {
      const res = await totpApi.confirm(totpCode.value.trim())
      await refreshTotp()
      if (!componentActive || gen !== sensitiveGeneration) return
      issuedRecoveryCodes.value = res.recoveryCodes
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
      await ElMessageBox.confirm(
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
      await ElMessageBox.confirm(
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
</script>

<style scoped>
  .factors-card {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: 14px 16px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
  }

  .factors-card__header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .factors-card__badge {
    flex: none;
    width: 30px;
    height: 30px;
    border-radius: 8px;
    display: inline-grid;
    place-items: center;
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 11%, var(--color-bg-card));
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border-light));
  }

  .factors-card__title {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .factors-rows {
    display: flex;
    flex-direction: column;
  }

  .factor-row,
  .factors-rows :deep(.factor-row) {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 8px 0;
    border-bottom: 1px solid var(--color-border-light);
  }

  .factor-row:last-child,
  .factors-rows :deep(.factor-row:last-child) {
    border-bottom: none;
    padding-bottom: 2px;
  }

  .factor-row__head,
  .factors-rows :deep(.factor-row__head) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .factor-row__info,
  .factors-rows :deep(.factor-row__info) {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .factor-row__title-line,
  .factors-rows :deep(.factor-row__title-line) {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
  }

  .factor-row__title,
  .factors-rows :deep(.factor-row__title) {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .factor-row__sub,
  .factors-rows :deep(.factor-row__sub) {
    margin: 0;
    font-size: 12px;
    color: var(--color-text-tertiary);
    line-height: 1.45;
  }

  .factor-row__actions,
  .factors-rows :deep(.factor-row__actions) {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .factor-row__actions :deep(.el-button),
  .factors-rows :deep(.factor-row__actions .el-button) {
    min-width: 132px;
  }

  .factor-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
    max-height: 116px;
    overflow-y: auto;
  }

  .factor-list__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 5px 12px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
  }

  .factor-list__meta {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    overflow: hidden;
  }

  .factor-list__label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-text-primary);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .factor-list__icon {
    flex: none;
    color: var(--color-text-tertiary);
  }

  .factor-list__time {
    font-size: 11.5px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .factor-list__ops {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 12px;
    flex-shrink: 0;
  }

  .factor-list__ops :deep(.el-button) {
    margin-left: 0;
    padding: 2px 0;
    height: auto;
  }

  /* 行内次要/危险操作常态降噪，悬停与聚焦时恢复完整语义色 */
  .factor-list__ops :deep(.el-button.is-link.el-button--danger) {
    color: color-mix(in srgb, var(--color-danger-text) 68%, var(--color-text-secondary));
  }

  .factor-list__ops :deep(.el-button.is-link.el-button--danger:hover),
  .factor-list__ops :deep(.el-button.is-link.el-button--danger:focus-visible) {
    color: var(--color-danger-text);
  }

  .factor-list__ops :deep(.el-button.is-link.el-button--primary) {
    color: color-mix(in srgb, var(--color-primary-text) 78%, var(--color-text-secondary));
  }

  .factor-list__ops :deep(.el-button.is-link.el-button--primary:hover),
  .factor-list__ops :deep(.el-button.is-link.el-button--primary:focus-visible) {
    color: var(--color-primary-text);
  }

  .totp-modal,
  .recovery-modal {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .totp-modal__hint {
    margin: 0;
    font-size: 13px;
    color: var(--color-text-secondary);
    line-height: 1.5;
  }

  .totp-modal__qr-area {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 12px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
  }

  .totp-modal__quick-links {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px 14px;
  }

  .totp-modal__open-link {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-primary-text);
    text-decoration: none;
  }

  .totp-modal__open-link:hover {
    text-decoration: underline;
  }

  .totp-modal__secret {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-family: var(--font-mono);
    font-size: 12.5px;
    color: var(--color-text-primary);
  }

  .totp-modal__confirm {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .recovery-modal__hint {
    margin: 0;
    font-size: 12.5px;
    color: var(--color-warning-text);
  }

  .recovery-modal__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 12px;
    padding: 12px;
    border-radius: var(--radius-control);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-family: var(--font-mono);
    font-size: 13px;
  }

  .recovery-modal__footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }
</style>

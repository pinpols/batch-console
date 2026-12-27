<template>
  <!-- 还原设计(login 样张):左营销面板(标语+主视觉)+ 右通高表单分屏。 -->
  <div class="login-page">
    <LoginHeroPanel
      :festival="activeFestival"
      :festive-greeting="loginFestiveGreeting"
      :hero-visual-src="heroVisualSrc"
      :app-version="appVersion"
    />

    <main class="login-card">
      <LoginFestiveBackdrop :festival="activeFestival" placement="card" />
      <div class="login-utilities">
        <el-tooltip :content="themeToggleTooltip" placement="bottom-end" :trigger-keys="[]">
          <button
            type="button"
            class="login-theme-toggle"
            :aria-label="themeToggleTooltip"
            @click="toggleLoginTheme"
          >
            <Sun v-if="isDarkTheme" :size="15" aria-hidden="true" />
            <Moon v-else :size="15" aria-hidden="true" />
          </button>
        </el-tooltip>

        <el-tooltip :content="localeToggleTooltip" placement="bottom-end" :trigger-keys="[]">
          <button
            type="button"
            class="login-locale-toggle"
            :aria-label="t('nav.switchLocale')"
            @click="toggleLocale"
          >
            <span
              class="login-locale-toggle__seg"
              :class="{ 'is-active': currentLocale === 'zh-CN' }"
              >中</span
            >
            <span
              class="login-locale-toggle__seg"
              :class="{ 'is-active': currentLocale !== 'zh-CN' }"
              >EN</span
            >
          </button>
        </el-tooltip>
      </div>

      <div class="login-brand login-card__mobile-brand">
        <BatchMark class="login-brand__logo" :size="40" />
        <div>
          <div class="login-brand__name">{{ t('nav.appTitle') }}</div>
          <div class="login-brand__desc">{{ t('login.appDesc') }}</div>
        </div>
      </div>

      <header class="login-card__header">
        <h2 class="login-card__title">{{ t('login.welcome') }}</h2>
        <p class="login-card__subtitle">
          {{ loginFestiveSubtitle || t('login.subtitle') }}
        </p>
      </header>

      <el-alert
        v-if="oidcLoginFailed"
        class="login-oidc-error"
        type="error"
        :closable="false"
        show-icon
        :title="t('login.oidcFailed')"
      />

      <div v-if="serviceUnavailable" class="login-service-state" role="alert" aria-live="assertive">
        <span class="login-service-state__badge" aria-hidden="true">
          <el-icon class="login-service-state__icon"><ServerOff /></el-icon>
        </span>
        <div class="login-service-state__body">
          <div class="login-service-state__head">
            <strong>{{ t('login.serviceUnavailableTitle') }}</strong>
            <el-button
              class="login-service-state__retry"
              size="small"
              plain
              type="danger"
              :loading="loading"
              @click="handleLogin"
            >
              {{ t('login.retry') }}
            </el-button>
          </div>
          <p class="login-service-state__desc">
            {{ t('login.serviceUnavailableDescription') }}
          </p>
        </div>
      </div>

      <div v-if="loginTrace" class="login-trace" role="status" aria-live="polite">
        <span class="login-trace__label">{{ t('login.traceLabel') }}</span>
        <code class="login-trace__code" :title="loginTrace">{{ loginTrace }}</code>
        <el-button size="small" link type="primary" @click="copyTrace">
          {{ t('login.copy') }}
        </el-button>
      </div>

      <!-- MFA 二步动态码 / 恢复码验证态（仅当密码通过且服务端返回 MFA_REQUIRED） -->
      <el-form
        v-if="mfaChallengeId"
        label-position="top"
        hide-required-asterisk
        class="login-form"
        @submit.prevent="handleMfaVerify"
      >
        <div class="login-mfa-account">
          <span class="login-mfa-account__user">
            <User :size="14" aria-hidden="true" />
            <span>{{ form.username }}</span>
          </span>
          <el-button link type="primary" size="small" @click="cancelMfaStep">
            {{ t('login.mfaBack') }}
          </el-button>
        </div>
        <el-checkbox
          v-if="mfaTrustedDeviceEligible"
          v-model="mfaTrustDevice"
          class="login-mfa-trust"
        >
          {{ t('login.mfaTrustDevice') }}
        </el-checkbox>
        <el-form-item :label="t('login.mfaCodeLabel')">
          <el-input
            ref="mfaInputRef"
            v-model="mfaCode"
            size="large"
            maxlength="32"
            :placeholder="t('login.mfaCodePlaceholder')"
            autocomplete="one-time-code"
            inputmode="text"
            enterkeyhint="done"
            autocapitalize="characters"
            spellcheck="false"
            @focus="onMobileFieldFocus"
            @input="onMfaCodeInput"
          >
            <template #suffix>
              <button
                type="button"
                class="login-mfa-paste-btn"
                data-track="login.mfaPaste"
                @click="handlePasteMfaCode"
              >
                {{ t('login.mfaPaste') }}
              </button>
            </template>
          </el-input>
        </el-form-item>
        <el-button
          type="primary"
          native-type="submit"
          :loading="loading"
          :disabled="loading"
          class="login-submit"
          size="large"
        >
          {{ loading ? t('login.submitting') : t('login.mfaSubmit') }}
        </el-button>
      </el-form>

      <!-- 上次使用通行密钥登录且当前浏览器支持时，优先置顶展示 Passkey 一键登录 -->
      <div v-if="!mfaChallengeId && prioritizePasskey" class="login-passkey-priority">
        <el-button
          type="primary"
          class="login-submit login-passkey-primary"
          size="large"
          :loading="passkeyLoading"
          :disabled="passkeyLoading"
          data-track="login.passkeyPriority"
          @click="handlePasskeyLogin"
        >
          <span class="login-submit__inner">
            <Fingerprint v-if="!passkeyLoading" :size="16" aria-hidden="true" />
            <span>{{
              passkeyLoading ? t('login.passkeyVerifying') : t('login.passkeyLogin')
            }}</span>
            <span v-if="!passkeyLoading" class="login-last-used">
              {{ t('login.lastUsed') }}
            </span>
          </span>
        </el-button>
        <div class="login-sso-divider">
          <span>{{ t('login.passwordAlternative') }}</span>
        </div>
      </div>

      <el-form
        v-show="!mfaChallengeId"
        ref="formRef"
        :model="form"
        :rules="rules"
        class="login-form"
        label-position="top"
        hide-required-asterisk
        @submit.prevent="handleLogin"
      >
        <el-form-item :label="t('login.usernameLabel')" prop="username">
          <el-input
            v-model="form.username"
            :placeholder="t('login.usernamePlaceholder')"
            size="large"
            autocomplete="username webauthn"
            @focus="onMobileFieldFocus"
          >
            <template #prefix>
              <el-icon><User /></el-icon>
            </template>
            <template #suffix>
              <button
                v-if="form.username"
                class="input-clear-btn"
                type="button"
                :aria-label="t('login.clearUsernameAria')"
                @click="form.username = ''"
              >
                <el-icon><CircleClose /></el-icon>
              </button>
            </template>
          </el-input>
        </el-form-item>
        <el-form-item :label="t('login.passwordLabel')" prop="password" data-native-contextmenu>
          <el-input
            v-model="form.password"
            type="password"
            :placeholder="t('login.passwordPlaceholder')"
            size="large"
            show-password
            autocomplete="current-password"
            @focus="onMobileFieldFocus"
          >
            <template #prefix>
              <el-icon><Lock /></el-icon>
            </template>
          </el-input>
        </el-form-item>
        <div v-if="captchaVisible" class="login-captcha" aria-live="polite">
          <div id="login-captcha-hint" class="login-captcha__hint">
            {{ t('login.captchaHint') }}
          </div>
          <CaptchaChallenge
            :key="captchaKey"
            :provider="captchaConfig.provider"
            :site-key="captchaConfig.siteKey"
            aria-describedby="login-captcha-hint"
            @token="onCaptchaToken"
          />
        </div>

        <el-button
          type="primary"
          native-type="submit"
          :loading="loading"
          :disabled="loading"
          class="login-submit"
          :class="{ 'is-festive': Boolean(activeFestival) }"
          size="large"
        >
          <span class="login-submit__inner">
            <FestiveIcon
              v-if="activeFestival && !loading"
              :festival-id="activeFestival.id"
              :size="15"
            />
            <span>{{ loading ? t('login.submitting') : t('login.submit') }}</span>
            <span v-if="lastLoginMethod === 'password' && !loading" class="login-last-used">
              {{ t('login.lastUsed') }}
            </span>
          </span>
        </el-button>
      </el-form>

      <template
        v-if="!mfaChallengeId && ((passkeyAvailable && !prioritizePasskey) || oidcRegistrationId)"
      >
        <div class="login-sso-divider">
          <span>{{ t('login.alternative') }}</span>
        </div>
        <el-button
          v-if="passkeyAvailable && !prioritizePasskey"
          class="login-sso"
          size="large"
          :loading="passkeyLoading"
          :disabled="passkeyLoading"
          @click="handlePasskeyLogin"
        >
          <span class="login-sso__inner">
            <Fingerprint v-if="!passkeyLoading" :size="16" aria-hidden="true" />
            <span>{{
              passkeyLoading ? t('login.passkeyVerifying') : t('login.passkeyLogin')
            }}</span>
            <span v-if="lastLoginMethod === 'passkey' && !passkeyLoading" class="login-last-used">
              {{ t('login.lastUsed') }}
            </span>
          </span>
        </el-button>
        <el-button
          v-if="oidcRegistrationId"
          class="login-sso"
          size="large"
          :disabled="oidcRedirecting"
          @click="startOidcLogin"
        >
          <span class="login-sso__inner">
            <Building2 :size="16" aria-hidden="true" />
            <span>{{ oidcRedirecting ? t('login.redirecting') : t('login.enterpriseLogin') }}</span>
            <span v-if="lastLoginMethod === 'oidc' && !oidcRedirecting" class="login-last-used">
              {{ t('login.lastUsed') }}
            </span>
          </span>
        </el-button>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref, reactive, onBeforeUnmount, onMounted } from 'vue'
  import { useI18n } from 'vue-i18n'
  import {
    Building2,
    CircleX as CircleClose,
    Fingerprint,
    Lock,
    Moon,
    ServerOff,
    Sun,
    User,
  } from '@lucide/vue'
  import {
    isAlreadyToastedAxiosError,
    isCaptchaRequiredError,
    readLastLoginMethod,
    resolveSafeRedirect,
    writeLastLoginMethod,
    type LoginMethodHint,
  } from './loginHelpers'

  const { t } = useI18n({ useScope: 'global' })
  import { useRouter, useRoute } from 'vue-router'
  import type { FormInstance } from 'element-plus'
  import { ElMessage } from 'element-plus'
  import { copyText } from '@/utils/clipboard'
  import { useAuthStore } from '@/stores/auth'
  import FestiveIcon from '@/components/common/FestiveIcon.vue'
  import LoginFestiveBackdrop from '@/components/common/LoginFestiveBackdrop.vue'
  import LoginHeroPanel from './LoginHeroPanel.vue'
  import { useFestivalAtmosphere } from '@/composables/useFestivalAtmosphere'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { useAppStore } from '@/stores/app'
  import { useLocale } from '@/composables/useLocale'
  import { getCaptchaConfig } from '@/api/captcha'
  import type { CaptchaConfig } from '@/api/captcha'
  import { authApi, isConsoleAuthChallengeError } from '@/api/auth'
  import { advanceAuthSession } from '@/api/authSession'
  import { mfaApi, passkeyApi } from '@/api/authFactors'
  import { getConsoleOidcProvider } from '@/api/oidc'
  import {
    getPasskeyAssertion,
    isWebAuthnCancelError,
    isWebAuthnSupported,
    isWebAuthnUnsupportedError,
  } from '@/utils/webauthn'
  import CaptchaChallenge from '@/components/common/CaptchaChallenge.vue'
  import BatchMark from '@/components/common/BatchMark.vue'
  import type { AxiosRequestConfig } from 'axios'
  import { lastApiMeta } from '@/utils/lastApiMeta'
  import { isConsoleServiceUnavailable } from '@/utils/serviceAvailability'

  const router = useRouter()
  const route = useRoute()
  const auth = useAuthStore()
  const { activeFestival } = useFestivalAtmosphere({
    isAdmin: () => auth.hasPermission(AUTHORITY_ROLES.ADMIN),
  })
  const loginFestiveGreeting = computed(() => {
    const fest = activeFestival.value
    if (!fest) return ''
    return fest.isDoubleHoliday
      ? t('festival.greetings.doubleHoliday')
      : t(`festival.greetings.${fest.id}`)
  })
  const loginFestiveSubtitle = computed(() => {
    if (!loginFestiveGreeting.value) return ''
    return `${loginFestiveGreeting.value} · ${t('festival.loginSubtitleSuffix')}`
  })
  const app = useAppStore()
  const isDarkTheme = computed(() => app.theme === 'dark')
  const heroVisualSrc = computed(() =>
    isDarkTheme.value
      ? '/images/login-batch-pipeline.png'
      : '/images/login-batch-pipeline-light.png',
  )
  const themeToggleTooltip = computed(() =>
    t('nav.themeControlLabel', {
      current: isDarkTheme.value ? t('nav.themeDark') : t('nav.themeLight'),
      next: isDarkTheme.value ? t('nav.themeLight') : t('nav.themeDark'),
    }),
  )
  const { current: currentLocale, toggleLocale } = useLocale()
  const localeToggleTooltip = computed(() =>
    currentLocale.value === 'zh-CN' ? t('layoutHeader.switchToEn') : t('layoutHeader.switchToZh'),
  )

  function toggleLoginTheme() {
    app.setTheme?.(isDarkTheme.value ? 'light' : 'dark')
  }

  let active = true
  let authFlowRevision = 0
  let mfaInputVersion = 0

  onBeforeUnmount(() => {
    active = false
    ++authFlowRevision
    mfaChallengeId.value = ''
    resetMfaState()
  })

  const formRef = ref<FormInstance>()
  const mfaInputRef = ref<{ focus?: () => void } | null>(null)
  const loading = ref(false)
  const appVersion = __APP_VERSION__
  const loginTrace = ref('')
  const serviceUnavailable = ref(false)
  const oidcRegistrationId = ref('')
  const oidcRedirecting = ref(false)
  const passkeyEnabled = ref(false)
  const passkeyLoading = ref(false)
  const mfaChallengeId = ref('')
  const mfaCode = ref('')
  const mfaTrustDevice = ref(false)
  const mfaTrustedDeviceEligible = ref(false)

  function resetMfaState() {
    ++mfaInputVersion
    mfaChallengeId.value = ''
    mfaCode.value = ''
    mfaTrustDevice.value = false
    mfaTrustedDeviceEligible.value = false
  }
  const lastLoginMethod = ref<LoginMethodHint>(readLastLoginMethod())
  const passkeyAvailable = computed(() => passkeyEnabled.value && isWebAuthnSupported())
  const oidcLoginFailed = computed(() => route.query.authError === 'oidc')
  const form = reactive({ username: '', password: '' })

  function rememberLastLoginMethod(method: Exclude<LoginMethodHint, ''>) {
    lastLoginMethod.value = method
    writeLastLoginMethod(method)
  }

  function onMfaCodeInput(val: unknown) {
    ++mfaInputVersion
    if (typeof val === 'string' && /^\d{6}$/.test(val.trim()) && !loading.value) {
      void handleMfaVerify()
    }
  }

  // ────────────────────────────── 验证码状态
  const captchaConfig = ref<CaptchaConfig>({ provider: 'none', loginProtectionEnabled: false })
  const captchaVisible = ref(false)
  const captchaToken = ref('')
  const captchaKey = ref(0)

  function onCaptchaToken(token: string) {
    captchaToken.value = token
  }

  onMounted(() => {
    // 拉验证码配置:loginProtectionEnabled && provider!=none 时才可能需要验证码;
    // 但只有登录失败返回 CAPTCHA_REQUIRED 才真正展示组件(渐进式,首登无摩擦)。
    void getCaptchaConfig({ _silent: true } as AxiosRequestConfig)
      .then((cfg) => {
        captchaConfig.value = cfg
      })
      .catch((error: unknown) => {
        serviceUnavailable.value = isConsoleServiceUnavailable(error)
        // 配置拉取失败不阻断登录(后端会按需 401 CAPTCHA_REQUIRED 兜底)
      })
    void getConsoleOidcProvider()
      .then((provider) => {
        oidcRegistrationId.value =
          provider.enabled && provider.registrationId ? provider.registrationId : ''
      })
      .catch(() => {
        oidcRegistrationId.value = ''
      })
    if (typeof authApi.capabilities === 'function') {
      void authApi
        .capabilities()
        .then((caps) => {
          passkeyEnabled.value = caps.passkeyEnabled
        })
        .catch(() => {
          passkeyEnabled.value = false
        })
    }
  })

  const prioritizePasskey = computed(
    () => passkeyAvailable.value && lastLoginMethod.value === 'passkey',
  )

  function onMobileFieldFocus(event: FocusEvent) {
    if (typeof window === 'undefined' || window.innerWidth > 768) return
    const target = event.target as HTMLElement | null
    if (target && typeof target.scrollIntoView === 'function') {
      setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 180)
    }
  }

  async function handlePasteMfaCode() {
    if (!mfaChallengeId.value || loading.value) return
    if (typeof navigator === 'undefined' || !navigator.clipboard?.readText) {
      ElMessage.warning(t('login.mfaPasteUnavailable'))
      return
    }
    const expectedChallengeId = mfaChallengeId.value
    const expectedRevision = authFlowRevision
    const expectedInputVersion = mfaInputVersion
    const isStale = () =>
      !active ||
      loading.value ||
      mfaChallengeId.value !== expectedChallengeId ||
      authFlowRevision !== expectedRevision ||
      mfaInputVersion !== expectedInputVersion
    try {
      const raw = (await navigator.clipboard.readText()).trim()
      if (isStale()) return
      const cleaned = raw.replace(/\s+/g, '')
      if (!cleaned) {
        ElMessage.warning(t('login.mfaPasteEmpty'))
        return
      }
      mfaCode.value = cleaned.slice(0, 32)
      onMfaCodeInput(mfaCode.value)
    } catch {
      if (isStale()) return
      ElMessage.warning(t('login.mfaPasteUnavailable'))
    }
  }

  function cancelMfaStep() {
    ++authFlowRevision
    loading.value = false
    resetMfaState()
  }

  async function handleMfaVerify() {
    if (loading.value || !mfaChallengeId.value || !mfaCode.value.trim()) return
    const reqId = ++authFlowRevision
    const loginSession = advanceAuthSession()
    const challengeId = mfaChallengeId.value
    const code = mfaCode.value.trim()
    const trustDevice = mfaTrustedDeviceEligible.value && mfaTrustDevice.value
    loading.value = true
    try {
      const payload = await mfaApi.verifyLogin(
        challengeId,
        code,
        { _authSession: loginSession } as AxiosRequestConfig,
        trustDevice ? { trustDevice: true } : undefined,
      )
      if (!active || reqId !== authFlowRevision) return
      if (auth.completeAuthPayload(payload, loginSession)) {
        rememberLastLoginMethod('password')
        resetMfaState()
        router.push(resolveSafeRedirect(route.query.redirect))
      }
    } catch (e: unknown) {
      if (!active || reqId !== authFlowRevision) return
      // 后端一次性挑战在校验失败后已原子消费，重置回密码登录态以便用户重新获取有效挑战
      resetMfaState()
      if (!isAlreadyToastedAxiosError(e)) {
        ElMessage.error(t('login.mfaVerifyFailedReset'))
      }
    } finally {
      if (reqId === authFlowRevision) {
        loading.value = false
      }
    }
  }

  async function handlePasskeyLogin() {
    if (passkeyLoading.value || loading.value) return
    const reqId = ++authFlowRevision
    const loginSession = advanceAuthSession()
    passkeyLoading.value = true
    try {
      const options = await passkeyApi.beginLogin(form.username.trim() || undefined)
      if (!active || reqId !== authFlowRevision) return
      const assertion = await getPasskeyAssertion(options)
      if (!active || reqId !== authFlowRevision) return
      const payload = await passkeyApi.finishLogin(assertion, {
        _authSession: loginSession,
      } as AxiosRequestConfig)
      if (!active || reqId !== authFlowRevision) return
      if (auth.completeAuthPayload(payload, loginSession)) {
        rememberLastLoginMethod('passkey')
        router.push(resolveSafeRedirect(route.query.redirect))
      }
    } catch (e: unknown) {
      if (!active || reqId !== authFlowRevision) return
      if (isWebAuthnCancelError(e)) {
        ElMessage.info(t('login.passkeyCancelled'))
        return
      }
      if (isWebAuthnUnsupportedError(e)) {
        ElMessage.warning(t('login.passkeyUnsupported'))
        return
      }
      if (!isAlreadyToastedAxiosError(e)) {
        ElMessage.error(t('login.passkeyFailed'))
      }
    } finally {
      if (reqId === authFlowRevision) {
        passkeyLoading.value = false
      }
    }
  }

  function startOidcLogin() {
    if (!oidcRegistrationId.value || oidcRedirecting.value) return
    rememberLastLoginMethod('oidc')
    oidcRedirecting.value = true
    window.location.assign(`/oauth2/authorization/${encodeURIComponent(oidcRegistrationId.value)}`)
  }

  /** 当前 provider 是否具备展示验证码的条件(配置开启 + 非 none)。 */
  function captchaAvailable(): boolean {
    return captchaConfig.value.loginProtectionEnabled && captchaConfig.value.provider !== 'none'
  }

  const rules = computed(() => ({
    username: [{ required: true, message: t('login.usernameRequired'), trigger: 'blur' }],
    password: [{ required: true, message: t('login.passwordRequired'), trigger: 'blur' }],
  }))

  async function handleLogin() {
    const valid = await formRef.value?.validate().catch(() => false)
    if (!valid) return
    // 已进入验证码态:必须先过验证拿到 token 才能提交。
    if (captchaVisible.value && !captchaToken.value) {
      ElMessage.warning(t('login.captchaRequired'))
      return
    }
    loading.value = true
    loginTrace.value = ''
    serviceUnavailable.value = false
    try {
      const applied = await auth.login(
        form.username,
        form.password,
        captchaToken.value || undefined,
      )
      if (!applied || !active) return
      rememberLastLoginMethod('password')
      router.push(resolveSafeRedirect(route.query.redirect))
    } catch (e: unknown) {
      if (isConsoleAuthChallengeError(e)) {
        if (e.authStatus === 'MFA_REQUIRED' && e.payload.challengeId) {
          resetMfaState()
          mfaChallengeId.value = e.payload.challengeId
          mfaTrustedDeviceEligible.value = Boolean(e.payload.trustedDeviceEligible)
          void nextTick(() => mfaInputRef.value?.focus?.())
          return
        }
        ElMessage.error(t('login.authChallengeUnsupported'))
        return
      }
      const err = e as { traceId?: string }
      loginTrace.value = err.traceId ?? lastApiMeta.value?.traceId ?? ''
      serviceUnavailable.value = isConsoleServiceUnavailable(e)
      const shouldShowCaptcha = isCaptchaRequiredError(e) && captchaAvailable()
      if (shouldShowCaptcha) {
        // 触发验证码:展示组件,清掉旧 token,换一张新挑战。
        // token 用错/过期再次登录仍会 CAPTCHA_REQUIRED → 回到此态并刷新挑战。
        captchaVisible.value = true
        captchaToken.value = ''
        captchaKey.value += 1
      } else if (captchaVisible.value) {
        // 已在验证码态但本次登录失败(密码错/token 过期等):清 token + 换新挑战,
        // 让用户重新拖。
        captchaToken.value = ''
        captchaKey.value += 1
      }
    } finally {
      loading.value = false
    }
  }

  async function copyTrace() {
    if (!loginTrace.value) return
    const ok = await copyText(loginTrace.value)
    if (ok) ElMessage.success(t('login.copySuccess'))
    else ElMessage.warning(t('login.copyFailed'))
  }
</script>

<style scoped src="./login.css"></style>

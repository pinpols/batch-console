<template>
  <!-- 还原设计(login 样张):左营销面板(标语+指标)+ 右表单分屏。 -->
  <div class="login-page">
    <aside class="login-hero">
      <div class="login-brand">
        <BatchMark class="login-brand__logo" :size="40" />
        <div>
          <div class="login-brand__name">{{ t('nav.appTitle') }}</div>
          <div class="login-brand__desc">{{ t('login.appDesc') }}</div>
        </div>
      </div>

      <div class="login-hero__body">
        <h1 class="login-hero__title">{{ t('login.heroTitle') }}</h1>
        <p class="login-hero__desc">{{ t('login.heroDesc') }}</p>
      </div>

      <div class="login-hero__visual" aria-hidden="true">
        <img :src="heroVisualSrc" alt="" />
      </div>

      <div class="login-hero__foot">© 2026 Batch Console · v{{ appVersion }}</div>
    </aside>

    <main class="login-card">
      <el-tooltip :content="localeToggleTooltip" placement="bottom-start">
        <button
          type="button"
          class="login-locale-toggle"
          :aria-label="t('nav.switchLocale')"
          @click="toggleLocale"
        >
          <span class="login-locale-toggle__seg" :class="{ 'is-active': currentLocale === 'zh-CN' }"
            >中</span
          >
          <span class="login-locale-toggle__seg" :class="{ 'is-active': currentLocale !== 'zh-CN' }"
            >EN</span
          >
        </button>
      </el-tooltip>

      <div class="login-brand login-card__mobile-brand">
        <BatchMark class="login-brand__logo" :size="40" />
        <div>
          <div class="login-brand__name">{{ t('nav.appTitle') }}</div>
          <div class="login-brand__desc">{{ t('login.appDesc') }}</div>
        </div>
      </div>

      <header class="login-card__header">
        <h2 class="login-card__title">{{ t('login.welcome') }}</h2>
        <p class="login-card__subtitle">{{ t('login.subtitle') }}</p>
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
        <el-icon class="login-service-state__icon"><ServerOff /></el-icon>
        <div class="login-service-state__copy">
          <strong>{{ t('login.serviceUnavailableTitle') }}</strong>
          <span>{{ t('login.serviceUnavailableDescription') }}</span>
        </div>
        <el-button link type="primary" :loading="loading" @click="handleLogin">
          {{ t('login.retry') }}
        </el-button>
      </div>

      <div v-if="loginTrace" class="login-trace" role="status" aria-live="polite">
        <span class="login-trace__label">{{ t('login.traceLabel') }}</span>
        <code class="login-trace__code" :title="loginTrace">{{ loginTrace }}</code>
        <el-button size="small" link type="primary" @click="copyTrace">
          {{ t('login.copy') }}
        </el-button>
      </div>

      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        class="login-form"
        label-position="top"
        @submit.prevent="handleLogin"
      >
        <el-form-item :label="t('login.usernameLabel')" prop="username">
          <el-input
            v-model="form.username"
            :placeholder="t('login.usernamePlaceholder')"
            size="large"
            autocomplete="username"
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
        <el-form-item :label="t('login.passwordLabel')" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            :placeholder="t('login.passwordPlaceholder')"
            size="large"
            show-password
            autocomplete="current-password"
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
          size="large"
        >
          {{ loading ? t('login.submitting') : t('login.submit') }}
        </el-button>
      </el-form>

      <template v-if="oidcRegistrationId">
        <div class="login-sso-divider">
          <span>{{ t('login.alternative') }}</span>
        </div>
        <el-button
          class="login-sso"
          size="large"
          :disabled="oidcRedirecting"
          @click="startOidcLogin"
        >
          {{ oidcRedirecting ? t('login.redirecting') : t('login.enterpriseLogin') }}
        </el-button>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, reactive, onBeforeUnmount, onMounted } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CircleX as CircleClose, Lock, ServerOff, User } from '@lucide/vue'

  const { t } = useI18n({ useScope: 'global' })
  import { useRouter, useRoute } from 'vue-router'
  import type { FormInstance } from 'element-plus'
  import { ElMessage } from 'element-plus'
  import { copyText } from '@/utils/clipboard'
  import { useAuthStore } from '@/stores/auth'
  import { useAppStore } from '@/stores/app'
  import { useLocale } from '@/composables/useLocale'
  import { getCaptchaConfig } from '@/api/captcha'
  import type { CaptchaConfig } from '@/api/captcha'
  import { getConsoleOidcProvider } from '@/api/oidc'
  import CaptchaChallenge from '@/components/common/CaptchaChallenge.vue'
  import BatchMark from '@/components/common/BatchMark.vue'
  import type { AxiosRequestConfig } from 'axios'
  import { lastApiMeta } from '@/utils/lastApiMeta'
  import { isConsoleServiceUnavailable } from '@/utils/serviceAvailability'

  const router = useRouter()
  const route = useRoute()
  const auth = useAuthStore()
  const app = useAppStore()
  const heroVisualSrc = computed(() =>
    app.theme === 'dark'
      ? '/images/login-batch-pipeline.png'
      : '/images/login-batch-pipeline-light.png',
  )
  const { current: currentLocale, setLocale } = useLocale()
  const localeToggleTooltip = computed(() =>
    currentLocale.value === 'zh-CN' ? t('layoutHeader.switchToEn') : t('layoutHeader.switchToZh'),
  )

  let active = true
  onBeforeUnmount(() => {
    active = false
  })

  const formRef = ref<FormInstance>()
  const loading = ref(false)
  const appVersion = __APP_VERSION__
  const loginTrace = ref('')
  const serviceUnavailable = ref(false)
  const oidcRegistrationId = ref('')
  const oidcRedirecting = ref(false)
  const oidcLoginFailed = computed(() => route.query.authError === 'oidc')
  const form = reactive({ username: '', password: '' })

  // ────────────────────────────── 验证码状态
  const captchaConfig = ref<CaptchaConfig>({ provider: 'none', loginProtectionEnabled: false })
  // 是否展示验证码组件:仅在登录失败返回 CAPTCHA_REQUIRED 后才展示。
  const captchaVisible = ref(false)
  // 用户过验证拿到的 token;提交后清空,token 用错/过期再回到验证态。
  const captchaToken = ref('')
  // 刷新 key:强制重建 CaptchaChallenge 组件(换一张挑战)。
  const captchaKey = ref(0)

  function isCaptchaRequiredError(e: unknown): boolean {
    const err = e as { captchaRequired?: boolean }
    return err?.captchaRequired === true
  }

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
  })

  function startOidcLogin() {
    if (!oidcRegistrationId.value || oidcRedirecting.value) return
    oidcRedirecting.value = true
    window.location.assign(`/oauth2/authorization/${encodeURIComponent(oidcRegistrationId.value)}`)
  }

  /** 当前 provider 是否具备展示验证码的条件(配置开启 + 非 none)。 */
  function captchaAvailable(): boolean {
    return captchaConfig.value.loginProtectionEnabled && captchaConfig.value.provider !== 'none'
  }

  const rules = {
    username: [{ required: true, message: t('login.usernameRequired'), trigger: 'blur' }],
    password: [{ required: true, message: t('login.passwordRequired'), trigger: 'blur' }],
  }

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
      const redirect = (route.query.redirect as string) || '/'
      router.push(redirect)
    } catch (e: unknown) {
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

  function toggleLocale() {
    setLocale(currentLocale.value === 'zh-CN' ? 'en-US' : 'zh-CN')
  }
</script>

<style scoped>
  /* 还原设计:左右分屏 —— 左营销面板(page 底)+ 右表单区(card 底),1px 分隔线。 */
  .login-page {
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    align-items: stretch;
    background: var(--login-page-bg);
  }

  .login-hero {
    flex: 1 1 56%;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    padding: 44px 56px 24px;
    min-width: 0;
  }

  .login-hero__body {
    max-width: 540px;
    margin-top: clamp(28px, 5vh, 60px);
  }

  .login-hero__title {
    margin: 0 0 16px;
    font-size: 28px;
    font-weight: 700;
    line-height: 1.4;
    color: var(--color-text-primary);
    letter-spacing: 0;
    white-space: pre-line;
  }

  .login-hero__desc {
    margin: 0 0 36px;
    font-size: 14px;
    line-height: 1.7;
    color: var(--color-text-secondary);
  }

  .login-hero__visual {
    width: min(100%, 540px, 74vh);
    aspect-ratio: 2 / 1;
    margin-top: clamp(16px, 2.5vh, 28px);
    overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border));
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
    box-shadow: var(--shadow-card);
  }

  .login-hero__visual img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.94;
  }

  .login-hero__foot {
    margin-top: auto;
    padding-top: 16px;
    font-size: 12px;
    color: var(--color-text-tertiary);
  }

  /* 右表单区:边到边面板,非浮卡 */
  .login-card {
    position: relative;
    flex: 0 0 44%;
    max-width: 560px;
    min-width: 380px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: stretch;
    padding: 48px 56px;
    background: var(--color-bg-card);
    border-left: 1px solid var(--color-border);
  }

  .login-card__header,
  .login-service-state,
  .login-trace,
  .login-form,
  .login-card__mobile-brand {
    width: 100%;
    max-width: 420px;
    align-self: center;
  }

  .login-locale-toggle {
    position: absolute;
    top: 24px;
    right: 32px;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    height: 30px;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-button);
    background: var(--color-bg-elevated);
    cursor: pointer;
  }

  .login-locale-toggle:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--button-focus-ring);
  }

  .login-locale-toggle__seg {
    display: inline-grid;
    place-items: center;
    min-width: 22px;
    height: 24px;
    padding: 0 6px;
    border-radius: calc(var(--radius-button) - 3px);
    color: var(--color-text-tertiary);
    font-size: 12px;
    font-weight: 600;
  }

  .login-locale-toggle__seg.is-active {
    color: var(--color-primary);
    background: color-mix(in srgb, var(--color-primary) 16%, transparent);
  }

  .login-card__subtitle {
    margin: 6px 0 0;
    font-size: 13px;
    color: var(--color-text-secondary);
  }

  /* 品牌 */
  .login-brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 32px;
  }

  .login-brand__logo {
    box-shadow: 0 3px 10px color-mix(in srgb, var(--color-brand-mark-bg) 8%, transparent);
  }

  .login-brand__name {
    font-size: 15px;
    font-weight: 700;
    color: var(--color-text-primary);
    letter-spacing: -0.01em;
  }

  .login-brand__desc {
    font-size: 12px;
    color: var(--color-text-tertiary);
    margin-top: 1px;
  }

  /* 标题 */
  .login-card__header {
    margin-bottom: 24px;
  }

  .login-card__mobile-brand {
    display: none;
    margin-bottom: 32px;
  }

  .login-card__title {
    margin: 0 0 6px;
    font-size: 24px;
    font-weight: 700;
    letter-spacing: 0;
    color: var(--color-text-primary);
  }

  .login-service-state {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-sm);
    margin-bottom: var(--space-lg);
    padding: var(--space-md);
    border: 1px solid color-mix(in srgb, var(--color-danger) 35%, var(--color-border));
    border-radius: var(--radius-content);
    color: var(--color-text-primary);
    background: color-mix(in srgb, var(--color-danger) 8%, var(--color-bg-elevated));
  }

  .login-service-state__icon {
    color: var(--color-danger);
    font-size: var(--font-size-lg);
  }

  .login-service-state__copy {
    display: grid;
    min-width: 0;
    gap: var(--space-xs);
    font-size: var(--font-size-sm);
    line-height: 1.5;
  }

  .login-service-state__copy span {
    color: var(--color-text-secondary);
  }

  /* 链路标识 */
  .login-trace {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 20px;
    padding: 10px 12px;
    font-size: 12px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
  }

  .login-trace__label {
    font-weight: 600;
    color: var(--color-text-secondary);
    flex-shrink: 0;
  }

  .login-trace__code {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: ui-monospace, monospace;
    font-size: var(--font-size-xs);
    color: var(--color-text-primary);
  }

  /* 表单 */
  .login-form {
    display: flex;
    flex-direction: column;
  }

  .login-form :deep(.el-form-item) {
    margin-bottom: 20px;
  }

  .login-form :deep(.el-form-item__label) {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-secondary);
    margin-bottom: 6px;
  }

  .login-form :deep(.el-input__wrapper) {
    min-height: 46px;
    border-radius: var(--radius-content);
    box-shadow: none;
    background: var(--input-bg);
    border: 1px solid var(--color-border-light);
    transition:
      border-color 0.2s ease,
      box-shadow 0.2s ease,
      background 0.2s ease;
  }

  .login-form :deep(.el-input__wrapper:hover) {
    border-color: color-mix(in srgb, var(--color-primary) 30%, var(--color-border));
  }

  .login-form :deep(.el-input__wrapper.is-focus) {
    background: var(--input-bg);
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 14%, transparent);
  }

  /* 浏览器自动填充不能盖掉登录页主题色。 */
  .login-form :deep(.el-input__inner:-webkit-autofill),
  .login-form :deep(.el-input__inner:-webkit-autofill:hover),
  .login-form :deep(.el-input__inner:-webkit-autofill:focus) {
    caret-color: var(--color-text-primary);
    -webkit-text-fill-color: var(--color-text-primary);
    -webkit-box-shadow: 0 0 0 1000px var(--input-bg) inset;
    transition: background-color 9999s ease-out 0s;
  }

  .login-form :deep(.el-input__prefix) {
    color: var(--color-text-tertiary);
  }

  .input-clear-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    color: var(--color-text-tertiary);
    font-size: 15px;
    transition: color 0.15s ease;
  }

  .input-clear-btn:hover,
  .input-clear-btn:focus-visible {
    color: var(--color-text-secondary);
  }

  .input-clear-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 2px var(--button-focus-ring);
    border-radius: var(--radius-button);
  }

  .login-captcha {
    margin-bottom: var(--space-md);
  }

  .login-captcha__hint {
    margin-bottom: var(--space-sm);
    font-size: 13px;
    color: var(--color-text-secondary);
  }

  .login-submit {
    width: 100%;
    min-height: 46px;
    margin-top: 4px;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: 0;
    border: none;
    border-radius: var(--radius-content);
    color: var(--button-primary-text);
    background: var(--button-primary-bg);
    box-shadow: 0 4px 14px color-mix(in srgb, var(--button-primary-bg) 16%, transparent);
    transition:
      transform 0.2s ease,
      box-shadow 0.2s ease;
  }

  .login-oidc-error {
    margin-bottom: var(--space-md);
  }

  .login-sso-divider {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    margin: var(--space-md) 0 var(--space-sm);
    color: var(--color-text-tertiary);
    font-size: 12px;
  }

  .login-sso-divider::before,
  .login-sso-divider::after {
    flex: 1;
    height: 1px;
    background: var(--color-border);
    content: '';
  }

  .login-sso {
    width: 100%;
    min-height: 46px;
    border-radius: var(--radius-content);
  }

  .login-submit:hover {
    transform: translateY(-1px);
    background: var(--button-primary-bg-hover);
    box-shadow: 0 6px 20px color-mix(in srgb, var(--button-primary-bg) 26%, transparent);
  }

  .login-submit.is-disabled,
  .login-submit.is-disabled:hover {
    transform: none;
    box-shadow: none;
  }

  .login-submit:active {
    transform: translateY(0);
  }

  /* 窄屏:营销面板收起,只留表单 */
  @media (max-width: 860px) {
    .login-hero {
      display: none;
    }

    .login-card {
      flex: 1;
      max-width: none;
      min-width: 0;
      min-height: 100vh;
      min-height: 100dvh;
      overflow-y: auto;
      border-left: none;
      padding: 40px 28px;
    }

    .login-card__mobile-brand {
      display: flex;
      padding-right: 78px;
    }
  }

  @media (max-width: 768px) {
    /* 防止 iOS Safari 聚焦 font-size < 16px 输入框时自动放大页面 */
    .login-form :deep(.el-input__inner) {
      font-size: 16px;
    }

    .login-locale-toggle {
      top: calc(env(safe-area-inset-top, 0px) + 12px);
      right: max(16px, env(safe-area-inset-right, 0px));
    }
  }

  @media (max-width: 480px) {
    .login-card {
      padding: calc(env(safe-area-inset-top, 0px) + 28px) 20px
        calc(env(safe-area-inset-bottom, 0px) + 28px);
    }

    .login-locale-toggle {
      top: calc(env(safe-area-inset-top, 0px) + 12px);
      right: max(16px, env(safe-area-inset-right, 0px));
    }

    .login-card__title {
      font-size: 22px;
    }
  }

  @media (display-mode: standalone) {
    .login-page,
    .login-card {
      min-height: 100lvh;
    }
  }
</style>

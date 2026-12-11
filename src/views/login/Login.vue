<template>
  <!-- 统一画布 + 居中双栏舞台：消除左右硬割裂与超宽屏边缘空带 -->
  <div class="login-page">
    <div class="login-shell">
      <header class="login-topbar">
        <div class="login-brand">
          <BatchMark class="login-brand__logo" :size="38" />
          <div>
            <div class="login-brand__name">{{ t('nav.appTitle') }}</div>
            <div class="login-brand__desc">{{ t('login.appDesc') }}</div>
          </div>
        </div>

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
      </header>

      <div class="login-stage">
        <aside class="login-hero">
          <div class="login-hero__body">
            <h1 class="login-hero__title">{{ t('login.heroTitle') }}</h1>
            <p class="login-hero__desc">{{ t('login.heroDesc') }}</p>
          </div>

          <div class="login-hero__visual" aria-hidden="true">
            <img :src="heroVisualSrc" alt="" />
          </div>
        </aside>

        <main class="login-card">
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

          <div
            v-if="serviceUnavailable"
            class="login-service-state"
            role="alert"
            aria-live="assertive"
          >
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

      <footer class="login-foot">© 2026 Batch Console · v{{ appVersion }}</footer>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref, reactive, onBeforeUnmount, onMounted } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CircleX as CircleClose, Lock, Moon, ServerOff, Sun, User } from '@lucide/vue'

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
  const { current: currentLocale, setLocale } = useLocale()
  const localeToggleTooltip = computed(() =>
    currentLocale.value === 'zh-CN' ? t('layoutHeader.switchToEn') : t('layoutHeader.switchToZh'),
  )

  function toggleLoginTheme() {
    app.setTheme?.(isDarkTheme.value ? 'light' : 'dark')
  }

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
  /* 统一全屏画布 + 居中双栏舞台：无左右割裂硬边，所有屏幕保持整体平衡 */
  .login-page {
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    background-color: var(--login-page-bg);
    background-image:
      radial-gradient(
        circle at 18% 16%,
        color-mix(in srgb, var(--color-primary) 10%, transparent) 0%,
        transparent 46%
      ),
      radial-gradient(
        circle at 84% 82%,
        color-mix(in srgb, var(--color-info) 8%, transparent) 0%,
        transparent 44%
      ),
      radial-gradient(
        color-mix(in srgb, var(--color-text-tertiary) 15%, transparent) 1px,
        transparent 1px
      );
    background-size:
      100% 100%,
      100% 100%,
      24px 24px;
  }

  .login-shell {
    flex: 1 1 auto;
    width: 100%;
    max-width: 1200px;
    margin: 0 auto;
    padding: clamp(20px, 3dvh, var(--space-xl)) clamp(20px, 3.5vw, 40px);
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .login-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    flex-shrink: 0;
  }

  /* 中央双栏舞台：左品牌视觉与右悬浮登录卡在同一画布中共存 */
  .login-stage {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: clamp(var(--space-xl), 5vw, 72px);
    padding: clamp(var(--space-md), 3dvh, 36px) 0;
    min-height: 0;
  }

  .login-hero {
    flex: 1 1 0%;
    min-width: 0;
    max-width: 600px;
    display: flex;
    flex-direction: column;
  }

  .login-hero__body {
    max-width: 560px;
  }

  .login-hero__title {
    margin: 0 0 12px;
    font-size: clamp(var(--font-size-2xl), 2.5vw, 36px);
    font-weight: 700;
    line-height: 1.3;
    color: var(--color-text-primary);
    letter-spacing: -0.02em;
    white-space: pre-line;
  }

  .login-hero__desc {
    margin: 0 0 clamp(20px, 3dvh, 28px);
    font-size: clamp(13.5px, 1.05vw, 15px);
    line-height: 1.68;
    color: var(--color-text-secondary);
  }

  .login-hero__visual {
    width: min(100%, 600px, 72dvh);
    aspect-ratio: 2 / 1;
    overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--color-primary) 16%, var(--color-border));
    border-radius: 18px;
    background: var(--color-bg-card);
    box-shadow:
      0 20px 44px -18px color-mix(in srgb, var(--color-text-primary) 16%, transparent),
      0 2px 8px color-mix(in srgb, var(--color-text-primary) 5%, transparent);
  }

  .login-hero__visual img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  /* 右侧悬浮登录卡片：精致圆角、柔边与多层阴影，与左视觉图形成和谐呼应 */
  .login-card {
    flex: 0 0 clamp(368px, 36vw, 432px);
    width: 100%;
    max-width: 432px;
    padding: clamp(28px, 3.6dvh, 36px) clamp(var(--space-lg), 2.8vw, 34px);
    border-radius: 20px;
    background: var(--color-bg-card);
    border: 1px solid color-mix(in srgb, var(--color-border) 88%, transparent);
    box-shadow:
      0 24px 56px -22px color-mix(in srgb, var(--color-text-primary) 16%, transparent),
      0 4px 14px -4px color-mix(in srgb, var(--color-text-primary) 6%, transparent);
  }

  .login-foot {
    flex-shrink: 0;
    padding-top: var(--space-sm);
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .login-utilities {
    display: inline-flex;
    align-items: center;
    gap: var(--space-sm);
    flex-shrink: 0;
  }

  .login-theme-toggle {
    display: inline-grid;
    place-items: center;
    width: var(--control-height-md);
    height: var(--control-height-md);
    padding: 0;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-button);
    background: var(--color-bg-card);
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .login-theme-toggle:hover {
    background: var(--color-bg-subtle);
    border-color: var(--color-border-strong);
    color: var(--color-text-primary);
  }

  .login-theme-toggle:focus-visible,
  .login-locale-toggle:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--button-focus-ring);
  }

  .login-locale-toggle {
    display: inline-flex;
    align-items: center;
    height: var(--control-height-md);
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-button);
    background: var(--color-bg-card);
    cursor: pointer;
    transition: border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .login-locale-toggle:hover {
    border-color: var(--color-border-strong);
  }

  .login-locale-toggle__seg {
    display: inline-grid;
    place-items: center;
    min-width: 24px;
    height: var(--ui-header-seg-h);
    padding: 0 7px;
    border-radius: calc(var(--radius-button) - 3px);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .login-locale-toggle__seg.is-active {
    color: var(--color-primary-text);
    background: color-mix(in srgb, var(--color-primary) 14%, transparent);
  }

  .login-card__subtitle {
    margin: 6px 0 0;
    font-size: 13.5px;
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  /* 品牌 */
  .login-brand {
    display: flex;
    align-items: center;
    gap: 11px;
  }

  .login-brand__logo {
    box-shadow: 0 4px 12px color-mix(in srgb, var(--color-brand-mark-bg) 16%, transparent);
  }

  .login-brand__name {
    font-size: 15px;
    font-weight: 700;
    color: var(--color-text-primary);
    letter-spacing: -0.01em;
  }

  .login-brand__desc {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    margin-top: 1px;
  }

  /* 标题 */
  .login-card__header {
    margin-bottom: 22px;
  }

  .login-card__title {
    margin: 0;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.015em;
    color: var(--color-text-primary);
  }

  /* 服务不可用提示卡片：图标顶对齐 + 标题与重连按钮同行，正文通栏不挤压 */
  .login-service-state {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 18px;
    padding: 12px 14px;
    border: 1px solid color-mix(in srgb, var(--color-danger) 30%, var(--color-border));
    border-left: 3px solid var(--color-danger);
    border-radius: var(--radius-content);
    color: var(--color-text-primary);
    background: color-mix(in srgb, var(--color-danger) 7%, var(--color-bg-elevated));
  }

  .login-service-state__badge {
    flex: 0 0 auto;
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--color-danger) 14%, transparent);
    color: var(--color-danger);
    margin-top: 1px;
  }

  .login-service-state__icon {
    font-size: 15px;
  }

  .login-service-state__body {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .login-service-state__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
  }

  .login-service-state__head strong {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.4;
  }

  .login-service-state__retry {
    flex-shrink: 0;
    height: 24px;
    padding: 0 9px;
    font-size: var(--font-size-xs);
  }

  .login-service-state__desc {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.55;
    color: var(--color-text-secondary);
  }

  /* 链路标识 */
  .login-trace {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    margin-bottom: 18px;
    padding: var(--space-sm) 12px;
    font-size: var(--font-size-xs);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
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
    white-space: nowrap;
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-primary);
  }

  /* 表单 */
  .login-form {
    display: flex;
    flex-direction: column;
  }

  .login-form :deep(.el-form-item) {
    margin-bottom: 18px;
  }

  .login-form :deep(.el-form-item__label) {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-secondary);
    margin-bottom: 6px;
  }

  .login-form :deep(.el-input__wrapper) {
    min-height: 44px;
    border-radius: var(--radius-control);
    box-shadow: 0 0 0 1px var(--color-border) inset;
    background: var(--input-bg);
    border: none;
    transition:
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .login-form :deep(.el-input__wrapper:hover) {
    box-shadow: 0 0 0 1px var(--color-border-strong) inset;
  }

  .login-form :deep(.el-input__wrapper.is-focus) {
    background: var(--input-bg);
    box-shadow:
      inset 0 0 0 1.5px var(--color-primary),
      0 0 0 3px color-mix(in srgb, var(--color-primary) 16%, transparent);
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
    font-size: var(--font-size-md);
    transition: color var(--motion-duration-fast) var(--motion-ease-standard);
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
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
  }

  .login-submit {
    width: 100%;
    min-height: 44px;
    margin-top: 6px;
    font-size: var(--font-size-md);
    font-weight: 600;
    letter-spacing: 0.01em;
    border: none;
    border-radius: var(--radius-control);
    color: var(--button-primary-text);
    background: var(--button-primary-bg);
    box-shadow: 0 4px 12px -4px color-mix(in srgb, var(--color-primary) 42%, transparent);
    transition:
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .login-submit:hover {
    background: var(--button-primary-bg-hover);
    box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--color-primary) 50%, transparent);
  }

  .login-submit:active:not(.is-disabled) {
    transform: translateY(0.5px);
  }

  .login-submit.is-disabled,
  .login-submit.is-disabled:hover {
    box-shadow: none;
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
    font-size: var(--font-size-xs);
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
    min-height: 44px;
    border-radius: var(--radius-control);
  }

  /* 1280×720 / 1366×768 矮笔记本：收紧纵向留白，首屏一屏完整容纳 */
  @media (max-height: 780px) and (min-width: 901px) {
    .login-shell {
      padding-block: var(--space-md) 14px;
    }

    .login-stage {
      padding: 12px 0;
    }

    .login-hero__title {
      margin-bottom: var(--space-sm);
      font-size: clamp(22px, 2vw, 28px);
    }

    .login-hero__desc {
      margin-bottom: 14px;
    }

    .login-hero__visual {
      width: min(100%, 480px, 56dvh);
      border-radius: 14px;
    }

    .login-card {
      padding: var(--space-lg) 28px;
    }

    .login-card__header {
      margin-bottom: var(--space-md);
    }

    .login-form :deep(.el-form-item) {
      margin-bottom: 14px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .login-theme-toggle,
    .login-locale-toggle,
    .login-locale-toggle__seg,
    .login-form :deep(.el-input__wrapper),
    .input-clear-btn,
    .login-submit {
      transition: none;
    }

    .login-submit:active:not(.is-disabled) {
      transform: none;
    }
  }

  /* 平板竖屏与移动端：收起主视觉，居中呈现悬浮登录卡 */
  @media (max-width: 900px) {
    .login-hero {
      display: none;
    }

    .login-stage {
      justify-content: center;
    }

    .login-card {
      flex: 1 1 auto;
      max-width: 420px;
    }

    .login-foot {
      text-align: center;
    }
  }

  @media (max-width: 768px) {
    /* 防止 iOS Safari 聚焦 font-size < 16px 输入框时自动放大页面 */
    .login-form :deep(.el-input__inner) {
      font-size: var(--font-size-lg);
    }
  }

  @media (max-width: 480px) {
    .login-shell {
      padding: calc(env(safe-area-inset-top, 0px) + 16px) 16px
        calc(env(safe-area-inset-bottom, 0px) + 16px);
    }

    .login-card {
      padding: var(--space-lg) 20px;
      border-radius: 16px;
    }

    .login-card__title {
      font-size: var(--font-size-xl);
    }
  }

  @media (display-mode: standalone) {
    .login-page {
      min-height: 100lvh;
    }
  }
</style>

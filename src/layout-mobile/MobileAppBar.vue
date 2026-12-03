<template>
  <header
    class="mobile-appbar"
    :class="{
      'mobile-appbar--scrolled': scrolled,
      'mobile-appbar--compact': compact,
    }"
  >
    <div class="mobile-appbar__left">
      <button
        v-if="isSecondaryPage"
        type="button"
        class="mobile-appbar__back"
        :aria-label="t('mobile.appBar.back')"
        @click="handleBack"
      >
        <el-icon><ArrowLeft /></el-icon>
        <span>{{ t('mobile.appBar.back') }}</span>
      </button>
      <router-link
        v-else
        to="/m/ops/summary"
        class="mobile-appbar__brand"
        :aria-label="t('nav.appTitle')"
      >
        <BatchMark class="mobile-appbar__logo" :size="30" />
        <span v-if="!scrolled" class="mobile-appbar__brand-text">
          <span class="mobile-appbar__brand-title">{{ t('nav.appTitle') }}</span>
          <span class="mobile-appbar__brand-sub">{{ t('login.appDesc') }}</span>
        </span>
      </router-link>
      <transition name="appbar-title">
        <div v-if="scrolled" key="t" class="mobile-appbar__title">{{ title }}</div>
      </transition>
    </div>
    <div class="mobile-appbar__right">
      <AiAssistantLauncher mobile />
      <button
        type="button"
        class="mobile-appbar__avatar-btn"
        :aria-label="t('mobile.appBar.accountMenu')"
        :aria-expanded="accountMenuOpen"
        @click="accountMenuOpen = true"
      >
        <span class="mobile-appbar__avatar-dot">{{ userInitial }}</span>
      </button>
    </div>

    <Teleport to="body">
      <transition name="account-sheet">
        <div
          v-if="accountMenuOpen"
          class="mobile-appbar__sheet-mask"
          role="dialog"
          aria-modal="true"
          :aria-label="t('mobile.appBar.accountMenu')"
          @click="accountMenuOpen = false"
          @keydown.esc="accountMenuOpen = false"
        >
          <div class="mobile-appbar__sheet" tabindex="-1" @click.stop>
            <div class="mobile-appbar__sheet-handle" aria-hidden="true" />
            <div class="mobile-appbar__panel">
              <div
                class="mobile-appbar__identity"
                :title="auth.userInfo?.username || t('mobile.appBar.user')"
              >
                <span class="mobile-appbar__identity-avatar">{{ userInitial }}</span>
                <span class="mobile-appbar__identity-meta">
                  <strong class="mobile-appbar__identity-name">{{ userDisplayNameCompact }}</strong>
                  <small v-if="userRoleLabel" class="mobile-appbar__identity-role">
                    {{ userRoleLabel }}
                  </small>
                </span>
              </div>

              <div class="mobile-appbar__section">
                <!-- 租户：改用移动端底部选择器抽屉，点开不弹键盘、不被遮挡 -->
                <button
                  v-if="canSwitchTenant"
                  type="button"
                  class="mobile-appbar__row mobile-appbar__row--clickable"
                  :disabled="tenant.tenantSwitchPending"
                  @click="openTenantPicker"
                >
                  <span class="mobile-appbar__key">
                    <el-icon class="mobile-appbar__icon"><Building2 /></el-icon>
                    <span>{{ t('mobile.appBar.tenant') }}</span>
                  </span>
                  <span class="mobile-appbar__picker-val">
                    <span class="mobile-appbar__val">{{ tenant.tenantId }}</span>
                    <el-icon class="mobile-appbar__chevron" aria-hidden="true">
                      <ChevronRight />
                    </el-icon>
                  </span>
                </button>
                <div v-else class="mobile-appbar__control-row">
                  <span class="mobile-appbar__key">
                    <el-icon class="mobile-appbar__icon"><Building2 /></el-icon>
                    <span>{{ t('mobile.appBar.tenant') }}</span>
                  </span>
                  <span class="mobile-appbar__val">{{ tenant.tenantId }}</span>
                </div>

                <!-- 展示时区：与桌面端共用本地偏好，移动端走底部选择器抽屉 -->
                <button
                  type="button"
                  class="mobile-appbar__row mobile-appbar__row--clickable"
                  :aria-label="t('layoutHeader.timezoneTooltip')"
                  @click="timezonePickerOpen = true"
                >
                  <span class="mobile-appbar__key">
                    <el-icon class="mobile-appbar__icon"><TimezoneIcon /></el-icon>
                    <span>{{ t('mobile.appBar.timezone') }}</span>
                  </span>
                  <span class="mobile-appbar__picker-val">
                    <span class="mobile-appbar__val">{{ timezoneOptionLabel(currentTimezone) }}</span>
                    <el-icon class="mobile-appbar__chevron" aria-hidden="true">
                      <ChevronRight />
                    </el-icon>
                  </span>
                </button>
                <p class="mobile-appbar__timezone-hint">{{ t('layoutHeader.timezoneScopeHint') }}</p>
              </div>

              <el-divider class="mobile-appbar__divider" />

              <div class="mobile-appbar__section">
                <!-- 主题切换 -->
                <button
                  type="button"
                  class="mobile-appbar__row mobile-appbar__row--clickable"
                  @click="app.toggleTheme()"
                >
                  <span class="mobile-appbar__key">
                    <el-icon class="mobile-appbar__icon">
                      <Monitor v-if="app.themePreference === 'system'" />
                      <Sunny v-else-if="app.themePreference === 'light'" />
                      <Moon v-else />
                    </el-icon>
                    <span>{{ t('mobile.appBar.theme') }}</span>
                  </span>
                  <span class="mobile-appbar__val-pill">{{ themeLabel }}</span>
                </button>

                <!-- 语言切换 -->
                <button
                  type="button"
                  class="mobile-appbar__row mobile-appbar__row--clickable"
                  @click="toggleLocale"
                >
                  <span class="mobile-appbar__key">
                    <el-icon class="mobile-appbar__icon"><Promotion /></el-icon>
                    <span>{{ t('mobile.appBar.language') }}</span>
                  </span>
                  <span class="mobile-appbar__val-pill">{{ localeLabel }}</span>
                </button>
              </div>

              <el-divider class="mobile-appbar__divider" />

              <div class="mobile-appbar__section">
                <!-- 我的账户（改密与个人设置） -->
                <button
                  type="button"
                  class="mobile-appbar__row mobile-appbar__row--clickable"
                  @click="openMyAccount"
                >
                  <span class="mobile-appbar__key">
                    <el-icon class="mobile-appbar__icon"><UserCog /></el-icon>
                    <span>{{ t('mobile.appBar.myAccount') }}</span>
                  </span>
                  <el-icon class="mobile-appbar__chevron" aria-hidden="true">
                    <ChevronRight />
                  </el-icon>
                </button>
              </div>

              <!-- 退出：走移动端原生底部 ActionSheet 确认，不用桌面气泡 popconfirm -->
              <div class="mobile-appbar__footer">
                <button type="button" class="mobile-appbar__logout" @click="confirmLogout">
                  <el-icon class="mobile-appbar__logout-icon" aria-hidden="true">
                    <LogOut />
                  </el-icon>
                  <span>{{ t('mobile.appBar.logout') }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </transition>
    </Teleport>

    <MPickerSheet
      v-model:open="tenantPickerOpen"
      :title="t('mobile.appBar.switchTenantPlaceholder')"
      :model-value="tenant.tenantId"
      :options="tenantPickerOptions"
      :loading="tenantLoading"
      searchable
      remote-search
      :search-placeholder="t('common.searchTenant')"
      @search="fetchTenants"
      @select="handleTenantSwitch"
    />

    <MPickerSheet
      v-model:open="timezonePickerOpen"
      :title="t('mobile.appBar.timezone')"
      :model-value="currentTimezone"
      :options="timezonePickerOptions"
      searchable
      @select="changeDisplayTimezone"
    />
  </header>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    ArrowLeft,
    Building2,
    ChevronRight,
    LogOut,
    Monitor,
    Moon,
    Send as Promotion,
    Sun as Sunny,
    Globe2 as TimezoneIcon,
    UserCog,
  } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantSwitch } from '@/composables/useTenantSwitch'
  import { useTabsStore } from '@/stores/tabs'
  import { useAppStore } from '@/stores/app'
  import { canSwitchTenant as checkCanSwitchTenant } from '@/utils/tenantAccess'
  import { pageTitleKey } from '@/constants/pageMeta'
  import { useLocale } from '@/composables/useLocale'
  import { listTenants, type Tenant } from '@/api/tenants'
  import { rankTenantsByKeyword } from '@/components/common/tenantSearchRank'
  import MPickerSheet, { type MobilePickerOption } from './MPickerSheet.vue'
  import { confirmActionSheet } from './MActionSheet'
  import BatchMark from '@/components/common/BatchMark.vue'
  import AiAssistantLauncher from '@/components/common/AiAssistantLauncher.vue'
  import {
    displayTimezone,
    getDisplayTimezoneOptions,
    getTimezoneOffsetLabel,
    writeDisplayTimezone,
  } from '@/constants/timezone'
  import { authorityRoleLabelKeyMap, resolveAuthorityRole } from '@/constants/role'
  import { formatUserInitials, truncateDisplayText } from '@/utils/text'
  import { currentAuthSession } from '@/api/authSession'

  withDefaults(defineProps<{ scrolled?: boolean; compact?: boolean }>(), {
    scrolled: false,
    compact: false,
  })
  const accountMenuOpen = ref(false)
  const tenantPickerOpen = ref(false)
  const timezonePickerOpen = ref(false)
  const tenantLoading = ref(false)
  const tenantList = ref<Tenant[]>([])
  const HIDDEN_TENANTS = new Set(['default', 'default-tenant', 'system'])

  async function fetchTenants(keyword?: string) {
    tenantLoading.value = true
    try {
      const res = await listTenants({ keyword: keyword || undefined, pageNo: 1, pageSize: 50 })
      const visible = res.items.filter((item) => !HIDDEN_TENANTS.has(item.tenantId))
      tenantList.value = rankTenantsByKeyword(visible, keyword)
    } catch {
      tenantList.value = []
    } finally {
      tenantLoading.value = false
    }
  }

  function openTenantPicker() {
    tenantPickerOpen.value = true
    void fetchTenants()
  }

  const tenantPickerOptions = computed<MobilePickerOption[]>(() =>
    tenantList.value.map((item) => ({
      value: item.tenantId,
      label: item.tenantId,
      description: item.tenantName || undefined,
      tag: item.status && item.status !== 'ACTIVE' ? item.status : undefined,
    })),
  )

  const route = useRoute()
  const router = useRouter()
  const { t, te } = useI18n({ useScope: 'global' })
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const { switchTenant } = useTenantSwitch()
  const tabsStore = useTabsStore()
  const app = useAppStore()
  const { current: currentLocale, setLocale } = useLocale()
  const canSwitchTenant = computed(() => checkCanSwitchTenant(auth.userInfo?.permissions ?? []))
  const currentTimezone = displayTimezone
  const timezoneOptions = computed(() => getDisplayTimezoneOptions(currentTimezone.value))
  const timezoneOptionLabel = (timezone: string) =>
    `${timezone} · ${getTimezoneOffsetLabel(timezone)}`
  const timezonePickerOptions = computed<MobilePickerOption[]>(() =>
    timezoneOptions.value.map((tz) => ({
      value: tz,
      label: tz,
      description: getTimezoneOffsetLabel(tz),
    })),
  )
  const userInitial = computed(() => formatUserInitials(auth.userInfo?.username))
  const userDisplayName = computed(() => auth.userInfo?.username ?? t('nav.notLoggedIn'))
  const userDisplayNameCompact = computed(() => truncateDisplayText(userDisplayName.value, 14))
  const userRoleLabel = computed(() => {
    const role = resolveAuthorityRole(auth.userInfo?.permissions ?? [])
    return role ? t(authorityRoleLabelKeyMap[role]) : ''
  })

  const TAB_ROOT_PATHS = new Set([
    '/m/alerts',
    '/m/approvals',
    '/m/ops/summary',
    '/m/jobs',
    '/m/workers',
  ])
  const isSecondaryPage = computed(() => !TAB_ROOT_PATHS.has(route.path))
  function handleBack() {
    const hasBackEntry = !!(window.history.state && window.history.state.back)
    if (hasBackEntry) {
      router.back()
      return
    }
    const fallback = route.path.startsWith('/m/jobs/') ? '/m/jobs' : '/m/ops/summary'
    void router.replace(fallback)
  }

  const title = computed(() => {
    // 移动端路由 meta 也写了中文 title;若桌面端 page.<key>.title 命中就走 i18n,
    // 否则回退到 meta.title,最终再兜底应用名
    const pathKey = route.meta?.pathKey as string | undefined
    const i18nKey = pageTitleKey(route.path, pathKey)
    if (te(i18nKey)) return t(i18nKey)
    return (route.meta.title as string) || t('nav.appTitle')
  })

  const themeLabel = computed(() => {
    switch (app.themePreference) {
      case 'light':
        return t('mobile.appBar.themeLight')
      case 'dark':
        return t('mobile.appBar.themeDark')
      default:
        return t('mobile.appBar.themeFollowSystem')
    }
  })

  const localeLabel = computed(() =>
    currentLocale.value === 'zh-CN' ? t('mobile.appBar.localeZh') : t('mobile.appBar.localeEn'),
  )

  function toggleLocale() {
    setLocale(currentLocale.value === 'zh-CN' ? 'en-US' : 'zh-CN')
  }

  function changeDisplayTimezone(value: unknown) {
    if (typeof value !== 'string' || value === currentTimezone.value) return
    try {
      writeDisplayTimezone(value)
      ElMessage.success(t('layoutHeader.timezoneChanged', { timezone: value }))
    } catch {
      ElMessage.error(t('layoutHeader.invalidTimezone'))
    }
  }

  function openMyAccount() {
    accountMenuOpen.value = false
    void router.push('/m/account')
  }

  async function confirmLogout() {
    const session = currentAuthSession()
    try {
      await confirmActionSheet(t('mobile.appBar.confirmLogout'), t('mobile.appBar.logout'), {
        type: 'warning',
        confirmButtonText: t('mobile.appBar.logoutConfirmText'),
        cancelButtonText: t('common.cancel'),
      })
    } catch {
      return
    }
    accountMenuOpen.value = false
    const applied = await auth.logout(session)
    if (!applied) return
    tabsStore.clear()
    void router.push('/login')
  }

  async function handleTenantSwitch(newTenantId: string) {
    if (!(await switchTenant(newTenantId))) return
    ElMessage.success(t('mobile.appBar.switchedTenant', { id: newTenantId }))
    try {
      await auth.fetchMe()
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[mobile tenant-switch] fetchMe failed:', err)
    }
  }
</script>

<style scoped>
  /* 沉浸式顶栏：静止时完全透明融入画布，滚动后再浮现毛玻璃底与细边 */
  .mobile-appbar {
    position: sticky;
    top: 0;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 16px;
    padding-top: calc(env(safe-area-inset-top, 0) + 6px);
    background: transparent;
    border-bottom: 1px solid transparent;
    box-shadow: none;
    transition:
      padding 0.2s cubic-bezier(0.32, 0.72, 0, 1),
      background 0.22s ease,
      border-color 0.22s ease,
      box-shadow 0.22s ease;
    z-index: var(--z-app-bar);
  }

  .mobile-appbar--compact {
    padding-top: calc(env(safe-area-inset-top, 0) + 2px);
    padding-bottom: 2px;
  }

  .mobile-appbar--compact .mobile-appbar__btn,
  .mobile-appbar--compact .mobile-appbar__avatar-btn {
    width: 38px;
    height: 38px;
  }

  /* rim light:滚动态浮现左右淡辉光，静止态透明不抢画布 */
  .mobile-appbar::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.22s ease;
    background:
      radial-gradient(
        circle at 0% 100%,
        color-mix(in srgb, var(--color-primary) 8%, transparent) 0%,
        transparent 35%
      ),
      radial-gradient(
        circle at 100% 100%,
        color-mix(in srgb, var(--color-info) 8%, transparent) 0%,
        transparent 35%
      );
    mix-blend-mode: screen;
  }

  /* 滚动塌缩：浮现毛玻璃底 + 底部分隔线 + 轻量层级阴影 */
  .mobile-appbar--scrolled {
    background: color-mix(in srgb, var(--ios-bg-elevated, #ffffff) 78%, transparent);
    backdrop-filter: saturate(200%) blur(28px);
    -webkit-backdrop-filter: saturate(200%) blur(28px);
    border-bottom-color: var(--m-border-subtle, var(--color-border-light));
    box-shadow:
      inset 0 -0.5px 0 rgb(255 255 255 / 26%),
      0 2px 12px rgb(15 23 42 / 8%);
  }

  .mobile-appbar--scrolled::after {
    opacity: 1;
  }

  :global(html.dark .mobile-appbar.mobile-appbar--scrolled) {
    background: color-mix(in srgb, #0f141e 78%, transparent);
    border-bottom-color: rgb(255 255 255 / 8%);
    box-shadow:
      inset 0 -0.5px 0 rgb(255 255 255 / 8%),
      0 4px 16px rgb(0 0 0 / 32%);
  }

  .mobile-appbar__left {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .mobile-appbar__brand {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    min-width: 0;
    color: inherit;
    text-decoration: none;
    transition: opacity 0.14s ease;
  }

  .mobile-appbar__brand:active {
    opacity: 0.72;
  }

  .mobile-appbar__brand-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.25;
  }

  .mobile-appbar__brand-title {
    color: var(--ios-label-primary, var(--color-text-primary));
    font-size: 13.5px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .mobile-appbar__brand-sub {
    color: var(--ios-label-tertiary, var(--color-text-tertiary));
    font-size: 11px;
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .mobile-appbar__logo {
    flex-shrink: 0;
  }

  .mobile-appbar__back {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 36px;
    padding: 0 8px 0 2px;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--ios-blue, var(--color-primary));
    font-family: inherit;
    font-size: 15px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
    transition:
      background 0.14s ease,
      opacity 0.12s ease;
  }

  .mobile-appbar__back:active {
    background: var(--ios-fill-quaternary);
    opacity: 0.7;
  }

  .mobile-appbar__back :deep(.el-icon) {
    font-size: 18px;
  }

  /* iOS Compact Title:17px / -0.4 tracking;Large Title 由各页面 .m-page__title 承担。
     滚动塌缩时(.mobile-appbar--scrolled)才出现并 cross-fade in。 */
  .mobile-appbar__title {
    font-size: 17px;
    font-weight: 600;
    letter-spacing: 0;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* compact title fade-in 动画 */
  .appbar-title-enter-active,
  .appbar-title-leave-active {
    transition:
      opacity 0.18s ease,
      transform 0.18s ease;
  }
  .appbar-title-enter-from,
  .appbar-title-leave-to {
    opacity: 0;
    transform: translateY(4px);
  }

  /* iOS Bar Button:圆角灰 fill,主色 icon */
  .mobile-appbar__btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--color-primary);
    cursor: pointer;
    transition: opacity 0.1s ease;
  }

  .mobile-appbar__btn:active {
    opacity: 0.4;
  }

  .mobile-appbar__btn :deep(.el-icon) {
    font-size: 22px;
  }

  .mobile-appbar__right {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .mobile-appbar__avatar-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
    transition: transform 0.12s ease;
  }

  .mobile-appbar__avatar-btn:active {
    transform: scale(0.92);
  }

  .mobile-appbar__avatar-dot {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    background: linear-gradient(135deg, var(--color-primary), color-mix(in srgb, var(--color-primary) 72%, #4f46e5));
    color: var(--button-primary-text);
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
    box-shadow: 0 2px 6px color-mix(in srgb, var(--color-primary) 32%, transparent);
  }

  .mobile-appbar__panel {
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: var(--color-text-primary);
    font-family:
      -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Helvetica Neue', sans-serif;
  }

  .mobile-appbar__identity {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    padding: 10px 12px;
    margin-bottom: 6px;
    border-radius: 12px;
    background: var(--color-bg-subtle);
  }

  .mobile-appbar__identity-avatar {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--color-primary);
    color: var(--button-primary-text);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.02em;
  }

  .mobile-appbar__identity-meta {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    line-height: 1.25;
  }

  .mobile-appbar__identity-name,
  .mobile-appbar__identity-role {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobile-appbar__identity-name {
    color: var(--color-text-primary);
    font-size: 14px;
    font-weight: 600;
  }

  .mobile-appbar__identity-role {
    color: var(--color-text-secondary);
    font-size: 12px;
  }

  .mobile-appbar__section {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .mobile-appbar__control-row,
  .mobile-appbar__row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    min-height: 40px;
    padding: 4px 8px;
    font-size: 14px;
  }

  .mobile-appbar__key {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
    white-space: nowrap;
    color: var(--color-text-secondary);
    font-weight: 500;
  }

  .mobile-appbar__picker-val {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
    max-width: 62%;
  }

  .mobile-appbar__val {
    color: var(--color-text-primary);
    font-weight: 500;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobile-appbar__val-pill {
    padding: 2px 9px;
    border-radius: 999px;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
  }

  .mobile-appbar__chevron {
    color: var(--color-text-tertiary);
    font-size: 15px;
    flex-shrink: 0;
  }

  .mobile-appbar__divider {
    margin: 6px 0;
    border-color: var(--color-border-light);
  }

  .mobile-appbar__tenant-select,
  .mobile-appbar__timezone-select {
    width: 176px;
    flex: 0 0 176px;
  }

  .mobile-appbar__tenant-select :deep(.el-select),
  .mobile-appbar__timezone-select :deep(.el-select) {
    width: 100%;
  }

  .mobile-appbar__timezone-hint {
    margin: 2px 8px 4px;
    color: var(--color-text-tertiary);
    font-size: 11px;
    line-height: 1.45;
  }

  .mobile-appbar__row--clickable {
    width: 100%;
    border: 0;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    text-align: left;
    cursor: pointer;
    border-radius: 10px;
    transition: background 0.15s ease;
  }

  .mobile-appbar__row--clickable .mobile-appbar__key {
    color: var(--color-text-primary);
  }

  .mobile-appbar__row--clickable:hover,
  .mobile-appbar__row--clickable:active {
    background: var(--color-bg-subtle);
  }

  .mobile-appbar__icon {
    flex-shrink: 0;
    color: var(--color-text-secondary);
    font-size: 16px;
  }

  .mobile-appbar__footer {
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--color-border-light);
  }

  .mobile-appbar__logout {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    min-height: 40px;
    padding: 0 12px;
    border: none;
    border-radius: 10px;
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
    color: var(--color-danger);
    font-family: inherit;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background 0.15s ease,
      opacity 0.12s ease;
  }

  .mobile-appbar__logout:hover,
  .mobile-appbar__logout:active {
    background: color-mix(in srgb, var(--color-danger) 16%, transparent);
  }

  .mobile-appbar__logout-icon {
    font-size: 15px;
  }
</style>

<style>
  /* Teleport 到 body 的账号底部抽屉（Bottom Sheet） */
  .mobile-appbar__sheet-mask {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    background: rgb(15 23 42 / 42%);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
  }

  .mobile-appbar__sheet {
    width: 100%;
    max-width: 460px;
    max-height: 85dvh;
    overflow-y: auto;
    padding: 10px 16px calc(16px + env(safe-area-inset-bottom, 0));
    border-radius: 24px 24px 0 0;
    background: var(--color-bg-elevated);
    color: var(--color-text-primary);
    box-shadow:
      0 -12px 36px rgb(15 23 42 / 20%),
      inset 0 1px 0 rgb(255 255 255 / 60%);
  }

  html.dark .mobile-appbar__sheet {
    background: #141923;
    box-shadow:
      0 -14px 40px rgb(0 0 0 / 60%),
      inset 0 1px 0 rgb(255 255 255 / 10%);
  }

  .mobile-appbar__sheet-handle {
    width: 38px;
    height: 4px;
    margin: 0 auto 12px;
    border-radius: 999px;
    background: var(--color-border);
  }

  .mobile-appbar__sheet .mobile-appbar__tenant-select,
  .mobile-appbar__sheet .mobile-appbar__timezone-select {
    width: min(56vw, 200px);
    flex: 0 0 auto;
  }

  .mobile-appbar__sheet .mobile-appbar__tenant-select .el-select,
  .mobile-appbar__sheet .mobile-appbar__timezone-select .el-select {
    width: 100% !important;
  }

  .account-sheet-enter-active,
  .account-sheet-leave-active {
    transition: opacity 0.22s ease;
  }

  .account-sheet-enter-active .mobile-appbar__sheet,
  .account-sheet-leave-active .mobile-appbar__sheet {
    transition:
      transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
      opacity 0.22s ease;
  }

  .account-sheet-enter-from,
  .account-sheet-leave-to {
    opacity: 0;
  }

  .account-sheet-enter-from .mobile-appbar__sheet,
  .account-sheet-leave-to .mobile-appbar__sheet {
    transform: translateY(24px) scale(0.985);
    opacity: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    .account-sheet-enter-active,
    .account-sheet-leave-active,
    .account-sheet-enter-active .mobile-appbar__sheet,
    .account-sheet-leave-active .mobile-appbar__sheet {
      transition: none;
    }
  }
</style>

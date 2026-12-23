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
        class="mobile-appbar__back mobile-appbar__glass-pill"
        :aria-label="t('mobile.appBar.back')"
        @click="handleBack"
      >
        <el-icon><ArrowLeft /></el-icon>
        <span>{{ t('mobile.appBar.back') }}</span>
      </button>
      <router-link
        v-else
        to="/m/ops/summary"
        class="mobile-appbar__brand mobile-appbar__glass-pill"
        :class="{ 'mobile-appbar__brand--compact': isHomePage && scrolled }"
        :aria-label="t('nav.appTitle')"
      >
        <BatchMark class="mobile-appbar__logo" :size="22" />
        <span v-if="isHomePage && !scrolled" class="mobile-appbar__brand-title">
          {{ t('nav.appTitle') }}
        </span>
        <span
          v-else-if="!isHomePage && tenant.tenantId"
          class="mobile-appbar__tenant-text"
          translate="no"
        >
          {{ tenant.tenantId }}
        </span>
      </router-link>
    </div>

    <div class="mobile-appbar__center">
      <transition name="appbar-title">
        <div
          v-if="scrolled || !isHomePage"
          class="mobile-appbar__title-pill mobile-appbar__glass-pill"
        >
          <span class="mobile-appbar__title">{{ title }}</span>
        </div>
      </transition>
    </div>

    <div class="mobile-appbar__right">
      <div class="mobile-appbar__actions-pill mobile-appbar__glass-pill">
        <button
          v-if="topSearch"
          type="button"
          class="mobile-appbar__search-btn"
          :class="{ 'mobile-appbar__search-btn--active': topSearch.active }"
          :aria-label="topSearch.label"
          :aria-pressed="topSearch.active"
          @click="topSearch.toggle()"
        >
          <el-icon><Search /></el-icon>
        </button>
        <FestiveBadge :festival="activeFestival" compact />
        <AiAssistantLauncher mobile />
        <button
          ref="accountTrigger"
          type="button"
          class="mobile-appbar__avatar-btn"
          :aria-label="t('mobile.appBar.accountMenu')"
          :aria-expanded="accountMenuOpen"
          @click="accountMenuOpen = true"
        >
          <span class="mobile-appbar__avatar-dot" translate="no">{{ userInitial }}</span>
        </button>
      </div>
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
          @keydown.esc.stop="accountMenuOpen = false"
          @keydown.tab="!tenantPickerOpen && onAccountTab($event)"
        >
          <div ref="accountPanel" class="mobile-appbar__sheet" tabindex="-1" @click.stop>
            <div class="mobile-appbar__sheet-handle" aria-hidden="true" />
            <div class="mobile-appbar__panel">
              <div
                class="mobile-appbar__identity"
                :title="auth.userInfo?.username || t('mobile.appBar.user')"
              >
                <span class="mobile-appbar__identity-avatar" translate="no">{{ userInitial }}</span>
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
                <MobileNotificationSetting
                  :key="JSON.stringify([tenant.tenantId, auth.userInfo?.username])"
                  :tenant-id="tenant.tenantId"
                  :username="auth.userInfo?.username || ''"
                />
              </div>

              <el-divider class="mobile-appbar__divider" />

              <div class="mobile-appbar__section">
                <!-- 服务状态（主动查看平台健康与降级明细） -->
                <button
                  type="button"
                  class="mobile-appbar__row mobile-appbar__row--clickable"
                  @click="openSystemStatus"
                >
                  <span class="mobile-appbar__key">
                    <el-icon class="mobile-appbar__icon"><Activity /></el-icon>
                    <span>{{ t('page.systemStatus.title') }}</span>
                  </span>
                  <span class="mobile-appbar__picker-val">
                    <span
                      v-if="app.isDegraded"
                      class="mobile-appbar__status-badge mobile-appbar__status-badge--degraded"
                    >
                      {{ t('systemStatus.componentState.DEGRADED') }}
                    </span>
                    <el-icon class="mobile-appbar__chevron" aria-hidden="true">
                      <ChevronRight />
                    </el-icon>
                  </span>
                </button>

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
  </header>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    Activity,
    ArrowLeft,
    Building2,
    ChevronRight,
    LogOut,
    Monitor,
    Moon,
    Search,
    Send as Promotion,
    Sun as Sunny,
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
  import MobileNotificationSetting from './MobileNotificationSetting.vue'
  import { confirmActionSheet } from './MActionSheet'
  import { useMobileTopSearchState } from './useMobileTopSearch'
  import { useMobileDialogFocus } from './useMobileDialogFocus'
  import BatchMark from '@/components/common/BatchMark.vue'
  import AiAssistantLauncher from '@/components/ai/AiAssistantLauncher.vue'
  import FestiveBadge from '@/components/common/FestiveBadge.vue'
  import { useFestivalAtmosphere } from '@/composables/useFestivalAtmosphere'
  import { AUTHORITY_ROLES, authorityRoleLabelKeyMap, resolveAuthorityRole } from '@/constants/role'
  import { formatUserInitials, truncateDisplayText } from '@/utils/text'
  import { currentAuthSession } from '@/api/authSession'

  withDefaults(defineProps<{ scrolled?: boolean; compact?: boolean }>(), {
    scrolled: false,
    compact: false,
  })
  const accountMenuOpen = ref(false)
  const accountTrigger = ref<HTMLButtonElement | null>(null)
  const accountPanel = ref<HTMLDivElement | null>(null)
  const { onTab: onAccountTab } = useMobileDialogFocus(
    () => accountMenuOpen.value,
    accountPanel,
    () => accountTrigger.value,
  )
  const topSearch = useMobileTopSearchState()
  const { activeFestival } = useFestivalAtmosphere({
    isAdmin: () => auth.hasPermission(AUTHORITY_ROLES.ADMIN),
    isSuppressed: () => app.maintenance.active,
  })
  const tenantPickerOpen = ref(false)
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
  const { current: currentLocale, toggleLocale } = useLocale()
  const canSwitchTenant = computed(() => checkCanSwitchTenant(auth.userInfo?.permissions ?? []))
  const userInitial = computed(() => formatUserInitials(auth.userInfo?.username))
  const userDisplayName = computed(() => auth.userInfo?.username ?? t('nav.notLoggedIn'))
  const userDisplayNameCompact = computed(() => truncateDisplayText(userDisplayName.value, 14))
  const userRoleLabel = computed(() => {
    const role = resolveAuthorityRole(auth.userInfo?.permissions ?? [])
    return role ? t(authorityRoleLabelKeyMap[role]) : ''
  })

  const TAB_ROOT_PATHS = new Set(['/m/ops/summary', '/m/alerts', '/m/approvals', '/m/jobs'])
  const isHomePage = computed(() => route.path === '/m/ops/summary')
  const isSecondaryPage = computed(() => !TAB_ROOT_PATHS.has(route.path))
  function handleBack() {
    const hasBackEntry = !!(window.history.state && window.history.state.back)
    if (hasBackEntry) {
      router.back()
      return
    }
    const fallback = route.path.startsWith('/m/jobs/')
      ? '/m/jobs'
      : route.path.startsWith('/m/workflow/run/')
        ? '/m/workflow-runs'
        : '/m/ops/summary'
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

  function openSystemStatus() {
    accountMenuOpen.value = false
    void router.push('/m/system/status')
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
  /* iOS 26 Liquid Glass 悬浮顶栏：position: fixed 真正浮在滚动内容上方，卡片滚动经过时呈现原生液态折射 */
  .mobile-appbar {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 6px;
    min-height: 42px;
    padding: 4px 10px;
    padding-top: calc(env(safe-area-inset-top, 0px) + 4px);
    background: transparent;
    pointer-events: none;
    z-index: var(--z-app-bar);
  }

  /* 全程无深色遮罩底条，仅靠液态玻璃胶囊自身轻透折射与高光棱线浮在画布上方 */
  .mobile-appbar--scrolled {
    background: transparent;
  }

  /* 共用 iOS 26 液态玻璃胶囊基类：与底部 Dock 完全一致的折射模糊、高光棱线与通透投影 */
  .mobile-appbar__glass-pill {
    pointer-events: auto;
    display: inline-flex;
    align-items: center;
    height: 34px;
    border-radius: var(--m-radius-pill, 999px);
    background: var(--m-liquid-bg);
    backdrop-filter: var(--m-liquid-blur);
    -webkit-backdrop-filter: var(--m-liquid-blur);
    border: 1px solid var(--m-liquid-border);
    box-shadow: var(--m-liquid-pill-shadow);
    transition:
      transform 0.16s var(--m-ease-spring),
      padding 0.2s var(--m-ease-spring),
      opacity 0.16s ease;
  }

  .mobile-appbar__left {
    display: flex;
    align-items: center;
    justify-self: start;
    min-width: 0;
  }

  .mobile-appbar__center {
    display: flex;
    align-items: center;
    justify-self: center;
    min-width: 0;
  }

  .mobile-appbar__brand {
    gap: 8px;
    padding: 0 13px 0 8px;
    min-width: 0;
    max-width: 100%;
    color: inherit;
    text-decoration: none;
  }

  .mobile-appbar__brand--compact {
    width: 34px;
    padding: 0;
    justify-content: center;
  }

  .mobile-appbar__brand:active {
    transform: scale(0.95);
    opacity: 0.8;
  }

  .mobile-appbar__brand-title {
    color: var(--ios-label-primary, var(--color-text-primary));
    font-size: 14px;
    font-weight: 700;
    letter-spacing: -0.01em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .mobile-appbar__tenant-text {
    color: var(--ios-label-secondary);
    font-size: 12.5px;
    font-weight: 600;
    white-space: nowrap;
    max-width: 92px;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .mobile-appbar__logo {
    flex-shrink: 0;
  }

  .mobile-appbar__back {
    gap: 3px;
    padding: 0 13px 0 9px;
    color: var(--ios-blue, var(--color-primary));
    font-family: inherit;
    font-size: 14.5px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
  }

  .mobile-appbar__back:active {
    transform: scale(0.94);
    opacity: 0.78;
  }

  .mobile-appbar__back :deep(.el-icon) {
    font-size: 17px;
  }

  /* 滚动塌缩后的居中液态玻璃标题胶囊：独立占据中列，与左侧完全隔离，零双标题闪烁 */
  .mobile-appbar__title-pill {
    padding: 0 16px;
    max-width: min(190px, 48vw);
  }

  .mobile-appbar__title {
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--ios-label-primary, var(--color-text-primary));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* 居中标题胶囊柔滑淡入淡出，无位移抖动 */
  .appbar-title-enter-active,
  .appbar-title-leave-active {
    transition:
      opacity 0.18s ease,
      transform 0.18s var(--m-ease-spring);
  }
  .appbar-title-enter-from,
  .appbar-title-leave-to {
    opacity: 0;
    transform: scale(0.94);
  }

  .mobile-appbar__right {
    display: flex;
    align-items: center;
    justify-self: end;
    flex-shrink: 0;
  }

  .mobile-appbar__actions-pill {
    gap: 6px;
    padding: 0 5px;
  }

  .mobile-appbar__search-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: var(--ios-label-primary, var(--color-text-primary));
    cursor: pointer;
    transition:
      background 0.16s ease,
      color 0.16s ease,
      transform 0.12s var(--m-ease-spring);
  }

  .mobile-appbar__search-btn:focus:not(:focus-visible) {
    /* focus-ring-override: 仅隐藏非键盘焦点，紧邻 :focus-visible 保留焦点环 */
    outline: none;
  }

  .mobile-appbar__search-btn:focus-visible {
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--ios-blue) 60%, transparent);
  }

  .mobile-appbar__search-btn :deep(.el-icon) {
    font-size: 16px;
  }

  .mobile-appbar__search-btn:active {
    transform: scale(0.9);
  }

  .mobile-appbar__search-btn--active {
    background: color-mix(in srgb, var(--ios-blue) 18%, transparent);
    color: var(--ios-blue);
  }

  .mobile-appbar__avatar-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    cursor: pointer;
    transition: transform 0.12s ease;
  }

  .mobile-appbar__avatar-btn:focus-visible {
    outline: 2px solid color-mix(in srgb, var(--ios-blue) 60%, transparent);
    outline-offset: 2px;
  }

  .mobile-appbar__avatar-btn:active {
    transform: scale(0.92);
  }

  .mobile-appbar__avatar-dot {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: linear-gradient(
      135deg,
      var(--color-primary),
      color-mix(in srgb, var(--color-primary) 72%, var(--m-ai-accent))
    );
    color: var(--button-primary-text);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.02em;
    box-shadow: 0 2px 6px color-mix(in srgb, var(--color-primary) 32%, transparent);
  }

  .mobile-appbar__panel {
    display: flex;
    flex-direction: column;
    gap: 2px;
    color: var(--color-text-primary);
    font-family: var(--m-font-sans);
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
    border-radius: var(--m-radius-pill, 999px);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
  }

  .mobile-appbar__status-badge {
    padding: 2px 8px;
    border-radius: var(--m-radius-pill, 999px);
    font-size: 11px;
    font-weight: 600;
    white-space: nowrap;
  }

  .mobile-appbar__status-badge--degraded {
    background: var(--color-warning-light);
    color: var(--color-warning-text);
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
    background: var(--m-surface-dark-glass);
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

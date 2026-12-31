<template>
  <el-header class="layout-header">
    <div class="layout-header__surface app-surface layout-panel">
      <div class="layout-header__left">
        <div class="nav-arrows">
          <el-tooltip
            effect="light"
            placement="bottom-start"
            :offset="6"
            :show-after="120"
            popper-class="nav-history-tooltip"
            :trigger-keys="[]"
          >
            <template #content>
              <span v-if="backTargetLabel" class="nav-history-tooltip__inner">
                <span class="nav-history-tooltip__action">{{ t('nav.back') }}</span>
                <span class="nav-history-tooltip__sep" aria-hidden="true">·</span>
                <span class="nav-history-tooltip__target">{{ backTargetLabel }}</span>
              </span>
              <span v-else class="nav-history-tooltip__empty">{{ t('nav.noBackHistory') }}</span>
            </template>
            <button
              type="button"
              class="nav-arrow"
              :disabled="!canGoBack"
              :aria-label="backTooltip"
              @click="goBack"
            >
              <el-icon><ArrowLeft /></el-icon>
            </button>
          </el-tooltip>
          <el-tooltip
            effect="light"
            placement="bottom-start"
            :offset="6"
            :show-after="120"
            popper-class="nav-history-tooltip"
            :trigger-keys="[]"
          >
            <template #content>
              <span v-if="forwardTargetLabel" class="nav-history-tooltip__inner">
                <span class="nav-history-tooltip__action">{{ t('nav.forward') }}</span>
                <span class="nav-history-tooltip__sep" aria-hidden="true">·</span>
                <span class="nav-history-tooltip__target">{{ forwardTargetLabel }}</span>
              </span>
              <span v-else class="nav-history-tooltip__empty">{{ t('nav.noForwardHistory') }}</span>
            </template>
            <button
              type="button"
              class="nav-arrow nav-arrow--forward"
              :disabled="!canGoForward"
              :aria-label="forwardTooltip"
              @click="goForward"
            >
              <el-icon><ArrowRight /></el-icon>
            </button>
          </el-tooltip>
        </div>
        <div class="page-meta">
          <el-breadcrumb class="page-meta__crumb" separator="›">
            <el-breadcrumb-item
              v-for="(c, i) in breadcrumbs"
              :key="`${c.path}:${i}`"
              :to="c.path && i < breadcrumbs.length - 1 ? c.path : undefined"
            >
              <el-tooltip
                v-if="i === breadcrumbs.length - 1"
                :content="pageLinkTooltip"
                placement="bottom-start"
                :offset="8"
                :show-after="200"
                :trigger-keys="[]"
              >
                <button
                  type="button"
                  class="page-meta__copy-crumb"
                  :class="{ 'is-copied': pageLinkCopied }"
                  :aria-label="pageLinkTooltip"
                  @click="copyCurrentPageLink"
                >
                  <span class="page-meta__copy-text">{{ c.title }}</span>
                  <component
                    :is="pageLinkCopied ? Check : Link2"
                    :size="12"
                    class="page-meta__copy-icon"
                    aria-hidden="true"
                  />
                </button>
              </el-tooltip>
              <template v-else>{{ c.title }}</template>
            </el-breadcrumb-item>
          </el-breadcrumb>
          <el-tooltip
            v-if="currentPageDescription"
            :content="currentPageDescription"
            effect="light"
            placement="right"
            :offset="8"
            :show-after="120"
            popper-class="page-meta-tooltip"
            :trigger-keys="[]"
          >
            <button type="button" class="page-meta__info" :aria-label="currentPageDescription">
              <Info :size="14" aria-hidden="true" />
            </button>
          </el-tooltip>
        </div>
      </div>

      <div class="layout-header__right">
        <div
          v-if="canSwitchTenant"
          class="tenant-chip tenant-chip--switch"
          data-onboarding="tenant"
          role="group"
          :aria-label="t('nav.tenantSwitcherAria')"
          :title="`${t('nav.switchTenantPlaceholder')} (${tenantShortcutLabel})`"
        >
          <TenantSelect
            ref="tenantSelectRef"
            :model-value="tenantIdInput"
            :disabled="tenant.tenantSwitchPending || tenant.tenantSwitching"
            :loading="tenant.tenantSwitching"
            :clearable="false"
            :show-name="true"
            group-recent
            :fit-input-width="false"
            size="small"
            select-class="tenant-chip__select"
            popper-class="tenant-select-popper--header"
            :placeholder="t('nav.switchTenantPlaceholder')"
            @update:model-value="handleTenantSwitch"
          >
            <template #prefix>
              <Building2 :size="13" class="tenant-chip__prefix-icon" aria-hidden="true" />
            </template>
          </TenantSelect>
        </div>
        <div v-else class="tenant-chip tenant-chip--readonly" data-onboarding="tenant">
          <Building2 :size="13" class="tenant-chip__prefix-icon" aria-hidden="true" />
          <span class="tenant-chip__value" :title="tenantIdInput">{{ tenantIdInput }}</span>
        </div>

        <el-tooltip
          v-if="tenant.tenantId && headerBizDate"
          :content="t('layoutHeader.bizDateTooltip', { timezone: headerBizTimezone })"
          placement="bottom"
          :trigger-keys="[]"
        >
          <button
            type="button"
            class="header-status-chip header-status-chip--biz"
            :disabled="!canOpenBatchDays"
            :aria-label="`${t('layoutHeader.bizDateLabel')} ${headerBizDate}`"
            @click="goBatchDays"
          >
            <CalendarCheck :size="13" class="header-status-chip__icon" aria-hidden="true" />
            <span class="header-status-chip__val">{{ headerBizDate }}</span>
            <span v-if="headerBizTimezone" class="header-status-chip__tz">{{
              headerBizTimezone
            }}</span>
          </button>
        </el-tooltip>

        <el-tooltip
          v-if="tenant.tenantId && (canOpenTriggers || canOpenSnapshot)"
          :content="schedulerTooltip"
          placement="bottom"
          :trigger-keys="[]"
        >
          <button
            type="button"
            class="header-status-chip header-status-chip--scheduler"
            :class="`is-${schedulerState}`"
            :disabled="!canOpenTriggers && !canOpenSnapshot"
            :aria-label="`${t('layoutHeader.schedulerLabel')} ${schedulerStateLabel}`"
            @click="onSchedulerChipClick"
          >
            <Timer :size="13" class="header-status-chip__icon" aria-hidden="true" />
            <span class="header-status-chip__state">
              <span class="header-status-chip__dot" aria-hidden="true" />
              <span class="header-status-chip__text">{{ schedulerStateLabel }}</span>
            </span>
          </button>
        </el-tooltip>

        <FestiveBadge :festival="activeFestival" />

        <span class="layout-header__divider" aria-hidden="true" />

        <el-tooltip
          :content="`${t('nav.commandPalette')} (${commandPaletteShortcutLabel})`"
          :trigger-keys="[]"
          placement="bottom"
        >
          <button
            type="button"
            class="header-search"
            data-onboarding="command-palette"
            :aria-label="t('nav.openCommandPalette')"
            @click="$emit('open-palette')"
          >
            <el-icon><Search /></el-icon>
          </button>
        </el-tooltip>

        <AiAssistantLauncher />

        <el-tooltip
          :content="t('nav.toolbox')"
          :disabled="toolboxMenuOpen"
          :trigger-keys="[]"
          placement="bottom"
        >
          <span class="toolbox-trigger-wrap">
            <el-dropdown
              trigger="click"
              placement="bottom-end"
              popper-class="toolbox-menu-popper"
              @visible-change="toolboxMenuOpen = $event"
              @command="onToolboxCommand"
            >
              <button
                type="button"
                class="icon-button header-icon header-icon--toolbox"
                :aria-label="t('nav.toolbox')"
              >
                <el-icon><Wrench /></el-icon>
              </button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item
                    command="operations-toolkit"
                    :icon="Wrench"
                    :aria-label="t('nav.operationsToolkit')"
                  >
                    <div class="toolbox-menu__item">
                      <span class="toolbox-menu__title">{{ t('nav.operationsToolkit') }}</span>
                      <span class="toolbox-menu__desc">{{ t('nav.operationsToolkitDesc') }}</span>
                    </div>
                  </el-dropdown-item>
                  <el-dropdown-item
                    command="ottok-client"
                    :icon="HardDriveDownload"
                    :aria-label="t('nav.ottokClient')"
                  >
                    <div class="toolbox-menu__item">
                      <span class="toolbox-menu__title">{{ t('nav.ottokClient') }}</span>
                      <span class="toolbox-menu__desc">{{ t('nav.ottokClientDesc') }}</span>
                    </div>
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </span>
        </el-tooltip>

        <NotificationCenter
          class="layout-header__bell"
          :pending-approvals="badges.pendingApprovals"
          :open-alerts="badges.openAlerts"
          :critical-alerts="badges.criticalAlerts"
          :failed-jobs="badges.failedJobs"
        />
        <el-tooltip
          :content="`${localeToggleTooltip} (${localeShortcutLabel})`"
          :trigger-keys="[]"
          :enterable="false"
          popper-style="pointer-events: none"
          placement="bottom"
        >
          <button
            type="button"
            class="lang-toggle"
            :aria-label="localeToggleTooltip"
            :title="localeToggleTooltip"
            @click="toggleLocale"
          >
            <span class="lang-toggle__seg" :class="{ 'is-active': currentLocale === 'zh-CN' }"
              >中</span
            >
            <span class="lang-toggle__seg" :class="{ 'is-active': currentLocale !== 'zh-CN' }"
              >EN</span
            >
          </button>
        </el-tooltip>

        <el-tooltip
          :content="`${themeToggleLabel} (${themeShortcutLabel})`"
          :trigger-keys="[]"
          placement="bottom-end"
        >
          <button
            type="button"
            class="icon-button header-icon header-icon--theme"
            :aria-label="themeToggleLabel"
            :title="themeToggleLabel"
            @click="toggleTheme"
          >
            <el-icon><component :is="themeToolIcon" /></el-icon>
          </button>
        </el-tooltip>

        <el-tooltip
          :content="`${t('nav.fullscreen')} (${fullscreenShortcutLabel})`"
          :disabled="app.focusMode"
          :hide-after="0"
          :trigger-keys="[]"
          placement="bottom-end"
        >
          <button
            type="button"
            class="icon-button header-icon header-icon--fullscreen"
            :aria-label="t('nav.fullscreen')"
            @click="app.setFocusMode(true)"
          >
            <el-icon><Maximize2 /></el-icon>
          </button>
        </el-tooltip>

        <div class="user-area">
          <el-tooltip
            :content="userChipTitle"
            :disabled="userMenuOpen"
            placement="bottom-end"
            :show-after="260"
            :trigger-keys="[]"
          >
            <span class="user-area__trigger">
              <el-dropdown
                trigger="click"
                placement="bottom-end"
                popper-class="user-menu-popper"
                :hide-on-click="true"
                @visible-change="userMenuOpen = $event"
                @command="onUserCommand"
              >
                <button
                  type="button"
                  class="user-chip username--clickable"
                  data-onboarding="account"
                  tabindex="0"
                  :aria-label="userChipTitle"
                >
                  <span class="user-chip__avatar" :class="`is-${userAvatarTone}`">{{
                    userInitial
                  }}</span>
                  <span class="user-chip__name">{{ userDisplayName }}</span>
                  <el-icon class="username__caret"><ArrowDown /></el-icon>
                </button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <div class="user-menu__identity">
                      <span class="user-menu__avatar" :class="`is-${userAvatarTone}`">{{
                        userInitial
                      }}</span>
                      <div class="user-menu__info">
                        <el-tooltip
                          :content="userDisplayName"
                          placement="left"
                          :show-after="200"
                          :trigger-keys="[]"
                        >
                          <span class="user-menu__name">{{ userDisplayName }}</span>
                        </el-tooltip>
                        <span v-if="userRoleLabel" class="user-menu__role">{{
                          userRoleLabel
                        }}</span>
                      </div>
                    </div>
                    <el-dropdown-item
                      command="account"
                      :icon="UserRound"
                      :aria-label="t('nav.myAccount')"
                    >
                      {{ t('nav.myAccount') }}
                    </el-dropdown-item>
                    <el-dropdown-item
                      v-if="canOpenApiKeys"
                      command="api-keys"
                      :icon="Key"
                      :aria-label="t('nav.myApiKeys')"
                    >
                      {{ t('nav.myApiKeys') }}
                    </el-dropdown-item>
                    <DisplayTimezoneMenu divided />
                    <li
                      class="el-dropdown-menu__item user-menu__accent"
                      role="radiogroup"
                      :aria-label="t('layoutHeader.themeAccentLabel')"
                      @click.stop
                    >
                      <el-icon><Palette /></el-icon>
                      <span class="user-menu__accent-label">{{
                        t('layoutHeader.themeAccentLabel')
                      }}</span>
                      <div class="user-menu__accent-dots">
                        <el-tooltip
                          v-for="preset in themeAccentOptions"
                          :key="preset.value"
                          :content="t(preset.labelKey)"
                          placement="top"
                          :trigger-keys="[]"
                        >
                          <button
                            type="button"
                            role="radio"
                            class="user-menu__accent-dot"
                            :class="[
                              `is-${preset.value}`,
                              { 'is-active': (app.themeAccent ?? 'blue') === preset.value },
                            ]"
                            :aria-label="t(preset.labelKey)"
                            :aria-checked="(app.themeAccent ?? 'blue') === preset.value"
                            @click.stop="selectThemeAccent(preset.value)"
                          />
                        </el-tooltip>
                      </div>
                    </li>
                    <el-dropdown-item
                      v-if="isCompactHeader"
                      command="toggle-theme"
                      :icon="themeToolIcon"
                      :aria-label="themeToggleLabel"
                    >
                      {{ themeToggleLabel }}
                    </el-dropdown-item>
                    <el-dropdown-item
                      v-if="isCompactHeader"
                      command="toggle-locale"
                      :icon="Languages"
                      :aria-label="localeToggleTooltip"
                    >
                      {{ localeToggleTooltip }}
                    </el-dropdown-item>
                    <el-dropdown-item
                      divided
                      command="keyboard-shortcuts"
                      :icon="Keyboard"
                      :aria-label="t('nav.keyboardShortcuts')"
                    >
                      {{ t('nav.keyboardShortcuts') }}
                    </el-dropdown-item>
                    <el-dropdown-item
                      command="release-notes"
                      :icon="Megaphone"
                      :aria-label="t('nav.releaseNotes')"
                    >
                      <span class="user-menu__shortcut-row">
                        <span>{{ t('nav.releaseNotes') }}</span>
                        <span
                          v-if="hasUnreadRelease"
                          class="user-menu__unread-dot"
                          aria-hidden="true"
                        />
                      </span>
                    </el-dropdown-item>
                    <el-dropdown-item
                      command="docs"
                      :icon="BookOpen"
                      :aria-label="t('nav.openDocs')"
                      divided
                    >
                      <span class="user-menu__shortcut-row">
                        <span>{{ t('nav.openDocs') }}</span>
                        <ArrowUpRight :size="13" class="user-menu__ext-icon" aria-hidden="true" />
                      </span>
                    </el-dropdown-item>
                    <el-dropdown-item
                      command="logout"
                      :icon="SwitchButton"
                      :aria-label="t('nav.logout')"
                      divided
                    >
                      {{ t('nav.logout') }}
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </span>
          </el-tooltip>
        </div>
      </div>
    </div>
  </el-header>
  <OperationsToolkitDrawer
    v-if="toolkitMounted"
    v-model="toolkitVisible"
    :initial-tab="toolkitInitialTab"
  />
  <OttokLauncherButton ref="ottokLauncherRef" hide-trigger />
</template>

<script setup lang="ts">
  import { ROUTE_PATHS } from '@/constants/routes'
  import { useRouter } from 'vue-router'
  import { ElMessage, ElMessageBox } from 'element-plus'
  // 还原设计:顶栏图标统一 Lucide 线性图标(与侧栏一致)
  import {
    ChevronDown as ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUpRight,
    BookOpen,
    Building2,
    CalendarCheck,
    Check,
    HardDriveDownload,
    Megaphone,
    Info,
    Keyboard,
    KeyRound as Key,
    Languages,
    Link2,
    Maximize2,
    Monitor,
    Moon,
    Palette,
    Search,
    Sun as Sunny,
    LogOut as SwitchButton,
    Timer,
    UserRound,
    Wrench,
  } from '@lucide/vue'
  import TenantSelect from '@/components/common/TenantSelect.vue'
  import AiAssistantLauncher from '@/components/ai/AiAssistantLauncher.vue'
  import OttokLauncherButton from '@/components/tools/OttokLauncherButton.vue'
  import FestiveBadge from '@/components/common/FestiveBadge.vue'
  import { setFestiveTintEnabled, useFestivalAtmosphere } from '@/composables/useFestivalAtmosphere'
  import DisplayTimezoneMenu from './DisplayTimezoneMenu.vue'
  import NotificationCenter from './NotificationCenter.vue'
  import { useHeaderLogic } from '@/layout/composables/useHeaderLogic'
  import { useHistoryNavigation } from '@/composables/useHistoryNavigation'
  import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { LOCALE_LABELS } from '@/constants/locale'
  import { useLocale } from '@/composables/useLocale'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useMobileBadgesStore } from '@/stores/mobileBadges'
  import { useTenantStore } from '@/stores/tenant'
  import { getSchedulerStatus } from '@/api/scheduler'
  import { listTriggers, type TriggerStatusResponse } from '@/api/triggers'
  import { governanceApi } from '@/api/governance'
  import { queryBatchDays } from '@/api/batchDays'
  import { displayTimezone } from '@/constants/timezone'
  import { todayBusinessDate } from '@/utils/datetime'
  import { useAutoRefresh } from '@/composables/useAutoRefresh'
  import { AUTHORITY_ROLES, authorityRoleLabelKeyMap, resolveAuthorityRole } from '@/constants/role'
  import { getDocsBase } from '@/components/common/docsRegistry'
  import { checkDocsAvailability } from '@/utils/serviceAvailability'
  import { formatUserInitials } from '@/utils/text'
  import { copyText } from '@/utils/clipboard'
  import { currentAuthSession } from '@/api/authSession'
  import {
    formatShortcutLabel,
    operationsToolkitInitialTab,
    operationsToolkitOpenSeq,
    shortcutModalOpen,
    tenantSwitcherToggleSeq,
  } from '@/composables/useKeyboardShortcuts'
  import { useReleaseNotes } from '@/composables/useReleaseNotes'
  import type { ThemeAccent } from '@/constants/theme'

  const themeAccentOptions: ReadonlyArray<{ value: ThemeAccent; labelKey: string }> = [
    { value: 'blue', labelKey: 'layoutHeader.themeAccentBlue' },
    { value: 'teal', labelKey: 'layoutHeader.themeAccentTeal' },
    { value: 'violet', labelKey: 'layoutHeader.themeAccentViolet' },
    { value: 'berry', labelKey: 'layoutHeader.themeAccentBerry' },
  ]

  const { t } = useI18n({ useScope: 'global' })
  const { current: currentLocale, toggleLocale: toggleLocalePreference } = useLocale()
  const { hasUnreadRelease, openReleaseNotes } = useReleaseNotes()
  const tenantSelectRef = ref<{ toggle?: () => void } | null>(null)
  const tenantShortcutLabel = formatShortcutLabel('alt+w')
  const localeShortcutLabel = formatShortcutLabel('alt+l')
  const themeShortcutLabel = formatShortcutLabel('alt+t')
  const fullscreenShortcutLabel = formatShortcutLabel('alt+f')
  const copyLinkShortcutLabel = formatShortcutLabel('shift+y')

  const pageLinkCopied = ref(false)
  let pageLinkCopiedTimer: ReturnType<typeof setTimeout> | null = null
  const pageLinkTooltip = computed(() =>
    pageLinkCopied.value
      ? t('common.viewLinkCopied')
      : t('layoutHeader.copyPageLinkTooltip', { shortcut: copyLinkShortcutLabel }),
  )

  async function copyCurrentPageLink() {
    if (typeof window === 'undefined') return
    const ok = await copyText(window.location.href)
    if (!ok) return
    pageLinkCopied.value = true
    ElMessage.success(t('common.viewLinkCopied'))
    if (pageLinkCopiedTimer !== null) clearTimeout(pageLinkCopiedTimer)
    pageLinkCopiedTimer = setTimeout(() => {
      pageLinkCopied.value = false
      pageLinkCopiedTimer = null
    }, 1500)
  }

  const isCompactHeader = ref(false)
  let compactHeaderMedia: MediaQueryList | null = null
  function syncCompactHeader() {
    isCompactHeader.value = Boolean(compactHeaderMedia?.matches)
  }

  onBeforeUnmount(() => {
    if (pageLinkCopiedTimer !== null) clearTimeout(pageLinkCopiedTimer)
    compactHeaderMedia?.removeEventListener?.('change', syncCompactHeader)
  })

  watch(tenantSwitcherToggleSeq, () => {
    if (!canSwitchTenant.value) return
    tenantSelectRef.value?.toggle?.()
  })
  const OperationsToolkitDrawer = defineAsyncComponent(
    () => import('@/components/tools/OperationsToolkitDrawer.vue'),
  )
  const toolkitMounted = ref(false)
  const toolkitVisible = ref(false)
  const toolkitInitialTab = ref<'timezone' | 'cron' | 'file' | undefined>(undefined)
  const toolboxMenuOpen = ref(false)
  const ottokLauncherRef = ref<{ show?: () => void } | null>(null)
  const userMenuOpen = ref(false)

  function openOperationsToolkit(tab?: 'timezone' | 'cron' | 'file') {
    if (tab) toolkitInitialTab.value = tab
    toolkitMounted.value = true
    toolkitVisible.value = true
  }

  watch(operationsToolkitOpenSeq, () => {
    openOperationsToolkit(operationsToolkitInitialTab.value)
  })

  function onToolboxCommand(command: string) {
    if (command === 'operations-toolkit') {
      openOperationsToolkit()
      return
    }
    if (command === 'ottok-client') {
      ottokLauncherRef.value?.show?.()
    }
  }

  // 只有两种语言,直接切而不是下拉:tooltip 显示"切到对端"提示
  const localeToggleTooltip = computed(() =>
    currentLocale.value === 'zh-CN' ? t('layoutHeader.switchToEn') : t('layoutHeader.switchToZh'),
  )
  const userInitial = computed(() => formatUserInitials(auth.userInfo?.username))
  const userDisplayName = computed(() => {
    if (auth.userInfo?.username) return auth.userInfo.username
    return auth.isLoggedIn ? t('nav.sessionOffline') : t('nav.notLoggedIn')
  })
  const userAuthorityRole = computed(() => resolveAuthorityRole(auth.userInfo?.permissions ?? []))
  const userAvatarTone = computed<'admin' | 'tenant-admin' | 'auditor' | 'user'>(() => {
    const role = userAuthorityRole.value
    if (role === AUTHORITY_ROLES.ADMIN) return 'admin'
    if (role === AUTHORITY_ROLES.TENANT_ADMIN) return 'tenant-admin'
    if (role === AUTHORITY_ROLES.AUDITOR) return 'auditor'
    return 'user'
  })
  const userRoleLabel = computed(() => {
    const role = userAuthorityRole.value
    return role ? t(authorityRoleLabelKeyMap[role]) : ''
  })
  const userChipTitle = computed(() =>
    userRoleLabel.value
      ? `${userDisplayName.value} · ${userRoleLabel.value}`
      : userDisplayName.value,
  )
  const themePreferenceLabel = (preference: 'system' | 'light' | 'dark') =>
    t(
      preference === 'system'
        ? 'nav.themeFollowSystem'
        : preference === 'light'
          ? 'nav.themeLight'
          : 'nav.themeDark',
    )
  const themeToolIcon = computed(() =>
    app.themePreference === 'system' ? Monitor : app.themePreference === 'light' ? Sunny : Moon,
  )
  const themeToggleLabel = computed(() =>
    t('nav.themeControlLabel', {
      current: themePreferenceLabel(app.themePreference),
      next: themePreferenceLabel(app.nextThemePreference),
    }),
  )

  function selectThemeAccent(accent: ThemeAccent) {
    const wasFestiveTinted = tintEnabled.value
    if (wasFestiveTinted) {
      // 用户主动选择主题色系时，退出节日整站染色，避免所选色系被节日色覆盖
      setFestiveTintEnabled(false)
    }
    if ((app.themeAccent ?? 'blue') === accent && !wasFestiveTinted) return
    app.setThemeAccent?.(accent)
    const option = themeAccentOptions.find((item) => item.value === accent)
    if (option) {
      ElMessage.info({
        icon: Palette,
        message: t('layoutHeader.themeAccentSelected', { accent: t(option.labelKey) }),
      })
    }
  }

  function toggleTheme() {
    app.toggleTheme()
    ElMessage.info({
      icon: themeToolIcon.value,
      message: t('nav.themeSelected', { theme: themePreferenceLabel(app.themePreference) }),
    })
  }

  function toggleLocale() {
    const next = toggleLocalePreference()
    ElMessage.info({
      icon: Languages,
      message: t('nav.localeSelected', { locale: LOCALE_LABELS[next] }),
    })
  }

  defineEmits<{
    (e: 'open-palette'): void
  }>()

  // 文档站统一在同源 /docs/。
  const docsUrl = computed(() => getDocsBase(app.themePreference))

  async function openDocs() {
    // 先同步创建标签页，避免可用性探测结束后被浏览器判定为弹窗。
    const docsTab = window.open('about:blank', '_blank')
    if (docsTab) docsTab.opener = null

    if (await checkDocsAvailability(docsUrl.value)) {
      if (docsTab) docsTab.location.href = docsUrl.value
      else window.open(docsUrl.value, '_blank', 'noopener')
      return
    }

    docsTab?.close()
    void router.push('/docs-unavailable')
  }

  const router = useRouter()
  const {
    canGoBack,
    canGoForward,
    backTargetLabel,
    forwardTargetLabel,
    backTooltip,
    forwardTooltip,
    goBack,
    goForward,
  } = useHistoryNavigation()
  const currentPageDescription = computed(() => {
    const meta = router.currentRoute?.value?.meta
    if (!meta) return ''
    const pathKey = typeof meta.pathKey === 'string' ? meta.pathKey : ''
    let desc = ''
    if (pathKey) {
      const key = `page.${pathKey}.description`
      const translated = t(key)
      if (translated && translated !== key) desc = translated
    }
    if (!desc && typeof meta.description === 'string') desc = meta.description.trim()
    if (!desc || /^(GET|POST|PUT|DELETE|PATCH)\s/i.test(desc)) return ''
    return desc
  })
  const { canOpenPath } = useRouteAccess()
  const canOpenApiKeys = computed(() => canOpenPath('/system/api-keys'))
  const {
    app,
    auth,
    breadcrumbs,
    tenantIdInput,
    canSwitchTenant,
    handleTenantSwitch,
    commandPaletteShortcutLabel,
    handleLogout,
  } = useHeaderLogic()

  const { activeFestival, tintEnabled } = useFestivalAtmosphere({
    isAdmin: () => auth.hasPermission(AUTHORITY_ROLES.ADMIN),
    isSuppressed: () => Boolean(app.maintenance?.active),
  })

  // 通知中心:复用 mobileBadges store(getOpsSummary)的待办计数;桌面顶栏展开分类面板。
  const badges = useMobileBadgesStore()
  const tenant = useTenantStore()

  const canOpenBatchDays = computed(() => canOpenPath('/scheduler/batch-days'))
  const canOpenSnapshot = computed(() => canOpenPath(ROUTE_PATHS.schedulerSnapshot))
  const canOpenTriggers = computed(() => canOpenPath('/system/triggers'))

  const schedulerRawStatus = ref('')
  const tenantTriggerList = ref<TriggerStatusResponse[]>([])
  const triggerStats = computed(() => {
    const tid = tenant.tenantId
    const scoped = tid ? tenantTriggerList.value.filter((item) => item.tenantId === tid) : []
    const total = scoped.length
    const active = scoped.filter((item) =>
      ['NORMAL', 'REGISTERED'].includes(String(item.status ?? '').toUpperCase()),
    ).length
    const paused = scoped.filter(
      (item) => String(item.status ?? '').toUpperCase() === 'PAUSED',
    ).length
    return { total, active, paused }
  })
  const schedulerState = computed<'running' | 'paused' | 'idle' | 'unknown'>(() => {
    const engine = schedulerRawStatus.value.toUpperCase()
    if (['ALL_PAUSED', 'PAUSED', 'STANDBY', 'SHUTDOWN'].includes(engine)) return 'paused'
    const { total, active, paused } = triggerStats.value
    if (total > 0) {
      if (active > 0) return 'running'
      if (paused > 0) return 'paused'
      return 'idle'
    }
    if (['STARTED', 'RUNNING', 'ALL_RESUMED'].includes(engine)) return 'idle'
    return 'unknown'
  })
  const schedulerStateLabel = computed(() =>
    schedulerState.value === 'paused'
      ? t('layoutHeader.schedulerPausedShort')
      : schedulerState.value === 'running'
        ? t('layoutHeader.schedulerRunningShort')
        : schedulerState.value === 'idle'
          ? t('layoutHeader.schedulerIdleShort')
          : t('layoutHeader.schedulerUnknownShort'),
  )
  const schedulerTooltip = computed(() => {
    if (schedulerState.value === 'running') {
      return t('layoutHeader.schedulerTenantRunningTooltip', {
        active: triggerStats.value.active,
        total: triggerStats.value.total,
      })
    }
    if (schedulerState.value === 'paused') return t('layoutHeader.schedulerTenantPausedTooltip')
    if (schedulerState.value === 'idle') return t('layoutHeader.schedulerTenantIdleTooltip')
    return t('layoutHeader.schedulerViewTooltip')
  })

  const headerBizDate = ref('')
  const headerBizTimezone = ref('')

  async function refreshSchedulerStatus() {
    const [statusRes, triggersRes] = await Promise.allSettled([
      getSchedulerStatus(true),
      listTriggers(true),
    ])
    if (statusRes.status === 'fulfilled') {
      schedulerRawStatus.value = String(statusRes.value?.status ?? '')
    }
    if (triggersRes.status === 'fulfilled' && Array.isArray(triggersRes.value)) {
      tenantTriggerList.value = triggersRes.value
    }
  }

  async function refreshHeaderBizDate() {
    const tid = tenant.tenantId
    if (!tid) {
      headerBizDate.value = ''
      headerBizTimezone.value = ''
      return
    }
    let calCode = ''
    let calTz = displayTimezone.value
    try {
      const cals = await governanceApi.listCalendars(tid)
      const list = Array.isArray(cals) ? cals : []
      const preferred = list.find((c) => c.enabled) ?? list[0]
      if (preferred?.calendarCode) calCode = preferred.calendarCode
      if (preferred?.timezone) calTz = preferred.timezone
    } catch {
      /* fallback below */
    }
    headerBizTimezone.value = calTz
    if (calCode) {
      try {
        const res = await queryBatchDays({
          tenantId: tid,
          calendarCode: calCode,
          pageNo: 1,
          pageSize: 1,
        })
        const latest = res.items?.[0]?.bizDate
        if (latest) {
          headerBizDate.value = String(latest)
          return
        }
      } catch {
        /* fallback to todayBusinessDate */
      }
    }
    headerBizDate.value = todayBusinessDate()
  }

  function goBatchDays() {
    if (canOpenBatchDays.value) void router.push('/scheduler/batch-days')
  }

  function onSchedulerChipClick() {
    if (canOpenTriggers.value && schedulerState.value !== 'unknown') {
      void router.push('/system/triggers')
      return
    }
    if (canOpenSnapshot.value) void router.push(ROUTE_PATHS.schedulerSnapshot)
  }

  onMounted(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      compactHeaderMedia = window.matchMedia('(max-width: 1060px)')
      syncCompactHeader()
      compactHeaderMedia.addEventListener?.('change', syncCompactHeader)
    }
    void badges.refresh()
    void refreshSchedulerStatus()
    void refreshHeaderBizDate()
  })
  watch(
    () => tenant.tenantId,
    () => {
      void badges.refresh()
      void refreshSchedulerStatus()
      void refreshHeaderBizDate()
    },
  )
  // 30s 轮询 — 与 mobile layout 同节奏;后台切到隐藏会自动停(useAutoRefresh 内置)
  useAutoRefresh(() => {
    void badges.refresh()
    void refreshSchedulerStatus()
  }, 30_000)

  async function onUserCommand(command: string) {
    if (command === 'toggle-theme') {
      toggleTheme()
      return
    }
    if (command === 'toggle-locale') {
      toggleLocale()
      return
    }
    if (command === 'keyboard-shortcuts') {
      shortcutModalOpen.value = true
      return
    }
    if (command === 'release-notes') {
      openReleaseNotes()
      return
    }
    if (command === 'docs') {
      void openDocs()
      return
    }
    if (command === 'account') {
      void router.push('/system/me')
      return
    }
    if (command === 'api-keys') {
      void router.push('/system/api-keys')
      return
    }
    if (command === 'logout') {
      const logoutSession = currentAuthSession()
      try {
        await ElMessageBox.confirm(t('nav.confirmLogout'), t('nav.logout'), {
          confirmButtonText: t('nav.logout'),
          cancelButtonText: t('common.cancel'),
          type: 'warning',
        })
      } catch {
        return
      }
      handleLogout(logoutSession)
    }
  }
</script>

<style scoped src="./LayoutHeader.css" />

<style>
  /* 顶栏用户下拉身份头卡（el-dropdown 挂载到 body，需非 scoped 样式） */
  .el-popper.user-menu-popper .el-dropdown-menu {
    min-width: 196px;
    max-width: 248px;
    padding-top: 0;
  }

  .user-menu-popper .el-dropdown-menu__item:not(.timezone-entry) {
    padding: 7px 12px;
  }

  .user-menu-popper .el-dropdown-menu__item.timezone-entry {
    padding: 0;
  }

  .user-menu-popper .el-dropdown-menu__item.user-menu__accent {
    cursor: default;
  }

  .user-menu-popper .el-dropdown-menu__item.user-menu__accent:hover,
  .user-menu-popper .el-dropdown-menu__item.user-menu__accent:focus {
    background: transparent;
    color: var(--el-text-color-regular);
  }

  .user-menu-popper .user-menu__accent-label {
    flex: 1 1 auto;
    white-space: nowrap;
  }

  .user-menu-popper .user-menu__accent-dots {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-left: 10px;
    flex-shrink: 0;
  }

  .user-menu-popper .user-menu__accent-dot {
    width: 14px;
    height: 14px;
    padding: 0;
    border: 1.5px solid transparent;
    border-radius: 999px;
    cursor: pointer;
    transition:
      transform var(--motion-duration-fast) var(--motion-ease-standard),
      box-shadow var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .user-menu-popper .user-menu__accent-dot.is-blue {
    background: var(--accent-swatch-blue);
  }

  .user-menu-popper .user-menu__accent-dot.is-teal {
    background: var(--accent-swatch-teal);
  }

  .user-menu-popper .user-menu__accent-dot.is-violet {
    background: var(--accent-swatch-violet);
  }

  .user-menu-popper .user-menu__accent-dot.is-berry {
    background: var(--accent-swatch-berry);
  }

  .user-menu-popper .user-menu__accent-dot:hover {
    transform: scale(1.14);
  }

  .user-menu-popper .user-menu__accent-dot.is-active {
    box-shadow:
      0 0 0 1.5px var(--color-bg-elevated),
      0 0 0 3px var(--color-primary);
  }

  .user-menu-popper .user-menu__accent-dot:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .user-menu-popper .user-menu__identity {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 10px 12px 9px;
    margin-bottom: 4px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .user-menu-popper .user-menu__avatar {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.02em;
    flex-shrink: 0;
  }

  .user-menu-popper .user-menu__avatar.is-admin {
    background: color-mix(in srgb, var(--color-primary) 16%, var(--color-bg-card));
    color: var(--color-primary-text);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 30%, transparent);
  }

  .user-menu-popper .user-menu__avatar.is-tenant-admin {
    background: color-mix(in srgb, var(--color-success) 16%, var(--color-bg-card));
    color: var(--color-success-text);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-success) 30%, transparent);
  }

  .user-menu-popper .user-menu__avatar.is-auditor {
    background: color-mix(in srgb, var(--color-warning) 18%, var(--color-bg-card));
    color: var(--color-warning-text);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-warning) 30%, transparent);
  }

  .user-menu-popper .user-menu__avatar.is-user {
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    box-shadow: inset 0 0 0 1px var(--color-border);
  }

  .user-menu-popper .user-menu__info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .user-menu-popper .user-menu__name {
    display: block;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.35;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    user-select: text;
  }

  .user-menu-popper .user-menu__role {
    display: block;
    font-size: 11.5px;
    font-weight: 500;
    line-height: 1.3;
    color: var(--color-text-tertiary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .user-menu-popper .user-menu__shortcut-row {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }

  .user-menu-popper .user-menu__unread-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-primary);
    flex-shrink: 0;
  }

  .user-menu-popper .user-menu__ext-icon {
    color: var(--color-text-tertiary);
    opacity: 0.72;
    flex-shrink: 0;
  }

  .user-menu-popper .el-dropdown-menu__item:hover .user-menu__ext-icon {
    color: currentColor;
    opacity: 1;
  }

  .toolbox-menu-popper .el-dropdown-menu__item {
    align-items: flex-start;
    padding-top: 8px;
    padding-bottom: 8px;
  }

  .toolbox-menu-popper .el-dropdown-menu__item > .el-icon {
    margin-top: 2px;
  }

  .toolbox-menu-popper .toolbox-menu__item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    line-height: 1.35;
  }

  .toolbox-menu-popper .toolbox-menu__title {
    color: var(--color-text-primary);
    font-size: var(--font-size-sm);
    font-weight: 500;
  }

  .toolbox-menu-popper .toolbox-menu__desc {
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
  }
</style>

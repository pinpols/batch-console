<template>
  <el-header class="layout-header">
    <div class="layout-header__surface app-surface layout-panel">
      <div class="layout-header__left">
        <div class="nav-arrows">
          <button
            type="button"
            class="nav-arrow"
            :aria-label="t('nav.back')"
            @click="router.back()"
          >
            <el-icon><ArrowLeft /></el-icon>
          </button>
          <button
            type="button"
            class="nav-arrow"
            :aria-label="t('nav.forward')"
            @click="router.forward()"
          >
            <el-icon><ArrowRight /></el-icon>
          </button>
        </div>
        <div class="page-meta">
          <el-breadcrumb class="page-meta__crumb" separator="›">
            <el-breadcrumb-item
              v-for="(c, i) in breadcrumbs"
              :key="`${c.path}:${i}`"
              :to="c.path && i < breadcrumbs.length - 1 ? c.path : undefined"
            >
              {{ c.title }}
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
            @click="goBatchDays"
          >
            <Calendar :size="13" aria-hidden="true" />
            <span class="header-status-chip__label">{{ t('layoutHeader.bizDateLabel') }}</span>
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
            @click="onSchedulerChipClick"
          >
            <span class="header-status-chip__label">{{ t('layoutHeader.schedulerLabel') }}</span>
            <span class="header-status-chip__state">
              <span class="header-status-chip__dot" aria-hidden="true" />
              <span class="header-status-chip__text">{{ schedulerStateLabel }}</span>
            </span>
          </button>
        </el-tooltip>

        <div
          v-if="canSwitchTenant"
          class="tenant-chip tenant-chip--switch"
          data-onboarding="tenant"
          role="group"
          :aria-label="t('nav.tenantSwitcherAria')"
        >
          <TenantSelect
            :model-value="tenantIdInput"
            :disabled="tenant.tenantSwitchPending"
            size="small"
            select-class="tenant-chip__select"
            popper-class="tenant-select-popper--header"
            fit-input-width
            :placeholder="t('nav.switchTenantPlaceholder')"
            @update:model-value="handleTenantSwitch"
          >
            <template #prefix>
              <span class="tenant-chip__label">{{ t('nav.tenantLabel') }}</span>
            </template>
          </TenantSelect>
        </div>
        <div v-else class="tenant-chip tenant-chip--readonly" data-onboarding="tenant">
          <span class="tenant-chip__label">{{ t('nav.tenantLabel') }}</span>
          <span class="tenant-chip__value" :title="tenantIdInput">{{ tenantIdInput }}</span>
        </div>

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
            <span>{{ t('nav.search') }}</span>
            <kbd>{{ commandPaletteShortcutLabel }}</kbd>
          </button>
        </el-tooltip>

        <AiAssistantLauncher />

        <NotificationCenter
          class="layout-header__bell"
          :pending-approvals="badges.pendingApprovals"
          :open-alerts="badges.openAlerts"
          :critical-alerts="badges.criticalAlerts"
          :failed-jobs="badges.failedJobs"
        />
        <el-tooltip
          :content="localeToggleTooltip"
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

        <el-tooltip :content="themeToggleLabel" :trigger-keys="[]" placement="bottom">
          <button
            type="button"
            class="icon-button header-icon"
            :aria-label="themeToggleLabel"
            :title="themeToggleLabel"
            @click="toggleTheme"
          >
            <el-icon><component :is="themeToolIcon" /></el-icon>
          </button>
        </el-tooltip>

        <div class="user-area">
          <el-dropdown
            trigger="click"
            placement="bottom-end"
            popper-class="user-menu-popper"
            :hide-on-click="true"
            @command="onUserCommand"
          >
            <button
              type="button"
              class="user-chip username--clickable"
              data-onboarding="account"
              tabindex="0"
              :title="userChipTitle"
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
                    <span class="user-menu__name">{{ userDisplayName }}</span>
                    <div v-if="userRoleLabel || tenant.tenantId" class="user-menu__badges">
                      <span
                        v-if="userRoleLabel"
                        class="user-menu__role"
                        :class="`is-${userAvatarTone}`"
                        >{{ userRoleLabel }}</span
                      >
                      <span v-if="tenant.tenantId" class="user-menu__tenant">{{
                        tenant.tenantId
                      }}</span>
                    </div>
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
                <el-dropdown-item
                  command="operations-toolkit"
                  :icon="Wrench"
                  :aria-label="t('nav.operationsToolkit')"
                >
                  {{ t('nav.operationsToolkit') }}
                </el-dropdown-item>
                <el-dropdown-item
                  command="keyboard-shortcuts"
                  :icon="Keyboard"
                  :aria-label="t('nav.keyboardShortcuts')"
                >
                  <span class="user-menu__shortcut-row">
                    <span>{{ t('nav.keyboardShortcuts') }}</span>
                    <kbd class="user-menu__kbd">?</kbd>
                  </span>
                </el-dropdown-item>
                <el-dropdown-item
                  command="docs"
                  :icon="BookOpen"
                  :aria-label="t('nav.openDocs')"
                  divided
                >
                  {{ t('nav.openDocs') }}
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
        </div>
      </div>
    </div>
  </el-header>
  <OperationsToolkitDrawer v-if="toolkitMounted" v-model="toolkitVisible" />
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
    BookOpen,
    Calendar,
    Info,
    Keyboard,
    KeyRound as Key,
    Monitor,
    Moon,
    Search,
    Sun as Sunny,
    LogOut as SwitchButton,
    UserRound,
    Wrench,
  } from '@lucide/vue'
  import TenantSelect from '@/components/common/TenantSelect.vue'
  import AiAssistantLauncher from '@/components/ai/AiAssistantLauncher.vue'
  import DisplayTimezoneMenu from './DisplayTimezoneMenu.vue'
  import NotificationCenter from './NotificationCenter.vue'
  import { useHeaderLogic } from '@/layout/composables/useHeaderLogic'
  import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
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
  import { currentAuthSession } from '@/api/authSession'
  import { shortcutModalOpen } from '@/composables/useKeyboardShortcuts'

  const { t } = useI18n({ useScope: 'global' })
  const { current: currentLocale, setLocale } = useLocale()
  const OperationsToolkitDrawer = defineAsyncComponent(
    () => import('@/components/tools/OperationsToolkitDrawer.vue'),
  )
  const toolkitMounted = ref(false)
  const toolkitVisible = ref(false)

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

  function toggleTheme() {
    app.toggleTheme()
    ElMessage.info(t('nav.themeSelected', { theme: themePreferenceLabel(app.themePreference) }))
  }

  function toggleLocale() {
    setLocale(currentLocale.value === 'zh-CN' ? 'en-US' : 'zh-CN')
  }

  defineEmits<{
    (e: 'open-palette'): void
  }>()

  // 文档站统一在同源 /docs/。
  const docsUrl = computed(() => getDocsBase(app.theme))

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
    if (command === 'operations-toolkit') {
      toolkitMounted.value = true
      toolkitVisible.value = true
      return
    }
    if (command === 'keyboard-shortcuts') {
      shortcutModalOpen.value = true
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
    min-width: 184px;
    max-width: 224px;
    padding-top: 0;
  }

  .user-menu-popper .el-dropdown-menu__item:not(.timezone-entry) {
    padding: 7px 12px;
  }

  .user-menu-popper .el-dropdown-menu__item.timezone-entry {
    padding: 0;
  }

  .user-menu-popper .user-menu__identity {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 10px 12px;
    margin-bottom: 4px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 55%, var(--color-bg-card));
    border-radius: var(--radius-content) var(--radius-content) 0 0;
  }

  .user-menu-popper .user-menu__avatar {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.02em;
    flex-shrink: 0;
  }

  .user-menu-popper .user-menu__avatar.is-admin {
    background: color-mix(in srgb, var(--color-primary) 18%, var(--color-bg-card));
    color: var(--color-primary-text);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 34%, transparent);
  }

  .user-menu-popper .user-menu__avatar.is-tenant-admin {
    background: color-mix(in srgb, var(--color-success) 16%, var(--color-bg-card));
    color: var(--color-success-text);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-success) 32%, transparent);
  }

  .user-menu-popper .user-menu__avatar.is-auditor {
    background: color-mix(in srgb, var(--color-warning) 18%, var(--color-bg-card));
    color: var(--color-warning-text);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-warning) 34%, transparent);
  }

  .user-menu-popper .user-menu__avatar.is-user {
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    box-shadow: inset 0 0 0 1px var(--color-border);
  }

  .user-menu-popper .user-menu__info {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .user-menu-popper .user-menu__name {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
    line-height: 1.3;
    word-break: break-all;
    user-select: text;
  }

  .user-menu-popper .user-menu__badges {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
  }

  .user-menu-popper .user-menu__role,
  .user-menu-popper .user-menu__tenant {
    display: inline-flex;
    align-items: center;
    height: 19px;
    padding: 0 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    line-height: 1;
  }

  .user-menu-popper .user-menu__role.is-admin {
    background: color-mix(in srgb, var(--color-primary) 14%, transparent);
    color: var(--color-primary-text);
  }

  .user-menu-popper .user-menu__role.is-tenant-admin {
    background: color-mix(in srgb, var(--color-success) 14%, transparent);
    color: var(--color-success-text);
  }

  .user-menu-popper .user-menu__role.is-auditor {
    background: color-mix(in srgb, var(--color-warning) 16%, transparent);
    color: var(--color-warning-text);
  }

  .user-menu-popper .user-menu__role.is-user {
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
  }

  .user-menu-popper .user-menu__tenant {
    font-family: var(--font-mono);
    font-weight: 500;
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    border: 1px solid var(--color-border-light);
  }

  .user-menu-popper .user-menu__shortcut-row {
    display: inline-flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }

  .user-menu-popper .user-menu__kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 4px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 600;
    line-height: 1;
  }
</style>

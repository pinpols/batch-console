<template>
  <!--
    还原设计原稿:侧栏不再用 el-menu(EP 默认样式反复打架),改为设计源同构的原生结构。
    所有数值取自 design/Batch Console 重设计.dc.html 实测:
    项 32px/radius 7/pad 0 8/gap 9/icon 17/字 13;组标题 11.5px #9aa1ae;
    active = accent 文字 + accent-soft 底;收起态宽 58 图标轨。
    逻辑保留:permission.visibleGroups / vue-router / 折叠 / hover 预取 / i18n。
  -->
  <el-aside
    class="layout-sidebar"
    :class="{ 'is-collapsed': app.sidebarCollapsed, 'is-animating': sidebarAnimating }"
    :width="app.sidebarCollapsed ? 'var(--ui-sidebar-collapsed-w)' : 'var(--ui-sidebar-w)'"
  >
    <div class="brand">
      <router-link
        to="/"
        class="brand__home"
        :aria-label="t('nav.appTitle')"
        :title="ambientCareHint || undefined"
        @click="onBrandClick"
      >
        <BatchMark
          class="brand__logo"
          :class="{ 'brand__logo--aurora': brandAuroraActive }"
          :size="36"
        />
        <div class="brand__text" :aria-hidden="app.sidebarCollapsed">
          <div class="brand__title">{{ t('nav.appTitle') }}</div>
          <div class="brand__subtitle">{{ t('login.appDesc') }}</div>
        </div>
      </router-link>
      <button
        ref="collapseToggleBtnRef"
        class="sidebar-toggle sidebar-foot__toggle brand__collapse-btn"
        type="button"
        data-onboarding="sidebar-toggle"
        :inert="app.sidebarCollapsed"
        :aria-label="`${t('nav.collapseToggle')} (${sidebarShortcutLabel})`"
        :title="`${t('nav.collapseToggle')} (${sidebarShortcutLabel})`"
        @click="onToggleSidebar"
      >
        <el-icon class="sidebar-foot__chevron">
          <PanelLeftClose />
        </el-icon>
      </button>
    </div>

    <div
      class="brand-expand-slot"
      :class="{ 'is-open': app.sidebarCollapsed }"
      :inert="!app.sidebarCollapsed"
    >
      <div class="brand-expand-slot__inner">
        <button
          ref="expandToggleBtnRef"
          class="sidebar-toggle brand__expand-btn"
          type="button"
          :aria-label="`${t('nav.collapseToggle')} (${sidebarShortcutLabel})`"
          :title="`${t('nav.collapseToggle')} (${sidebarShortcutLabel})`"
          @click="onToggleSidebar"
        >
          <el-icon class="sidebar-foot__chevron">
            <PanelLeftOpen />
          </el-icon>
        </button>
      </div>
    </div>

    <el-scrollbar
      ref="navScrollbarRef"
      class="nav-scroll app-overlay-scrollbar app-overlay-scrollbar--y-only"
      :class="{
        'has-scroll-top': canScrollTop,
        'has-scroll-bottom': canScrollBottom,
      }"
      wrap-class="nav-scroll__wrap"
      view-class="nav-scroll__view"
      @scroll="onNavScroll"
    >
      <nav ref="navRef" class="nav">
        <div
          v-for="group in visibleGroups"
          :key="group.key"
          class="nav__group"
          :class="{ 'is-open': isOpen(group.key) }"
        >
          <CollapsedGroupFlyout
            v-if="app.sidebarCollapsed"
            :group="group"
            :group-title="resolveGroupTitle(group)"
            :sections="groupSections(group)"
            :active-menu="activeMenu"
            :is-active-group="activeGroupKey === group.key"
            :visible="openFlyoutPath === groupFlyoutKey(group.key)"
            :resolve-item-title="resolveItemTitle"
            @toggle="toggleCollapsedGroupFlyout(group.key)"
            @enter="openFlyout(groupFlyoutKey(group.key), 100)"
            @leave="scheduleCloseFlyout(groupFlyoutKey(group.key))"
            @focus="onCollapsedGroupFocus(group.key)"
            @open-now="openFlyout(groupFlyoutKey(group.key), 0)"
            @close="closeFlyout()"
            @prefetch="prefetchRouteComponent"
          />
          <button
            v-else
            type="button"
            class="nav__group-hd"
            :class="{ 'is-active-group': !isOpen(group.key) && activeGroupKey === group.key }"
            :aria-label="resolveGroupTitle(group)"
            :aria-expanded="isOpen(group.key)"
            @click="toggleGroup(group.key)"
          >
            <span class="nav__group-title">{{ resolveGroupTitle(group) }}</span>
            <el-icon class="nav__chevron" :class="{ 'is-open': isOpen(group.key) }">
              <ChevronRight />
            </el-icon>
          </button>
          <div
            class="nav__items-collapse"
            :class="{ 'is-open': isOpen(group.key) }"
            :inert="!isOpen(group.key)"
          >
            <div class="nav__items">
              <template
                v-for="(section, sectionIdx) in groupSections(group)"
                :key="`${group.key}:${section.key ?? sectionIdx}`"
              >
                <div
                  v-if="sectionIdx > 0 && section.key"
                  class="nav__subgroup-divider"
                  role="separator"
                />
                <template v-for="item in section.items" :key="item.path">
                  <el-popover
                    v-if="visibleSubEntries(item.path).length > 1"
                    :visible="openFlyoutPath === item.path"
                    placement="right-start"
                    :offset="10"
                    :show-after="0"
                    :hide-after="0"
                    width="auto"
                    popper-class="nav-subflyout-popper"
                  >
                    <template #reference>
                      <RouterLink
                        :to="item.path"
                        class="nav__item nav__item--hub"
                        :class="{ 'is-active': activeMenu === item.path }"
                        :title="resolveItemTitle(item)"
                        aria-haspopup="menu"
                        :aria-expanded="openFlyoutPath === item.path"
                        @pointerdown="onFlyoutPointerDown"
                        @click="closeFlyout()"
                        @mouseenter="onFlyoutAnchorEnter(item.path)"
                        @mouseleave="scheduleCloseFlyout(item.path)"
                        @focus="onFlyoutAnchorFocus(item.path)"
                        @blur="scheduleCloseFlyout(item.path)"
                        @keydown.arrow-right.prevent="openFlyout(item.path, 0)"
                        @keydown.esc="closeFlyout()"
                      >
                        <el-icon v-if="item.icon" class="nav__icon">
                          <component :is="item.icon" />
                        </el-icon>
                        <span class="nav__label">{{ resolveItemTitle(item) }}</span>
                        <el-icon class="nav__hub-caret" aria-hidden="true">
                          <ChevronRight />
                        </el-icon>
                      </RouterLink>
                    </template>
                    <div
                      class="nav-subflyout"
                      role="menu"
                      :aria-label="resolveItemTitle(item)"
                      @mouseenter="openFlyout(item.path, 0)"
                      @mouseleave="scheduleCloseFlyout(item.path)"
                      @focusin="openFlyout(item.path, 0)"
                      @focusout="scheduleCloseFlyout(item.path)"
                      @keydown.esc="closeFlyout()"
                    >
                      <div class="nav-subflyout__head">{{ resolveItemTitle(item) }}</div>
                      <div class="nav-subflyout__list">
                        <RouterLink
                          v-for="(sub, subIdx) in visibleSubEntries(item.path)"
                          :key="sub.id"
                          :to="sub.to"
                          role="menuitem"
                          class="nav-subflyout__item"
                          :class="{ 'is-active': isSubEntryActive(sub, subIdx) }"
                          @mouseenter="
                            prefetchRouteComponent(sub.to.split('?')[0] || sub.parentPath)
                          "
                          @click="closeFlyout()"
                        >
                          <span class="nav-subflyout__dot" aria-hidden="true" />
                          <span class="nav-subflyout__label">{{ resolveSubEntryTitle(sub) }}</span>
                          <Check
                            v-if="isSubEntryActive(sub, subIdx)"
                            :size="13"
                            class="nav-subflyout__check"
                            aria-hidden="true"
                          />
                        </RouterLink>
                      </div>
                    </div>
                  </el-popover>
                  <RouterLink
                    v-else
                    :to="item.path"
                    class="nav__item"
                    :class="{ 'is-active': activeMenu === item.path }"
                    :title="resolveItemTitle(item)"
                    @mouseenter="prefetchRouteComponent(item.path)"
                    @focus="prefetchRouteComponent(item.path)"
                  >
                    <el-icon v-if="item.icon" class="nav__icon">
                      <component :is="item.icon" />
                    </el-icon>
                    <span class="nav__label">{{ resolveItemTitle(item) }}</span>
                  </RouterLink>
                </template>
              </template>
            </div>
          </div>
        </div>
      </nav>
    </el-scrollbar>

    <div class="sidebar-foot">
      <SidebarStatusPill
        :status="sidebarStatus"
        :app-version="appVersion"
        :last-synced-at="app.maintenance.lastSyncedAt"
        :collapsed="app.sidebarCollapsed"
      />
      <button
        type="button"
        class="brand__groups-toggle"
        :inert="app.sidebarCollapsed"
        :aria-label="t(hasOpenGroups ? 'nav.collapseAllGroups' : 'nav.expandAllGroups')"
        :title="t(hasOpenGroups ? 'nav.collapseAllGroups' : 'nav.expandAllGroups')"
        @click="toggleAllGroups"
      >
        <el-icon>
          <component :is="hasOpenGroups ? ChevronsUp : ChevronsDown" />
        </el-icon>
      </button>
    </div>
  </el-aside>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import {
    Check,
    ChevronRight,
    ChevronsDown,
    ChevronsUp,
    PanelLeftClose,
    PanelLeftOpen,
  } from '@lucide/vue'
  import BatchMark from '@/components/common/BatchMark.vue'
  import CollapsedGroupFlyout from './components/CollapsedGroupFlyout.vue'
  import SidebarStatusPill from './components/SidebarStatusPill.vue'
  import {
    brandAuroraActive,
    registerBrandTap,
    resolveAmbientCareHint,
  } from '@/composables/useEasterEggs'
  import { useAppStore } from '@/stores/app'
  import { usePermissionStore } from '@/stores/permission'
  import {
    navigationItemTitleKey,
    type NavigationGroup,
    type NavigationItem,
  } from '@/constants/navigation'
  import { subEntriesForSidebarPath, type CommandSubEntry } from '@/constants/commandSubEntries'
  import { useResponsive } from '@/composables/useResponsive'
  import { formatShortcutLabel } from '@/composables/useKeyboardShortcuts'
  import { resolveSidebarOperationalStatus } from './sidebarOperationalStatus'
  import { resolveSidebarActiveMenu } from './sidebarActiveMenu'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import { readSidebarDefault } from '@/composables/useTypographyPreference'

  const app = useAppStore()
  const collapseToggleBtnRef = ref<HTMLButtonElement | null>(null)
  const expandToggleBtnRef = ref<HTMLButtonElement | null>(null)
  const ambientCareHint = computed(() => resolveAmbientCareHint(t))
  function onBrandClick() {
    registerBrandTap(t)
  }
  function onToggleSidebar() {
    // 折叠/展开按钮分置两处并切换 :inert，键盘触发后需把焦点迁到新的可见按钮
    const activeEl = document.activeElement
    const focusWasOnToggle =
      activeEl === collapseToggleBtnRef.value || activeEl === expandToggleBtnRef.value
    app.toggleSidebar()
    if (focusWasOnToggle) {
      void nextTick(() => {
        const target = app.sidebarCollapsed ? expandToggleBtnRef.value : collapseToggleBtnRef.value
        target?.focus()
      })
    }
  }
  const sidebarShortcutLabel = formatShortcutLabel('mod+b')

  // ≤1024 (isCompact) 强制收缩侧栏；桌面端首帧尊重用户「左侧导航栏默认状态」偏好。
  const { isCompact } = useResponsive()
  const isNarrow = computed(() => isCompact.value)
  watch(
    isNarrow,
    (narrow, prev) => {
      if (prev === undefined) {
        app.setSidebarCollapsed(narrow || readSidebarDefault() === 'collapsed')
        return
      }
      if (narrow !== prev) app.setSidebarCollapsed(narrow || readSidebarDefault() === 'collapsed')
    },
    { immediate: true },
  )

  const permission = usePermissionStore()
  const route = useRoute()
  const router = useRouter()
  const { t, te } = useI18n({ useScope: 'global' })

  function resolveGroupTitle(group: NavigationGroup): string {
    const key = `nav.group.${group.key}`
    return te(key) ? t(key) : group.title
  }

  function resolveItemTitle(item: NavigationItem): string {
    if (item.path === '/governance/calendars' && visibleSubEntries(item.path).length > 1) {
      return te('nav.menuSchedulingRules') ? t('nav.menuSchedulingRules') : item.title
    }
    const key = navigationItemTitleKey(item)
    return te(key) ? t(key) : item.title
  }

  const accessibleNavPaths = computed(
    () =>
      new Set(
        permission.visibleGroups.flatMap((group) =>
          group.children.map((item) => item.path.split(/[?#]/, 1)[0] || item.path),
        ),
      ),
  )

  const openFlyoutPath = ref<string | null>(null)
  let flyoutTimer: ReturnType<typeof setTimeout> | null = null
  let flyoutTimerMode: 'open' | 'close' | null = null
  let lastInputModality: 'keyboard' | 'pointer' = 'keyboard'

  function clearFlyoutTimer() {
    if (flyoutTimer !== null) {
      clearTimeout(flyoutTimer)
      flyoutTimer = null
      flyoutTimerMode = null
    }
  }

  function openFlyout(path: string, delay = 0) {
    clearFlyoutTimer()
    if (delay > 0) {
      flyoutTimerMode = 'open'
      flyoutTimer = setTimeout(() => {
        openFlyoutPath.value = path
        flyoutTimer = null
        flyoutTimerMode = null
      }, delay)
      return
    }
    openFlyoutPath.value = path
  }

  function scheduleCloseFlyout(path: string) {
    if (flyoutTimerMode === 'close' && openFlyoutPath.value === path) return
    clearFlyoutTimer()
    flyoutTimerMode = 'close'
    flyoutTimer = setTimeout(() => {
      if (openFlyoutPath.value === path) openFlyoutPath.value = null
      flyoutTimer = null
      flyoutTimerMode = null
    }, 140)
  }

  function closeFlyout() {
    clearFlyoutTimer()
    openFlyoutPath.value = null
  }

  function onNavScroll() {
    updateScrollCue()
    if (openFlyoutPath.value !== null) closeFlyout()
  }

  function onFlyoutAnchorEnter(path: string) {
    prefetchRouteComponent(path)
    openFlyout(path, 120)
  }

  function onFlyoutPointerDown() {
    lastInputModality = 'pointer'
    closeFlyout()
  }

  function onFlyoutAnchorFocus(path: string) {
    prefetchRouteComponent(path)
    // 鼠标点击/切窗回焦不弹出子菜单，仅键盘导航焦点触发，避免浮层残留
    if (lastInputModality === 'pointer') return
    openFlyout(path, 0)
  }

  function groupFlyoutKey(key: string): string {
    return `group:${key}`
  }

  function toggleCollapsedGroupFlyout(key: string) {
    const flyoutKey = groupFlyoutKey(key)
    if (openFlyoutPath.value === flyoutKey) closeFlyout()
    else openFlyout(flyoutKey, 0)
  }

  function onCollapsedGroupFocus(key: string) {
    if (lastInputModality !== 'pointer') openFlyout(groupFlyoutKey(key), 0)
  }

  function isInsideFlyoutArea(target: EventTarget | null): boolean {
    if (!(target instanceof Element)) return false
    return Boolean(
      target.closest('.nav__item--hub, .nav__group-hd.is-collapsed, .nav-subflyout-popper'),
    )
  }

  function onGlobalPointerDown(event: PointerEvent) {
    lastInputModality = 'pointer'
    if (openFlyoutPath.value !== null && !isInsideFlyoutArea(event.target)) {
      closeFlyout()
    }
  }

  function onGlobalKeyDown(event: KeyboardEvent) {
    if (
      event.key === 'Tab' ||
      event.key === 'ArrowUp' ||
      event.key === 'ArrowDown' ||
      event.key === 'ArrowLeft' ||
      event.key === 'ArrowRight' ||
      event.key === 'Enter' ||
      event.key === ' '
    ) {
      lastInputModality = 'keyboard'
    }
  }

  function onGlobalPointerMove(event: PointerEvent) {
    const current = openFlyoutPath.value
    if (current === null) return
    if (isInsideFlyoutArea(event.target)) return
    // 鼠标已进入主内容区或其他区域：启动一次延迟关闭，持续移动不再重置计时器
    scheduleCloseFlyout(current)
  }

  let globalFlyoutListenersBound = false

  function bindOpenFlyoutListeners() {
    if (globalFlyoutListenersBound || typeof document === 'undefined') return
    globalFlyoutListenersBound = true
    document.addEventListener('pointermove', onGlobalPointerMove, { passive: true })
    window.addEventListener('blur', closeFlyout)
  }

  function unbindOpenFlyoutListeners() {
    if (!globalFlyoutListenersBound || typeof document === 'undefined') return
    globalFlyoutListenersBound = false
    document.removeEventListener('pointermove', onGlobalPointerMove)
    window.removeEventListener('blur', closeFlyout)
  }

  watch(openFlyoutPath, (next) => {
    if (next !== null) bindOpenFlyoutListeners()
    else unbindOpenFlyoutListeners()
  })

  watch(
    () => route.fullPath,
    () => closeFlyout(),
  )
  onMounted(() => {
    document.addEventListener('pointerdown', onGlobalPointerDown, { capture: true })
    document.addEventListener('keydown', onGlobalKeyDown, { capture: true })
  })
  onBeforeUnmount(() => {
    clearFlyoutTimer()
    unbindOpenFlyoutListeners()
    document.removeEventListener('pointerdown', onGlobalPointerDown, { capture: true })
    document.removeEventListener('keydown', onGlobalKeyDown, { capture: true })
  })

  function visibleSubEntries(path: string): CommandSubEntry[] {
    return subEntriesForSidebarPath(path).filter((entry) => {
      const checkPath = entry.accessPath ?? entry.parentPath
      if (!accessibleNavPaths.value.has(checkPath)) return false
      if (
        entry.authorities &&
        entry.authorities.length > 0 &&
        typeof permission.canAccessPermissions === 'function'
      ) {
        return permission.canAccessPermissions([...entry.authorities])
      }
      return true
    })
  }

  function resolveSubEntryTitle(entry: CommandSubEntry): string {
    return te(entry.titleKey) ? t(entry.titleKey) : entry.titleKey
  }

  function isSubEntryActive(entry: CommandSubEntry, index = 0): boolean {
    const [targetPath, queryStr] = entry.to.split('?')
    if (route.path !== targetPath) return false
    if (!queryStr) {
      return !route.query.tab
    }
    const params = new URLSearchParams(queryStr)
    let hasQueryParamInRoute = false
    for (const [key] of params.entries()) {
      if (route.query[key] != null && route.query[key] !== '') {
        hasQueryParamInRoute = true
        break
      }
    }
    if (!hasQueryParamInRoute) return index === 0
    for (const [key, val] of params.entries()) {
      const current = route.query[key]
      const currentVal = Array.isArray(current) ? current[0] : current
      if (currentVal !== val) return false
    }
    return true
  }

  function groupSections(group: NavigationGroup): Array<{ key?: string; items: NavigationItem[] }> {
    const visible = group.children.filter((c) => !c.hidden)
    const sections: Array<{ key?: string; items: NavigationItem[] }> = []
    for (const item of visible) {
      const last = sections[sections.length - 1]
      if (last && last.key === item.subGroup) {
        last.items.push(item)
      } else {
        sections.push({ key: item.subGroup, items: [item] })
      }
    }
    return sections
  }

  const visibleGroups = computed(() =>
    permission.visibleGroups.filter((group) => group.children.some((item) => !item.hidden)),
  )
  const sidebarStatus = computed(() =>
    resolveSidebarOperationalStatus(
      app.maintenance,
      app.isDegraded,
      app.systemStatus?.overallStatus,
    ),
  )

  const activeMenu = computed(() =>
    resolveSidebarActiveMenu(
      route.path,
      route.query,
      route.meta.activeMenu as string | undefined,
      visibleGroups.value,
    ),
  )

  interface SidebarScrollbarRef {
    wrapRef?: HTMLElement | null
    update?: () => void
  }

  // 默认仅展开当前活动大菜单；点击分组仅原地开关当前分组，不改变其他组高度或位置，杜绝菜单跳跃。
  const navScrollbarRef = ref<SidebarScrollbarRef | null>(null)
  const navRef = ref<HTMLElement | null>(null)
  const canScrollTop = ref(false)
  const canScrollBottom = ref(false)
  let navResizeObserver: ResizeObserver | null = null

  function getScrollWrap(): HTMLElement | null {
    return navScrollbarRef.value?.wrapRef ?? navRef.value
  }

  function updateScrollCue() {
    navScrollbarRef.value?.update?.()
    const el = getScrollWrap()
    if (!el) {
      canScrollTop.value = false
      canScrollBottom.value = false
      return
    }
    canScrollTop.value = el.scrollTop > 2
    canScrollBottom.value = el.scrollTop + el.clientHeight < el.scrollHeight - 2
  }

  onMounted(() => {
    updateScrollCue()
    const wrap = getScrollWrap()
    if (typeof ResizeObserver !== 'undefined' && wrap) {
      navResizeObserver = new ResizeObserver(() => {
        updateScrollCue()
      })
      navResizeObserver.observe(wrap)
      if (navRef.value && navRef.value !== wrap) {
        navResizeObserver.observe(navRef.value)
      }
    }
  })

  onBeforeUnmount(() => {
    navResizeObserver?.disconnect()
    navResizeObserver = null
  })

  const DEFAULT_OPEN_GROUP_KEYS = new Set(['workspace', 'monitor'])
  const isShortViewport = computed(
    () => typeof window !== 'undefined' && window.innerHeight > 0 && window.innerHeight <= 760,
  )

  function readPersistedOpenGroups(): Record<string, boolean> {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.sidebarOpenGroups)
      if (!raw) return {}
      /* json-parse-safe: 仅包含侧栏分组展开布尔映射，无大整数 */
      const parsed = JSON.parse(raw) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
      const result: Record<string, boolean> = {}
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'boolean') result[k] = v
      }
      return result
    } catch {
      return {}
    }
  }

  function persistOpenGroups(state: Record<string, boolean>) {
    try {
      localStorage.setItem(STORAGE_KEYS.sidebarOpenGroups, JSON.stringify(state))
    } catch {
      /* localStorage 不可用 — 忽略 */
    }
  }

  const manualOpen = ref<Record<string, boolean>>(readPersistedOpenGroups())
  const activeGroupKey = computed(
    () =>
      visibleGroups.value.find((g) => g.children.some((c) => c.path === activeMenu.value))?.key ??
      visibleGroups.value.find((g) =>
        g.children.some((c) => c.path === route.path || c.path === route.meta.activeMenu),
      )?.key ??
      visibleGroups.value[0]?.key,
  )
  function isOpen(key: string): boolean {
    if (app.sidebarCollapsed) return false
    if (manualOpen.value[key] !== undefined) return manualOpen.value[key]
    return (
      key === activeGroupKey.value || (!isShortViewport.value && DEFAULT_OPEN_GROUP_KEYS.has(key))
    )
  }
  const openGroupCount = computed(
    () => visibleGroups.value.filter((group) => isOpen(group.key)).length,
  )
  const hasOpenGroups = computed(() => openGroupCount.value > 0)
  function toggleGroup(key: string) {
    manualOpen.value[key] = !isOpen(key)
    persistOpenGroups(manualOpen.value)
  }
  function toggleAllGroups() {
    const open = !hasOpenGroups.value
    for (const group of visibleGroups.value) manualOpen.value[group.key] = open
    persistOpenGroups(manualOpen.value)
  }
  // 侧栏左右收缩时自动收起浮层并标记短暂过渡态，保证宽/高/渐隐同频丝滑
  const sidebarAnimating = ref(false)
  let sidebarAnimTimer: ReturnType<typeof setTimeout> | null = null
  watch(
    () => app.sidebarCollapsed,
    (collapsed) => {
      if (collapsed) {
        closeFlyout()
      }
      sidebarAnimating.value = true
      if (sidebarAnimTimer !== null) clearTimeout(sidebarAnimTimer)
      sidebarAnimTimer = setTimeout(() => {
        sidebarAnimating.value = false
        sidebarAnimTimer = null
        updateScrollCue()
      }, 280)
    },
  )
  onBeforeUnmount(() => {
    if (sidebarAnimTimer !== null) {
      clearTimeout(sidebarAnimTimer)
      sidebarAnimTimer = null
    }
  })
  // 路由切到别的组时,让新活动组自然展开(清掉对它的手动收起标记)
  watch(activeGroupKey, (k) => {
    if (k && manualOpen.value[k] === false) {
      delete manualOpen.value[k]
      persistOpenGroups(manualOpen.value)
    }
  })
  watch([() => visibleGroups.value.length, () => app.sidebarCollapsed, openGroupCount], () => {
    void nextTick(updateScrollCue)
  })

  const appVersion = __APP_VERSION__

  function prefetchRouteComponent(path: string) {
    try {
      const resolved = router.resolve(path)
      for (const record of resolved.matched) {
        const loader = record.components?.default as (() => Promise<unknown>) | undefined
        if (typeof loader === 'function') {
          Promise.resolve(loader()).catch(() => {
            /* ignore prefetch failures */
          })
        }
      }
    } catch {
      /* ignore */
    }
  }
</script>

<style scoped src="./LayoutSidebar.css"></style>

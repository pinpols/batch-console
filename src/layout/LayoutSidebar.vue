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
    :class="{ 'is-collapsed': app.sidebarCollapsed }"
    :width="app.sidebarCollapsed ? 'var(--ui-sidebar-collapsed-w)' : 'var(--ui-sidebar-w)'"
  >
    <div class="brand">
      <router-link to="/" class="brand__home" :aria-label="t('nav.appTitle')">
        <BatchMark class="brand__logo" :size="38" />
        <div v-if="!app.sidebarCollapsed" class="brand__text">
          <div class="brand__title">{{ t('nav.appTitle') }}</div>
          <div class="brand__subtitle">{{ t('login.appDesc') }}</div>
        </div>
      </router-link>
      <button
        v-if="!app.sidebarCollapsed"
        type="button"
        class="brand__groups-toggle"
        :aria-label="t(hasOpenGroups ? 'nav.collapseAllGroups' : 'nav.expandAllGroups')"
        :title="t(hasOpenGroups ? 'nav.collapseAllGroups' : 'nav.expandAllGroups')"
        @click="toggleAllGroups"
      >
        <el-icon>
          <component :is="hasOpenGroups ? ChevronsUp : ChevronsDown" />
        </el-icon>
      </button>
    </div>

    <nav
      ref="navRef"
      class="nav"
      :class="{
        'has-scroll-top': canScrollTop,
        'has-scroll-bottom': canScrollBottom,
      }"
      @scroll.passive="updateScrollCue"
    >
      <div v-if="app.sidebarCollapsed" class="nav__collapsed-groups-toggle">
        <button
          type="button"
          class="brand__groups-toggle"
          :aria-label="t(hasOpenGroups ? 'nav.collapseAllGroups' : 'nav.expandAllGroups')"
          :title="t(hasOpenGroups ? 'nav.collapseAllGroups' : 'nav.expandAllGroups')"
          @click="toggleAllGroups"
        >
          <el-icon>
            <component :is="hasOpenGroups ? ChevronsUp : ChevronsDown" />
          </el-icon>
        </button>
      </div>
      <div v-for="group in visibleGroups" :key="group.key" class="nav__group">
        <button
          type="button"
          class="nav__group-hd"
          :class="{
            'is-collapsed': app.sidebarCollapsed,
            'is-active-group': !isOpen(group.key) && activeGroupKey === group.key,
          }"
          :aria-label="resolveGroupTitle(group)"
          :aria-expanded="isOpen(group.key)"
          :title="app.sidebarCollapsed ? resolveGroupTitle(group) : undefined"
          @click="toggleGroup(group.key)"
        >
          <el-icon v-if="app.sidebarCollapsed" class="nav__icon nav__group-icon">
            <component :is="group.icon" />
          </el-icon>
          <span v-else class="nav__group-title">{{ resolveGroupTitle(group) }}</span>
          <el-icon class="nav__chevron" :class="{ 'is-open': isOpen(group.key) }">
            <ChevronRight />
          </el-icon>
        </button>
        <div v-show="isOpen(group.key)" class="nav__items">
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
                    <span v-if="!app.sidebarCollapsed" class="nav__label">{{
                      resolveItemTitle(item)
                    }}</span>
                    <el-icon v-if="!app.sidebarCollapsed" class="nav__hub-caret" aria-hidden="true">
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
                      @mouseenter="prefetchRouteComponent(sub.to.split('?')[0] || sub.parentPath)"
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
                <span v-if="!app.sidebarCollapsed" class="nav__label">{{
                  resolveItemTitle(item)
                }}</span>
              </RouterLink>
            </template>
          </template>
        </div>
      </div>
    </nav>

    <div class="sidebar-foot">
      <el-tooltip
        v-if="!app.sidebarCollapsed"
        :content="t(sidebarStatus.descriptionKey)"
        placement="right"
        :trigger="['hover', 'focus', 'click']"
      >
        <span class="sidebar-foot__status" role="status" aria-live="polite" tabindex="0">
          <span
            class="sidebar-foot__dot"
            :class="`sidebar-foot__dot--${sidebarStatus.tone}`"
            aria-hidden="true"
          />
          {{ t(sidebarStatus.labelKey) }}
          <span class="sidebar-foot__ver">· v{{ appVersion }}</span>
        </span>
      </el-tooltip>
      <button
        class="sidebar-foot__toggle"
        type="button"
        data-onboarding="sidebar-toggle"
        :aria-label="t('nav.collapseToggle')"
        :title="t('nav.collapseToggle')"
        @click="app.toggleSidebar()"
      >
        <el-icon class="sidebar-foot__chevron">
          <PanelLeftClose v-if="!app.sidebarCollapsed" /><PanelLeftOpen v-else />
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
  import { useAppStore } from '@/stores/app'
  import { usePermissionStore } from '@/stores/permission'
  import {
    navigationItemTitleKey,
    type NavigationGroup,
    type NavigationItem,
  } from '@/constants/navigation'
  import { subEntriesForSidebarPath, type CommandSubEntry } from '@/constants/commandSubEntries'
  import { useResponsive } from '@/composables/useResponsive'
  import { resolveSidebarOperationalStatus } from './sidebarOperationalStatus'
  import { resolveSidebarActiveMenu } from './sidebarActiveMenu'

  const app = useAppStore()

  // ≤1024 (isCompact) 才自动 collapse 侧栏(真·平板/窄屏),桌面/笔电一律展开还原设计。
  // 首帧以视口为准,覆盖历史 localStorage 残留;之后仅跨阈值切换,session 内手动切换保留。
  const { isCompact } = useResponsive()
  const isNarrow = computed(() => isCompact.value)
  watch(
    isNarrow,
    (narrow, prev) => {
      if (prev === undefined) {
        app.setSidebarCollapsed(narrow)
        return
      }
      if (narrow !== prev) app.setSidebarCollapsed(narrow)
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

  function clearFlyoutTimer() {
    if (flyoutTimer !== null) {
      clearTimeout(flyoutTimer)
      flyoutTimer = null
    }
  }

  function openFlyout(path: string, delay = 0) {
    clearFlyoutTimer()
    if (delay > 0) {
      flyoutTimer = setTimeout(() => {
        openFlyoutPath.value = path
        flyoutTimer = null
      }, delay)
      return
    }
    openFlyoutPath.value = path
  }

  function scheduleCloseFlyout(path: string) {
    clearFlyoutTimer()
    flyoutTimer = setTimeout(() => {
      if (openFlyoutPath.value === path) openFlyoutPath.value = null
      flyoutTimer = null
    }, 140)
  }

  function closeFlyout() {
    clearFlyoutTimer()
    openFlyoutPath.value = null
  }

  function onFlyoutAnchorEnter(path: string) {
    prefetchRouteComponent(path)
    openFlyout(path, 120)
  }

  let pointerDownOnHub = false

  function onFlyoutPointerDown() {
    pointerDownOnHub = true
    closeFlyout()
    setTimeout(() => {
      pointerDownOnHub = false
    }, 0)
  }

  function onFlyoutAnchorFocus(path: string) {
    prefetchRouteComponent(path)
    // 鼠标点击触发的 focus 不弹出子菜单，避免点击导航时残留半透明浮层
    if (pointerDownOnHub) return
    openFlyout(path, 0)
  }

  watch(
    () => route.fullPath,
    () => closeFlyout(),
  )
  onBeforeUnmount(clearFlyoutTimer)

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
    resolveSidebarOperationalStatus(app.maintenance, app.isDegraded),
  )

  const activeMenu = computed(() =>
    resolveSidebarActiveMenu(
      route.path,
      route.query,
      route.meta.activeMenu as string | undefined,
      visibleGroups.value,
    ),
  )

  // 默认仅展开当前活动大菜单；点击分组仅原地开关当前分组，不改变其他组高度或位置，杜绝菜单跳跃。
  const navRef = ref<HTMLElement | null>(null)
  const canScrollTop = ref(false)
  const canScrollBottom = ref(false)
  let navResizeObserver: ResizeObserver | null = null

  function updateScrollCue() {
    const el = navRef.value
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
    if (typeof ResizeObserver !== 'undefined' && navRef.value) {
      navResizeObserver = new ResizeObserver(() => {
        updateScrollCue()
      })
      navResizeObserver.observe(navRef.value)
    }
  })

  onBeforeUnmount(() => {
    navResizeObserver?.disconnect()
    navResizeObserver = null
  })

  const manualOpen = ref<Record<string, boolean>>({})
  const activeGroupKey = computed(
    () =>
      visibleGroups.value.find((g) => g.children.some((c) => c.path === activeMenu.value))?.key ??
      visibleGroups.value.find((g) =>
        g.children.some((c) => c.path === route.path || c.path === route.meta.activeMenu),
      )?.key ??
      visibleGroups.value[0]?.key,
  )
  function isOpen(key: string): boolean {
    return manualOpen.value[key] ?? key === activeGroupKey.value
  }
  const openGroupCount = computed(
    () => visibleGroups.value.filter((group) => isOpen(group.key)).length,
  )
  const hasOpenGroups = computed(() => openGroupCount.value > 0)
  function toggleGroup(key: string) {
    manualOpen.value[key] = !isOpen(key)
  }
  function toggleAllGroups() {
    const open = !hasOpenGroups.value
    for (const group of visibleGroups.value) manualOpen.value[group.key] = open
  }
  // 路由切到别的组时,让新活动组自然展开(清掉对它的手动收起标记)
  watch(activeGroupKey, (k) => {
    if (k && manualOpen.value[k] === false) delete manualOpen.value[k]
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

<style scoped>
  .layout-sidebar {
    display: flex;
    flex-direction: column;
    background: var(--layout-sidebar-bg);
    /* 侧栏为墨蓝底，文字与分隔线使用侧栏专用 token，不继承页面正文色 */
    color: var(--layout-sidebar-text);
    border: none;
    border-right: 1px solid var(--layout-sidebar-border);
    box-shadow: none;
    overflow: hidden;
    transition:
      width 0.2s ease,
      background 0.2s ease;
  }

  /* ── brand(保持原版无底部分隔线设计) ── */
  .brand {
    display: flex;
    align-items: center;
    gap: var(--ui-sidebar-brand-gap);
    flex-shrink: 0;
    min-height: var(--ui-sidebar-brand-h);
    padding: var(--ui-sidebar-brand-py) var(--ui-sidebar-brand-px);
  }

  .brand__home {
    display: flex;
    align-items: center;
    gap: var(--ui-sidebar-brand-gap);
    flex: 1 1 auto;
    min-width: 0;
    color: inherit;
    text-decoration: none;
    border-radius: 8px;
    transition: opacity 0.14s ease;
  }

  .brand__home:hover {
    opacity: 0.88;
  }

  .brand__text {
    min-width: 0;
  }

  .brand__logo {
    flex-shrink: 0;
    width: var(--ui-sidebar-logo-size) !important;
    height: var(--ui-sidebar-logo-size) !important;
  }

  .layout-sidebar.is-collapsed .brand,
  .layout-sidebar[style*='58px'] .brand {
    justify-content: center;
  }

  .layout-sidebar.is-collapsed .brand__home,
  .layout-sidebar[style*='58px'] .brand__home {
    flex: 0 0 auto;
    justify-content: center;
  }

  .brand__title {
    color: var(--layout-sidebar-brand-text);
    font-size: var(--ui-sidebar-brand-title-size);
    font-weight: 600;
    line-height: 1.25;
    white-space: nowrap;
  }

  .brand__subtitle {
    color: var(--layout-sidebar-text-muted);
    font-size: var(--ui-sidebar-brand-sub-size);
    line-height: 1.25;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* ── 导航 ── */
  .nav {
    flex: 1;
    min-height: 0;
    padding: var(--ui-sidebar-nav-pt) var(--ui-sidebar-nav-px) var(--ui-sidebar-nav-pb);
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: thin;
    scrollbar-color: transparent transparent;
  }

  .nav:hover {
    scrollbar-color: color-mix(in srgb, var(--layout-sidebar-text-muted) 36%, transparent)
      transparent;
  }

  .nav::-webkit-scrollbar {
    width: 5px;
  }

  .nav::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: transparent;
  }

  .nav:hover::-webkit-scrollbar-thumb {
    background: color-mix(in srgb, var(--layout-sidebar-text-muted) 34%, transparent);
  }

  /* 展开全部导致超出视口高度时，用边缘轻渐变提示可纵向滚动 */
  .nav.has-scroll-bottom:not(.has-scroll-top) {
    mask-image: linear-gradient(to bottom, #000 calc(100% - 22px), transparent 100%);
  }

  .nav.has-scroll-top:not(.has-scroll-bottom) {
    mask-image: linear-gradient(to bottom, transparent 0%, #000 18px);
  }

  .nav.has-scroll-top.has-scroll-bottom {
    mask-image: linear-gradient(
      to bottom,
      transparent 0%,
      #000 18px,
      #000 calc(100% - 22px),
      transparent 100%
    );
  }

  .brand__groups-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    flex-shrink: 0;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    color: var(--layout-sidebar-text-muted);
    cursor: pointer;
    transition:
      color 0.12s ease,
      background-color 0.12s ease,
      border-color 0.12s ease;
  }

  .brand__groups-toggle:hover {
    color: var(--layout-sidebar-hover-text);
    background: var(--layout-sidebar-hover-bg);
    border-color: var(--layout-sidebar-border);
  }

  .brand__groups-toggle .el-icon {
    font-size: 16px;
  }

  .nav__collapsed-groups-toggle {
    display: flex;
    justify-content: center;
    margin: 0 auto 4px;
  }

  /* 组间距随视口高度平滑拉伸，行高固定不随开合跳变 */
  .nav__group + .nav__group {
    margin-top: var(--ui-sidebar-group-gap);
  }

  .nav__items {
    padding-bottom: var(--ui-sidebar-items-pb);
  }

  .nav__subgroup-divider {
    height: 1px;
    margin: var(--ui-sidebar-divider-my) 8px;
    background: var(--layout-sidebar-border);
    opacity: 0.7;
  }

  /* 组标题行：保持原版清爽纯文字样式，字号与行高随屏幕尺寸平滑放大 */
  .nav__group-hd {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: var(--ui-sidebar-group-h);
    padding: 0 6px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: var(--layout-sidebar-text-muted);
    cursor: pointer;
    transition:
      color 0.12s ease,
      background-color 0.12s ease;
  }

  .nav__group-hd:focus:not(:focus-visible) {
    outline: none;
  }

  .nav__group-hd:focus-visible {
    outline: 2px solid var(--layout-sidebar-active-marker);
    outline-offset: -2px;
  }

  .nav__group-hd.is-collapsed {
    justify-content: space-between;
    width: 40px;
    height: var(--ui-sidebar-item-h);
    margin: 0 auto;
    padding: 0 2px;
    border-radius: 7px;
  }

  .nav__group-hd:hover {
    color: var(--layout-sidebar-hover-text);
  }

  /* 当前页面所在分组被收起时保留轻高亮，便于定位 */
  .nav__group-hd.is-active-group {
    color: var(--layout-sidebar-active-text);
    background: var(--layout-sidebar-active-bg);
  }

  /* 展开/收起宽度过渡期间不换行，避免组标题被挤成逐字竖排 */
  .nav__group-title {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-size: var(--ui-sidebar-group-font);
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  .nav__chevron {
    font-size: 13px;
    opacity: 0.7;
    flex-shrink: 0;
    transform: rotate(0deg);
    transition: transform 0.15s ease;
  }

  .nav__chevron.is-open {
    transform: rotate(90deg);
  }

  .nav__group-hd.is-collapsed .nav__chevron {
    font-size: 10px;
  }

  .nav__group-hd.is-collapsed .nav__chevron.is-open {
    transform: rotate(90deg);
  }

  /* 导航项随全局密度等比缩放，保持与组标题左缘齐平的原版展开样式 */
  .nav__item {
    display: flex;
    align-items: center;
    gap: var(--ui-sidebar-item-gap);
    height: var(--ui-sidebar-item-h);
    padding: 0 var(--ui-sidebar-item-px);
    margin-bottom: 1px;
    border-radius: 7px;
    color: var(--layout-sidebar-text);
    font-size: var(--ui-font-base);
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    transition:
      background-color 0.12s ease,
      color 0.12s ease;
  }

  .nav__item:hover {
    color: var(--layout-sidebar-hover-text);
    background: var(--layout-sidebar-hover-bg);
  }

  .nav__item.is-active {
    color: var(--layout-sidebar-active-text);
    background: var(--layout-sidebar-active-bg);
    font-weight: 600;
    position: relative;
  }

  /* 设计规格:激活项左强调条 */
  .nav__item.is-active::before {
    content: '';
    position: absolute;
    left: calc(var(--ui-sidebar-nav-px) * -1);
    top: 7px;
    bottom: 7px;
    width: 3px;
    border-radius: 999px;
    background: var(--layout-sidebar-active-marker);
  }

  .nav__icon {
    font-size: var(--ui-sidebar-icon-size);
    flex-shrink: 0;
    opacity: 0.9;
  }

  .nav__item.is-active .nav__icon {
    opacity: 1;
  }

  .nav__label {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* 收起态:图标轨,项图标居中 */
  .layout-sidebar.is-collapsed .nav,
  .layout-sidebar[style*='58px'] .nav {
    padding: 8px 6px 10px;
  }

  .layout-sidebar.is-collapsed .nav__item,
  .layout-sidebar[style*='58px'] .nav__item {
    justify-content: center;
    padding: 0;
  }

  .layout-sidebar.is-collapsed .nav__item.is-active::before {
    left: -6px;
  }

  .nav__group-hd.is-collapsed[aria-expanded='true'] {
    color: var(--layout-sidebar-active-text);
    background: var(--layout-sidebar-active-bg);
  }

  /* ── footer:● 服务正常 · vX.Y + 折叠钮 ── */
  .sidebar-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-shrink: 0;
    height: var(--ui-sidebar-foot-h);
    padding: 0 var(--ui-sidebar-foot-px);
    border-top: 1px solid var(--layout-sidebar-border);
    background: transparent;
    color: var(--layout-sidebar-text-muted);
    font-size: var(--ui-sidebar-foot-size);
    transition: color 0.12s ease;
  }

  .sidebar-foot__status:hover,
  .sidebar-foot__status:focus-visible {
    color: var(--layout-sidebar-active-text);
  }

  .sidebar-foot__status {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 4px 2px 4px 2px;
    overflow: hidden;
    white-space: nowrap;
  }

  .sidebar-foot__dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
    flex-shrink: 0;
  }

  .sidebar-foot__dot--normal {
    background: var(--color-success);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-success) 22%, transparent);
  }

  .sidebar-foot__dot--scheduled {
    background: var(--color-info);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-info) 22%, transparent);
  }

  .sidebar-foot__dot--read-only,
  .sidebar-foot__dot--admin-bypass,
  .sidebar-foot__dot--degraded {
    background: var(--color-warning);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-warning) 22%, transparent);
  }

  .sidebar-foot__dot--maintenance {
    background: var(--color-danger);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-danger) 22%, transparent);
  }

  .sidebar-foot__dot--unknown {
    background: var(--color-text-tertiary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-text-tertiary) 18%, transparent);
  }

  .sidebar-foot__ver {
    font-family: var(--font-mono);
    font-size: 11px;
  }

  .sidebar-foot__chevron {
    font-size: 15px;
    flex-shrink: 0;
  }

  .sidebar-foot__toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: inherit;
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .sidebar-foot__toggle:hover {
    color: var(--layout-sidebar-active-text);
    background: var(--layout-sidebar-active-bg);
  }

  .layout-sidebar.is-collapsed .sidebar-foot,
  .layout-sidebar[style*='58px'] .sidebar-foot {
    justify-content: center;
    padding: 0;
  }

  .nav__hub-caret {
    margin-left: auto;
    font-size: 12px;
    color: var(--color-text-tertiary);
    opacity: 0.55;
    flex-shrink: 0;
    transition:
      opacity 0.14s ease,
      transform 0.14s ease;
  }

  .nav__item--hub:hover .nav__hub-caret,
  .nav__item--hub.is-active .nav__hub-caret {
    opacity: 1;
    color: var(--layout-sidebar-active-text);
    transform: translateX(1px);
  }

  @media (prefers-reduced-motion: reduce) {
    .layout-sidebar,
    .brand__home,
    .brand__groups-toggle,
    .nav__group-hd,
    .nav__chevron,
    .nav__item,
    .sidebar-foot,
    .nav__hub-caret {
      transition: none;
    }
  }
</style>

<style>
  /* 侧栏多子页 Hub 悬浮快捷子入口浮层（teleport 至 body，需非 scoped 样式） */
  .el-popover.nav-subflyout-popper {
    min-width: 164px !important;
    max-width: 248px;
    padding: 6px !important;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-pop);
  }

  .el-popover.nav-subflyout-popper.el-fade-in-linear-leave-active {
    pointer-events: none;
    transition-duration: 0.08s !important;
  }

  .nav-subflyout__head {
    padding: 5px 10px 7px;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-tertiary);
    letter-spacing: 0.03em;
    border-bottom: 1px solid var(--color-border-light);
    margin-bottom: 4px;
  }

  .nav-subflyout__list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .nav-subflyout__item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border-radius: var(--radius-control);
    font-size: 13px;
    line-height: 1.35;
    color: var(--color-text-secondary);
    text-decoration: none;
    transition:
      background-color 0.14s ease,
      color 0.14s ease;
  }

  .nav-subflyout__item:hover {
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .nav-subflyout__item.is-active {
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .nav-subflyout__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--color-border);
    flex-shrink: 0;
    transition:
      background-color 0.14s ease,
      transform 0.14s ease;
  }

  .nav-subflyout__item:hover .nav-subflyout__dot {
    background: var(--color-text-tertiary);
  }

  .nav-subflyout__item.is-active .nav-subflyout__dot {
    background: var(--color-primary);
    transform: scale(1.15);
  }

  .nav-subflyout__label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav-subflyout__check {
    flex-shrink: 0;
    color: var(--color-primary-text);
  }

  @media (prefers-reduced-motion: reduce) {
    .nav-subflyout__item,
    .nav-subflyout__dot {
      transition: none;
    }

    .nav-subflyout__item.is-active .nav-subflyout__dot {
      transform: none;
    }
  }
</style>

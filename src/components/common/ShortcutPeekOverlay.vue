<template>
  <Teleport to="body">
    <Transition name="shortcut-peek-fade">
      <div
        v-if="visible"
        class="shortcut-peek-layer"
        role="status"
        aria-live="polite"
        aria-hidden="true"
      >
        <!-- 形态 2：在当前页面可见的按钮、搜索框、Tab 页签与分页按钮旁就地贴出小键帽 -->
        <span
          v-for="pin in pins"
          :key="pin.id"
          class="shortcut-peek-pin"
          :style="{ top: `${pin.top}px`, left: `${pin.left}px` }"
        >
          {{ pin.label }}
        </span>

        <!-- 形态 1：底部轻量速查浮层，集中展示无对应按钮的键盘巡航与全局操作 -->
        <div class="shortcut-peek-hud">
          <div class="shortcut-peek-hud__items">
            <span v-for="item in hudItems" :key="item.label" class="shortcut-peek-hud__item">
              <kbd v-for="tok in item.tokens" :key="tok" class="shortcut-peek-hud__kbd">{{
                tok
              }}</kbd>
              <span class="shortcut-peek-hud__text">{{ item.label }}</span>
            </span>
          </div>
          <span class="shortcut-peek-hud__hint">
            {{ t('shortcuts.peekReleaseHint', { key: altKeyLabel }) }}
          </span>
        </div>
      </div>
    </Transition>

    <!-- GitHub 风格 G → 连续导航等待提示条（1.5s 超时或 Esc 自动取消） -->
    <Transition name="shortcut-peek-fade">
      <div v-if="chordOpen" class="shortcut-peek-layer" role="status" aria-live="polite">
        <div class="shortcut-peek-hud">
          <span class="shortcut-peek-hud__item">
            <kbd class="shortcut-peek-hud__kbd">G</kbd>
            <span class="shortcut-peek-hud__text">→</span>
          </span>
          <div class="shortcut-peek-hud__items">
            <span
              v-for="dest in availableGoTargets"
              :key="dest.key"
              class="shortcut-peek-hud__item"
            >
              <kbd class="shortcut-peek-hud__kbd">{{ dest.key.toUpperCase() }}</kbd>
              <span class="shortcut-peek-hud__text">{{ t(dest.labelKey) }}</span>
            </span>
          </div>
          <span class="shortcut-peek-hud__hint">Esc</span>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useAppStore } from '@/stores/app'
  import {
    findTopBlockingOverlay,
    formatShortcutLabel,
    formatShortcutTokens,
    hasBlockingOverlay,
    isMacPlatform,
    isTypingTarget,
  } from '@/composables/useKeyboardShortcuts'
  import { holdPeekEnabled, singleCharShortcutsEnabled } from '@/composables/keyboardPreferences'
  import {
    defaultKeyboardActionContext,
    getKeyboardAction,
    isKeyboardActionAvailable,
  } from '@/constants/keyboardActions'

  interface KeycapPin {
    id: string
    label: string
    top: number
    left: number
  }

  const HOLD_DELAY_MS = 500
  const CHORD_TIMEOUT_MS = 1500
  const HUD_ACTION_IDS = [
    'navigateTableRow',
    'openTableRow',
    'paginateTable',
    'resetFilters',
    'commandPalette',
    'openCheatSheet',
  ]
  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const app = useAppStore()
  const { canOpenPath } = useRouteAccess()
  const mac = isMacPlatform()
  const altKeyLabel = computed(() => (mac ? '⌥' : 'Alt'))

  const visible = ref(false)
  const pins = ref<KeycapPin[]>([])
  const chordOpen = ref(false)
  let holdTimer: ReturnType<typeof setTimeout> | null = null
  let chordTimer: ReturnType<typeof setTimeout> | null = null

  const GO_TARGETS = [
    { key: 'h', path: '/', labelKey: 'shortcuts.goHome' },
    { key: 'j', path: '/jobs', labelKey: 'shortcuts.goJobs' },
    { key: 'r', path: '/monitor/job-instances', labelKey: 'shortcuts.goRuns' },
    { key: 'w', path: '/workflows', labelKey: 'shortcuts.goWorkflows' },
    { key: 'a', path: '/observability/alerts', labelKey: 'shortcuts.goAlerts' },
    { key: 's', path: '/scheduler/snapshot', labelKey: 'shortcuts.goScheduler' },
  ] as const

  const availableGoTargets = computed(() => GO_TARGETS.filter((item) => canOpenPath(item.path)))

  const peekContext = computed(() =>
    defaultKeyboardActionContext({
      isDesignerPage: route.name === 'workflow-designer',
      isAiChatPage: route.name === 'ai-chat' || route.path === '/system/ai-chat',
      focusMode: app.focusMode,
      paletteOpen: false,
      shortcutModalOpen: false,
      hasBlockingOverlay: false,
      singleCharShortcutsEnabled: singleCharShortcutsEnabled.value,
      holdPeekEnabled: holdPeekEnabled.value,
    }),
  )

  function actionAvailable(id: string): boolean {
    return isKeyboardActionAvailable(getKeyboardAction(id), peekContext.value)
  }

  function actionComboLabel(id: string, comboIndex = 0): string {
    const action = getKeyboardAction(id)
    return formatShortcutLabel(action.combos[comboIndex] ?? action.combos[0], mac)
  }

  function hudTokens(id: string): string[] {
    if (id === 'navigateTableRow') return ['↑', '↓']
    if (id === 'paginateTable') return ['[', ']']
    const action = getKeyboardAction(id)
    return formatShortcutTokens(action.combos[0], mac)
  }

  const hudItems = ref<Array<{ tokens: string[]; label: string }>>([])

  function refreshHudItems() {
    const context = {
      ...peekContext.value,
      hasBlockingOverlay: hasBlockingOverlay(),
    }
    hudItems.value = HUD_ACTION_IDS.filter((id) =>
      isKeyboardActionAvailable(getKeyboardAction(id), context),
    ).map((id) => ({
      tokens: hudTokens(id),
      label: t(getKeyboardAction(id).labelKey),
    }))
  }

  function isVis(el: HTMLElement | null): el is HTMLElement {
    if (!el) return false
    const style = window.getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false
    }
    const rect = el.getBoundingClientRect()
    return rect.width > 4 && rect.height > 4 && rect.bottom > 0 && rect.top < window.innerHeight
  }

  function collectPins(): KeycapPin[] {
    const out: KeycapPin[] = []
    const added = new Set<HTMLElement>()
    let seq = 0

    function pinEl(el: HTMLElement | null, label: string, align: 'tr' | 'tl' = 'tr') {
      if (!isVis(el) || added.has(el)) return
      added.add(el)
      const rect = el.getBoundingClientRect()
      const top = Math.max(4, Math.round(rect.top - 9))
      const left = Math.min(
        window.innerWidth - 52,
        Math.max(4, Math.round(align === 'tr' ? rect.right - 16 : rect.left + 4)),
      )
      out.push({ id: `pin-${++seq}`, label, top, left })
    }

    function pinAction(
      el: HTMLElement | null,
      actionId: string,
      align: 'tr' | 'tl' = 'tr',
      comboIndex = 0,
    ) {
      if (!actionAvailable(actionId)) return
      pinEl(el, actionComboLabel(actionId, comboIndex), align)
    }

    // 1. 顶栏与侧栏全局按钮
    pinAction(
      document.querySelector<HTMLElement>(
        '.layout-header .search-trigger, .layout-header [data-shortcut-palette]',
      ),
      'commandPalette',
    )
    pinAction(
      document.querySelector<HTMLElement>(
        '.layout-header .tenant-select, .layout-header [data-onboarding="tenant"]',
      ),
      'switchTenant',
    )
    pinAction(
      document.querySelector<HTMLElement>(
        '.layout-header .notification-trigger, .layout-header .notification-bell',
      ),
      'notificationCenter',
    )
    pinAction(
      document.querySelector<HTMLElement>(
        '.layout-header .locale-switch, .layout-header .lang-switch',
      ),
      'toggleLanguage',
    )
    const sidebarToggleEl =
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '.layout-sidebar .sidebar-toggle, .layout-sidebar [aria-label*="侧栏"], .layout-sidebar [aria-label*="sidebar" i]',
        ),
      ).find((el) => !el.closest('[inert]') && isVis(el)) ?? null
    pinAction(sidebarToggleEl, 'toggleSidebar')

    // 浮层（弹窗/抽屉）打开时，仅在最顶层浮层内贴出 Tab、提交与取消键帽
    const topOverlay = findTopBlockingOverlay()
    if (topOverlay) {
      const overlayTabNav =
        topOverlay.querySelector<HTMLElement>('.pill-tabs .el-tabs__nav') ??
        topOverlay.querySelector<HTMLElement>('.el-tabs__nav')
      if (isVis(overlayTabNav) && actionAvailable('switchTab')) {
        const tabs = Array.from(
          overlayTabNav.querySelectorAll<HTMLElement>('.el-tabs__item:not(.is-disabled)'),
        ).filter((tab) => isVis(tab))
        tabs.slice(0, 9).forEach((tab, idx) => {
          pinEl(tab, formatShortcutLabel(`alt+${idx + 1}`, mac), 'tr')
        })
      }
      const submitBtn = topOverlay.querySelector<HTMLElement>(
        '.el-dialog__footer button.el-button--primary:not([disabled]), .el-drawer__footer button.el-button--primary:not([disabled])',
      )
      pinAction(submitBtn, 'submitForm')
      const cancelBtn = topOverlay.querySelector<HTMLElement>(
        '.el-dialog__footer button:not(.el-button--primary):not([disabled]), .el-drawer__footer button:not(.el-button--primary):not([disabled])',
      )
      pinAction(cancelBtn, 'closeOverlay')
      return out
    }

    const main = document.querySelector<HTMLElement>('.layout-main__content')
    if (!main) return out

    // 2. 主内容区搜索框
    const searchInput = main.querySelector<HTMLElement>(
      '[data-shortcut-search], .pro-table__query .el-input, .list-query-bar .el-input, .query-bar .el-input, .workspace-card .el-input',
    )
    pinAction(searchInput, 'focusSearch', 'tr')

    // 3. 刷新 / 重置 / 新建按钮
    for (const btn of main.querySelectorAll<HTMLButtonElement>('button:not([disabled])')) {
      if (!isVis(btn)) continue
      const text = `${btn.getAttribute('aria-label') ?? ''} ${btn.textContent ?? ''}`
        .trim()
        .toLowerCase()
      if (/^(刷新|重新加载|refresh|reload)\b/.test(text)) {
        pinAction(btn, 'refreshPage')
      } else if (text === '重置' || text === 'reset') {
        pinAction(btn, 'resetFilters')
      } else if (
        btn.classList.contains('el-button--primary') &&
        /^(新建|创建|新增|添加|new\b|create\b|add\b)/i.test((btn.textContent ?? '').trim())
      ) {
        pinAction(btn, 'createPrimary')
      }
    }

    // 4. 主 Tab 栏（Alt+1~9）
    const tabNav =
      main.querySelector<HTMLElement>('.pill-tabs .el-tabs__nav') ??
      main.querySelector<HTMLElement>('.el-tabs__nav')
    if (isVis(tabNav) && actionAvailable('switchTab')) {
      const tabs = Array.from(
        tabNav.querySelectorAll<HTMLElement>('.el-tabs__item:not(.is-disabled)'),
      ).filter((tab) => isVis(tab))
      tabs.slice(0, 9).forEach((tab, idx) => {
        pinEl(tab, formatShortcutLabel(`alt+${idx + 1}`, mac), 'tr')
      })
    }

    // 5. 分页上一页 / 下一页
    pinAction(
      main.querySelector<HTMLElement>(
        '.table-pager-bar button.btn-prev:not(:disabled), .pro-pagination button.btn-prev:not(:disabled)',
      ),
      'paginateTable',
      'tr',
      0,
    )
    pinAction(
      main.querySelector<HTMLElement>(
        '.table-pager-bar button.btn-next:not(:disabled), .pro-pagination button.btn-next:not(:disabled)',
      ),
      'paginateTable',
      'tr',
      1,
    )

    // 6. 当前高亮行的显式详情入口（↵）
    const activeRow = main.querySelector<HTMLElement>(
      '.el-table.console-table tr.el-table__row.current-row',
    )
    if (isVis(activeRow)) {
      const rowTarget = activeRow.querySelector<HTMLElement>(
        'a.cell-link, a.trace-link, [data-shortcut-open]',
      )
      pinAction(rowTarget, 'openTableRow')
    }

    return out
  }

  function clearHoldTimer() {
    if (holdTimer !== null) {
      clearTimeout(holdTimer)
      holdTimer = null
    }
  }

  function dismissChord() {
    if (chordTimer !== null) {
      clearTimeout(chordTimer)
      chordTimer = null
    }
    chordOpen.value = false
  }

  function dismissPeek() {
    clearHoldTimer()
    visible.value = false
    pins.value = []
    hudItems.value = []
    dismissChord()
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.isComposing || event.keyCode === 229) return

    // 处理 G → <key> 连续导航第二键
    if (chordOpen.value) {
      const k = event.key.toLowerCase()
      if (k === 'escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        dismissChord()
        return
      }
      if (!event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
        const hit = availableGoTargets.value.find((item) => item.key === k)
        if (hit) {
          event.preventDefault()
          event.stopImmediatePropagation()
          dismissChord()
          void router.push(hit.path)
          return
        }
      }
      dismissChord()
      return
    }

    // 触发 G 连续导航前缀（仅非输入态、无修饰键、无阻断浮层且单字符键启用时）
    const goChordAvailable = isKeyboardActionAvailable(getKeyboardAction('goChord'), {
      ...peekContext.value,
      hasBlockingOverlay: hasBlockingOverlay(),
    })
    if (
      event.key.toLowerCase() === 'g' &&
      !event.repeat &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.shiftKey &&
      !isTypingTarget(event.target) &&
      goChordAvailable &&
      availableGoTargets.value.length > 0
    ) {
      event.preventDefault()
      chordOpen.value = true
      chordTimer = setTimeout(dismissChord, CHORD_TIMEOUT_MS)
      return
    }

    if (event.key === 'Alt') {
      if (!holdPeekEnabled.value) return
      if (event.repeat || event.metaKey || event.ctrlKey || event.shiftKey) return
      if (isTypingTarget(event.target)) return
      clearHoldTimer()
      holdTimer = setTimeout(() => {
        refreshHudItems()
        pins.value = collectPins()
        visible.value = true
      }, HOLD_DELAY_MS)
      return
    }
    // 任意其他键按下（如 Alt+1 / Alt+N）立即取消长按透视，保证零误触
    if (holdTimer !== null || visible.value) {
      dismissPeek()
    }
  }

  function onKeyup(event: KeyboardEvent) {
    if (event.key === 'Alt') {
      dismissPeek()
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', onKeydown, true)
    window.addEventListener('keyup', onKeyup, true)
    window.addEventListener('blur', dismissPeek)
  })

  onBeforeUnmount(() => {
    dismissPeek()
    window.removeEventListener('keydown', onKeydown, true)
    window.removeEventListener('keyup', onKeyup, true)
    window.removeEventListener('blur', dismissPeek)
  })
</script>

<style scoped>
  .shortcut-peek-layer {
    position: fixed;
    inset: 0;
    z-index: 3000;
    pointer-events: none;
  }

  .shortcut-peek-pin {
    position: fixed;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 19px;
    padding: 0 5px;
    border-radius: 5px;
    /* solid-accent-ok: 19px 快捷键浮标徽章 */
    background: var(--color-primary);
    color: var(--button-primary-text);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.01em;
    box-shadow: 0 2px 6px rgb(15 23 42 / 24%);
    white-space: nowrap;
  }

  .shortcut-peek-hud {
    position: fixed;
    left: 50%;
    bottom: 20px;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 16px;
    max-width: min(92vw, 880px);
    padding: 10px 16px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-strong);
    background: color-mix(in srgb, var(--color-bg-elevated) 92%, transparent);
    backdrop-filter: blur(10px);
    box-shadow: var(--shadow-pop);
  }

  .shortcut-peek-hud__items {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }

  .shortcut-peek-hud__item {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }

  .shortcut-peek-hud__kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: 4px;
    border: 1px solid var(--color-border);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    font-weight: 600;
    line-height: 1;
  }

  .shortcut-peek-hud__text {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
  }

  .shortcut-peek-hud__hint {
    padding-left: 12px;
    border-left: 1px solid var(--color-border-light);
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    white-space: nowrap;
  }

  .shortcut-peek-fade-enter-active,
  .shortcut-peek-fade-leave-active {
    transition: opacity 0.14s ease;
  }

  .shortcut-peek-fade-enter-from,
  .shortcut-peek-fade-leave-to {
    opacity: 0;
  }
</style>

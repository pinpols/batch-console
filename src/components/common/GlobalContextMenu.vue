<template>
  <Teleport to="body">
    <Transition name="ctx-menu-pop">
      <div
        v-if="visible"
        ref="menuRef"
        class="smart-context-menu"
        role="menu"
        tabindex="-1"
        :aria-label="t('contextMenu.ariaLabel')"
        :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
        @contextmenu.prevent
        @keydown="onMenuKeydown"
      >
        <template v-for="(item, idx) in items" :key="item.id">
          <div v-if="item.dividerBefore" class="smart-context-menu__divider" role="separator" />
          <button
            type="button"
            class="smart-context-menu__item"
            :class="{ 'is-active': activeIndex === idx, 'is-disabled': item.disabled }"
            role="menuitem"
            :aria-disabled="item.disabled ? 'true' : undefined"
            :disabled="item.disabled"
            :tabindex="activeIndex === idx ? 0 : -1"
            @mouseenter="activeIndex = idx"
            @click="runItem(item)"
          >
            <component
              :is="item.icon"
              :size="14"
              class="smart-context-menu__icon"
              aria-hidden="true"
            />
            <span class="smart-context-menu__label">{{ item.label }}</span>
            <kbd v-if="item.shortcut" class="smart-context-menu__kbd">{{ item.shortcut }}</kbd>
          </button>
        </template>
        <div class="smart-context-menu__foot" aria-hidden="true">
          {{ t('contextMenu.nativeHint') }}
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
  import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import {
    ArrowLeft,
    ArrowRight,
    CheckSquare,
    ClipboardPaste,
    Copy,
    ExternalLink,
    Keyboard,
    Link2,
    Maximize2,
    Minimize2,
    Moon,
    RefreshCw,
    Scissors,
    Search,
    Sparkles,
    Sun,
  } from '@lucide/vue'
  import { useAppStore } from '@/stores/app'
  import { useAiAssistantStore } from '@/stores/aiAssistant'
  import { useShellKeyboardActions } from '@/composables/useShellKeyboardActions'
  import { triggerPrimaryRefresh } from '@/composables/useKeyboardShortcuts'
  import {
    clampMenuPosition,
    resolveContextMenuTarget,
    shouldBypassSmartContextMenu,
    type ContextMenuTargetInfo,
    type SmartContextMenuItem,
  } from '@/composables/useSmartContextMenu'

  const props = defineProps<{
    commandPaletteShortcut?: string
  }>()

  const emit = defineEmits<{
    openPalette: []
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const app = useAppStore()
  const aiAssistant = useAiAssistantStore()
  const shellActions = useShellKeyboardActions()

  const visible = ref(false)
  const menuRef = ref<HTMLElement | null>(null)
  const pos = ref({ left: 0, top: 0 })
  const rawPoint = ref({ x: 0, y: 0 })
  const activeIndex = ref(-1)
  const targetInfo = ref<ContextMenuTargetInfo>({
    kind: 'page',
    selectedText: '',
    href: '',
    cellText: '',
    areaLabel: '',
    contextSnippet: '',
    editableEl: null,
    editableReadonly: false,
  })

  function resolveCurrentPageTitle(): string {
    const metaKey = typeof route.meta?.titleKey === 'string' ? route.meta.titleKey : ''
    if (metaKey) return t(metaKey)
    const metaTitle = typeof route.meta?.title === 'string' ? route.meta.title : ''
    return metaTitle || route.path
  }

  function askOttoWithContext() {
    const info = targetInfo.value
    const pageTitle = resolveCurrentPageTitle()
    const scopeLabel =
      info.areaLabel && info.areaLabel !== pageTitle
        ? `${pageTitle} · ${info.areaLabel}`
        : pageTitle
    aiAssistant.openWithReference({
      label: scopeLabel,
      quote: info.contextSnippet || undefined,
      sourcePath: route.fullPath,
    })
  }

  function dispatchInputUpdate(el: HTMLInputElement | HTMLTextAreaElement) {
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  async function cutEditable(el: HTMLInputElement | HTMLTextAreaElement) {
    const start = el.selectionStart ?? 0
    const end = el.selectionEnd ?? 0
    if (end <= start || el.readOnly || el.disabled) return
    const slice = el.value.slice(start, end)
    await copyText(slice)
    el.focus()
    el.setRangeText('', start, end, 'start')
    dispatchInputUpdate(el)
  }

  async function pasteEditable(el: HTMLInputElement | HTMLTextAreaElement) {
    if (el.readOnly || el.disabled) return
    try {
      const text = await navigator.clipboard?.readText()
      if (!text) return
      const start = el.selectionStart ?? el.value.length
      const end = el.selectionEnd ?? el.value.length
      el.focus()
      el.setRangeText(text, start, end, 'end')
      dispatchInputUpdate(el)
    } catch {
      ElMessage.warning(t('contextMenu.pasteDenied'))
    }
  }

  function selectAllEditable(el: HTMLInputElement | HTMLTextAreaElement) {
    el.focus()
    el.select()
  }

  async function copyText(text: string, toastKey = 'common.copied') {
    if (!text) return
    try {
      await navigator.clipboard?.writeText(text)
      ElMessage.success(t(toastKey))
    } catch {
      ElMessage.warning(t('common.copyFailed'))
    }
  }

  function refreshCurrentView() {
    const handled = triggerPrimaryRefresh()
    if (!handled && typeof window !== 'undefined') {
      window.location.reload()
    }
  }

  const items = computed<SmartContextMenuItem[]>(() => {
    const list: SmartContextMenuItem[] = []
    const info = targetInfo.value

    // 1. 情境首段：按点击目标动态提供高频操作
    if (info.kind === 'editable' && info.editableEl) {
      const el = info.editableEl
      const hasSel = info.selectedText.length > 0
      const hasValue = el.value.length > 0
      list.push(
        {
          id: 'edit-cut',
          label: t('contextMenu.cut'),
          icon: Scissors,
          disabled: !hasSel || info.editableReadonly,
          action: () => void cutEditable(el),
        },
        {
          id: 'edit-copy',
          label: t('contextMenu.copy'),
          icon: Copy,
          disabled: !hasSel && !hasValue,
          action: () => void copyText(hasSel ? info.selectedText : el.value),
        },
        {
          id: 'edit-paste',
          label: t('contextMenu.paste'),
          icon: ClipboardPaste,
          disabled: info.editableReadonly,
          action: () => void pasteEditable(el),
        },
        {
          id: 'edit-select-all',
          label: t('contextMenu.selectAll'),
          icon: CheckSquare,
          disabled: !hasValue,
          action: () => selectAllEditable(el),
        },
      )
    } else if (info.kind === 'selection' && info.selectedText) {
      list.push({
        id: 'copy-selection',
        label: t('contextMenu.copySelection'),
        icon: Copy,
        action: () => void copyText(info.selectedText),
      })
    } else if (info.kind === 'link' && info.href) {
      list.push(
        {
          id: 'open-link-new-tab',
          label: t('contextMenu.openInNewTab'),
          icon: ExternalLink,
          action: () => {
            window.open(info.href, '_blank', 'noopener,noreferrer')
          },
        },
        {
          id: 'copy-link',
          label: t('contextMenu.copyLink'),
          icon: Link2,
          action: () => void copyText(info.href),
        },
      )
    } else if (info.kind === 'cell' && info.cellText) {
      list.push({
        id: 'copy-cell',
        label: t('contextMenu.copyCell'),
        icon: Copy,
        action: () => void copyText(info.cellText),
      })
    }

    const hasContextSection = list.length > 0

    // 2. 页面导航与数据刷新
    list.push(
      {
        id: 'refresh',
        label: t('contextMenu.refresh'),
        icon: RefreshCw,
        dividerBefore: hasContextSection,
        action: refreshCurrentView,
      },
      {
        id: 'back',
        label: t('nav.back'),
        icon: ArrowLeft,
        action: () => window.history.back(),
      },
      {
        id: 'forward',
        label: t('nav.forward'),
        icon: ArrowRight,
        action: () => window.history.forward(),
      },
      {
        id: 'copy-page-url',
        label: t('contextMenu.copyPageUrl'),
        icon: Link2,
        action: () => void copyText(window.location.href, 'common.viewLinkCopied'),
      },
    )

    // 3. 全局工具入口
    list.push({
      id: 'command-palette',
      label: t('nav.commandPalette'),
      icon: Search,
      shortcut: props.commandPaletteShortcut || '⌘K',
      dividerBefore: true,
      action: () => emit('openPalette'),
    })
    if (aiAssistant.available) {
      list.push({
        id: 'ai-assistant',
        label: t('contextMenu.aiAssistant'),
        icon: Sparkles,
        action: askOttoWithContext,
      })
    }

    // 4. 外观与视图控制
    list.push(
      {
        id: 'toggle-theme',
        label: app.theme === 'dark' ? t('contextMenu.switchLight') : t('contextMenu.switchDark'),
        icon: app.theme === 'dark' ? Sun : Moon,
        dividerBefore: true,
        action: () => shellActions.toggleThemeWithFeedback(),
      },
      {
        id: 'toggle-focus',
        label: app.focusMode ? t('contextMenu.exitFocus') : t('contextMenu.enterFocus'),
        icon: app.focusMode ? Minimize2 : Maximize2,
        action: () => shellActions.toggleFullscreen(),
      },
      {
        id: 'shortcuts',
        label: t('contextMenu.shortcuts'),
        icon: Keyboard,
        shortcut: '?',
        action: () => shellActions.openCheatSheet(),
      },
    )

    return list
  })

  function close() {
    visible.value = false
    activeIndex.value = -1
  }

  function runItem(item: SmartContextMenuItem) {
    if (item.disabled) return
    close()
    item.action()
  }

  function focusIndex(next: number) {
    const list = items.value
    if (!list.length) return
    let idx = ((next % list.length) + list.length) % list.length
    for (let step = 0; step < list.length; step++) {
      if (!list[idx]?.disabled) break
      idx = (idx + 1) % list.length
    }
    activeIndex.value = idx
    const buttons = menuRef.value?.querySelectorAll<HTMLButtonElement>('.smart-context-menu__item')
    buttons?.[idx]?.focus()
  }

  function onMenuKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      focusIndex(activeIndex.value + 1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      focusIndex(activeIndex.value <= 0 ? items.value.length - 1 : activeIndex.value - 1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      focusIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      focusIndex(items.value.length - 1)
    } else if (event.key === 'Tab') {
      close()
    }
  }

  async function onDocumentContextMenu(event: MouseEvent) {
    if (shouldBypassSmartContextMenu(event)) {
      close()
      return
    }
    event.preventDefault()
    targetInfo.value = resolveContextMenuTarget(event)
    rawPoint.value = { x: event.clientX, y: event.clientY }
    pos.value = clampMenuPosition(
      event.clientX,
      event.clientY,
      224,
      360,
      window.innerWidth,
      window.innerHeight,
    )
    visible.value = true
    activeIndex.value = -1

    await nextTick()
    const el = menuRef.value
    if (el) {
      const rect = el.getBoundingClientRect()
      pos.value = clampMenuPosition(
        rawPoint.value.x,
        rawPoint.value.y,
        rect.width,
        rect.height,
        window.innerWidth,
        window.innerHeight,
      )
      el.focus({ preventScroll: true })
    }
  }

  function onDocumentPointerDown(event: PointerEvent) {
    if (!visible.value) return
    const target = event.target instanceof Node ? event.target : null
    if (target && menuRef.value?.contains(target)) return
    close()
  }

  function onGlobalKeydown(event: KeyboardEvent) {
    if (visible.value && event.key === 'Escape') {
      close()
    }
  }

  watch(() => route.fullPath, close)

  onMounted(() => {
    document.addEventListener('contextmenu', onDocumentContextMenu)
    document.addEventListener('pointerdown', onDocumentPointerDown, true)
    window.addEventListener('keydown', onGlobalKeydown)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    window.addEventListener('blur', close)
  })

  onUnmounted(() => {
    document.removeEventListener('contextmenu', onDocumentContextMenu)
    document.removeEventListener('pointerdown', onDocumentPointerDown, true)
    window.removeEventListener('keydown', onGlobalKeydown)
    window.removeEventListener('scroll', close, true)
    window.removeEventListener('resize', close)
    window.removeEventListener('blur', close)
  })
</script>

<style scoped>
  .smart-context-menu {
    position: fixed;
    z-index: var(--z-context-menu, 3600);
    min-width: 212px;
    max-width: 268px;
    padding: 5px;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-pop);
    color: var(--color-text-primary);
    user-select: none;
    transform-origin: top left;
  }

  html.dark .smart-context-menu {
    border-color: var(--color-border-strong);
  }

  .smart-context-menu__item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 30px;
    padding: 0 9px;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    font-size: var(--font-size-xs);
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .smart-context-menu:focus {
    /* focus-ring-override: 菜单容器本身通过阴影与描边区分层级，键盘导航由菜单项高亮承接 */
    outline: none !important;
  }

  .smart-context-menu__item:hover:not(:disabled),
  .smart-context-menu__item.is-active:not(:disabled),
  .smart-context-menu__item:focus-visible:not(:disabled) {
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    /* focus-ring-override: 菜单项使用内嵌高对比度主色描边，避免双层外框 */
    outline: none !important;
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-primary) 26%, transparent);
  }

  .smart-context-menu__item.is-disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .smart-context-menu__icon {
    flex-shrink: 0;
    opacity: 0.85;
  }

  .smart-context-menu__label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .smart-context-menu__kbd {
    flex-shrink: 0;
    padding: 1px 5px;
    border-radius: 4px;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 11px;
    line-height: 1.3;
  }

  .smart-context-menu__divider {
    height: 1px;
    margin: 4px 6px;
    background: var(--color-border-light);
  }

  .smart-context-menu__foot {
    margin-top: 4px;
    padding: 5px 9px 2px;
    border-top: 1px solid var(--color-border-light);
    color: var(--color-text-tertiary);
    font-size: 11px;
    line-height: 1.35;
  }

  .ctx-menu-pop-enter-active,
  .ctx-menu-pop-leave-active {
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ctx-menu-pop-enter-from,
  .ctx-menu-pop-leave-to {
    opacity: 0;
    transform: scale(0.96) translateY(-3px);
  }

  @media (prefers-reduced-motion: reduce) {
    .smart-context-menu__item,
    .ctx-menu-pop-enter-active,
    .ctx-menu-pop-leave-active {
      transition: none;
    }
  }
</style>

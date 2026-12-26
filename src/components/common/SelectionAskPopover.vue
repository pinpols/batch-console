<template>
  <Teleport to="body">
    <Transition name="sel-ask-pop">
      <div
        v-if="visible"
        ref="popoverRef"
        class="selection-ask-popover"
        role="toolbar"
        :aria-label="t('contextMenu.selectionToolbarAria')"
        :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
        @mousedown.prevent
        @pointerdown.stop
      >
        <button
          v-if="aiAssistant.available"
          type="button"
          class="selection-ask-popover__btn is-primary"
          @click="askOtto"
        >
          <Sparkles :size="13" aria-hidden="true" />
          <span>{{ t('contextMenu.aiAssistant') }}</span>
        </button>
        <span v-if="aiAssistant.available" class="selection-ask-popover__sep" aria-hidden="true" />
        <button type="button" class="selection-ask-popover__btn" @click="copySelected">
          <Copy :size="13" aria-hidden="true" />
          <span>{{ t('contextMenu.copy') }}</span>
        </button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
  import { onMounted, onUnmounted, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Copy, Sparkles } from '@lucide/vue'
  import { useAiAssistantStore } from '@/stores/aiAssistant'
  import {
    clampMenuPosition,
    clipSnippet,
    resolveAreaLabel,
  } from '@/composables/useSmartContextMenu'

  const IGNORE_SELECTOR =
    'input, textarea, [contenteditable="true"], [contenteditable=""], .ai-assistant-drawer, .smart-context-menu, .selection-ask-popover, [data-native-contextmenu]'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const aiAssistant = useAiAssistantStore()

  const visible = ref(false)
  const popoverRef = ref<HTMLElement | null>(null)
  const pos = ref({ left: 0, top: 0 })
  const selectedText = ref('')
  const areaLabel = ref('')
  let rafId = 0

  function hide() {
    visible.value = false
  }

  function resolvePageTitle(): string {
    const metaKey = typeof route.meta?.titleKey === 'string' ? route.meta.titleKey : ''
    if (metaKey) return t(metaKey)
    const metaTitle = typeof route.meta?.title === 'string' ? route.meta.title : ''
    return metaTitle || route.path
  }

  function evaluateSelection() {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      hide()
      return
    }
    const text = sel.toString().trim()
    if (text.length < 2) {
      hide()
      return
    }
    const anchorNode = sel.anchorNode
    const anchorEl =
      anchorNode instanceof Element ? anchorNode : (anchorNode?.parentElement ?? null)
    if (!anchorEl || anchorEl.closest(IGNORE_SELECTOR)) {
      hide()
      return
    }
    const range = sel.getRangeAt(0)
    const rect = range.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) {
      hide()
      return
    }

    selectedText.value = clipSnippet(text)
    areaLabel.value = resolveAreaLabel(anchorEl)
    const estWidth = aiAssistant.available ? 168 : 74
    const estHeight = 32
    const preferTop = rect.top - estHeight - 8
    const targetY = preferTop >= 8 ? preferTop : rect.bottom + 8
    const targetX = rect.left + rect.width / 2 - estWidth / 2
    pos.value = clampMenuPosition(
      targetX,
      targetY,
      estWidth,
      estHeight,
      window.innerWidth,
      window.innerHeight,
    )
    visible.value = true
  }

  function scheduleEvaluate() {
    cancelAnimationFrame(rafId)
    rafId = requestAnimationFrame(evaluateSelection)
  }

  function askOtto() {
    const snippet = selectedText.value
    if (!snippet) return
    const pageTitle = resolvePageTitle()
    const scopeLabel =
      areaLabel.value && areaLabel.value !== pageTitle
        ? `${pageTitle} · ${areaLabel.value}`
        : pageTitle
    hide()
    window.getSelection()?.removeAllRanges()
    aiAssistant.openWithReference({
      label: scopeLabel,
      quote: snippet,
      sourcePath: route.fullPath,
    })
  }

  async function copySelected() {
    const text = selectedText.value
    hide()
    if (!text) return
    try {
      await navigator.clipboard?.writeText(text)
      ElMessage.success(t('common.copied'))
    } catch {
      ElMessage.warning(t('common.copyFailed'))
    }
  }

  function onPointerDown(event: PointerEvent) {
    if (!visible.value) return
    const target = event.target instanceof Node ? event.target : null
    if (target && popoverRef.value?.contains(target)) return
    hide()
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') hide()
  }

  watch(() => route.fullPath, hide)

  onMounted(() => {
    document.addEventListener('mouseup', scheduleEvaluate)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('contextmenu', hide)
    window.addEventListener('keydown', onKeydown)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
  })

  onUnmounted(() => {
    cancelAnimationFrame(rafId)
    document.removeEventListener('mouseup', scheduleEvaluate)
    document.removeEventListener('pointerdown', onPointerDown, true)
    document.removeEventListener('contextmenu', hide)
    window.removeEventListener('keydown', onKeydown)
    window.removeEventListener('scroll', hide, true)
    window.removeEventListener('resize', hide)
  })
</script>

<style scoped>
  .selection-ask-popover {
    position: fixed;
    z-index: var(--z-context-menu, 3600);
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-pop);
    user-select: none;
  }

  html.dark .selection-ask-popover {
    border-color: var(--color-border-strong);
  }

  .selection-ask-popover__btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    font-size: var(--font-size-xs);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .selection-ask-popover__btn:hover,
  .selection-ask-popover__btn:focus-visible {
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .selection-ask-popover__btn.is-primary {
    color: var(--color-primary-text);
  }

  .selection-ask-popover__sep {
    width: 1px;
    height: 14px;
    background: var(--color-border-light);
  }

  .sel-ask-pop-enter-active,
  .sel-ask-pop-leave-active {
    transition:
      opacity var(--motion-duration-fast) var(--motion-ease-standard),
      transform var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .sel-ask-pop-enter-from,
  .sel-ask-pop-leave-to {
    opacity: 0;
    transform: translateY(4px) scale(0.96);
  }

  @media (prefers-reduced-motion: reduce) {
    .selection-ask-popover__btn,
    .sel-ask-pop-enter-active,
    .sel-ask-pop-leave-active {
      transition: none;
    }
  }
</style>

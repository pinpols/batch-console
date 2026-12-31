<template>
  <span ref="rootRef" class="copyable-text">
    <span
      v-if="!iconOnly"
      ref="displayRef"
      class="copyable-text__value"
      :class="{ 'copyable-text__value--copyable': text && copyOnClick && copyable }"
      :role="$slots.default || !copyOnClick || !copyable || !text ? undefined : 'button'"
      :tabindex="$slots.default || !copyOnClick || !copyable || !text ? undefined : 0"
      @click="text && copyOnClick && copyable && copy()"
      @keydown="onValueKeydown"
      ><slot>{{ text }}</slot></span
    >
    <el-popover
      v-if="showInspect"
      ref="popoverRef"
      trigger="click"
      placement="top-start"
      :width="resolvedPopoverWidth"
      popper-class="table-text-inspect-popper"
      @before-enter="popoverOpen = true"
      @before-leave="popoverOpen = false"
      @after-enter="onPopoverOpened"
    >
      <template #reference>
        <button
          type="button"
          ref="triggerRef"
          class="copyable-text__inspect"
          :aria-label="t('common.viewFullValue')"
          @click.stop
          @keydown.esc="onEscape"
        >
          <el-icon class="copyable-text__icon"><Eye /></el-icon>
        </button>
      </template>
      <div
        ref="detailsRef"
        class="copyable-text__details"
        @click.stop
        @keydown.esc="onEscape"
        @keydown.tab="onDetailsTab"
        @focusout="onDetailsFocusOut"
      >
        <div
          ref="valueRef"
          class="copyable-text__full-value"
          :class="{ 'copyable-text__full-value--code': isStructuredValue }"
          role="region"
          :aria-label="t('common.viewFullValue')"
          tabindex="0"
        >
          {{ text }}
        </div>
        <div class="copyable-text__foot">
          <span class="copyable-text__head-count">{{ formattedCharCount }}</span>
          <button
            v-if="copyable"
            type="button"
            class="copyable-text__copy"
            :class="{ 'is-copied': justCopied }"
            :aria-label="t('common.copy')"
            :title="t('common.copy')"
            @click.stop="copy"
          >
            <el-icon class="copyable-text__icon">
              <Check v-if="justCopied" />
              <Copy v-else />
            </el-icon>
            <span>{{ justCopied ? copiedLabel : t('common.copy') }}</span>
          </button>
        </div>
      </div>
    </el-popover>
  </span>
</template>

<script setup lang="ts">
  import { Check, Copy, Eye } from '@lucide/vue'
  import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch } from 'vue'
  import { isTabbable, tabbable } from 'tabbable'
  import type { PopoverInstance } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import { useCopy } from '@/composables/useCopy'
  import { analyzeTextContent } from './textOverflow'

  const props = withDefaults(
    defineProps<{ text: string; iconOnly?: boolean; copyOnClick?: boolean; copyable?: boolean }>(),
    {
      copyOnClick: true,
      copyable: true,
    },
  )
  const { t, te } = useI18n({ useScope: 'global' })
  const { copy: copyText } = useCopy()
  const formattedCharCount = computed(() =>
    typeof te === 'function' && te('common.charCount')
      ? t('common.charCount', { n: props.text.length })
      : String(props.text.length),
  )
  const copiedLabel = computed(() =>
    typeof te === 'function' && te('common.copied') ? t('common.copied') : t('common.copy'),
  )
  const popoverRef = ref<PopoverInstance>()
  const rootRef = ref<HTMLElement>()
  const displayRef = ref<HTMLElement>()
  const triggerRef = ref<HTMLButtonElement>()
  // 布局尚未算出宽度时先保留入口；算出后只有文字被省略才显示眼睛。
  const truncated = ref(true)
  const showInspect = computed(() => Boolean(props.text) && truncated.value)
  const analyzedText = computed(() => analyzeTextContent(props.text))
  const isStructuredValue = computed(
    () =>
      analyzedText.value.kind === 'path' ||
      analyzedText.value.kind === 'error' ||
      analyzedText.value.kind === 'kv-json' ||
      analyzedText.value.kind === 'json-array',
  )
  const resolvedPopoverWidth = computed(() => {
    const preferred = analyzedText.value.popoverWidth
    if (typeof window === 'undefined') return preferred
    const maxAllowed = Math.max(260, Math.min(520, window.innerWidth - 32))
    return Math.min(preferred, maxAllowed)
  })
  let resizeObserver: ResizeObserver | undefined

  function overflows(node: Element | null): boolean {
    if (!(node instanceof HTMLElement) || node.clientWidth <= 0) return false
    return node.scrollWidth - node.clientWidth > 1
  }

  /** 只显示眼睛时，文字在前一个兄弟节点里，按那个节点是否省略来决定。 */
  function visibleTextElement(): HTMLElement | null {
    if (!props.iconOnly) return displayRef.value ?? null
    const sibling = rootRef.value?.previousElementSibling
    return sibling instanceof HTMLElement ? sibling : null
  }

  // 记录外层容器宽度与回弹状态：在 flex 兄弟项或包裹层随眼睛显隐伸缩时，阻断 onUpdated / ResizeObserver 递归振荡。
  const EYE_WIDTH_TOLERANCE = 36
  let lastOuterWidth = -1
  let lockedTruncated = false
  let flipsSinceReset = 0
  let resizeRafId: number | null = null

  function applyTruncated(next: boolean, outerWidth: number) {
    // 只有外层宽度发生大于眼睛按钮宽度的真实布局变化时，才解除防振荡锁
    if (lastOuterWidth < 0 || Math.abs(outerWidth - lastOuterWidth) > EYE_WIDTH_TOLERANCE) {
      lastOuterWidth = outerWidth
      lockedTruncated = false
      flipsSinceReset = 0
    }
    if (next && !truncated.value) {
      lockedTruncated = true
      flipsSinceReset += 1
      truncated.value = true
      return
    }
    if (!next && truncated.value && lockedTruncated) return
    if (truncated.value !== next) {
      if (flipsSinceReset >= 2) {
        lockedTruncated = true
        return
      }
      flipsSinceReset += 1
      truncated.value = next
    }
  }

  function measureTruncation() {
    const textElement = visibleTextElement()
    if (!textElement || textElement.clientWidth <= 0) return
    if (props.iconOnly) {
      const outerWidth = rootRef.value?.parentElement?.clientWidth ?? textElement.clientWidth
      const next = overflows(textElement) || overflows(textElement.firstElementChild)
      applyTruncated(next, outerWidth)
      return
    }
    const host = textElement.parentElement
    const outerWidth = host?.parentElement?.clientWidth ?? 0
    const available = host && host.clientWidth > 0 ? host.clientWidth : textElement.clientWidth
    const next = textElement.scrollWidth > available + 1 || overflows(textElement.firstElementChild)
    applyTruncated(next, outerWidth)
  }

  function scheduleMeasureFromResize() {
    if (typeof requestAnimationFrame === 'undefined') {
      measureTruncation()
      return
    }
    if (resizeRafId !== null) cancelAnimationFrame(resizeRafId)
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = null
      measureTruncation()
    })
  }

  function observeDisplay() {
    resizeObserver?.disconnect()
    if (typeof ResizeObserver === 'undefined') return
    const textElement = visibleTextElement()
    const host = rootRef.value?.parentElement
    if (!textElement && !host) return
    resizeObserver = new ResizeObserver(scheduleMeasureFromResize)
    if (textElement) resizeObserver.observe(textElement)
    if (host && host !== textElement) resizeObserver.observe(host)
  }
  const detailsRef = ref<HTMLElement>()
  const valueRef = ref<HTMLElement>()
  const popoverOpen = ref(false)
  const focusScopeSelector =
    '[role="dialog"], [role="alertdialog"], .el-popper, dialog, [aria-modal]'
  function onPopoverOpened() {
    if (document.activeElement === triggerRef.value) valueRef.value?.focus()
  }
  function onDetailsFocusOut(event: FocusEvent) {
    const next = event.relatedTarget
    if (next instanceof Node && next !== triggerRef.value && !detailsRef.value?.contains(next)) {
      popoverRef.value?.hide()
    }
  }
  function findFocusScope(trigger: HTMLElement): HTMLElement | null {
    const scope = trigger.closest<HTMLElement>(focusScopeSelector)
    if (!scope) return document.body
    const knownModal =
      '.el-overlay-dialog[role="dialog"][aria-modal="true"], .el-drawer[role="dialog"][aria-modal="true"]'
    if (!scope.matches(knownModal) || scope.closest('.is-penetrable')) return null
    return scope
  }
  function onDetailsTab(event: KeyboardEvent) {
    const details = detailsRef.value
    const trigger = triggerRef.value
    if (event.altKey || event.ctrlKey || event.metaKey || !details || !trigger) return
    const current = document.activeElement
    const controls = tabbable(details)
    if (event.shiftKey && current !== controls[0]) return
    if (!event.shiftKey && current !== controls.at(-1)) return
    const scope = findFocusScope(trigger)
    if (!scope) return
    let target: HTMLElement | SVGElement | undefined
    if (event.shiftKey) {
      if (!scope.contains(trigger) || !isTabbable(trigger)) return
      target = trigger
    } else {
      const popper = details.closest('.el-popper')
      const targets = tabbable(scope).filter((element) => !popper?.contains(element))
      const index = targets.indexOf(trigger)
      if (index < 0) return
      target = targets[index + 1] ?? (scope !== document.body ? targets[0] : undefined)
    }
    if (!target) return
    const targetScope = target.closest(focusScopeSelector)
    if (scope === document.body ? !!targetScope : targetScope !== scope) return
    event.preventDefault()
    event.stopPropagation()
    popoverRef.value?.hide()
    void nextTick(() => {
      const active = document.activeElement
      if (active !== current && active !== trigger) return
      if (!scope.isConnected || !scope.contains(target) || !isTabbable(target)) return
      const currentScope = target.closest(focusScopeSelector)
      if (scope === document.body ? !!currentScope : currentScope !== scope) return
      target.focus()
    })
  }
  function onEscape(event: KeyboardEvent) {
    if (!popoverOpen.value) return
    event.stopPropagation()
    popoverRef.value?.hide()
    triggerRef.value?.focus()
  }
  const justCopied = ref(false)
  let copiedTimer: ReturnType<typeof setTimeout> | undefined

  async function copy() {
    const ok = await copyText(props.text)
    if (!ok) {
      justCopied.value = false
      return
    }
    justCopied.value = true
    if (copiedTimer) clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => {
      justCopied.value = false
    }, 1600)
  }
  onMounted(() => {
    measureTruncation()
    observeDisplay()
  })
  onUpdated(measureTruncation)
  watch(
    () => [props.text, props.iconOnly] as const,
    () => {
      lastOuterWidth = -1
      lockedTruncated = false
      flipsSinceReset = 0
      void nextTick(() => {
        measureTruncation()
        observeDisplay()
      })
    },
  )
  onBeforeUnmount(() => {
    if (resizeRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(resizeRafId)
      resizeRafId = null
    }
    resizeObserver?.disconnect()
    if (copiedTimer) clearTimeout(copiedTimer)
  })

  function onValueKeydown(event: KeyboardEvent) {
    if (
      props.text &&
      props.copyOnClick &&
      props.copyable &&
      event.target === event.currentTarget &&
      (event.key === 'Enter' || event.key === ' ')
    ) {
      event.preventDefault()
      copy()
    }
  }
</script>

<style scoped>
  .copyable-text {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    min-width: 0;
  }

  .copyable-text__value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }

  .copyable-text__value--copyable {
    cursor: pointer;
    border-radius: 3px;
    transition: color 0.14s ease;
  }

  .copyable-text__value--copyable:hover {
    color: var(--color-primary-text);
    text-decoration: underline dotted color-mix(in srgb, var(--color-primary-text) 55%, transparent);
    text-underline-offset: 3px;
  }

  .copyable-text__value :deep(a) {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
  }

  .copyable-text__inspect {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    min-width: 24px;
    min-height: 24px;
    padding: 3px;
    border: 0;
    border-radius: var(--el-border-radius-base);
    color: var(--el-text-color-secondary);
    background: transparent;
    cursor: pointer;
  }

  .copyable-text__inspect:hover,
  .copyable-text__inspect:focus-visible {
    color: var(--color-primary-text);
  }

  /* 表格内每行都常驻眼睛图标会形成噪点：桌面指针设备上仅在行悬停、自身获得焦点或浮层打开时显示，
     触屏设备无悬停，保持常显。文字没有被省略时按钮本身不渲染。 */
  @media (hover: hover) and (pointer: fine) {
    /* scoped 只给末段加属性，祖先 .el-table__row 可直接写 */
    .el-table__row .copyable-text__inspect {
      opacity: 0;
      transition: opacity 0.12s ease;
    }

    .el-table__row:hover .copyable-text__inspect,
    .el-table__row .copyable-text__inspect:focus-visible,
    .el-table__row .copyable-text__inspect[aria-expanded='true'] {
      opacity: 1;
    }
  }

  .copyable-text__inspect:focus-visible,
  .copyable-text__copy:focus-visible,
  .copyable-text__value:focus-visible,
  .copyable-text__full-value:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }

  .copyable-text__icon {
    font-size: 14px;
  }

  .copyable-text__details {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
  }

  .copyable-text__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--color-border-light);
  }

  .copyable-text__head-count {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  .copyable-text__full-value {
    overflow-wrap: anywhere;
    word-break: break-word;
    white-space: pre-wrap;
    max-height: 40dvh;
    overflow-y: auto;
    font-size: var(--font-size-sm);
    line-height: 1.6;
    color: var(--color-text-primary);
    user-select: text;
    border-radius: var(--radius-sm);
  }

  .copyable-text__full-value--code {
    padding: 8px 10px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    line-height: 1.55;
  }

  .copyable-text__copy {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    flex: none;
    min-height: 24px;
    padding: 2px 8px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-sm);
    color: var(--color-text-secondary);
    background: var(--color-bg-subtle);
    font-size: var(--font-size-xs);
    line-height: 1.3;
    cursor: pointer;
    transition:
      color var(--motion-duration-sm) var(--motion-ease-standard),
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .copyable-text__copy:hover,
  .copyable-text__copy:focus-visible {
    color: var(--color-primary-text);
    border-color: color-mix(in srgb, var(--color-primary) 38%, transparent);
    background: color-mix(in srgb, var(--color-primary) 7%, transparent);
  }

  .copyable-text__copy.is-copied {
    color: var(--color-success-text);
    border-color: color-mix(in srgb, var(--color-success) 38%, transparent);
    background: color-mix(in srgb, var(--color-success) 9%, transparent);
  }

  @media (prefers-reduced-motion: reduce) {
    .copyable-text__value--copyable,
    .copyable-text__inspect,
    .copyable-text__copy {
      transition: none;
    }

    .copyable-text__copy.is-copied {
      transform: none;
    }
  }
</style>

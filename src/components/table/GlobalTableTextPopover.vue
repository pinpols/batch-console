<template>
  <el-popover
    v-if="state.anchor"
    ref="popoverRef"
    :visible="state.visible"
    :virtual-ref="state.anchor"
    virtual-triggering
    placement="top-start"
    :width="resolvedWidth"
    popper-class="table-text-inspect-popper"
    @after-enter="onOpened"
  >
    <div
      ref="panelRef"
      @keydown.esc="onEscape"
      @keydown.tab="onDetailsTab"
      @focusout="onDetailsFocusOut"
    >
      <TextInspectCard
        ref="cardRef"
        :text="state.text"
        :title="state.title"
        :code="state.code"
        copyable
      />
    </div>
  </el-popover>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import { isTabbable, tabbable } from 'tabbable'
  import TextInspectCard from '@/components/common/TextInspectCard.vue'
  import { analyzeTextContent } from '@/components/common/textOverflow'
  import {
    closeGlobalTableTextPopover,
    globalTableTextPopoverState as state,
  } from './tableTextPopoverBus'

  const route = useRoute()
  const panelRef = ref<HTMLElement>()
  const cardRef = ref<{ focusBody: () => void }>()

  const resolvedWidth = computed(() => {
    const analyzed = analyzeTextContent(state.text)
    if (typeof window === 'undefined') return analyzed.popoverWidth
    const maxAllowed = Math.max(260, Math.min(520, window.innerWidth - 32))
    return Math.min(analyzed.popoverWidth, maxAllowed)
  })

  const focusScopeSelector =
    '[role="dialog"], [role="alertdialog"], .el-popper, dialog, [aria-modal]'

  function onOpened() {
    cardRef.value?.focusBody()
  }

  function onEscape(event: KeyboardEvent) {
    if (!state.visible) return
    event.stopPropagation()
    closeGlobalTableTextPopover(true)
  }

  function onDetailsFocusOut(event: FocusEvent) {
    if (!state.visible) return
    const next = event.relatedTarget
    if (next instanceof Node && next !== state.anchor && !panelRef.value?.contains(next)) {
      closeGlobalTableTextPopover(false)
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
    const details = panelRef.value
    const trigger = state.anchor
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
    closeGlobalTableTextPopover(false)
    void nextTick(() => {
      const active = document.activeElement
      // 关闭浮层会卸载 panelRef，浏览器可能将焦点回退到 body，因此允许从 body 归位到目标控件
      if (active !== current && active !== trigger && active !== document.body) return
      if (!scope.isConnected || !scope.contains(target) || !isTabbable(target)) return
      const currentScope = target.closest(focusScopeSelector)
      if (scope === document.body ? !!currentScope : currentScope !== scope) return
      target.focus()
    })
  }

  function onDocumentPointerDown(event: MouseEvent) {
    if (!state.visible) return
    const target = event.target
    if (!(target instanceof Node)) return
    if (state.anchor?.contains(target)) return
    if (panelRef.value?.closest('.el-popper')?.contains(target)) return
    closeGlobalTableTextPopover(false)
  }

  function onDocumentKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && state.visible) {
      closeGlobalTableTextPopover(true)
    }
  }

  function onScrollOrResize(event: Event) {
    if (!state.visible) return
    if (event.type === 'scroll') {
      const target = event.target
      // 允许在浮层内容区内部滚动长文本，仅在外层表格/页面滚动时收起
      if (
        target instanceof Node &&
        (panelRef.value?.closest('.el-popper')?.contains(target) ||
          panelRef.value?.contains(target))
      ) {
        return
      }
    }
    closeGlobalTableTextPopover(false)
  }

  watch(
    () => route.fullPath,
    () => {
      if (state.visible) closeGlobalTableTextPopover(false)
    },
  )

  onMounted(() => {
    document.addEventListener('mousedown', onDocumentPointerDown, true)
    document.addEventListener('keydown', onDocumentKeydown, true)
    document.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize, { passive: true })
  })

  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', onDocumentPointerDown, true)
    document.removeEventListener('keydown', onDocumentKeydown, true)
    document.removeEventListener('scroll', onScrollOrResize, true)
    window.removeEventListener('resize', onScrollOrResize)
    closeGlobalTableTextPopover(false)
  })
</script>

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
    <div ref="panelRef" @keydown.esc="onEscape">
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
  import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useRoute } from 'vue-router'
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

  function onOpened() {
    cardRef.value?.focusBody()
  }

  function onEscape(event: KeyboardEvent) {
    if (!state.visible) return
    event.stopPropagation()
    closeGlobalTableTextPopover(true)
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

  function onScrollOrResize() {
    if (state.visible) closeGlobalTableTextPopover(false)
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
    window.addEventListener('resize', onScrollOrResize, { passive: true })
  })

  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', onDocumentPointerDown, true)
    document.removeEventListener('keydown', onDocumentKeydown, true)
    window.removeEventListener('resize', onScrollOrResize)
    closeGlobalTableTextPopover(false)
  })
</script>

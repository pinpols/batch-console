<template>
  <el-drawer
    :append-to-body="true"
    v-model="visible"
    :title="title"
    :size="resolvedSize"
    :class="{ 'detail-drawer--fill': fillBody }"
    :destroy-on-close="destroyOnClose"
    v-bind="$attrs"
    @closed="onClosed"
  >
    <template v-if="$slots.header" #header>
      <slot name="header" />
    </template>
    <slot v-if="$slots.default" />
    <template v-else-if="metaRows && metaRows.length">
      <div class="detail-drawer__meta">
        <div v-for="item in metaRows" :key="item.label" class="detail-drawer__meta-row">
          <span class="detail-drawer__label">{{ item.label }}</span>
          <CopyableText :text="item.value" />
        </div>
      </div>
    </template>
    <template v-else-if="raw !== undefined">
      <StructuredSummaryList :data="raw" layout="list" />
    </template>
    <RawJsonDisclosure v-if="raw !== undefined" class="detail-drawer__raw" :data="raw" compact />
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
  import { computed, nextTick, watch } from 'vue'
  import { resolveFluidDrawerSize } from '@/utils/fluidOverlaySize'
  import { completeTaskPhaseForCurrentPath, currentTaskPath } from '@/utils/taskPerformance'
  import { restoreActiveTableRowFocus } from '@/composables/useKeyboardShortcuts'
  import CopyableText from './CopyableText.vue'
  import RawJsonDisclosure from './RawJsonDisclosure.vue'
  import StructuredSummaryList from './StructuredSummaryList.vue'

  defineOptions({ inheritAttrs: false })

  const visible = defineModel<boolean>('visible', { required: true })

  const props = withDefaults(
    defineProps<{
      title: string
      /** 优先使用语义档位 sm(480)/md(640)/lg(880)/xl(1120)，兼容历史像素值 */
      size?: 'sm' | 'md' | 'lg' | 'xl' | string | number
      /** 单表格/列表型抽屉开启，使正文容器撑满抽屉剩余高度，消除下半屏留白 */
      fillBody?: boolean
      destroyOnClose?: boolean
      /** 顶部 label/value 元信息行;默认 slot 优先 */
      metaRows?: Array<{ label: string; value: string }>
      /** 底部原始 JSON 区(传则展示);与默认 slot 可共存 */
      raw?: unknown
    }>(),
    { size: '720px', fillBody: false, destroyOnClose: false },
  )

  const resolvedSize = computed(() => resolveFluidDrawerSize(props.size))

  const emit = defineEmits<{ closed: [] }>()

  let previouslyFocusedEl: HTMLElement | null = null

  watch(
    visible,
    (open) => {
      if (!open) return
      const detailPath = currentTaskPath()
      void nextTick(() =>
        completeTaskPhaseForCurrentPath('detail-actionable', 'success', detailPath),
      )
      const active = typeof document !== 'undefined' ? document.activeElement : null
      previouslyFocusedEl =
        active instanceof HTMLElement && active !== document.body && !active.closest('.el-overlay')
          ? active
          : null
    },
    { immediate: true },
  )

  function onClosed() {
    const previous = previouslyFocusedEl
    previouslyFocusedEl = null
    if (previous && previous.isConnected && !previous.closest('.el-overlay')) {
      previous.focus({ preventScroll: true })
    } else {
      restoreActiveTableRowFocus()
    }
    emit('closed')
  }
</script>

<style scoped>
  .detail-drawer__meta {
    display: flex;
    flex-direction: column;
    gap: var(--space-sm);
    margin-bottom: var(--overlay-form-gap);
  }

  .detail-drawer__meta-row {
    display: flex;
    align-items: center;
    gap: var(--space-md);
    padding: var(--space-sm) var(--overlay-pad-x);
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
  }

  .detail-drawer__label {
    flex: 0 0 auto;
    min-width: 4rem;
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .detail-drawer__raw {
    margin-top: var(--overlay-form-gap);
  }
</style>

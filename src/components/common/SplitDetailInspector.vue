<template>
  <div class="split-inspector" :class="{ 'split-inspector--open': splitOpen }">
    <div class="split-inspector__main">
      <slot />
    </div>

    <!-- 桌面宽屏无遮罩主从检查器：连续点击列表行即可切换详情，按 Esc 或点关闭收起 -->
    <Transition name="split-panel-slide">
      <aside
        v-if="splitOpen"
        class="split-inspector__panel"
        role="complementary"
        :aria-label="title"
      >
        <header class="split-inspector__head">
          <h3 class="split-inspector__title">{{ title }}</h3>
          <el-button
            text
            size="small"
            class="split-inspector__close"
            :aria-label="t('common.close')"
            @click="close"
          >
            <X :size="16" aria-hidden="true" />
          </el-button>
        </header>
        <div class="split-inspector__body">
          <slot v-if="$slots.detail" name="detail" />
          <template v-else-if="metaRows && metaRows.length">
            <div class="split-inspector__meta">
              <div v-for="item in metaRows" :key="item.label" class="split-inspector__row">
                <span class="split-inspector__label">{{ item.label }}</span>
                <CopyableText :text="item.value" />
              </div>
            </div>
          </template>
          <template v-else-if="raw !== undefined">
            <StructuredSummaryList :data="raw" layout="list" />
          </template>
          <slot name="detail-extra" />
          <RawJsonDisclosure
            v-if="raw !== undefined"
            class="split-inspector__raw"
            :data="raw"
            compact
          />
        </div>
      </aside>
    </Transition>

    <!-- 窄屏自动回落为抽屉，避免分栏挤压表格列宽 -->
    <DetailDrawer
      v-if="!isWideViewport"
      v-model:visible="visible"
      :title="title"
      :raw="raw"
      :meta-rows="metaRows"
    >
      <slot v-if="$slots.detail" name="detail" />
      <slot name="detail-extra" />
    </DetailDrawer>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { X } from '@lucide/vue'
  import CopyableText from './CopyableText.vue'
  import DetailDrawer from './DetailDrawer.vue'
  import RawJsonDisclosure from './RawJsonDisclosure.vue'
  import StructuredSummaryList from './StructuredSummaryList.vue'

  /**
   * 高频只读列表的响应式主从分栏壳：
   * - 桌面宽屏（>= 1280px）在列表右侧展开无遮罩检查器，支持连续切行与 Esc 关闭；
   * - 窄屏与小笔记本（< 1280px）自动回落为 DetailDrawer，避免分栏挤压多列表格列宽。
   */
  const WIDE_VIEWPORT_QUERY = '(min-width: 1280px)'

  const visible = defineModel<boolean>('visible', { required: true })

  const props = defineProps<{
    title: string
    metaRows?: Array<{ label: string; value: string }>
    raw?: unknown
  }>()

  const { t } = useI18n()

  const isWideViewport = ref(
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(WIDE_VIEWPORT_QUERY).matches
      : true,
  )

  const splitOpen = computed(() => isWideViewport.value && visible.value && props.raw !== null)

  let mediaQueryList: MediaQueryList | null = null

  function onMediaChange(event: MediaQueryListEvent) {
    isWideViewport.value = event.matches
  }

  function close() {
    visible.value = false
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && splitOpen.value) {
      close()
    }
  }

  onMounted(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mediaQueryList = window.matchMedia(WIDE_VIEWPORT_QUERY)
      isWideViewport.value = mediaQueryList.matches
      mediaQueryList.addEventListener?.('change', onMediaChange)
    }
    window.addEventListener('keydown', onKeydown)
  })

  onBeforeUnmount(() => {
    mediaQueryList?.removeEventListener?.('change', onMediaChange)
    window.removeEventListener('keydown', onKeydown)
  })
</script>

<style scoped>
  .split-inspector {
    container-type: inline-size;
    display: flex;
    align-items: stretch;
    gap: var(--space-lg, 16px);
    min-width: 0;
    min-height: 0;
  }

  .split-inspector__main {
    flex: 1 1 0%;
    min-width: 0;
  }

  .split-inspector__panel {
    width: clamp(280px, 28cqi, 420px);
    flex-shrink: 0;
    align-self: start;
    position: sticky;
    top: var(--space-sm);
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 140px);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    box-shadow: var(--shadow-card);
    overflow: hidden;
  }

  .split-inspector__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 46px;
    padding: 8px 12px;
    background: color-mix(in srgb, var(--color-bg-subtle) 50%, var(--color-bg-card));
    border-bottom: 1px solid var(--color-border-light);
  }

  .split-inspector__title {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .split-inspector__close {
    width: var(--overlay-close-size);
    height: var(--overlay-close-size);
    padding: 0;
    color: var(--color-text-secondary);
  }

  .split-inspector__body {
    padding: var(--overlay-pad-y) var(--overlay-pad-x);
    overflow: auto;
  }

  .split-inspector__meta {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 12px;
  }

  .split-inspector__row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
  }

  .split-inspector__label {
    flex: 0 0 auto;
    min-width: 64px;
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
  }

  .split-inspector__raw {
    margin-top: 12px;
  }

  .split-panel-slide-enter-active {
    transition:
      transform 220ms var(--motion-ease-standard),
      opacity var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .split-panel-slide-leave-active {
    transition:
      transform 160ms cubic-bezier(0.4, 0, 1, 1),
      opacity var(--motion-duration-fast) cubic-bezier(0.4, 0, 1, 1);
  }

  .split-panel-slide-enter-from,
  .split-panel-slide-leave-to {
    opacity: 0;
    transform: translate3d(14px, 0, 0);
  }

  @media (prefers-reduced-motion: reduce) {
    .split-panel-slide-enter-active,
    .split-panel-slide-leave-active {
      transition: none;
    }

    .split-panel-slide-enter-from,
    .split-panel-slide-leave-to {
      transform: none;
    }
  }
</style>

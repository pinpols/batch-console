<template>
  <!--
    草稿恢复提示（全局统一形态）：
    - 先在顶栏通知铃铛下方弹出非阻塞轻提示卡片（Teleport 到 body，不占宿主版面、不弹模态）；
    - 数秒无交互或点击收起后，收进顶栏通知中心：铃铛显示圆点，面板内可恢复/丢弃；
    - 无通知中心的布局（移动端/独立初始化页）退化为左下角小胶囊，点击可展开；
    - 登记随宿主组件生命周期，离开页面或关闭抽屉即注销，不会残留到其他页面。
  -->
  <Teleport to="body">
    <Transition name="draft-recovery-toast" mode="out-in">
      <div
        v-if="savedAt != null && expanded"
        key="card"
        class="draft-recovery-banner"
        role="status"
        aria-live="polite"
        @mouseenter="pauseCollapse"
        @mouseleave="scheduleCollapse"
        @focusin="pauseCollapse"
        @focusout="scheduleCollapse"
      >
        <span class="draft-recovery-banner__icon" aria-hidden="true">
          <History :size="15" />
        </span>
        <span class="draft-recovery-banner__text">
          <span class="draft-recovery-banner__title">{{ t('dirtyForm.draftTitle') }}</span>
          <span class="draft-recovery-banner__meta">
            {{ t('dirtyForm.draftSavedAt', { time: formattedTime }) }}
          </span>
        </span>
        <span class="draft-recovery-banner__actions">
          <el-button class="draft-recovery-banner__btn" size="small" text @click="emit('discard')">
            {{ t('dirtyForm.draftDiscard') }}
          </el-button>
          <el-button
            class="draft-recovery-banner__btn"
            size="small"
            type="primary"
            @click="emit('restore')"
          >
            {{ t('dirtyForm.draftRestoreShort') }}
          </el-button>
        </span>
        <button
          type="button"
          class="draft-recovery-banner__collapse"
          :aria-label="t('dirtyForm.draftCollapse')"
          @click="collapse"
        >
          <Minus :size="14" aria-hidden="true" />
        </button>
      </div>
      <button
        v-else-if="savedAt != null && !hasCenter"
        key="chip"
        type="button"
        class="draft-recovery-chip"
        :aria-label="t('dirtyForm.draftExpand')"
        @click="expand"
      >
        <History :size="14" aria-hidden="true" />
        <span>{{ t('dirtyForm.draftChip') }}</span>
        <span class="draft-recovery-chip__dot" aria-hidden="true" />
      </button>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import {
    hasAnnouncedDraft,
    markDraftAnnounced,
    nextDraftNoticeId,
    removeDraftNotice,
    upsertDraftNotice,
    useDraftNotices,
  } from '@/composables/useDraftNotices'
  import { useI18n } from 'vue-i18n'
  import { History, Minus } from '@lucide/vue'
  import { fmtClockTime } from '@/utils/datetime'

  const props = defineProps<{
    savedAt: number | null
  }>()

  const emit = defineEmits<{
    (e: 'restore'): void
    (e: 'discard'): void
  }>()

  const { t } = useI18n({ useScope: 'global' })

  /** 展开卡片停留时长，之后自动收进通知中心（或收起为胶囊） */
  const AUTO_COLLAPSE_MS = 4500

  const noticeId = nextDraftNoticeId()
  const { hasCenter } = useDraftNotices()

  const expanded = ref(true)
  let collapseTimer: ReturnType<typeof setTimeout> | null = null

  const formattedTime = computed(() => {
    if (props.savedAt == null) return ''
    return fmtClockTime(props.savedAt, undefined, false)
  })

  function pauseCollapse() {
    if (collapseTimer != null) {
      clearTimeout(collapseTimer)
      collapseTimer = null
    }
  }

  function scheduleCollapse() {
    pauseCollapse()
    collapseTimer = setTimeout(() => {
      expanded.value = false
    }, AUTO_COLLAPSE_MS)
  }

  function collapse() {
    pauseCollapse()
    expanded.value = false
  }

  function expand() {
    expanded.value = true
    scheduleCollapse()
  }

  // 每次出现新的待决草稿：登记到通知中心，并先展开提示一次，再按时自动收起
  watch(
    () => props.savedAt,
    (savedAt) => {
      if (savedAt == null) {
        pauseCollapse()
        removeDraftNotice(noticeId)
        return
      }
      upsertDraftNotice({
        id: noticeId,
        savedAt,
        restore: () => emit('restore'),
        discard: () => emit('discard'),
      })
      // 同一份草稿本会话只浮动提示一次；已提示过且有通知中心时直接收在铃铛里，不再每页弹出
      if (hasCenter.value && hasAnnouncedDraft(savedAt)) {
        pauseCollapse()
        expanded.value = false
        return
      }
      markDraftAnnounced(savedAt)
      expand()
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    pauseCollapse()
    removeDraftNotice(noticeId)
  })
</script>

<style scoped>
  .draft-recovery-banner,
  .draft-recovery-chip {
    position: fixed;
    z-index: var(--z-toast);
    border: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 94%, transparent);
    box-shadow: var(--shadow-sm);
    backdrop-filter: blur(6px);
  }

  /* 卡片贴近顶栏通知铃铛弹出，收起后即“收进”铃铛 */
  .draft-recovery-banner {
    top: calc(var(--ui-header-h, 48px) + 18px);
    right: 20px;
    display: flex;
    align-items: center;
    gap: 10px;
    max-width: min(400px, calc(100vw - 32px));
    padding: 7px 6px 7px 10px;
    border-radius: var(--radius-content);
  }

  .draft-recovery-banner__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 22px;
    height: 22px;
    color: var(--color-primary-text);
    opacity: 0.85;
  }

  .draft-recovery-banner__text {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
    line-height: 1.4;
  }

  .draft-recovery-banner__title {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--color-text-primary);
  }

  .draft-recovery-banner__meta {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .draft-recovery-banner__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  /* 两个按钮同高同字号，仅以填充区分主次 */
  .draft-recovery-banner__btn {
    height: 26px;
    margin-left: 0;
    padding: 0 10px;
    font-size: 12px;
    border-radius: var(--radius-button);
  }

  .draft-recovery-banner__btn.is-text {
    color: var(--color-text-secondary);
  }

  .draft-recovery-banner__btn.is-text:hover {
    color: var(--color-text-primary);
  }

  .draft-recovery-banner__collapse {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
  }

  .draft-recovery-banner__collapse:hover {
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .draft-recovery-chip {
    left: calc(var(--ui-sidebar-w, 200px) + 28px);
    bottom: calc(20px + env(safe-area-inset-bottom, 0px));
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 12px;
    border-radius: var(--radius-pill);
    color: var(--color-primary-text);
    font: inherit;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
  }

  .draft-recovery-chip:hover {
    border-color: color-mix(in srgb, var(--color-primary) 34%, var(--color-border-light));
  }

  .draft-recovery-chip__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--color-primary);
  }

  .draft-recovery-banner__collapse:focus-visible,
  .draft-recovery-chip:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .draft-recovery-toast-enter-active,
  .draft-recovery-toast-leave-active {
    transition:
      opacity var(--motion-duration-sm) var(--motion-ease-standard),
      transform var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .draft-recovery-toast-enter-from {
    opacity: 0;
    transform: translateY(-6px);
  }

  /* 收起时向右上角（通知铃铛方向）缩小淡出 */
  .draft-recovery-toast-leave-to {
    opacity: 0;
    transform: translate(12px, -16px) scale(0.92);
  }

  .draft-recovery-banner {
    transform-origin: 100% 0;
  }

  @media (max-width: 1024px) {
    .draft-recovery-chip {
      left: 16px;
    }
  }

  @media (max-width: 560px) {
    .draft-recovery-banner {
      left: 16px;
      right: 16px;
      flex-wrap: wrap;
    }

    .draft-recovery-banner__actions {
      margin-left: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .draft-recovery-toast-enter-active,
    .draft-recovery-toast-leave-active {
      transition: none;
    }
  }
</style>

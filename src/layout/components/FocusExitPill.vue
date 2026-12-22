<template>
  <Teleport to="body">
    <div v-if="visible" class="focus-exit-layer focus-fab">
      <!-- 顶缘 16px 隐形呼出热区：平时零遮挡，鼠标移到屏幕最顶部自动滑出退出胶囊 -->
      <div
        class="focus-exit-hotspot"
        aria-hidden="true"
        @mouseenter="onRevealEnter"
        @mouseleave="onRevealLeave"
      />
      <div
        class="focus-exit-dock"
        :class="{ 'is-revealed': revealed }"
        role="region"
        :aria-label="t('nav.exitFullscreen')"
        @mouseenter="onRevealEnter"
        @mouseleave="onRevealLeave"
        @focusin="onFocusIn"
        @focusout="onFocusOut"
      >
        <button
          type="button"
          class="focus-exit-dock__btn"
          :aria-label="t('nav.exitFullscreen')"
          @click="$emit('exit')"
        >
          <Minimize2 :size="14" class="focus-exit-dock__icon" aria-hidden="true" />
          <span class="focus-exit-dock__label">{{ t('nav.exitFullscreen') }}</span>
          <kbd class="focus-exit-dock__kbd" aria-hidden="true">Esc</kbd>
        </button>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
  import { onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Minimize2 } from '@lucide/vue'

  const props = defineProps<{
    visible: boolean
  }>()

  defineEmits<{
    (e: 'exit'): void
  }>()

  const { t } = useI18n({ useScope: 'global' })

  const INTRO_REVEAL_MS = 2600
  const LEAVE_HIDE_MS = 420

  const revealed = ref(false)
  const hovering = ref(false)
  const focused = ref(false)
  let hideTimer: number | null = null

  function clearHideTimer() {
    if (hideTimer !== null) {
      window.clearTimeout(hideTimer)
      hideTimer = null
    }
  }

  function scheduleHide(delay: number) {
    clearHideTimer()
    hideTimer = window.setTimeout(() => {
      hideTimer = null
      if (!hovering.value && !focused.value) {
        revealed.value = false
      }
    }, delay)
  }

  function onRevealEnter() {
    hovering.value = true
    clearHideTimer()
    revealed.value = true
  }

  function onRevealLeave() {
    hovering.value = false
    scheduleHide(LEAVE_HIDE_MS)
  }

  function onFocusIn() {
    focused.value = true
    clearHideTimer()
    revealed.value = true
  }

  function onFocusOut() {
    focused.value = false
    scheduleHide(LEAVE_HIDE_MS)
  }

  watch(
    () => props.visible,
    (active) => {
      clearHideTimer()
      hovering.value = false
      focused.value = false
      if (active) {
        // 进入全屏时短暂居中浮现 2.6 秒提示退出方式，随后自动收起保持画面 100% 干净
        revealed.value = true
        scheduleHide(INTRO_REVEAL_MS)
      } else {
        revealed.value = false
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    clearHideTimer()
  })
</script>

<style scoped>
  .focus-exit-layer {
    position: fixed;
    inset: 0 0 auto 0;
    z-index: var(--z-fab);
    pointer-events: none;
  }

  .focus-exit-hotspot {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 16px;
    pointer-events: auto;
  }

  .focus-exit-dock {
    position: fixed;
    top: 12px;
    left: 50%;
    transform: translate(-50%, calc(-100% - 16px));
    opacity: 0;
    pointer-events: none;
    display: inline-flex;
    align-items: center;
    height: 32px;
    padding: 0;
    border: 1px solid color-mix(in srgb, var(--color-border) 82%, transparent);
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-bg-card) 90%, transparent);
    box-shadow: var(--shadow-pop);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    transition:
      transform 0.22s var(--motion-ease-emphasized),
      opacity 0.18s var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .focus-exit-dock.is-revealed {
    transform: translate(-50%, 0);
    opacity: 1;
    pointer-events: auto;
  }

  .focus-exit-dock:hover {
    border-color: color-mix(in srgb, var(--color-primary) 40%, var(--color-border));
    background: var(--color-bg-card);
  }

  .focus-exit-dock__btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 100%;
    padding: 0 6px 0 12px;
    border: none;
    border-radius: var(--radius-pill);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    transition: color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .focus-exit-dock__btn:hover {
    color: var(--color-primary);
  }

  .focus-exit-dock__btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .focus-exit-dock__icon {
    flex-shrink: 0;
    opacity: 0.85;
  }

  .focus-exit-dock__btn:hover .focus-exit-dock__icon {
    opacity: 1;
  }

  .focus-exit-dock__label {
    letter-spacing: 0.01em;
  }

  .focus-exit-dock__kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 20px;
    padding: 0 7px;
    margin-left: 1px;
    border: none;
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    color: var(--color-text-tertiary);
    font-family: var(--font-mono);
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .focus-exit-dock__btn:hover .focus-exit-dock__kbd {
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }

  @media (prefers-reduced-motion: reduce) {
    .focus-exit-dock,
    .focus-exit-dock__btn,
    .focus-exit-dock__kbd {
      transition: none;
    }
  }
</style>

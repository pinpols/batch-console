<template>
  <!-- iOS PWA 安装引导 banner。
       触发条件:
         - 检测到 iOS Safari
         - 不在 standalone 模式(还没加到桌面)
         - localStorage 没有长期关闭（'permanent'）或 30 天内关闭标记
       延迟至首屏稳定浏览后（12s）再提示，不打断首屏应急排查。 -->
  <transition name="m-install-hint-fade">
    <div
      v-if="visible"
      class="m-install-hint"
      role="dialog"
      :aria-label="t('mobile.installHint.title')"
    >
      <div class="m-install-hint__icon">
        <el-icon :size="24"><DownloadIcon /></el-icon>
      </div>
      <div class="m-install-hint__body">
        <div class="m-install-hint__title">{{ t('mobile.installHint.title') }}</div>
        <div class="m-install-hint__desc">
          {{ t('mobile.installHint.step1') }}
          <el-icon class="m-install-hint__share"><Share /></el-icon>
          {{ t('mobile.installHint.step2') }}
          <strong>{{ t('mobile.installHint.step3') }}</strong>
        </div>
        <button type="button" class="m-install-hint__forever" @click="dismissForever">
          {{ t('mobile.installHint.dismissForever') }}
        </button>
      </div>
      <button
        type="button"
        class="m-install-hint__close"
        :aria-label="t('common.close')"
        @click="dismiss"
      >
        <el-icon><Close /></el-icon>
      </button>
    </div>
  </transition>
</template>

<script setup lang="ts">
  import { onMounted, onUnmounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { X as Close, Download as DownloadIcon, Share2 as Share } from '@lucide/vue'
  import { STORAGE_KEYS } from '@/constants/storageKeys'

  const { t } = useI18n({ useScope: 'global' })

  const visible = ref(false)
  const DISMISS_KEY = STORAGE_KEYS.mobileInstallHintDismissedAt
  const PERMANENT_MARK = 'permanent'
  const DISMISS_DAYS = 30
  const SHOW_DELAY_MS = 12_000
  let showTimer: ReturnType<typeof setTimeout> | null = null

  function isIosSafari(): boolean {
    if (typeof navigator === 'undefined') return false
    const ua = navigator.userAgent
    const iOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document)
    // 排除 Chrome / Edge / Firefox on iOS(它们也是 WebKit 但不能"添加到主屏幕")
    const isStandalone = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
    return iOS && isStandalone
  }

  function isInStandalone(): boolean {
    // iOS Safari 特有 navigator.standalone;现代浏览器走 display-mode
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
    const matchMode =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches
    return iosStandalone || matchMode
  }

  function recentlyDismissed(): boolean {
    try {
      const raw = localStorage.getItem(DISMISS_KEY)
      if (!raw) return false
      if (raw === PERMANENT_MARK) return true
      const at = Number(raw)
      if (!Number.isFinite(at)) return false
      return Date.now() - at < DISMISS_DAYS * 24 * 3600 * 1000
    } catch {
      return false
    }
  }

  function dismiss() {
    visible.value = false
    try {
      const dismissedAt = Date.now()
      const dismissedAtValue = String(dismissedAt)
      localStorage.setItem(DISMISS_KEY, dismissedAtValue)
    } catch {
      /* private mode / quota */
    }
  }

  function dismissForever() {
    visible.value = false
    try {
      localStorage.setItem(DISMISS_KEY, PERMANENT_MARK)
    } catch {
      /* private mode / quota */
    }
  }

  onMounted(() => {
    // 延迟至首屏浏览稳定后再提示，避免刚进入值班页面就被安装提示打断
    showTimer = setTimeout(() => {
      const shouldShowInstallHint = isIosSafari() && !isInStandalone() && !recentlyDismissed()
      if (shouldShowInstallHint) {
        visible.value = true
      }
    }, SHOW_DELAY_MS)
  })

  onUnmounted(() => {
    if (showTimer) {
      clearTimeout(showTimer)
      showTimer = null
    }
  })
</script>

<style scoped>
  .m-install-hint {
    position: fixed;
    left: 16px;
    right: 16px;
    bottom: calc(82px + env(safe-area-inset-bottom, 0));
    max-width: 380px;
    margin: 0 auto;
    /* 略低于 tab bar (--z-tab-bar = 100) */
    z-index: calc(var(--z-tab-bar) - 10);
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 12px 14px;
    border: 1px solid var(--m-border, var(--color-border-light));
    border-radius: 16px;
    background: color-mix(in srgb, var(--ios-bg-elevated, var(--color-bg-card)) 92%, transparent);
    backdrop-filter: saturate(180%) blur(22px);
    -webkit-backdrop-filter: saturate(180%) blur(22px);
    box-shadow: 0 10px 30px rgb(15 23 42 / 18%);
  }
  .m-install-hint__icon {
    flex-shrink: 0;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    background: color-mix(in srgb, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .m-install-hint__body {
    flex: 1;
    min-width: 0;
  }
  .m-install-hint__title {
    font-size: 14px;
    font-weight: 600;
    color: var(--color-text-primary);
    margin-bottom: 3px;
  }
  .m-install-hint__desc {
    font-size: 12px;
    line-height: 1.55;
    color: var(--color-text-secondary);
    word-break: break-word;
  }
  .m-install-hint__share {
    vertical-align: middle;
    color: var(--color-primary);
    margin: 0 2px;
  }
  .m-install-hint__forever {
    margin-top: 6px;
    padding: 4px 0;
    min-height: 32px;
    border: 0;
    background: transparent;
    color: var(--color-text-tertiary);
    font-family: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .m-install-hint__close {
    flex-shrink: 0;
    width: var(--m-touch-min, 40px);
    height: var(--m-touch-min, 40px);
    margin: -6px -6px 0 0;
    border-radius: 12px;
    background: transparent;
    border: none;
    color: var(--color-text-tertiary);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
  }
  .m-install-hint__close:active {
    background: var(--el-fill-color-light);
  }

  .m-install-hint-fade-enter-active,
  .m-install-hint-fade-leave-active {
    transition:
      opacity 0.2s ease,
      transform 0.2s ease;
  }
  .m-install-hint-fade-enter-from,
  .m-install-hint-fade-leave-to {
    opacity: 0;
    transform: translateY(12px);
  }
</style>

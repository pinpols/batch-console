<template>
  <div v-if="visible" class="degradation-banner" role="status">
    <span class="degradation-banner__badge" aria-hidden="true">
      <WarningFilled :size="14" />
    </span>
    <div class="degradation-banner__text">
      <strong>{{ t('degradation.bannerHeadline') }}</strong>
      <span class="degradation-banner__msg">{{ t('degradation.bannerMessage') }}</span>
      <span v-for="src in localizedSources" :key="src" class="degradation-banner__chip">
        {{ src }}
      </span>
    </div>
    <AutoDismissBannerActions
      class="degradation-banner__actions"
      :countdown-text="t('degradation.autoClose', { seconds: secondsLeft })"
      :close-label="t('common.close')"
      @dismiss="dismissed = true"
    >
      <el-button
        v-if="canOpenStatusPage"
        size="small"
        type="warning"
        plain
        class="degradation-banner__status-link"
        @click="openStatusPage"
      >
        {{ t('degradation.viewStatusPage') }}
      </el-button>
    </AutoDismissBannerActions>
  </div>
</template>

<script setup lang="ts">
  /**
   * 降级模式全局横幅 — 由 useAppStore.degradation 驱动。
   *
   * BE Resilience4j circuit breaker fallback / fail-fast 触发时,响应头 X-Degraded-Source: <src> 透传降级源。
   * Interceptor 写进 store,本组件 reactive 展示。每 15s 清理 TTL(60s)过期的源,源全清空后
   * banner 自动隐藏(circuit closed 后流量恢复)。
   *
   * 桌面顶部(LayoutHeader 上方)+ 移动 MobileAppBar 下方共用本组件,与 MaintenanceBanner 同位置。
   */
  import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { TriangleAlert as WarningFilled } from '@lucide/vue'
  import { useAppStore } from '@/stores/app'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import AutoDismissBannerActions from './AutoDismissBannerActions.vue'

  const app = useAppStore()
  const route = useRoute()
  const router = useRouter()
  const { canOpenPath } = useRouteAccess()
  const { t, te } = useI18n({ useScope: 'global' })
  const dismissed = ref(false)
  const secondsLeft = ref(15)
  const visible = computed(() => app.isDegraded && !dismissed.value)
  const canOpenStatusPage = computed(() => canOpenPath('/system/status'))
  const localizedSources = computed(() =>
    app.activeDegradationSources.map((source) => {
      const sourceParts = source.split(/[-_.]/)
      const localizedSourceParts = sourceParts.map(
        (part) => part.charAt(0).toUpperCase() + part.slice(1),
      )
      const sourceKeySuffix = localizedSourceParts.join('')
      const key = `degradation.source${sourceKeySuffix}`
      return te(key) ? t(key) : source
    }),
  )

  function openStatusPage() {
    void router.push(route.path.startsWith('/m/') ? '/m/system/status' : '/system/status')
  }

  // 每 15s 清理过期源(TTL 60s,15s 间隔保证最长 75s 后隐藏 banner)
  let countdownTimer: ReturnType<typeof setInterval> | null = null
  let pruneTimer: ReturnType<typeof setInterval> | null = null
  function clearCountdown() {
    if (countdownTimer) clearInterval(countdownTimer)
    countdownTimer = null
  }

  function startCountdown() {
    clearCountdown()
    secondsLeft.value = 15
    dismissed.value = false
    countdownTimer = setInterval(() => {
      if (secondsLeft.value <= 1) {
        dismissed.value = true
        clearCountdown()
      } else {
        secondsLeft.value -= 1
      }
    }, 1000)
  }

  // 监听降级源集合变化：即使旧降级横幅已 15s 自动收起，新出现其它降级服务时仍会重新弹出提醒
  const activeSourceSignature = computed(() => [...app.activeDegradationSources].sort().join(','))
  watch(
    activeSourceSignature,
    (nextSig, prevSig) => {
      if (!nextSig) {
        clearCountdown()
        secondsLeft.value = 15
        dismissed.value = false
        return
      }
      const prevSet = new Set((prevSig ?? '').split(',').filter(Boolean))
      const hasNewSource = nextSig.split(',').some((src) => !prevSet.has(src))
      if (hasNewSource) {
        startCountdown()
      }
    },
    { immediate: true },
  )

  onMounted(() => {
    pruneTimer = setInterval(() => {
      app.pruneDegradationSources()
    }, 15_000)
  })
  onUnmounted(() => {
    clearCountdown()
    if (pruneTimer) clearInterval(pruneTimer)
  })
</script>

<style scoped>
  .degradation-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 40px;
    padding: 6px 14px;
    font-size: var(--font-size-xs);
    line-height: 1.45;
    background: color-mix(in srgb, var(--color-warning) 6%, var(--color-bg-card));
    color: var(--color-text-primary);
    border: 1px solid color-mix(in srgb, var(--color-warning) 26%, var(--color-border-light));
    border-radius: var(--radius-content);
    box-shadow: var(--shadow-surface);
  }
  .degradation-banner__badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: var(--radius-control);
    flex: none;
    color: var(--color-warning-text);
    background: color-mix(in srgb, var(--color-warning) 14%, transparent);
  }
  .degradation-banner__text {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 6px 8px;
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .degradation-banner__text strong {
    font-size: var(--font-size-sm);
    font-weight: 600;
    color: var(--color-text-primary);
    white-space: nowrap;
  }
  .degradation-banner__msg {
    color: var(--color-text-secondary);
    font-weight: 400;
  }
  .degradation-banner__chip {
    display: inline-block;
    padding: 1px 7px;
    border-radius: var(--radius-button);
    background: color-mix(in srgb, var(--color-warning) 12%, transparent);
    color: var(--color-warning-text);
    font-size: var(--font-size-xs);
    font-weight: 600;
  }
  .degradation-banner__actions :deep(.el-button:not(.auto-dismiss-actions__close)) {
    height: 26px;
    min-height: 26px;
    padding: 0 10px;
    font-size: var(--font-size-xs);
    font-weight: 500;
  }
  @media (max-width: 720px) {
    .degradation-banner {
      align-items: flex-start;
      flex-wrap: wrap;
      padding: 8px 12px;
    }
    .degradation-banner__actions {
      width: 100%;
      padding-left: 34px;
    }
  }
</style>

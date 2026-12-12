<template>
  <div v-if="visible" class="degradation-banner" role="status">
    <el-icon class="degradation-banner__icon">
      <WarningFilled />
    </el-icon>
    <div class="degradation-banner__text">
      <strong>{{ t('degradation.bannerHeadline') }}</strong>
      <span class="degradation-banner__msg">{{ t('degradation.bannerMessage') }}</span>
      <span v-for="src in localizedSources" :key="src" class="degradation-banner__chip">
        {{ src }}
      </span>
    </div>
    <el-button
      v-if="canOpenStatusPage"
      link
      size="small"
      type="warning"
      class="degradation-banner__status-link"
      @click="openStatusPage"
    >
      {{ t('degradation.viewStatusPage') }}
    </el-button>
    <AutoDismissBannerActions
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
    padding: 8px 16px;
    font-size: 13px;
    line-height: 1.4;
    background: color-mix(in srgb, var(--color-warning) 10%, var(--color-bg-card));
    color: var(--color-text-primary);
    border-bottom: 1px solid var(--color-warning);
  }
  .degradation-banner__icon {
    flex-shrink: 0;
    font-size: 18px;
    color: var(--color-warning);
  }
  .degradation-banner__text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .degradation-banner__msg {
    margin-left: 6px;
    font-weight: 400;
  }
  .degradation-banner__chip {
    display: inline-block;
    margin-left: 6px;
    padding: 1px 8px;
    border-radius: var(--radius-button);
    background: var(--color-fill-light);
    font-size: 11px;
    font-weight: 600;
  }
</style>

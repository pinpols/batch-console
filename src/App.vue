<template>
  <!-- ElConfigProvider 把 :locale 透传给所有 Element Plus 声明式组件
       (Pagination / DatePicker / Dialog 等内置文案);imperative API
       (ElMessageBox / ElMessage)由 main.ts use(ElementPlus, { locale }) 提供。 -->
  <!-- message duration 2200ms = 设计 #states Toast 规范 -->
  <ElConfigProvider :locale="elementLocale" :message="messageConfig">
    <RouteProgressBar />
    <FestiveOverlay v-if="activeFestival" :festival-id="activeFestival.id" :burst="burstEvent" />
    <GlobalTableTextPopover />
    <RouterView />
  </ElConfigProvider>
</template>

<script setup lang="ts">
  import { computed, defineAsyncComponent, h, onBeforeUnmount, onMounted, watch } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElConfigProvider, ElMessage } from 'element-plus'
  import RouteProgressBar from '@/components/common/RouteProgressBar.vue'
  import GlobalTableTextPopover from '@/components/table/GlobalTableTextPopover.vue'
  import { usePersonalizationSync } from '@/composables/usePersonalizationSync'
  import { applyTypographyToDocument } from '@/composables/useTypographyPreference'
  import { useResponsive } from '@/composables/useResponsive'
  import {
    ensureFestivalClockWatcher,
    hasFestivalGreetedThisYear,
    loadPlatformFestiveConfig,
    markFestivalGreetedThisYear,
    setLocalFestiveEnabled,
    triggerFestiveBurst,
    useFestivalAtmosphere,
  } from '@/composables/useFestivalAtmosphere'
  import { resolveElementPlusLocale } from '@/locales/elementPlus'
  import type { Locale } from '@/constants/locale'
  import { useAppStore } from '@/stores/app'
  import { useAuthStore } from '@/stores/auth'

  // 非节日日期完全不加载 Canvas 渲染模块，日常零额外开销
  const FestiveOverlay = defineAsyncComponent(
    () => import('@/components/common/FestiveOverlay.vue'),
  )

  usePersonalizationSync()
  applyTypographyToDocument()
  const { locale, t } = useI18n({ useScope: 'global' })
  const { isMobile } = useResponsive()
  const route = useRoute()
  const app = useAppStore()
  const auth = useAuthStore()

  // 维护期或离线状态页自动静默暂停节日氛围与问候，避免故障排查期出现违和动效
  const isFestiveSuppressed = computed(
    () =>
      app.maintenance.active ||
      route.name === 'maintenance' ||
      route.path === '/system/status' ||
      route.path === '/m/system/status',
  )

  const { activeFestival, burstEvent, previewFestivalId, tintEnabled } = useFestivalAtmosphere({
    isAdmin: () => auth.hasPermission('ROLE_ADMIN'),
    isSuppressed: () => isFestiveSuppressed.value,
  })

  let greetingTimer: ReturnType<typeof setTimeout> | null = null

  function syncFestiveAttribute(id: string | null, tint: boolean) {
    if (typeof document === 'undefined') return
    if (id) {
      document.documentElement.dataset.festive = id
      if (tint) {
        document.documentElement.dataset.festiveTint = '1'
      } else {
        delete document.documentElement.dataset.festiveTint
      }
    } else {
      delete document.documentElement.dataset.festive
      delete document.documentElement.dataset.festiveTint
    }
  }

  function maybeShowFirstGreeting() {
    const fest = activeFestival.value
    // 仅在已登录工作台、非登录页、非临时预览态触发当年首次轻问候
    if (!fest || previewFestivalId.value || route.name === 'login' || !auth.isLoggedIn) return
    const year = new Date().getFullYear()
    if (hasFestivalGreetedThisYear(fest.id, year)) return
    markFestivalGreetedThisYear(fest.id, year)
    const text = fest.isDoubleHoliday
      ? t('festival.greetings.doubleHoliday')
      : t(`festival.greetings.${fest.id}`)
    if (greetingTimer) clearTimeout(greetingTimer)
    const festivalTitle = t(`festival.names.${fest.id}`)
    const closeActionLabel = t('festival.firstGreetingAction')
    greetingTimer = setTimeout(() => {
      // 当年首次进入节日工作台时，由系统自动从底部轻柔喷洒一次欢迎彩屑（清明等庄重节日内部自动静默）
      if (typeof window !== 'undefined') {
        triggerFestiveBurst(window.innerWidth * 0.5, window.innerHeight * 0.96, fest.id)
      }
      const textNode = h('span', `${festivalTitle} · ${text}`)
      const closeBtn = h(
        'button',
        {
          type: 'button',
          style:
            'border:0;background:transparent;color:var(--color-primary);cursor:pointer;font-size:12px;padding:0',
          onClick: () => setLocalFestiveEnabled(false),
        },
        closeActionLabel,
      )
      const messageNode = h('span', { style: 'display:inline-flex;align-items:center;gap:10px' }, [
        textNode,
        closeBtn,
      ])
      ElMessage({
        type: 'info',
        plain: true,
        duration: 3200,
        grouping: true,
        message: messageNode,
      })
    }, 900)
  }

  watch(
    () => [activeFestival.value?.id ?? null, tintEnabled.value] as const,
    ([id, tint], prev) => {
      const prevId = prev?.[0] ?? null
      syncFestiveAttribute(id, tint)
      if (id && id !== prevId) {
        maybeShowFirstGreeting()
        // 切换预览不同节日时自动从底部轻喷一次入场氛围，无需用户手动点按钮
        if (previewFestivalId.value && typeof window !== 'undefined') {
          triggerFestiveBurst(window.innerWidth * 0.5, window.innerHeight * 0.96, id)
        }
      }
    },
    { immediate: true },
  )

  watch(
    () => [route.name, auth.isLoggedIn] as const,
    () => {
      if (activeFestival.value) maybeShowFirstGreeting()
    },
  )

  onMounted(() => {
    ensureFestivalClockWatcher()
    void loadPlatformFestiveConfig()
  })

  onBeforeUnmount(() => {
    if (greetingTimer) clearTimeout(greetingTimer)
    syncFestiveAttribute(null, false)
  })

  const elementLocale = computed(() => resolveElementPlusLocale(locale.value as Locale))
  // 桌面端放顶部居中并限制最多同时 3 条，避免遮挡底部吸底分页条及右下角提交区；
  // 移动端放顶部安全区下方并限制最多 2 条，避免遮挡底部 TabBar。
  const messageConfig = computed(() =>
    isMobile.value
      ? { duration: 2400, placement: 'top' as const, offset: 14, max: 2 }
      : { duration: 2600, placement: 'top' as const, offset: 16, max: 3 },
  )
</script>

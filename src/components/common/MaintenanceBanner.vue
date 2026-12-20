<template>
  <div v-if="app.maintenance.enabled" class="maintenance-banner" :class="toneClass" role="alert">
    <el-icon class="maintenance-banner__icon">
      <Warning />
    </el-icon>
    <div class="maintenance-banner__text">
      <strong>{{ headline }}</strong>
      <span v-if="startText" class="maintenance-banner__eta">· {{ startText }}</span>
      <span v-if="app.maintenance.message" class="maintenance-banner__msg">
        {{ app.maintenance.message }}
      </span>
      <span v-if="etaText" class="maintenance-banner__eta">· {{ etaText }}</span>
      <span v-if="app.maintenance.isStale" class="maintenance-banner__sync">
        · {{ t('maintenance.syncStale') }}
      </span>
      <!-- 受影响子系统 chip:有 affectedServices 列表时按 service 展示,否则不渲染(banner 走 message 兜底) -->
      <span
        v-for="svc in app.maintenance.affectedServices"
        :key="svc"
        class="maintenance-banner__svc"
      >
        {{ svc }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 维护模式全局横幅 — 由 useAppStore.maintenance 驱动。
   *
   * 桌面顶部(LayoutHeader 上方)+ 移动端 MobileAppBar 下方共用本组件。enabled=false 时
   * 整个组件不渲染(v-if),零成本。
   */
  import { computed, onUnmounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { TriangleAlert as Warning } from '@lucide/vue'
  import { useAppStore } from '@/stores/app'

  const app = useAppStore()
  const { t } = useI18n({ useScope: 'global' })

  const toneClass = computed(() => {
    if (!app.maintenance.active) return 'maintenance-banner--scheduled'
    if (app.maintenance.adminBypass) return 'maintenance-banner--admin'
    return app.maintenance.readOnly ? 'maintenance-banner--readonly' : 'maintenance-banner--blocked'
  })

  const headline = computed(() => {
    if (!app.maintenance.active) return t('maintenance.bannerScheduled')
    if (app.maintenance.adminBypass) return t('maintenance.bannerAdminBypass')
    return app.maintenance.readOnly
      ? t('maintenance.bannerReadonly')
      : t('maintenance.bannerBlocked')
  })

  // ETA 倒计时仅在维护模式启用时启动，避免常态下产生无效定时器
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | null = null
  function clearTicker() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }
  watch(
    () => app.maintenance.enabled,
    (enabled) => {
      clearTicker()
      if (!enabled) return
      now.value = Date.now()
      timer = setInterval(() => {
        now.value = Date.now()
      }, 15_000)
    },
    { immediate: true },
  )
  onUnmounted(clearTicker)

  const etaText = computed(() => {
    const eta = app.maintenance.etaAt
    if (!eta) return ''
    const etaDate = new Date(eta)
    const target = etaDate.getTime()
    if (Number.isNaN(target)) return ''
    const diffMs = target - now.value
    if (diffMs <= 0) return t('maintenance.etaPast')
    const mins = Math.round(diffMs / 60_000)
    if (mins < 60) return t('maintenance.etaInMinutes', { n: mins })
    const hours = Math.round(mins / 60)
    return t('maintenance.etaInHours', { n: hours })
  })

  const startText = computed(() => {
    if (app.maintenance.active || !app.maintenance.startsAt) return ''
    const startsAtDate = new Date(app.maintenance.startsAt)
    const target = startsAtDate.getTime()
    if (Number.isNaN(target)) return ''
    const diffMs = target - now.value
    if (diffMs <= 0) return t('maintenance.startImminent')
    const mins = Math.ceil(diffMs / 60_000)
    if (mins < 60) return t('maintenance.startsInMinutes', { n: mins })
    const hoursUntilStart = Math.ceil(mins / 60)
    return t('maintenance.startsInHours', { n: hoursUntilStart })
  })
</script>

<style scoped>
  .maintenance-banner {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 14px;
    font-size: var(--font-size-sm);
    line-height: 1.45;
    border: 1px solid transparent;
    border-radius: var(--radius-content);
    box-shadow: var(--shadow-surface);
  }
  .maintenance-banner--blocked {
    background: var(--color-danger-light);
    color: var(--color-danger-text);
    border-bottom-color: color-mix(in srgb, var(--color-danger) 24%, transparent);
  }
  .maintenance-banner--readonly {
    background: var(--color-warning-light);
    color: var(--color-warning-text);
    border-bottom-color: color-mix(in srgb, var(--color-warning) 26%, transparent);
  }
  .maintenance-banner--admin {
    background: var(--color-info-light);
    color: var(--color-primary-text);
    border-bottom-color: color-mix(in srgb, var(--color-primary) 24%, transparent);
  }
  .maintenance-banner--scheduled {
    background: var(--color-info-light);
    color: var(--color-primary-text);
    border-bottom-color: color-mix(in srgb, var(--color-primary) 24%, transparent);
  }
  .maintenance-banner__svc {
    display: inline-block;
    margin-left: 6px;
    padding: 1px 8px;
    border-radius: var(--radius-pill);
    background: color-mix(in srgb, var(--color-bg-card) 68%, transparent);
    border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
    font-size: var(--font-size-xs);
    font-weight: 600;
  }
  .maintenance-banner__icon {
    flex-shrink: 0;
    font-size: 18px;
  }
  .maintenance-banner__text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .maintenance-banner__msg {
    margin-left: 6px;
    font-weight: 400;
  }
  .maintenance-banner__eta {
    margin-left: 6px;
    font-variant-numeric: tabular-nums;
  }
  .maintenance-banner__sync {
    margin-left: 6px;
    font-weight: 600;
  }
</style>

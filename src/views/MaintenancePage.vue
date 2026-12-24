<template>
  <div class="maintenance-page">
    <div class="maintenance-page__inner">
      <OtterMascot mood="maintenance" :size="96" motion="enter" class="maintenance-page__mascot" />
      <h1 class="maintenance-page__title">{{ t('maintenance.pageTitle') }}</h1>
      <p class="maintenance-page__msg">
        {{ app.maintenance.message || t('maintenance.pageMessageFallback') }}
      </p>
      <p v-if="etaText" class="maintenance-page__eta">{{ etaText }}</p>
      <!-- affectedServices:运维列出哪些子系统不可用;空 list = 整站,不渲染列表只走 message 兜底 -->
      <div v-if="app.maintenance.affectedServices.length > 0" class="maintenance-page__services">
        <div class="maintenance-page__services-title">
          {{ t('maintenance.pageAffectedTitle') }}
        </div>
        <div class="maintenance-page__services-list">
          <span
            v-for="svc in app.maintenance.affectedServices"
            :key="svc"
            class="maintenance-page__svc"
          >
            {{ svc }}
          </span>
        </div>
      </div>
      <p class="maintenance-page__hint">{{ t('maintenance.pageHint') }}</p>
      <p class="maintenance-page__contact">{{ t('maintenance.pageContact') }}</p>
      <el-button
        type="primary"
        :icon="Refresh"
        :loading="checking"
        class="maintenance-page__retry"
        @click="checkNow"
      >
        {{ t('maintenance.pageRetry') }}
      </el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * 维护降级页 — 路由级 fallback。
   *
   * 用 useMaintenancePolling 轮询(useAppStore.maintenance.active 变 false 时 watch 触发 redirect)
   * + 手动「立即重试」按钮兜底。本页本身不调用业务接口,避免被维护期 503 反复拒绝。
   */
  import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
  import { useRouter, useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh } from '@lucide/vue'
  import OtterMascot from '@/components/common/OtterMascot.vue'
  import { useAppStore } from '@/stores/app'
  import { getMaintenanceStatus } from '@/api/system.maintenance'
  import { useMaintenancePolling } from '@/composables/useMaintenancePolling'

  const app = useAppStore()
  const router = useRouter()
  const route = useRoute()
  const { t } = useI18n({ useScope: 'global' })

  useMaintenancePolling()

  const checking = ref(false)
  const now = ref(Date.now())
  let nowTimer: ReturnType<typeof setInterval> | null = null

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
    const estimatedHours = Math.round(mins / 60)
    return t('maintenance.etaInHours', { n: estimatedHours })
  })

  async function checkNow() {
    checking.value = true
    try {
      const s = await getMaintenanceStatus()
      const maintenanceUpdate = {
        ...s,
        lastSyncedAt: new Date().toISOString(),
        syncError: null,
        isStale: false,
      }
      app.setMaintenance(maintenanceUpdate)
      // 若进入本页时 active 原本就是 false（例如误入或恢复前已重置），watch 不会触发，需主动回跳
      if (!s.active) {
        const back = (route.query.redirect as string) || '/'
        void router.replace(back)
      }
    } finally {
      checking.value = false
    }
  }

  // 退出维护期自动跳回原路径(redirect query)或首页
  watch(
    () => app.maintenance.active,
    (active) => {
      if (!active) {
        const back = (route.query.redirect as string) || '/'
        router.replace(back)
      }
    },
  )

  onMounted(() => {
    nowTimer = setInterval(() => {
      now.value = Date.now()
    }, 60_000)
  })
  onUnmounted(() => {
    if (nowTimer) clearInterval(nowTimer)
  })
</script>

<style scoped>
  .maintenance-page {
    display: grid;
    place-items: center;
    min-height: 100vh;
    min-height: 100dvh;
    padding: 24px;
    background: var(--color-bg-canvas);
  }
  .maintenance-page__inner {
    width: min(100%, 480px);
    min-width: 0;
    text-align: center;
    padding: 40px 32px;
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    box-shadow: var(--shadow-card);
  }
  .maintenance-page__mascot {
    margin-bottom: 4px;
  }
  .maintenance-page__title {
    margin: 16px 0 8px;
    font-size: 22px;
    font-weight: 700;
  }
  .maintenance-page__msg {
    margin: 8px 0;
    font-size: 15px;
    color: var(--color-text-secondary);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .maintenance-page__eta {
    margin: 6px 0;
    font-size: var(--font-size-md);
    color: var(--color-warning-text);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .maintenance-page__services {
    margin: 16px 0 8px;
    padding: 12px;
    background: var(--color-bg-subtle);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    text-align: left;
  }
  .maintenance-page__services-title {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-secondary);
    margin-bottom: 6px;
  }
  .maintenance-page__services-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .maintenance-page__svc {
    display: inline-block;
    max-width: 100%;
    overflow-wrap: anywhere;
    padding: 2px 10px;
    border-radius: var(--radius-pill);
    background: var(--color-danger-light);
    color: var(--color-danger-text);
    font-size: var(--font-size-xs);
    font-weight: 600;
  }
  .maintenance-page__hint,
  .maintenance-page__contact {
    margin: 4px 0;
    font-size: 12px;
    color: var(--color-text-tertiary);
  }
  .maintenance-page__retry {
    margin-top: 20px;
  }

  @media (max-width: 480px) {
    .maintenance-page {
      padding: calc(16px + env(safe-area-inset-top, 0px)) 16px
        calc(16px + env(safe-area-inset-bottom, 0px));
    }

    .maintenance-page__inner {
      padding: 28px 20px;
      border-radius: 20px;
    }

    .maintenance-page__retry {
      width: 100%;
    }
  }
</style>

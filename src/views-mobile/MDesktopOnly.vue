<template>
  <div class="m-page m-desktop-only">
    <div class="m-card m-desktop-only__panel">
      <div class="m-desktop-only__icon" aria-hidden="true">
        <MonitorSmartphone :size="26" />
      </div>
      <h1>{{ t('mobile.desktopOnly.title') }}</h1>
      <p>{{ t('mobile.desktopOnly.description') }}</p>
      <div class="m-desktop-only__actions">
        <button type="button" class="m-btn m-btn--primary" @click="openDesktop">
          {{ t('mobile.desktopOnly.openDesktop') }}
        </button>
        <button type="button" class="m-btn" @click="goMobileHome">
          {{ t('mobile.desktopOnly.backHome') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { MonitorSmartphone } from '@lucide/vue'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const redirectPath = computed(() => {
    const raw = route.query.redirect
    return typeof raw === 'string' && raw.startsWith('/') ? raw : '/'
  })

  function openDesktop() {
    void router.push({ path: redirectPath.value, query: { desktop: '1' } })
  }

  function goMobileHome() {
    void router.push('/m/ops/summary')
  }
</script>

<style scoped>
  .m-desktop-only {
    min-height: 100%;
    display: grid;
    place-items: center;
    padding: 32px 18px;
  }

  .m-desktop-only__panel {
    width: 100%;
    display: grid;
    justify-items: center;
    text-align: center;
    gap: 12px;
    padding: 28px 22px;
    border-radius: 20px;
  }

  .m-desktop-only__icon {
    width: 56px;
    height: 56px;
    display: grid;
    place-items: center;
    border-radius: 16px;
    color: var(--ios-blue);
    background: color-mix(in srgb, var(--ios-blue) 12%, transparent);
  }

  .m-desktop-only h1 {
    margin: 4px 0 0;
    color: var(--ios-label-primary);
    font-size: 19px;
    font-weight: 700;
  }

  .m-desktop-only p {
    margin: 0;
    color: var(--ios-label-secondary);
    font-size: 13.5px;
    line-height: 1.6;
  }

  .m-desktop-only__actions {
    width: 100%;
    display: grid;
    gap: 10px;
    margin-top: 8px;
  }

  .m-desktop-only__actions .m-btn {
    width: 100%;
    min-height: 44px;
  }
</style>

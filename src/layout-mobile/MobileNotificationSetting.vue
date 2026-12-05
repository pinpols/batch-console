<template>
  <button
    type="button"
    class="mobile-appbar__row mobile-appbar__row--clickable"
    :disabled="busy || !username || !tenantId"
    @click="toggle"
  >
    <span class="push-label"
      ><Bell :size="18" aria-hidden="true" />{{ t('mobile.appBar.notifications') }}</span
    >
    <span>{{ t(`mobile.appBar.pushState.${state}`) }}</span>
  </button>
  <p v-if="hint" class="push-hint" role="status">{{ t(`mobile.appBar.pushHint.${hint}`) }}</p>
</template>

<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { Bell } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import {
    isPushSubscribed,
    isPushSupported,
    requestPushPermission,
    unsubscribePush,
  } from '@/composables/useWebPush'
  const props = defineProps<{ tenantId: string; username: string }>()
  const { t } = useI18n({ useScope: 'global' })
  const key = `${STORAGE_KEYS.devicePushBinding}:${JSON.stringify([props.tenantId, props.username])}`
  const state = ref<'off' | 'on' | 'denied' | 'unsupported'>('off')
  const hint = ref('')
  const busy = ref(true)
  onMounted(async () => {
    try {
      if (!isPushSupported()) state.value = 'unsupported'
      else if (Notification.permission === 'denied') state.value = 'denied'
      else if (
        Notification.permission === 'granted' &&
        localStorage.getItem(key) &&
        (await isPushSubscribed())
      )
        state.value = 'on'
    } catch {
      hint.value = 'error'
    } finally {
      busy.value = false
    }
  })
  async function toggle() {
    if (busy.value) return
    if (!isPushSupported() || Notification.permission === 'denied') {
      state.value = isPushSupported() ? 'denied' : 'unsupported'
      hint.value = state.value
      return
    }
    busy.value = true
    hint.value = ''
    try {
      if (state.value === 'on') {
        await unsubscribePush()
        localStorage.removeItem(key)
        state.value = 'off'
      } else {
        const result = await requestPushPermission()
        if (result === 'granted') {
          localStorage.setItem(key, '1')
          state.value = 'on'
        } else {
          if (result === 'denied') state.value = 'denied'
          hint.value = result
        }
      }
    } catch {
      hint.value = 'error'
    } finally {
      busy.value = false
    }
  }
</script>

<style scoped>
  .push-label {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .push-hint {
    margin: 0 12px 8px;
    color: var(--ios-label-secondary);
    font-size: 13px;
  }
</style>

<template>
  <button
    type="button"
    class="push-row"
    :disabled="writesFrozen || busy || !username || !tenantId"
    @click="toggle"
  >
    <span class="push-row__key">
      <Bell :size="16" class="push-row__icon" aria-hidden="true" />
      <span>{{ t('mobile.appBar.notifications') }}</span>
    </span>
    <span
      class="push-row__pill"
      :class="{
        'push-row__pill--on': state === 'on',
        'push-row__pill--muted': state === 'denied' || state === 'unsupported',
      }"
    >
      {{ t(`mobile.appBar.pushState.${state}`) }}
    </span>
  </button>
  <p v-if="hint" class="push-hint" role="status">{{ t(`mobile.appBar.pushHint.${hint}`) }}</p>
</template>

<script setup lang="ts">
  import { onMounted, ref } from 'vue'
  import { Bell } from '@lucide/vue'
  import { useI18n } from 'vue-i18n'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import { STORAGE_KEYS } from '@/constants/storageKeys'
  import {
    isPushSubscribed,
    isPushSupported,
    requestPushPermission,
    unsubscribePush,
  } from '@/composables/useWebPush'
  const props = defineProps<{ tenantId: string; username: string }>()
  const { t } = useI18n({ useScope: 'global' })
  const { writesFrozen } = useWriteAvailability()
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
  .push-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 40px;
    padding: 4px 8px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--color-text-primary);
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .push-row:hover,
  .push-row:active {
    background: var(--color-bg-subtle);
  }

  .push-row:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .push-row__key {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex: 0 0 auto;
    white-space: nowrap;
    color: var(--color-text-primary);
    font-weight: 500;
  }

  .push-row__icon {
    flex-shrink: 0;
    color: var(--color-text-secondary);
  }

  .push-row__pill {
    padding: 2px 9px;
    border-radius: var(--m-radius-pill, 999px);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
  }

  .push-row__pill--on {
    background: color-mix(in srgb, var(--ios-blue) 14%, transparent);
    color: var(--ios-blue);
  }

  .push-row__pill--muted {
    color: var(--color-text-tertiary);
  }

  .push-hint {
    margin: 2px 8px 6px;
    padding: 6px 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--ios-orange) 10%, transparent);
    color: var(--color-text-secondary);
    font-size: 11.5px;
    line-height: 1.45;
  }
</style>

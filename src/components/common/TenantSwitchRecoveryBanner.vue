<template>
  <div v-if="errorInfo" class="tenant-recovery-banner" role="alert">
    <span class="tenant-recovery-banner__text">
      {{ t('nav.switchTenantRecoveryBanner', { tenant: errorInfo.targetTenantId }) }}
    </span>
    <div class="tenant-recovery-banner__actions">
      <button
        type="button"
        class="tenant-recovery-banner__btn tenant-recovery-banner__btn--primary"
        :disabled="tenant.tenantSwitching"
        @click="onRetry"
      >
        {{ t('nav.switchTenantRetryAuth') }}
      </button>
      <button
        v-if="errorInfo.previousTenantId"
        type="button"
        class="tenant-recovery-banner__btn"
        :disabled="tenant.tenantSwitching"
        @click="onRevert"
      >
        {{ t('nav.switchTenantRevert', { tenant: errorInfo.previousTenantId }) }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantSwitch } from '@/composables/useTenantSwitch'

  const { t } = useI18n({ useScope: 'global' })
  const tenant = useTenantStore()
  const { retryTenantSwitchAuth, revertTenantSwitch } = useTenantSwitch()
  const errorInfo = computed(() => tenant.tenantSwitchError)

  function onRetry() {
    void retryTenantSwitchAuth()
  }

  function onRevert() {
    void revertTenantSwitch()
  }
</script>

<style scoped>
  .tenant-recovery-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-sm);
    padding: 8px 14px;
    background: color-mix(in srgb, var(--color-warning) 12%, var(--color-bg-card));
    border-bottom: 1px solid color-mix(in srgb, var(--color-warning) 28%, transparent);
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
  }

  .tenant-recovery-banner__text {
    flex: 1 1 200px;
    line-height: 1.4;
  }

  .tenant-recovery-banner__actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .tenant-recovery-banner__btn {
    padding: 4px 10px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--color-border);
    background: var(--color-bg-card);
    color: var(--color-text-primary);
    font-size: var(--font-size-xs);
    cursor: pointer;
  }

  .tenant-recovery-banner__btn--primary {
    border-color: color-mix(in srgb, var(--color-primary) 40%, transparent);
    background: color-mix(in srgb, var(--color-primary) 14%, var(--color-bg-card));
    color: var(--color-primary-text);
    font-weight: 500;
  }

  .tenant-recovery-banner__btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
</style>

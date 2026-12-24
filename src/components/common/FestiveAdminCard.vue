<template>
  <section class="festive-admin-card" aria-labelledby="festive-admin-title">
    <div class="festive-admin-card__head">
      <div>
        <h3 id="festive-admin-title" class="festive-admin-card__title">
          {{ t('festival.adminCardTitle') }}
        </h3>
        <p class="festive-admin-card__desc">{{ t('festival.adminCardDesc') }}</p>
      </div>
      <el-switch
        :model-value="serverConfig.enabled"
        :loading="saving"
        :disabled="saving || app.writesFrozen"
        :aria-label="t('festival.adminSwitchLabel')"
        @change="onToggle"
      />
    </div>
    <div class="festive-admin-card__meta">
      <span class="festive-admin-card__state" :class="{ 'is-on': serverConfig.enabled }">
        {{
          serverConfig.enabled ? t('festival.adminEnabledState') : t('festival.adminDisabledState')
        }}
      </span>
      <span v-if="updatedMeta" class="festive-admin-card__updated">{{ updatedMeta }}</span>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { useAppStore } from '@/stores/app'
  import { useFestivalAtmosphere } from '@/composables/useFestivalAtmosphere'
  import { fmtDatetime } from '@/utils/datetime'

  const { t } = useI18n({ useScope: 'global' })
  const app = useAppStore()
  const { serverConfig, loadPlatformFestiveConfig, savePlatformFestiveConfig } =
    useFestivalAtmosphere()
  const saving = ref(false)

  const updatedMeta = computed(() => {
    if (!serverConfig.value.updatedAt) return ''
    return t('festival.adminUpdatedMeta', {
      by: serverConfig.value.updatedBy || 'system',
      at: fmtDatetime(serverConfig.value.updatedAt),
    })
  })

  function isWriteFrozenError(err: unknown): boolean {
    return (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === 'ERR_MAINTENANCE_WRITE_FROZEN'
    )
  }

  async function onToggle(val: string | number | boolean) {
    if (saving.value || app.writesFrozen) return
    const next = Boolean(val)
    saving.value = true
    try {
      await savePlatformFestiveConfig(next)
      ElMessage.success(next ? t('festival.adminSavedEnabled') : t('festival.adminSavedDisabled'))
    } catch (err) {
      if (!isWriteFrozenError(err)) {
        ElMessage.error(t('festival.adminSaveFailed'))
        // 超时或结果未知时主动回源核实服务端真实状态，避免本地显示与后端漂移
        void loadPlatformFestiveConfig(true)
      }
    } finally {
      saving.value = false
    }
  }

  onMounted(() => {
    void loadPlatformFestiveConfig(true)
  })
</script>

<style scoped>
  .festive-admin-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: var(--space-md);
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
  }

  .festive-admin-card__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
  }

  .festive-admin-card__title {
    margin: 0 0 4px;
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .festive-admin-card__desc {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  .festive-admin-card__meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .festive-admin-card__state.is-on {
    color: var(--color-success-text);
  }
</style>

<template>
  <el-dialog
    v-model="konamiModalOpen"
    width="440px"
    align-center
    append-to-body
    class="easter-egg-dialog"
    :aria-label="t('easterEgg.modalTitle')"
  >
    <template #header>
      <div class="easter-egg__head">
        <BatchMark :size="32" />
        <div class="easter-egg__head-text">
          <div class="easter-egg__title">{{ t('easterEgg.modalTitle') }}</div>
          <div class="easter-egg__subtitle">{{ t('easterEgg.modalSubtitle') }}</div>
        </div>
      </div>
    </template>

    <div class="easter-egg__body">
      <div class="easter-egg__fortune">
        <div class="easter-egg__fortune-label">{{ t('easterEgg.fortuneLabel') }}</div>
        <p class="easter-egg__fortune-text">{{ currentFortune.text }}</p>
      </div>

      <div class="easter-egg__stats">
        <div class="easter-egg__stat">
          <span class="easter-egg__stat-val">3</span>
          <span class="easter-egg__stat-key">{{ t('easterEgg.statLanes') }}</span>
        </div>
        <div class="easter-egg__stat">
          <span class="easter-egg__stat-val">4</span>
          <span class="easter-egg__stat-key">{{ t('easterEgg.statAccents') }}</span>
        </div>
        <div class="easter-egg__stat">
          <span class="easter-egg__stat-val">100%</span>
          <span class="easter-egg__stat-key">{{ t('easterEgg.statSlaWish') }}</span>
        </div>
      </div>

      <p v-if="ambientHint" class="easter-egg__ambient">{{ ambientHint }}</p>
    </div>

    <template #footer>
      <div class="easter-egg__footer">
        <el-button text @click="rollFortune">{{ t('easterEgg.btnNextFortune') }}</el-button>
        <el-button type="primary" @click="konamiModalOpen = false">
          {{ t('easterEgg.btnBackToOps') }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import BatchMark from '@/components/common/BatchMark.vue'
  import {
    konamiModalOpen,
    pickOpsFortune,
    resolveAmbientCareHint,
  } from '@/composables/useEasterEggs'

  const { t } = useI18n({ useScope: 'global' })
  const currentFortune = ref(pickOpsFortune(t))
  const ambientHint = computed(() => resolveAmbientCareHint(t))

  function rollFortune() {
    currentFortune.value = pickOpsFortune(t, currentFortune.value.index)
  }

  watch(konamiModalOpen, (opened) => {
    if (opened) rollFortune()
  })
</script>

<style scoped>
  .easter-egg__head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .easter-egg__head-text {
    min-width: 0;
  }

  .easter-egg__title {
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .easter-egg__subtitle {
    margin-top: 2px;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .easter-egg__body {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .easter-egg__fortune {
    padding: 12px 14px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-primary) 28%, var(--color-border-light));
    background: color-mix(in srgb, var(--color-primary-soft) 72%, var(--color-bg-card));
  }

  .easter-egg__fortune-label {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-primary-text);
    margin-bottom: 4px;
  }

  .easter-egg__fortune-text {
    margin: 0;
    font-size: var(--font-size-sm);
    line-height: 1.55;
    color: var(--color-text-primary);
  }

  .easter-egg__stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .easter-egg__stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 10px 8px;
    border-radius: var(--radius-control);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
  }

  .easter-egg__stat-val {
    font-family: var(--font-mono);
    font-size: var(--font-size-md);
    font-weight: 700;
    color: var(--color-text-primary);
  }

  .easter-egg__stat-key {
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .easter-egg__ambient {
    margin: 0;
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    text-align: center;
  }

  .easter-egg__footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
  }
</style>

<template>
  <div class="not-found">
    <div class="not-found__content">
      <OtterMascot mood="empty" :size="96" motion="enter" class="not-found__mascot" />
      <h1 class="not-found__code">404</h1>
      <p class="not-found__message">{{ t('notFound.title') }}</p>
      <p class="not-found__hint">{{ t('notFound.hint') }}</p>
      <el-button type="primary" @click="goHome">{{ t('notFound.backHome') }}</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import OtterMascot from '@/components/common/OtterMascot.vue'

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()

  function goHome() {
    router.push('/')
  }
</script>

<style scoped>
  .not-found {
    display: grid;
    place-items: center;
    min-height: 100vh;
    min-height: 100dvh;
    padding: 24px;
    background: var(--color-bg-canvas);
    text-align: center;
  }

  .not-found__content {
    width: min(100%, 440px);
    padding: 40px 32px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-card);
  }

  .not-found__mascot {
    margin-bottom: 10px;
  }

  .not-found__code {
    font-family: var(--font-mono);
    font-size: 64px;
    font-weight: 700;
    color: var(--color-primary-text);
    margin: 0 0 8px;
    line-height: 1;
  }

  .not-found__message {
    font-size: var(--font-size-xl);
    font-weight: 600;
    color: var(--color-text-primary);
    margin: 0 0 8px;
  }

  .not-found__hint {
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
    line-height: 1.5;
    margin: 0 0 24px;
  }
</style>

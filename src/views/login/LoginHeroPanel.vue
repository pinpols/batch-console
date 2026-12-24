<template>
  <aside class="login-hero">
    <LoginFestiveBackdrop :festival="festival" placement="hero" />
    <div class="login-brand">
      <div class="login-brand__mark-wrap">
        <BatchMark class="login-brand__logo" :size="40" :show-festive-pin="false" />
        <span v-if="festival" class="login-brand__festive-pin" aria-hidden="true">
          <FestiveIcon :festival-id="festival.id" :size="10" />
        </span>
      </div>
      <div>
        <div class="login-brand__name">{{ t('nav.appTitle') }}</div>
        <div class="login-brand__desc">{{ t('login.appDesc') }}</div>
      </div>
    </div>

    <div class="login-hero__body">
      <div v-if="festival" class="login-hero__festive-pill">
        <FestiveIcon :festival-id="festival.id" :size="15" />
        <span class="login-hero__festive-name">{{ t(`festival.names.${festival.id}`) }}</span>
        <span class="login-hero__festive-sep" aria-hidden="true">·</span>
        <span class="login-hero__festive-greeting">{{ festiveGreeting }}</span>
      </div>
      <h1 class="login-hero__title">{{ t('login.heroTitle') }}</h1>
      <p class="login-hero__desc">{{ t('login.heroDesc') }}</p>
    </div>

    <div class="login-hero__visual" :class="{ 'is-festive': Boolean(festival) }" aria-hidden="true">
      <img :src="heroVisualSrc" alt="" />
      <div v-if="festival" class="login-hero__visual-tint" />
      <div v-if="festival" class="login-hero__visual-badge">
        <FestiveIcon :festival-id="festival.id" :size="13" />
        <span>{{ t(`festival.names.${festival.id}`) }}</span>
      </div>
    </div>

    <div class="login-hero__foot">© 2026 OtterFlow Console · v{{ appVersion }}</div>
  </aside>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import BatchMark from '@/components/common/BatchMark.vue'
  import FestiveIcon from '@/components/common/FestiveIcon.vue'
  import LoginFestiveBackdrop from '@/components/common/LoginFestiveBackdrop.vue'
  import type { ActiveFestival } from '@/utils/chineseFestivals'

  defineProps<{
    festival: ActiveFestival | null
    festiveGreeting: string
    heroVisualSrc: string
    appVersion: string
  }>()

  const { t } = useI18n({ useScope: 'global' })
</script>

<style scoped>
  .login-hero {
    position: relative;
    overflow: hidden;
    flex: 1 1 58%;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    padding: clamp(28px, 4.5dvh, 48px) clamp(36px, 4.5vw, 72px) 24px;
    min-width: 0;
  }

  .login-hero > :not(.login-festive-hero) {
    position: relative;
    z-index: 1;
  }

  .login-brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 32px;
  }

  .login-brand__logo {
    box-shadow: 0 3px 10px color-mix(in srgb, var(--color-brand-mark-bg) 8%, transparent);
  }

  .login-brand__name {
    font-size: 15px;
    font-weight: 700;
    color: var(--color-text-primary);
    letter-spacing: -0.01em;
  }

  .login-brand__desc {
    font-size: 12px;
    color: var(--color-text-tertiary);
    margin-top: 1px;
  }

  .login-hero__body {
    max-width: 640px;
    margin-top: auto;
    padding-top: clamp(16px, 3dvh, 40px);
  }

  .login-hero__title {
    margin: 0 0 14px;
    font-size: clamp(22px, 2.2vw, 32px);
    font-weight: 700;
    line-height: 1.36;
    color: var(--color-text-primary);
    letter-spacing: 0;
    white-space: pre-line;
  }

  .login-hero__desc {
    margin: 0 0 clamp(20px, 3.2dvh, 32px);
    font-size: var(--font-size-md);
    line-height: 1.7;
    color: var(--color-text-secondary);
  }

  .login-hero__visual {
    position: relative;
    width: min(100%, 760px, 72dvh);
    aspect-ratio: 2 / 1;
    margin-top: clamp(8px, 1.6dvh, 20px);
    margin-bottom: auto;
    overflow: hidden;
    border: 1px solid color-mix(in srgb, var(--color-primary) 24%, var(--color-border));
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
    box-shadow: var(--shadow-card);
  }

  .login-hero__visual img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    opacity: 0.94;
  }

  .login-hero__foot {
    margin-top: auto;
    padding-top: 16px;
    font-size: 12px;
    color: var(--color-text-tertiary);
    font-variant-numeric: tabular-nums;
  }

  @media (max-height: 760px) {
    .login-hero__visual {
      width: min(100%, 560px);
    }
  }

  @media (max-width: 1024px) {
    .login-hero {
      padding: 24px 28px;
    }

    .login-hero__visual {
      width: min(100%, 520px);
    }
  }

  @media (max-width: 820px) {
    .login-hero {
      display: none;
    }
  }
</style>

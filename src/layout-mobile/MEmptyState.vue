<template>
  <div
    class="m-empty-state"
    :class="[`m-empty-state--${tone}`, { 'm-empty-state--compact': compact }]"
    :role="tone === 'error' ? 'alert' : 'status'"
  >
    <div class="m-empty-state__icon" aria-hidden="true">
      <el-icon :size="compact ? 22 : 28">
        <AlertCircle v-if="tone === 'error'" />
        <SearchX v-else-if="tone === 'search'" />
        <Inbox v-else />
      </el-icon>
    </div>
    <div class="m-empty-state__title">{{ title }}</div>
    <p v-if="description" class="m-empty-state__desc">{{ description }}</p>
    <div
      v-if="primaryActionLabel || secondaryActionLabel || $slots.actions"
      class="m-empty-state__actions"
    >
      <slot name="actions">
        <button
          v-if="primaryActionLabel"
          type="button"
          class="m-btn m-btn--primary m-empty-state__btn"
          :disabled="loading"
          @click="emit('primary')"
        >
          {{ primaryActionLabel }}
        </button>
        <button
          v-if="secondaryActionLabel"
          type="button"
          class="m-btn m-empty-state__btn"
          :disabled="loading"
          @click="emit('secondary')"
        >
          {{ secondaryActionLabel }}
        </button>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { AlertCircle, Inbox, SearchX } from '@lucide/vue'

  withDefaults(
    defineProps<{
      title: string
      description?: string
      tone?: 'empty' | 'search' | 'error'
      primaryActionLabel?: string
      secondaryActionLabel?: string
      loading?: boolean
      compact?: boolean
    }>(),
    {
      description: '',
      tone: 'empty',
      primaryActionLabel: '',
      secondaryActionLabel: '',
      loading: false,
      compact: false,
    },
  )

  const emit = defineEmits<{
    primary: []
    secondary: []
  }>()
</script>

<style scoped>
  .m-empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    gap: 8px;
    padding: 32px 20px;
    border-radius: var(--m-radius-lg, 16px);
    border: 1px solid var(--m-border);
    background: var(--ios-bg-elevated);
    box-shadow: var(--m-card-shadow);
    animation: m-empty-in 0.2s ease 0.08s both;
  }

  .m-empty-state--compact {
    padding: 18px 16px;
    border-radius: var(--m-radius-md, 12px);
    box-shadow: none;
    background: var(--ios-fill-quaternary);
  }

  .m-empty-state__icon {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: 14px;
    background: var(--ios-fill-tertiary);
    color: var(--ios-label-secondary);
  }

  .m-empty-state--compact .m-empty-state__icon {
    width: 38px;
    height: 38px;
    border-radius: 12px;
  }

  .m-empty-state--error .m-empty-state__icon {
    background: color-mix(in srgb, var(--ios-red) 12%, transparent);
    color: var(--ios-red);
  }

  .m-empty-state--search .m-empty-state__icon {
    background: color-mix(in srgb, var(--ios-blue) 10%, transparent);
    color: var(--ios-blue);
  }

  .m-empty-state__title {
    font-size: var(--m-text-md, 15px);
    font-weight: 600;
    color: var(--ios-label-primary);
    line-height: 1.35;
  }

  .m-empty-state__desc {
    margin: 0;
    max-width: 280px;
    font-size: 13px;
    color: var(--ios-label-secondary);
    line-height: 1.45;
  }

  .m-empty-state__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-top: 6px;
    width: 100%;
  }

  .m-empty-state__btn {
    flex: 0 1 auto;
    min-width: 116px;
    min-height: var(--m-touch-primary, 44px);
    padding: 0 18px;
  }
</style>

<template>
  <el-popover
    v-if="festival"
    v-model:visible="popoverVisible"
    placement="bottom-end"
    :width="244"
    trigger="click"
    popper-class="festive-badge-popper"
  >
    <template #reference>
      <el-tooltip :content="tooltipText" placement="bottom" :show-after="220" :trigger-keys="[]">
        <button
          ref="btnRef"
          type="button"
          class="festive-badge"
          :class="{ 'festive-badge--compact': compact }"
          :aria-label="t('festival.badgeAria', { name: festivalName })"
          @click="onBadgeClick"
        >
          <FestiveIcon :festival-id="festival.id" :size="15" class="festive-badge__svg" />
          <span v-if="!compact" class="festive-badge__label">{{ festivalName }}</span>
        </button>
      </el-tooltip>
    </template>

    <div class="festive-popover">
      <div class="festive-popover__title">{{ festivalName }}</div>
      <p class="festive-popover__greeting">{{ greetingText }}</p>
      <div class="festive-popover__foot">
        <button type="button" class="festive-popover__disable" @click="disableAtmosphere">
          {{ t('festival.popoverCloseAtmosphere') }}
        </button>
      </div>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import FestiveIcon from '@/components/common/FestiveIcon.vue'
  import type { ActiveFestival } from '@/utils/chineseFestivals'
  import { setLocalFestiveEnabled, triggerFestiveBurst } from '@/composables/useFestivalAtmosphere'

  const props = withDefaults(
    defineProps<{
      festival: ActiveFestival | null
      compact?: boolean
    }>(),
    { compact: false },
  )

  const { t } = useI18n({ useScope: 'global' })
  const popoverVisible = ref(false)
  const btnRef = ref<HTMLButtonElement | null>(null)

  const festivalName = computed(() =>
    props.festival ? t(`festival.names.${props.festival.id}`) : '',
  )
  const greetingText = computed(() => {
    if (!props.festival) return ''
    if (props.festival.isDoubleHoliday) return t('festival.greetings.doubleHoliday')
    return t(`festival.greetings.${props.festival.id}`)
  })
  const tooltipText = computed(() =>
    props.festival ? `${festivalName.value} · ${greetingText.value}` : '',
  )

  function onBadgeClick(event: MouseEvent) {
    if (!props.festival || !props.festival.spec.allowBurst) return
    const target = event.currentTarget as HTMLElement | null
    const rect = target?.getBoundingClientRect() ?? btnRef.value?.getBoundingClientRect()
    const x =
      rect && rect.width > 0 ? rect.left + rect.width / 2 : event.clientX || window.innerWidth * 0.5
    const y = rect && rect.height > 0 ? rect.bottom : event.clientY || 48
    triggerFestiveBurst(x, y, props.festival.id)
  }

  function disableAtmosphere() {
    popoverVisible.value = false
    setLocalFestiveEnabled(false)
  }
</script>

<style scoped>
  .festive-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: var(--control-height-md);
    padding: 0 12px 0 10px;
    border: 1px solid var(--festive-accent-soft, var(--color-border-light));
    border-radius: 999px;
    background: var(--festive-accent-soft, transparent);
    color: var(--festive-accent, var(--color-primary));
    box-shadow: 0 0 12px -2px var(--festive-glow, transparent);
    font-size: 12.5px;
    font-weight: 600;
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
    transition:
      transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 0.2s ease,
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .festive-badge--compact {
    width: var(--control-height-md);
    padding: 0;
  }

  .festive-badge__label {
    letter-spacing: 0.02em;
  }

  .festive-badge:hover {
    transform: scale(1.05);
    box-shadow: 0 0 16px 0 var(--festive-glow, transparent);
  }

  .festive-badge:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  /* 窄屏（<= 1120px）先收起文字只留图标，<= 860px 自动隐藏，确保顶栏零碰撞 */
  @media (max-width: 1120px) {
    .festive-badge__label {
      display: none;
    }

    .festive-badge {
      width: 28px;
      padding: 0;
    }
  }

  @media (max-width: 860px) {
    .layout-header .festive-badge {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .festive-badge {
      transition: none;
    }

    .festive-badge--compact {
      width: 28px;
      padding: 0;
    }

    .festive-badge__label {
      letter-spacing: 0.01em;
    }

    .festive-badge:hover {
      transform: none;
    }
  }

  .festive-popover {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .festive-popover__title {
    font-size: 15px;
    font-weight: 650;
    letter-spacing: -0.01em;
    color: var(--color-text-primary);
  }

  .festive-popover__greeting {
    margin: 0;
    font-size: 13px;
    line-height: 1.65;
    letter-spacing: 0.01em;
    color: var(--color-text-secondary);
  }

  .festive-popover__foot {
    display: flex;
    justify-content: flex-end;
    padding-top: 4px;
    border-top: 1px solid var(--color-border-light);
  }

  .festive-popover__disable {
    padding: 2px 4px;
    border: 0;
    background: transparent;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    cursor: pointer;
  }

  .festive-popover__disable:hover {
    color: var(--color-text-primary);
  }

  .festive-popover__disable:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
    border-radius: 4px;
  }
</style>

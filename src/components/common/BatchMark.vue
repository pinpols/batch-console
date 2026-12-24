<template>
  <span
    class="batch-mark"
    :style="{ width: `${size}px`, height: `${size}px` }"
    role="img"
    :aria-label="label ?? t('nav.appTitle')"
  >
    <span class="batch-mark__tile">
      <img
        class="batch-mark__img"
        src="/icons/brand-otter-cutout.png"
        alt=""
        aria-hidden="true"
        decoding="async"
      />
    </span>
    <span v-if="showPin && activeFestival" class="batch-mark__festive-pin" aria-hidden="true">
      <FestiveIcon :festival-id="activeFestival.id" :size="pinIconSize" />
    </span>
  </span>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import FestiveIcon from '@/components/common/FestiveIcon.vue'
  import { useFestivalAtmosphere } from '@/composables/useFestivalAtmosphere'

  const props = withDefaults(
    defineProps<{
      size?: number
      label?: string
      showFestivePin?: boolean
    }>(),
    {
      size: 32,
      showFestivePin: true,
    },
  )

  const { t } = useI18n()
  const { activeFestival } = useFestivalAtmosphere()

  const showPin = computed(() => props.showFestivePin && props.size >= 28)
  const pinIconSize = computed(() => (props.size >= 40 ? 10 : 8))
</script>

<style scoped>
  .batch-mark {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 auto;
  }

  /* 主色跟随底板：中央保留通透中性托底衬托棕色水獭，主色落在边缘柔光与描边，避免脏色过渡 */
  .batch-mark__tile {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 25%;
    background:
      radial-gradient(
        circle at 52% 54%,
        color-mix(in srgb, var(--color-bg-card) 92%, transparent) 0%,
        color-mix(in srgb, var(--color-bg-card) 48%, transparent) 58%,
        transparent 82%
      ),
      linear-gradient(
        145deg,
        color-mix(in srgb, var(--color-brand-mark-bg) 12%, var(--color-bg-card)) 0%,
        color-mix(in srgb, var(--color-brand-mark-bg) 24%, var(--color-bg-card)) 100%
      );
    border: 1px solid color-mix(in srgb, var(--color-brand-mark-bg) 42%, var(--color-border-light));
    box-shadow:
      inset 0 1px 0.5px color-mix(in srgb, var(--color-bg-card) 72%, transparent),
      0 2px 8px -2px color-mix(in srgb, var(--color-brand-mark-bg) 30%, transparent);
    transition:
      background var(--motion-duration-sm) var(--motion-ease-standard),
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      box-shadow var(--motion-duration-sm) var(--motion-ease-standard);
  }

  /* 悬停扫过柔和斜向玻璃高光 */
  .batch-mark__tile::after {
    content: '';
    position: absolute;
    inset: -30% -60%;
    background: linear-gradient(
      115deg,
      transparent 38%,
      color-mix(in srgb, var(--color-bg-card) 58%, transparent) 50%,
      transparent 62%
    );
    transform: translateX(-110%);
    pointer-events: none;
  }

  .batch-mark__img {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: contain;
    transform-origin: 50% 82%;
    filter: drop-shadow(0 1px 2px color-mix(in srgb, var(--color-text-primary) 16%, transparent));
    transition: filter var(--motion-duration-sm) var(--motion-ease-standard);
  }

  /* 节日左上角精致徽章（落于水獭左耳外侧留白区，带外环隔离层，不与棕色毛发直接冲撞） */
  .batch-mark__festive-pin {
    position: absolute;
    left: -4px;
    top: -4px;
    box-sizing: border-box;
    width: 14px;
    height: 14px;
    border-radius: 999px;
    display: inline-grid;
    place-items: center;
    color: var(--festive-primary, var(--color-primary-text));
    background: color-mix(
      in srgb,
      var(--festive-primary, var(--color-primary)) 12%,
      var(--color-bg-card)
    );
    border: 1px solid
      color-mix(in srgb, var(--festive-primary, var(--color-primary)) 44%, var(--color-bg-card));
    box-shadow:
      0 0 0 1.5px var(--layout-sidebar-bg, var(--color-bg-card)),
      0 1px 4px color-mix(in srgb, var(--festive-primary, var(--color-primary)) 24%, transparent);
    pointer-events: none;
    transform-origin: center;
    transition: transform var(--motion-duration-sm) var(--motion-ease-standard);
  }

  /* 暗黑模式：洁净深灰玻璃托底 + 外圈柔和主色描边，衬托暖棕水獭不发闷 */
  :global(html.dark) .batch-mark__tile {
    background:
      radial-gradient(
        circle at 52% 54%,
        color-mix(in srgb, var(--color-bg-subtle) 58%, transparent) 0%,
        transparent 74%
      ),
      linear-gradient(
        145deg,
        color-mix(in srgb, var(--color-brand-mark-bg) 18%, var(--color-bg-card)) 0%,
        color-mix(in srgb, var(--color-brand-mark-bg) 8%, var(--color-bg-page)) 100%
      );
    border-color: color-mix(in srgb, var(--color-brand-mark-bg) 48%, var(--color-border));
    box-shadow:
      inset 0 1px 0.5px color-mix(in srgb, var(--color-text-primary) 12%, transparent),
      0 3px 10px -2px color-mix(in srgb, var(--color-brand-mark-bg) 34%, transparent);
  }

  :global(html.dark) .batch-mark__img {
    filter: brightness(0.96) contrast(1.03)
      drop-shadow(0 2px 3px color-mix(in srgb, var(--color-bg-page) 65%, transparent));
  }

  /* 节日氛围激活时：仅在描边与外光晕体现节日色，内部保持通透托底，避免红/绿底与棕色毛发冲撞 */
  :global(html[data-festive]) .batch-mark__tile {
    border-color: color-mix(
      in srgb,
      var(--festive-primary, var(--color-brand-mark-bg)) 52%,
      var(--color-border-light)
    );
    box-shadow:
      inset 0 1px 0.5px color-mix(in srgb, var(--color-bg-card) 68%, transparent),
      0 0 10px -2px var(--festive-glow, transparent);
  }

  :global(html.dark[data-festive]) .batch-mark__tile {
    border-color: color-mix(
      in srgb,
      var(--festive-primary, var(--color-brand-mark-bg)) 54%,
      var(--color-border)
    );
    box-shadow:
      inset 0 1px 0.5px color-mix(in srgb, var(--color-text-primary) 12%, transparent),
      0 0 12px -3px var(--festive-glow, transparent);
  }

  .batch-mark:hover .batch-mark__tile {
    border-color: color-mix(in srgb, var(--color-brand-mark-bg) 62%, var(--color-border));
    box-shadow:
      inset 0 1px 0.5px color-mix(in srgb, var(--color-bg-card) 65%, transparent),
      0 4px 12px color-mix(in srgb, var(--color-brand-mark-bg) 36%, transparent);
  }

  .batch-mark:hover .batch-mark__img {
    animation: batch-mark-otter-hop 0.62s cubic-bezier(0.34, 1.56, 0.64, 1);
  }

  .batch-mark:hover .batch-mark__tile::after {
    animation: batch-mark-sheen 0.65s ease-out;
  }

  .batch-mark:hover .batch-mark__festive-pin {
    transform: rotate(12deg) scale(1.1);
  }

  @keyframes batch-mark-otter-hop {
    0% {
      transform: translateY(0) rotate(0deg) scale(1);
    }
    35% {
      transform: translateY(-2.5px) rotate(-4deg) scale(1.04);
    }
    68% {
      transform: translateY(0.5px) rotate(2.5deg) scale(1.01);
    }
    100% {
      transform: translateY(0) rotate(0deg) scale(1);
    }
  }

  @keyframes batch-mark-sheen {
    0% {
      transform: translateX(-110%);
    }
    100% {
      transform: translateX(110%);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .batch-mark__tile,
    .batch-mark__img,
    .batch-mark__festive-pin {
      transition: none;
    }

    .batch-mark:hover .batch-mark__img,
    .batch-mark:hover .batch-mark__tile::after {
      animation: none;
    }

    .batch-mark:hover .batch-mark__festive-pin {
      transform: none;
    }
  }
</style>

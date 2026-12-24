<template>
  <img
    :src="src"
    alt=""
    :width="size ?? undefined"
    :height="size ?? undefined"
    aria-hidden="true"
    draggable="false"
    class="otter-mascot"
    :class="`otter-mascot--${motion}`"
    :style="size ? { width: `${size}px`, height: `${size}px` } : undefined"
  />
</template>

<script setup lang="ts">
  import { computed } from 'vue'

  export type OtterMood = 'empty' | 'maintenance' | 'success' | 'default'
  export type OtterMotion = 'none' | 'enter' | 'breathe' | 'celebrate'

  const props = withDefaults(
    defineProps<{
      mood?: OtterMood
      size?: number | null
      motion?: OtterMotion
    }>(),
    {
      mood: 'default',
      size: 72,
      motion: 'enter',
    },
  )

  const ASSET_MAP: Record<OtterMood, string> = {
    empty: '/icons/otter-empty.png',
    maintenance: '/icons/otter-maintenance.png',
    success: '/icons/otter-success.png',
    default: '/icons/brand-otter-cutout.png',
  }

  const src = computed(() => ASSET_MAP[props.mood])
</script>

<style scoped>
  .otter-mascot {
    display: block;
    margin: 0 auto;
    object-fit: contain;
    user-select: none;
    pointer-events: none;
    transform-origin: 50% 88%;
    filter: drop-shadow(0 2px 4px color-mix(in srgb, var(--color-text-primary) 12%, transparent));
  }

  :global(html.dark) .otter-mascot {
    filter: brightness(0.97) contrast(1.02)
      drop-shadow(0 3px 6px color-mix(in srgb, var(--color-bg-page) 68%, transparent));
  }

  .otter-mascot--enter {
    animation: otter-mascot-enter 0.36s cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  .otter-mascot--breathe {
    animation: otter-mascot-breathe 2.4s ease-in-out infinite;
  }

  .otter-mascot--celebrate {
    animation: otter-mascot-celebrate 0.58s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }

  @keyframes otter-mascot-enter {
    from {
      opacity: 0;
      transform: translateY(6px) scale(0.96);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @keyframes otter-mascot-breathe {
    0%,
    100% {
      transform: translateY(0) scale(1);
    }
    50% {
      transform: translateY(-3px) scale(1.02);
    }
  }

  @keyframes otter-mascot-celebrate {
    0% {
      transform: translateY(4px) scale(0.92);
    }
    45% {
      transform: translateY(-6px) scale(1.06) rotate(-3deg);
    }
    75% {
      transform: translateY(1px) scale(0.98) rotate(2deg);
    }
    100% {
      transform: translateY(0) scale(1) rotate(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .otter-mascot--enter,
    .otter-mascot--breathe,
    .otter-mascot--celebrate {
      animation: none;
    }
  }
</style>

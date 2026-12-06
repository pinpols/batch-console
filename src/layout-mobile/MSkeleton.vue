<template>
  <div class="m-skel" aria-hidden="true">
    <div v-for="i in count" :key="i" class="m-skel__card">
      <div class="m-skel__head">
        <div class="m-skel__row m-skel__row--title" />
        <div class="m-skel__pill" />
      </div>
      <div class="m-skel__row m-skel__row--sub" />
      <div class="m-skel__meta">
        <div class="m-skel__row" />
        <div class="m-skel__row" />
        <div class="m-skel__row m-skel__row--short" />
        <div class="m-skel__row m-skel__row--short" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  withDefaults(defineProps<{ count?: number }>(), { count: 3 })
</script>

<style scoped>
  .m-skel {
    display: flex;
    flex-direction: column;
    gap: 12px;
    /* 120ms 防闪烁延迟：极速接口直接渲染真实内容不闪一帧骨架，慢接口再柔和淡入 */
    animation: m-skel-delay-in 0.16s ease 0.12s both;
  }

  @keyframes m-skel-delay-in {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .m-skel {
      animation: none;
    }
  }

  .m-skel__card {
    background: var(--ios-bg-elevated, var(--color-bg-card));
    border: 1px solid var(--m-border, var(--color-border-light));
    border-radius: 16px;
    padding: 14px 16px;
    box-shadow: var(--m-card-shadow);
  }

  .m-skel__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 8px;
  }

  .m-skel__row,
  .m-skel__pill {
    background: linear-gradient(
      90deg,
      var(--ios-fill-quaternary, var(--el-fill-color-light)) 0%,
      var(--ios-fill-tertiary, var(--el-fill-color-lighter)) 50%,
      var(--ios-fill-quaternary, var(--el-fill-color-light)) 100%
    );
    background-size: 200% 100%;
    animation: m-skel-shimmer 1.4s ease-in-out infinite;
  }

  .m-skel__row {
    height: 11px;
    border-radius: 6px;
  }

  .m-skel__pill {
    width: 48px;
    height: 20px;
    border-radius: 999px;
    flex-shrink: 0;
  }

  .m-skel__row--title {
    width: 56%;
    height: 15px;
  }

  .m-skel__row--sub {
    width: 38%;
    height: 10px;
    margin-bottom: 10px;
  }

  .m-skel__row--short {
    width: 72%;
  }

  .m-skel__meta {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 12px;
    padding: 10px 11px;
    border-radius: 10px;
    background: var(--ios-fill-quaternary);
  }

  @keyframes m-skel-shimmer {
    from {
      background-position: 200% 0;
    }
    to {
      background-position: -200% 0;
    }
  }
</style>

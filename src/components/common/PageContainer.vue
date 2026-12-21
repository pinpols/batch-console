<template>
  <main class="page-container" :class="{ 'page-container--fit': fit }">
    <slot />
  </main>
</template>

<script setup lang="ts">
  /** fit：一屏适配页（如运营总览），高度锁定为可视区，由页面内部 flex 链分配高度，避免内容撑出外层滚动条 */
  defineProps<{ fit?: boolean }>()
</script>

<style scoped>
  .page-container {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    gap: var(--page-section-gap);
    min-height: 100%;
  }

  .page-container--fit {
    flex: 1 1 0%;
    min-height: 0;
  }
</style>

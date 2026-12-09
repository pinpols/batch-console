<template>
  <main class="page-container">
    <slot />
  </main>
</template>

<style scoped>
  .page-container {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    gap: var(--page-section-gap);
    min-height: 100%;
  }
</style>

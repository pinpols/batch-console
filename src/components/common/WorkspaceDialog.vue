<template>
  <el-dialog
    v-model="visible"
    :append-to-body="true"
    :title="title"
    :width="width"
    top="var(--dialog-vh-gap)"
    class="workspace-dialog"
    :close-on-click-modal="!preventClose"
    :close-on-press-escape="!preventClose"
    :before-close="beforeClose"
    @opened="emit('opened')"
    @closed="emit('closed')"
  >
    <template v-if="subtitle" #header="{ titleId, titleClass }">
      <div class="workspace-dialog__header">
        <h2 :id="titleId" :class="['workspace-dialog__title', titleClass]">{{ title }}</h2>
        <p class="workspace-dialog__subtitle">{{ subtitle }}</p>
      </div>
    </template>
    <slot name="banner" />
    <div class="workspace-dialog__grid">
      <div class="workspace-dialog__left">
        <slot name="left" />
      </div>
      <div class="workspace-dialog__right">
        <slot name="right" />
      </div>
    </div>
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
  /**
   * 大尺寸两栏工作台弹层：用于“左填参数、右看实时预演/影响清单”的复杂流程，
   * 宽屏并排对照减少上下长滚，窄屏（<= 960px）自动回落为单栏堆叠。
   */
  const visible = defineModel<boolean>('visible', { required: true })

  withDefaults(
    defineProps<{
      title: string
      /** 可选副标题，直接紧贴标题下方展示在弹窗头部，避免占用正文空间 */
      subtitle?: string
      width?: string
      /** 为 true 时禁止点击遮罩或按 Esc 关闭 */
      preventClose?: boolean
      beforeClose?: (done: () => void) => void
    }>(),
    { subtitle: '', width: 'var(--dialog-w-xl)', preventClose: false, beforeClose: undefined },
  )

  const emit = defineEmits<{ opened: []; closed: [] }>()
</script>

<style scoped>
  .workspace-dialog__header {
    display: flex;
    flex-direction: column;
    gap: var(--space-xs);
    padding-right: var(--overlay-close-size);
  }

  .workspace-dialog__title {
    margin: 0;
    font-size: var(--font-size-lg);
    font-weight: 600;
    line-height: 1.35;
    color: var(--color-text-primary);
  }

  .workspace-dialog__subtitle {
    margin: 0;
    font-size: var(--font-size-xs);
    line-height: 1.45;
    color: var(--color-text-secondary);
    font-weight: 400;
  }

  .workspace-dialog__grid {
    display: grid;
    grid-template-columns: minmax(clamp(260px, 28vw, 360px), 0.95fr) minmax(0, 1.15fr);
    gap: var(--overlay-pad-x);
    align-items: stretch;
  }

  .workspace-dialog__left,
  .workspace-dialog__right {
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  @media (max-width: 960px) {
    .workspace-dialog__grid {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--overlay-form-gap);
    }
  }
</style>

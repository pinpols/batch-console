<template>
  <el-dialog
    v-model="visible"
    :append-to-body="true"
    :title="title"
    :width="width"
    top="5vh"
    class="workspace-dialog"
    :close-on-click-modal="!preventClose"
    :close-on-press-escape="!preventClose"
    :before-close="beforeClose"
    @opened="emit('opened')"
    @closed="emit('closed')"
  >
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
      width?: string
      /** 为 true 时禁止点击遮罩或按 Esc 关闭 */
      preventClose?: boolean
      beforeClose?: (done: () => void) => void
    }>(),
    { width: 'min(1160px, 94vw)', preventClose: false, beforeClose: undefined },
  )

  const emit = defineEmits<{ opened: []; closed: [] }>()
</script>

<style scoped>
  .workspace-dialog__grid {
    display: grid;
    grid-template-columns: minmax(340px, 0.92fr) minmax(0, 1.18fr);
    gap: 20px;
    align-items: start;
  }

  .workspace-dialog__left,
  .workspace-dialog__right {
    min-width: 0;
  }

  @media (max-width: 960px) {
    .workspace-dialog__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

<template>
  <section class="form-block" :class="[`form-block--${layout}`]">
    <header v-if="title || $slots.header" class="form-block__head">
      <slot name="header">
        <h3>{{ title }}</h3>
        <p v-if="description">{{ description }}</p>
      </slot>
    </header>
    <div
      class="form-block__body"
      :class="{
        'form-block__body--pair': columns === 2,
        'form-block__body--triple': columns === 3,
      }"
    >
      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
  /**
   * 表单分节：标题 + 一句说明 + 字段区。
   * - stacked（默认）：抽屉、对话框内使用，标题在字段上方。
   * - side：整页设置表单使用，标题说明在左、字段在右（窄屏自动堆叠）。
   * 相邻分节之间自动加分隔线；columns=2/3 时字段多列排布，窄屏自动回落。
   */
  withDefaults(
    defineProps<{
      title?: string
      description?: string
      layout?: 'stacked' | 'side'
      columns?: 1 | 2 | 3
    }>(),
    { title: undefined, description: undefined, layout: 'stacked', columns: 1 },
  )
</script>

<style scoped>
  .form-block {
    min-width: 0;
  }

  .form-block + .form-block {
    margin-top: 22px;
    padding-top: 20px;
    border-top: 1px solid var(--color-border-light);
  }

  .form-block__head h3 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    color: var(--color-text-primary);
    font-size: 13.5px;
    font-weight: 600;
    letter-spacing: -0.005em;
  }

  .form-block--stacked .form-block__head h3::before {
    content: '';
    width: 3px;
    height: 13px;
    border-radius: 999px;
    background: var(--color-primary);
    flex-shrink: 0;
  }

  .form-block__head p {
    margin: 4px 0 0;
    color: var(--color-text-tertiary);
    font-size: 12px;
    line-height: 1.5;
  }

  .form-block--stacked .form-block__head p {
    padding-left: 11px;
  }

  .form-block--stacked .form-block__head {
    margin-bottom: 14px;
  }

  .form-block--side {
    display: grid;
    grid-template-columns: minmax(180px, 260px) minmax(0, 1fr);
    gap: 16px 40px;
  }

  .form-block--side .form-block__head h3 {
    font-size: var(--font-size-lg);
  }

  .form-block__body {
    min-width: 0;
  }

  /* 两列/三列时每项按自身高度顶部对齐，统一由 grid row-gap 控制行距，避免 :last-child 清零下边距导致右侧开关下沉 */
  .form-block__body--pair,
  .form-block__body--triple {
    display: grid;
    align-items: start;
  }

  .form-block__body--pair {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px 20px;
  }

  .form-block__body--triple {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px 16px;
  }

  /* 多列时整行字段（如说明、JSON）用 .form-block__full 占满；三列内较宽字段可用 .form-block__span-2 跨两列 */
  .form-block__body--pair :deep(.form-block__full),
  .form-block__body--triple :deep(.form-block__full),
  .form-block__body--pair
    :deep(
      .el-form-item:has(> .el-form-item__content > .el-switch:only-child):last-child:nth-child(odd)
    ) {
    grid-column: 1 / -1;
  }

  .form-block__body--triple :deep(.form-block__span-2) {
    grid-column: span 2;
  }

  /* 多列并排时，纯开关项没有上方 label，底对齐使其与同行左侧输入框/下拉框底边严格齐平 */
  .form-block__body--pair
    :deep(.el-form-item:has(> .el-form-item__content > .el-switch:only-child)),
  .form-block__body--triple
    :deep(.el-form-item:has(> .el-form-item__content > .el-switch:only-child)) {
    align-self: end;
  }

  .form-block__body :deep(.el-form-item:last-child) {
    margin-bottom: 0;
  }

  .form-block__body--pair :deep(.el-form-item),
  .form-block__body--triple :deep(.el-form-item) {
    margin-bottom: 0 !important;
  }

  /* 只拉满字段的直接控件；组合控件（如编码生成器）内部的选择框保持自身宽度 */
  .form-block__body :deep(.el-form-item__content > .el-select),
  .form-block__body :deep(.el-form-item__content > .el-date-editor),
  .form-block__body :deep(.el-form-item__content > .el-input-number),
  .form-block__body :deep(.el-form-item__content > .el-cascader) {
    width: 100%;
  }

  @media (max-width: 960px) {
    .form-block--side {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 720px) {
    .form-block__body--triple {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .form-block__body--triple :deep(.form-block__span-2) {
      grid-column: 1 / -1;
    }
  }

  @media (max-width: 640px) {
    .form-block__body--pair,
    .form-block__body--triple {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>

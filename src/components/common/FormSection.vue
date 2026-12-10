<template>
  <section
    class="form-block"
    :class="[`form-block--${layout}`, { 'is-collapsed': collapsible && !isOpen }]"
  >
    <header v-if="title || $slots.header" class="form-block__head">
      <button
        v-if="collapsible && !$slots.header"
        type="button"
        class="form-block__toggle"
        :aria-expanded="isOpen"
        :aria-controls="bodyId"
        @click="isOpen = !isOpen"
      >
        <ChevronRight
          :size="14"
          class="form-block__chevron"
          :class="{ 'is-open': isOpen }"
          aria-hidden="true"
        />
        <span class="form-block__toggle-title">{{ title }}</span>
        <span v-if="summary" class="form-block__summary">{{ summary }}</span>
      </button>
      <slot v-else name="header">
        <h3>{{ title }}</h3>
        <p v-if="description">{{ description }}</p>
      </slot>
      <p v-if="collapsible && !$slots.header && description && isOpen">{{ description }}</p>
    </header>
    <div
      :id="collapsible ? bodyId : undefined"
      v-show="!collapsible || isOpen"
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
  import { ref, watch } from 'vue'
  import { ChevronRight } from '@lucide/vue'

  let formSectionSeq = 0
  const bodyId = `form-block-body-${++formSectionSeq}`

  /**
   * 表单分节：标题 + 一句说明 + 字段区。
   * - stacked（默认）：抽屉、对话框内使用，标题在字段上方。
   * - side：整页设置表单使用，标题说明在左、字段在右（窄屏自动堆叠）。
   * - collapsible：可选渐进披露，默认收起低频高阶配置（使用 v-show 保持表单校验挂载）。
   * 相邻分节之间自动加分隔线；columns=2/3 时字段多列排布，窄屏自动回落。
   */
  const props = withDefaults(
    defineProps<{
      title?: string
      description?: string
      layout?: 'stacked' | 'side'
      columns?: 1 | 2 | 3
      collapsible?: boolean
      defaultOpen?: boolean
      summary?: string
    }>(),
    {
      title: undefined,
      description: undefined,
      layout: 'stacked',
      columns: 1,
      collapsible: false,
      defaultOpen: true,
      summary: undefined,
    },
  )

  const isOpen = ref(props.defaultOpen)
  watch(
    () => props.defaultOpen,
    (next) => {
      isOpen.value = next
    },
  )
</script>

<style scoped>
  .form-block {
    min-width: 0;
    container-type: inline-size;
    container-name: form-block;
  }

  .form-block + .form-block {
    margin-top: var(--overlay-section-gap);
    padding-top: var(--overlay-section-gap);
    border-top: 1px solid var(--color-border-light);
  }

  .form-block__head h3 {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    margin: 0;
    color: var(--color-text-primary);
    font-size: var(--ui-font-base);
    font-weight: 600;
    letter-spacing: -0.005em;
  }

  .form-block--stacked .form-block__head h3::before {
    content: '';
    width: 3px;
    height: 0.9em;
    border-radius: 999px;
    background: var(--color-primary);
    flex-shrink: 0;
  }

  .form-block__head p {
    margin: var(--space-xs) 0 0;
    color: var(--color-text-tertiary);
    font-size: var(--font-size-xs);
    line-height: 1.45;
  }

  .form-block--stacked .form-block__head p {
    padding-left: calc(3px + var(--space-sm));
  }

  .form-block--stacked .form-block__head {
    margin-bottom: var(--overlay-form-gap);
  }

  .form-block--stacked.is-collapsed .form-block__head {
    margin-bottom: 0;
  }

  .form-block__toggle {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    width: calc(100% + 2 * var(--space-sm));
    padding: var(--space-xs) var(--space-sm);
    margin: calc(var(--space-xs) * -1) calc(var(--space-sm) * -1);
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-primary);
    font-size: var(--ui-font-base);
    font-weight: 600;
    letter-spacing: -0.005em;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .form-block__toggle:hover {
    background: var(--color-bg-subtle);
  }

  .form-block__toggle:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }

  .form-block__chevron {
    color: var(--color-text-tertiary);
    flex-shrink: 0;
    transition:
      transform var(--motion-duration-sm) var(--motion-ease-standard),
      color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .form-block__chevron.is-open {
    transform: rotate(90deg);
    color: var(--color-primary-text);
  }

  .form-block__toggle-title {
    flex-shrink: 0;
  }

  .form-block__summary {
    margin-left: auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--font-size-xs);
    font-weight: 400;
    color: var(--color-text-tertiary);
  }

  .form-block--side {
    display: grid;
    grid-template-columns: minmax(180px, 260px) minmax(0, 1fr);
    gap: 16px 40px;
    max-width: var(--form-readable-max-w);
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
    gap: var(--overlay-form-gap) var(--overlay-pad-x);
  }

  .form-block__body--triple {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--overlay-form-gap) var(--space-md);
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

  /* 抽屉/弹窗收缩后按自身可用宽度自动折列，避免小屏双列/三列输入框被挤压 */
  @container form-block (max-width: 560px) {
    .form-block__body--triple {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .form-block__body--triple :deep(.form-block__span-2) {
      grid-column: 1 / -1;
    }
  }

  @container form-block (max-width: 480px) {
    .form-block__body--pair,
    .form-block__body--triple {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .form-block__toggle,
    .form-block__chevron {
      transition: none;
    }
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

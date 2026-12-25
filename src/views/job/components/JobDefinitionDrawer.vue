<template>
  <Teleport to="body">
    <Transition name="jdd-fade">
      <div
        v-if="visible"
        class="jdd-backdrop"
        aria-hidden="true"
        @click="!saving && emit('close')"
      />
    </Transition>
    <Transition name="jdd-slide">
      <aside v-if="visible" class="jdd" role="dialog" aria-modal="true" :aria-label="headLabel">
        <!-- 头部:小 label + 状态 pill + ✕,下面 mono 大标题 -->
        <div class="jdd__head">
          <div class="jdd__head-row">
            <span class="jdd__kind">{{ headLabel }}</span>
            <span v-if="pill" class="jdd__pill" :class="pill.on ? 'is-on' : 'is-off'">
              <span class="jdd__pill-dot" />
              {{ pill.text }}
            </span>
            <span class="jdd__spacer" />
            <button
              type="button"
              class="jdd__close"
              :disabled="saving"
              :aria-label="t('common.close')"
              @click="emit('close')"
            >
              &#x2715;
            </button>
          </div>
          <div class="jdd__title">{{ title }}</div>
        </div>

        <!-- 滚动主体:各分区由父级 slot 提供 -->
        <div class="jdd__body">
          <slot />
        </div>

        <!-- 底部操作:取消/保存（查看统一到详情页，抽屉只用于新建与编辑） -->
        <div class="jdd__foot jdd__foot--edit button-row--gap">
          <el-button :disabled="saving" @click="emit('cancel')">
            {{ t('jobDefinitionList.drawerCancel') }}
          </el-button>
          <el-button type="primary" :loading="saving" @click="emit('save')">
            {{ saveLabel }}
          </el-button>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
  /**
   * 作业定义右侧 560px 抽屉(两态:edit / create)；查看统一到详情页。
   *
   * 纯 chrome 组件:头部 / 滚动主体 / 底部操作照
   * docs/redesign/proto-jobs_view.html|_edit.html|_create.html 的 OVERLAY dump;
   * 业务内容(字段分区 / 表单)由父级通过默认 slot 注入,
   * 关闭前的脏数据守卫由父级在 close / cancel 事件里做。
   */
  import { watch, onBeforeUnmount } from 'vue'
  import { useI18n } from 'vue-i18n'

  const props = defineProps<{
    visible: boolean
    mode: 'edit' | 'create'
    /** 头部小 label(dump: 「作业定义」) */
    headLabel: string
    /** mono 大标题:edit = jobCode;create = 「新建 · 作业定义」 */
    title: string
    /** 状态 pill(启用/停用);create 态传 null 不显示 */
    pill?: { text: string; on: boolean } | null
    saving?: boolean
    saveLabel?: string
  }>()

  const emit = defineEmits<{
    close: []
    cancel: []
    save: []
  }>()

  const { t } = useI18n({ useScope: 'global' })

  // Esc 关闭(走父级 close → 脏数据守卫);仅抽屉可见且非保存中时监听
  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && !props.saving) emit('close')
  }
  watch(
    () => props.visible,
    (v) => {
      if (v) document.addEventListener('keydown', onKeydown)
      else document.removeEventListener('keydown', onKeydown)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
  /* 轻雾遮罩：与全局 .el-overlay 保持一致 */
  .jdd-backdrop {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    background-color: rgb(15 23 42 / 24%);
    backdrop-filter: blur(2px);
    -webkit-backdrop-filter: blur(2px);
  }

  html.dark .jdd-backdrop {
    background-color: rgb(2 6 23 / 54%);
  }

  @media (prefers-reduced-motion: reduce) {
    .jdd-backdrop {
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }

    .jdd-fade-enter-active,
    .jdd-fade-leave-active,
    .jdd-slide-enter-active,
    .jdd-slide-leave-active,
    .jdd__close {
      transition: none;
    }
  }

  .jdd-fade-enter-active,
  .jdd-fade-leave-active {
    transition: opacity var(--motion-collapse-duration) var(--motion-collapse-ease);
  }

  .jdd-fade-enter-from,
  .jdd-fade-leave-to {
    opacity: 0;
  }

  /* 抽屉容器：宽与间距随视口流体收缩，桌面宽屏对齐全局悬浮圆角卡片基线 */
  .jdd {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: var(--z-modal);
    width: var(--drawer-w-md);
    max-width: 100vw;
    background: var(--color-bg-card);
    border-left: 1px solid var(--color-border);
    border-radius: var(--radius-content) 0 0 var(--radius-content);
    box-shadow: -10px 0 40px rgb(0 0 0 / 14%);
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  @media (min-width: 60rem) {
    .jdd {
      top: var(--drawer-inset);
      right: var(--drawer-inset);
      bottom: var(--drawer-inset);
      height: calc(100% - 2 * var(--drawer-inset));
      max-width: calc(100vw - 2 * var(--drawer-inset));
      border: 1px solid var(--color-border);
      border-radius: var(--radius-content);
      box-shadow:
        0 20px 56px rgb(15 23 42 / 18%),
        0 2px 10px rgb(15 23 42 / 8%);
    }

    html.dark .jdd {
      box-shadow:
        0 24px 64px rgb(0 0 0 / 56%),
        0 0 0 1px rgb(255 255 255 / 6%);
    }
  }

  @media (max-width: 40rem) {
    .jdd {
      width: 100%;
      border-radius: 0;
    }
  }

  .jdd-slide-enter-active,
  .jdd-slide-leave-active {
    transition: transform var(--motion-collapse-duration) var(--motion-collapse-ease);
  }

  .jdd-slide-enter-from,
  .jdd-slide-leave-to {
    transform: translateX(100%);
  }

  /* 头部：浅底锚定 + 细分隔线，与全局 .el-drawer__header 一致 */
  .jdd__head {
    flex-shrink: 0;
    padding: var(--overlay-head-py) var(--overlay-pad-x);
    background: var(--color-bg-subtle);
    border-bottom: 1px solid var(--color-border-light);
  }

  .jdd__head-row {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
  }

  .jdd__kind {
    font-size: var(--font-size-xs);
    font-weight: 600;
    letter-spacing: 0.04em;
    color: var(--color-text-tertiary);
  }

  .jdd__pill {
    display: inline-flex;
    align-items: center;
    gap: var(--space-xs);
    padding: var(--space-xs) var(--space-sm);
    border-radius: var(--radius-sm);
    font-size: var(--font-size-xs);
    font-weight: 500;
    white-space: nowrap;
  }

  .jdd__pill.is-on {
    color: var(--color-success-text);
    background: color-mix(in srgb, var(--color-success) 12%, transparent);
  }

  .jdd__pill.is-off {
    color: var(--color-text-secondary);
    background: var(--color-bg-subtle);
  }

  .jdd__pill-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentcolor;
  }

  .jdd__spacer {
    flex: 1;
  }

  .jdd__close {
    width: var(--overlay-close-size);
    height: var(--overlay-close-size);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    font-size: var(--font-size-md);
    transition:
      background-color 0.15s ease,
      color 0.15s ease;
  }

  .jdd__close:hover:not(:disabled) {
    background: var(--color-bg-hover);
    color: var(--color-text-primary);
  }

  .jdd__close:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .jdd__title {
    margin-top: var(--space-sm);
    font-family: var(--font-mono);
    font-size: var(--font-size-lg);
    font-weight: 600;
    color: var(--color-text-primary);
    word-break: break-all;
  }

  /* 滚动主体：保持纯白卡片底 */
  .jdd__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--overlay-pad-y) var(--overlay-pad-x);
  }

  /* 底部操作：浅底锚定 + border-top，与全局 .el-drawer__footer 一致 */
  .jdd__foot {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    padding: var(--overlay-foot-py) var(--overlay-pad-x);
    background: var(--color-bg-subtle);
    border-top: 1px solid var(--color-border-light);
  }

  .jdd__foot--edit {
    justify-content: flex-end;
  }
</style>

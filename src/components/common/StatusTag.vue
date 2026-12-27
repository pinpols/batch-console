<template>
  <el-tag
    class="status-tag"
    :class="{
      'status-tag--enum': !showDot,
      'status-tag--with-icon': Boolean(enumIcon),
      'status-tag--live': showDot && isLiveStatus,
    }"
    :type="tagType"
    :size="size"
    effect="light"
  >
    <span v-if="showDot" class="status-tag__dot" aria-hidden="true" />
    <component
      :is="enumIcon"
      v-else-if="enumIcon"
      :size="12"
      class="status-tag__icon"
      aria-hidden="true"
    />
    {{ meta.label }}
  </el-tag>
</template>

<style scoped>
  /* 时刻表方向：状态为带圆点的胶囊，分类枚举为中性方角标签；均使用正文字体 */
  .status-tag {
    position: relative;
    display: inline-flex;
    align-items: center;
    padding: 0 9px 0 7px;
    border-radius: var(--radius-pill);
    font-size: var(--font-size-xs);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.01em;
    vertical-align: middle;
  }

  /* Element Plus el-tag 内部包裹了一层 inline 的 .el-tag__content，必须设为 inline-flex 才能正确对齐圆点与文字 */
  .status-tag :deep(.el-tag__content) {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    line-height: 1;
  }

  .status-tag--enum {
    padding: 0 7px;
    border-radius: var(--radius-control);
  }

  .status-tag--enum :deep(.el-tag__content) {
    gap: 0;
  }

  .status-tag--with-icon :deep(.el-tag__content) {
    gap: 4px;
  }

  .status-tag__icon {
    flex-shrink: 0;
    opacity: 0.85;
  }

  .status-tag__dot {
    position: relative;
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    flex-shrink: 0;
  }

  /* 运行态胶囊：柔光微描边 + 同心雷达波纹圆点 + 极轻玻璃斜扫流光，克制优雅且一眼可辨 */
  .status-tag--live {
    overflow: hidden;
    border-color: color-mix(in srgb, currentColor 24%, transparent);
    font-weight: 550;
  }

  .status-tag--live::after {
    content: '';
    position: absolute;
    inset: 0;
    width: 55%;
    pointer-events: none;
    background: linear-gradient(
      90deg,
      transparent 0%,
      color-mix(in srgb, currentColor 14%, rgba(255, 255, 255, 0.32)) 50%,
      transparent 100%
    );
    animation: live-pill-sheen 2.8s cubic-bezier(0.4, 0, 0.2, 1) infinite;
    will-change: transform;
  }

  .status-tag--live .status-tag__dot {
    animation: live-beacon-core 2.1s ease-in-out infinite;
  }

  .status-tag--live .status-tag__dot::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: currentColor;
    pointer-events: none;
    animation: live-beacon-ring 2.1s cubic-bezier(0.22, 1, 0.36, 1) infinite;
    will-change: transform, opacity;
  }

  @media (prefers-reduced-motion: reduce) {
    .status-tag--live::after,
    .status-tag--live .status-tag__dot,
    .status-tag--live .status-tag__dot::before {
      animation: none;
    }

    .status-tag--live::after,
    .status-tag--live .status-tag__dot::before {
      display: none;
    }
  }
</style>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { resolveStatusMeta, type StatusTagCategory } from '@/components/common/statusTagResolve'
  import { resolveWorkerTypeIcon } from '@/constants/semanticIcons'

  const props = withDefaults(
    defineProps<{
      value: string
      category?: StatusTagCategory
      size?: 'small' | 'default' | 'large'
      fallback?: string
    }>(),
    {
      size: 'small',
      category: 'instance',
      fallback: '',
    },
  )

  const { data: metaEnums } = useConsoleMetaEnumsQuery()
  const { t, te } = useI18n({ useScope: 'global' })

  const meta = computed(() =>
    resolveStatusMeta(props.value, props.category, metaEnums.value, props.fallback, {
      exists: (key: string) => te(key),
      translate: (key: string) => t(key),
    }),
  )

  const LIVE_STATUSES = new Set([
    'RUNNING',
    'PROCESSING',
    'RETRYING',
    'DISPATCHING',
    'IN_PROGRESS',
    'DRAINING',
    'PUBLISHING',
    'EXECUTING',
    'STARTING',
  ])
  const isLiveStatus = computed(() => LIVE_STATUSES.has((props.value || '').toUpperCase()))

  const showDot = computed(
    () => !['executionMode', 'jobType', 'aiPromptCategory'].includes(props.category),
  )
  const enumIcon = computed(() =>
    props.category === 'jobType' && props.value ? resolveWorkerTypeIcon(props.value) : null,
  )
  // 分类枚举不表达状态，统一中性色，避免类型标签按颜色区分
  const tagType = computed(() => (showDot.value ? meta.value.type : 'info'))
</script>

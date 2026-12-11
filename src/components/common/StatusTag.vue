<template>
  <el-tag
    class="status-tag"
    :class="{ 'status-tag--enum': !showDot, 'status-tag--live': showDot && isLiveStatus }"
    :type="tagType"
    :size="size"
    effect="light"
  >
    <span v-if="showDot" class="status-tag__dot" aria-hidden="true" />
    {{ meta.label }}
  </el-tag>
</template>

<style scoped>
  /* 时刻表方向：状态为带圆点的胶囊，分类枚举为中性方角标签；均使用正文字体 */
  .status-tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 9px 0 7px;
    border-radius: 999px;
    font-size: var(--font-size-xs);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.01em;
  }

  .status-tag--enum {
    gap: 0;
    padding: 0 7px;
    border-radius: var(--radius-control);
  }

  .status-tag__dot {
    position: relative;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
    flex-shrink: 0;
  }

  /* 运行中/处理中/排空中状态：柔和呼吸波纹，一眼识别正在活跃执行的任务 */
  .status-tag--live .status-tag__dot::after {
    content: '';
    position: absolute;
    inset: -3px;
    border-radius: 50%;
    border: 1.5px solid currentColor;
    opacity: 0;
    animation: status-dot-pulse 2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  @keyframes status-dot-pulse {
    0% {
      transform: scale(0.75);
      opacity: 0.65;
    }
    70%,
    100% {
      transform: scale(1.75);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .status-tag--live .status-tag__dot::after {
      animation: none;
      display: none;
    }
  }
</style>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useConsoleMetaEnumsQuery } from '@/composables/queries/useConsoleMeta'
  import { resolveStatusMeta, type StatusTagCategory } from '@/components/common/statusTagResolve'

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
  ])
  const isLiveStatus = computed(() => LIVE_STATUSES.has((props.value || '').toUpperCase()))

  const showDot = computed(
    () => !['executionMode', 'jobType', 'aiPromptCategory'].includes(props.category),
  )
  // 分类枚举不表达状态，统一中性色，避免类型标签按颜色区分
  const tagType = computed(() => (showDot.value ? meta.value.type : 'info'))
</script>

<template>
  <div class="cron-expr-input">
    <el-input
      :model-value="modelValue"
      :placeholder="inputPlaceholder"
      :disabled="disabled"
      class="cron-expr-input__field"
      @update:model-value="onInput"
    />

    <div class="cron-help">
      <!-- 工程常用 preset 胶囊，支持调用方传入更丰富的场景推荐 -->
      <div class="cron-preset-row">
        <span class="cron-preset-label">{{ t('cronExprInput.presetLabel') }}</span>
        <button
          v-for="preset in activePresets"
          :key="preset.expr"
          type="button"
          class="cron-preset-chip"
          :class="{ 'is-active': normalizedExpr === preset.expr }"
          :title="preset.expr"
          :disabled="disabled"
          @click="emit('update:modelValue', preset.expr)"
        >
          {{ preset.label }}
        </button>
      </div>

      <!-- 实时解析：语义描述与下次执行合并在同一紧凑预览区，避免单短语独占一行 -->
      <div v-if="!normalizedExpr" class="cron-empty-hint">
        {{ t('cronExprInput.emptyHintPrefix') }}<code>0 0 2 * * ?</code
        >{{ t('cronExprInput.emptyHintSuffix') }}
      </div>
      <div
        v-else-if="desc || previewError || previewLoading || nextRuns.length"
        class="cron-preview"
      >
        <div class="cron-preview__head">
          <span v-if="desc" class="cron-desc">
            <el-icon aria-hidden="true"><Check /></el-icon>
            <span>{{ desc }}</span>
          </span>
          <span v-if="previewError" class="cron-error" role="alert">
            <el-icon aria-hidden="true"><Warning /></el-icon>
            <span>{{ previewError }}</span>
          </span>
          <span v-else-if="previewLoading" class="cron-next__label">
            {{ t('cronExprInput.previewLoading') }}
          </span>
          <span v-else-if="nextRuns.length" class="cron-next__label">
            {{ t('cronExprInput.nextRunsLabel', { tz: previewTz || t('cronExprInput.tzLocal') }) }}
          </span>
        </div>
        <div v-if="!previewError && !previewLoading && nextRuns.length" class="cron-next__list">
          <span v-for="(run, i) in nextRuns" :key="i" class="cron-next__time">
            <DatetimeText :value="run" :timezone="previewTz ?? undefined" />
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  /**
   * Cron 表达式友好输入框 — 公共子组件。
   *
   * 改造(2026-05-19):
   *   - 描述:cronstrue 库,支持完整 Quartz 语法(? / L / W / # / 范围 / 列表)+ i18n
   *   - 下次执行:BE GET /api/console/system/cron-preview,用 Quartz CronExpression
   *     与真实调度同一份代码,时间精确不漂
   *   - 干掉之前 200+ 行自实现解析器
   *
   * 公开 props/emits 与 el-input 类似,可直接 v-model 双向绑定。
   */
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, TriangleAlert as Warning } from '@lucide/vue'
  import cronstrue from 'cronstrue/i18n'
  import 'cronstrue/locales/zh_CN'
  import { previewCron } from '@/api/system.cron'
  import DatetimeText from './DatetimeText.vue'

  export interface CronPresetOption {
    label: string
    expr: string
  }

  const { t, locale } = useI18n({ useScope: 'global' })

  const props = withDefaults(
    defineProps<{
      modelValue?: string
      placeholder?: string
      disabled?: boolean
      presets?: ReadonlyArray<CronPresetOption>
    }>(),
    { modelValue: '', placeholder: '', disabled: false, presets: undefined },
  )
  const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>()

  function onInput(v: string | number | null | undefined) {
    emit('update:modelValue', String(v ?? ''))
  }

  const normalizedExpr = computed(() => props.modelValue?.trim() ?? '')
  const inputPlaceholder = computed(() => props.placeholder || t('cronExprInput.placeholder'))
  const DEFAULT_PRESETS = computed<CronPresetOption[]>(() => [
    { label: t('cronExprInput.presetDaily'), expr: '0 0 2 * * ?' },
    { label: t('cronExprInput.presetHourly'), expr: '0 0 * * * ?' },
    { label: t('cronExprInput.presetQuarterHour'), expr: '0 */15 * * * ?' },
    { label: t('cronExprInput.presetWeekly'), expr: '0 0 2 ? * MON' },
    { label: t('cronExprInput.presetMonthly'), expr: '0 0 2 1 * ?' },
  ])
  const activePresets = computed(() =>
    props.presets && props.presets.length > 0 ? props.presets : DEFAULT_PRESETS.value,
  )

  // ── 描述:cronstrue(中文)。失败兜底英文 / 原表达式 ───────────
  const desc = computed(() => {
    const expr = normalizedExpr.value
    if (!expr) return ''
    try {
      return cronstrue.toString(expr, {
        locale: locale.value === 'zh-CN' ? 'zh_CN' : 'en',
        use24HourTimeFormat: true,
      })
    } catch {
      try {
        return cronstrue.toString(expr, { use24HourTimeFormat: true })
      } catch {
        return ''
      }
    }
  })

  // ── 下次执行:BE 防抖调用 ────────────────────────────────
  const nextRuns = ref<string[]>([])
  const previewTz = ref<string | null>(null)
  const previewError = ref('')
  const previewLoading = ref(false)
  let previewTimer: ReturnType<typeof setTimeout> | null = null
  let previewSeq = 0

  watch(
    () => props.modelValue,
    (expr) => {
      if (previewTimer) clearTimeout(previewTimer)
      const trimmed = expr?.trim() ?? ''
      if (!trimmed) {
        nextRuns.value = []
        previewError.value = ''
        previewLoading.value = false
        return
      }
      previewTimer = setTimeout(() => {
        const seq = ++previewSeq
        previewLoading.value = true
        previewCron(trimmed, 3)
          .then((res) => {
            if (seq !== previewSeq) return // 中途又输入,丢弃过时响应
            if (!res.valid) {
              nextRuns.value = []
              previewError.value = res.error || t('cronExprInput.parseFailed')
              previewTz.value = null
            } else {
              nextRuns.value = res.nextRuns
              previewError.value = ''
              previewTz.value = res.timezone
            }
          })
          .catch(() => {
            // 网络错误时不阻塞描述,只是预览缺失;BE 维护期返 503 由全局 banner 提示
            if (seq !== previewSeq) return
            nextRuns.value = []
            previewError.value = ''
          })
          .finally(() => {
            if (seq === previewSeq) previewLoading.value = false
          })
      }, 300)
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    if (previewTimer) clearTimeout(previewTimer)
    previewSeq += 1
  })
</script>

<style scoped>
  .cron-expr-input {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
  }

  .cron-expr-input__field :deep(.el-input__inner) {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
  }

  .cron-help {
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .cron-preset-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .cron-preset-label {
    color: var(--color-text-tertiary);
    line-height: 24px;
  }

  .cron-preset-chip {
    display: inline-flex;
    align-items: center;
    height: 24px;
    padding: 0 8px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-badge);
    background: var(--color-bg-subtle);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    line-height: 1;
    cursor: pointer;
    transition:
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .cron-preset-chip:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--color-primary) 42%, var(--color-border));
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
    color: var(--color-primary-text);
  }

  .cron-preset-chip.is-active {
    border-color: color-mix(in srgb, var(--color-primary) 45%, var(--color-border));
    background: color-mix(in srgb, var(--color-primary) 12%, var(--color-bg-card));
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .cron-preset-chip:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .cron-empty-hint {
    color: var(--color-text-tertiary);
    line-height: 1.5;
  }

  .cron-empty-hint code {
    background: var(--color-bg-subtle);
    padding: 0 4px;
    border-radius: var(--radius-badge);
    font-family: var(--font-mono);
  }

  .cron-preview {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-content);
    background: var(--color-bg-subtle);
  }

  .cron-preview__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 12px;
    line-height: 1.4;
  }

  .cron-error {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--color-danger-text);
  }

  .cron-desc {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--color-success-text);
    font-weight: 500;
  }

  .cron-next__label {
    color: var(--color-text-tertiary);
  }

  .cron-next__list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
  }

  .cron-next__time {
    background: var(--color-bg-card);
    border: 1px solid var(--color-border-light);
    padding: 2px 8px;
    border-radius: var(--radius-badge);
    color: var(--color-text-primary);
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>

<template>
  <div class="dr-preset-shell" :class="{ 'dr-preset-shell--datetime': type === 'datetimerange' }">
    <div class="dr-preset" :class="{ 'dr-preset--range-only': hidePresetSelect }">
      <el-select
        v-if="!hidePresetSelect"
        :model-value="activePreset"
        :placeholder="t('dateRangePicker.custom')"
        :aria-label="t('dateRangePicker.custom')"
        class="dr-preset__select"
        @change="onPresetChange"
      >
        <el-option v-for="p in presets" :key="p.key" :label="p.label" :value="p.key" />
      </el-select>
      <div class="dr-preset__range">
        <div
          ref="rangeViewport"
          class="dr-preset__viewport"
          :tabindex="rangeOverflows ? 0 : undefined"
          :role="rangeOverflows ? 'region' : undefined"
          :aria-label="rangeOverflows ? t('dateRangePicker.scrollRange') : undefined"
        >
          <InstantRangePicker
            v-if="type === 'datetimerange'"
            :model-value="modelValue"
            :range-separator="t('dateRangePicker.rangeSeparator')"
            :start-placeholder="t('dateRangePicker.startTime')"
            :end-placeholder="t('dateRangePicker.endTime')"
            class="dr-preset__picker"
            @update:model-value="emit('update:modelValue', $event)"
          />
          <el-date-picker
            v-else
            :model-value="modelValue ?? null"
            type="daterange"
            value-format="YYYY-MM-DD"
            :range-separator="t('dateRangePicker.rangeSeparator')"
            :start-placeholder="t('dateRangePicker.startDate')"
            :end-placeholder="t('dateRangePicker.endDate')"
            class="dr-preset__picker"
            @update:model-value="onPickerChange"
          />
        </div>
        <el-tooltip :content="timezoneHint" placement="top">
          <span
            class="dr-preset__timezone-hint"
            tabindex="0"
            role="note"
            :aria-label="timezoneHint"
          >
            <el-icon aria-hidden="true"><Info /></el-icon>
          </span>
        </el-tooltip>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Info } from '@lucide/vue'
  import { displayTimezone } from '@/constants/timezone'
  import { presetDateRange, readBusinessTimezone } from '@/utils/datetime'
  import InstantRangePicker from './InstantRangePicker.vue'

  const { t } = useI18n({ useScope: 'global' })
  const rangeViewport = ref<HTMLElement | null>(null)
  const rangeOverflows = ref(false)
  let rangeResizeObserver: ResizeObserver | undefined
  let rangeResizeFrame: number | undefined

  function updateRangeOverflow() {
    const viewport = rangeViewport.value
    rangeOverflows.value = !!viewport && viewport.scrollWidth > viewport.clientWidth + 1
  }

  function queueRangeOverflowUpdate() {
    if (rangeResizeFrame !== undefined) return
    rangeResizeFrame = requestAnimationFrame(() => {
      rangeResizeFrame = undefined
      updateRangeOverflow()
    })
  }

  function observeRangeSize() {
    rangeResizeObserver?.disconnect()
    const viewport = rangeViewport.value
    if (!viewport) return
    if (typeof ResizeObserver !== 'undefined') {
      rangeResizeObserver = new ResizeObserver(queueRangeOverflowUpdate)
      rangeResizeObserver.observe(viewport)
      if (viewport.firstElementChild) rangeResizeObserver.observe(viewport.firstElementChild)
    }
    updateRangeOverflow()
  }

  onMounted(() => {
    observeRangeSize()
    window.addEventListener('resize', queueRangeOverflowUpdate)
  })
  onBeforeUnmount(() => {
    rangeResizeObserver?.disconnect()
    if (rangeResizeFrame !== undefined) cancelAnimationFrame(rangeResizeFrame)
    window.removeEventListener('resize', queueRangeOverflowUpdate)
  })

  /**
   * 日期范围输出 LocalDate 字符串；时间范围输出 UTC Instant 字符串。
   * 选择器墙上时间始终按当前展示时区换算。
   */

  type PresetKey = 'today' | '7d' | '30d' | 'thisMonth' | 'all'

  interface Preset {
    key: PresetKey
    label: string
    range?: () => [string, string]
  }

  const props = withDefaults(
    defineProps<{
      modelValue: [string, string] | null | undefined
      defaultPreset?: PresetKey
      /** datetimerange = 含时分秒;daterange = 仅日期(列表筛选用日期足够) */
      type?: 'datetimerange' | 'daterange'
      /** 是否显示"全部"chip(不传时间区间) */
      includeAll?: boolean
      /** 顶栏已有快捷日期分段时隐藏重复预设下拉，缩短筛选条宽度 */
      hidePresetSelect?: boolean
    }>(),
    {
      defaultPreset: 'today',
      type: 'datetimerange',
      includeAll: true,
      hidePresetSelect: false,
    },
  )
  watch(
    () => props.type,
    () => void nextTick(observeRangeSize),
  )

  const emit = defineEmits<{
    (e: 'update:modelValue', v: [string, string] | null): void
  }>()

  const zone = computed(() =>
    props.type === 'daterange' ? readBusinessTimezone() : displayTimezone.value,
  )
  const timezoneHint = computed(() =>
    t(
      props.type === 'daterange'
        ? 'dateRangePicker.businessTimezoneHint'
        : 'dateRangePicker.displayTimezoneHint',
      { timezone: zone.value },
    ),
  )
  const presets = computed<Preset[]>(() => {
    const base: Preset[] = [
      {
        key: 'today',
        label: t('dateRangePicker.today'),
        range: () => presetDateRange('today', props.type, zone.value),
      },
      {
        key: '7d',
        label: t('dateRangePicker.last7d'),
        range: () => presetDateRange('7d', props.type, zone.value),
      },
      {
        key: '30d',
        label: t('dateRangePicker.last30d'),
        range: () => presetDateRange('30d', props.type, zone.value),
      },
      {
        key: 'thisMonth',
        label: t('dateRangePicker.thisMonth'),
        range: () => presetDateRange('thisMonth', props.type, zone.value),
      },
    ]
    if (props.includeAll) base.push({ key: 'all', label: t('dateRangePicker.all') })
    return base
  })

  // 反推当前 modelValue 命中哪个 preset;不命中时返回 undefined → 无 chip 高亮,
  // 表示用户在 picker 里挑了自由日期。
  const activePreset = computed<PresetKey | undefined>(() => {
    const v = props.modelValue
    if (!v || !v[0] || !v[1]) return 'all'
    for (const p of presets.value) {
      if (!p.range) continue
      const [s, e] = p.range()
      if (s === v[0] && e === v[1]) return p.key
    }
    return undefined
  })

  function onPresetChange(key: string | number | boolean | undefined) {
    const k = key as PresetKey
    if (k === 'all') {
      emit('update:modelValue', null)
      return
    }
    const p = presets.value.find((x) => x.key === k)
    if (!p?.range) return
    emit('update:modelValue', p.range())
  }

  function onPickerChange(v: unknown) {
    if (!v || !Array.isArray(v) || v.length < 2) {
      emit('update:modelValue', null)
      return
    }
    emit('update:modelValue', [String(v[0]), String(v[1])])
  }

  // 初始化:如果父组件没传 modelValue,按 defaultPreset 自动 emit 一次
  watch(
    () => props.modelValue,
    (v, old) => {
      if (v === undefined && old === undefined) {
        const p = presets.value.find((x) => x.key === props.defaultPreset)
        if (p?.range) {
          emit('update:modelValue', p.range())
        }
      }
    },
    { immediate: true },
  )
</script>

<style scoped>
  /* 容器查询放在外层壳上：容器查询只能作用于容器后代，不能修改容器自身。
     宽度下限与 tokens-handoff.css 的 --query-dr-preset-w / --query-dr-datetime-w 保持一致。 */
  .dr-preset-shell {
    width: 100%;
    min-width: 0;
    container-type: inline-size;
    container-name: dr-preset;
  }

  .dr-preset {
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: nowrap;
    width: 100%;
    min-width: 0;
  }

  .dr-preset__select {
    flex: 0 0 var(--query-dr-select-w, 94px);
    width: var(--query-dr-select-w, 94px);
  }

  .dr-preset__range {
    display: flex;
    align-items: center;
    gap: 4px;
    flex: 1 1 var(--query-dr-viewport-min, 192px);
    min-width: 0;
  }

  .dr-preset__viewport {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    max-width: 100%;
    overflow-x: auto;
  }

  .dr-preset :deep(.dr-preset__picker.el-date-editor) {
    width: 100%;
    min-width: 0;
  }

  .dr-preset__viewport:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .dr-preset__timezone-hint {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 0 0 18px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    color: var(--color-text-tertiary);
    cursor: help;
  }

  .dr-preset__timezone-hint:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  @container dr-preset (max-width: 309px) {
    .dr-preset {
      flex-wrap: wrap;
      gap: 6px;
      align-items: stretch;
    }

    .dr-preset__select,
    .dr-preset__range {
      flex: 1 1 100%;
      width: 100% !important;
    }

    .dr-preset__viewport,
    .dr-preset__picker {
      width: 100% !important;
      min-width: 0;
    }
  }

  /* 含时间选择器最小需要 92 + 276 + 18 + 2 × 4 = 394px，窄于该宽度时整组换行。 */
  @container dr-preset (max-width: 393px) {
    .dr-preset-shell--datetime .dr-preset {
      flex-wrap: wrap;
      gap: 6px;
      align-items: stretch;
    }

    .dr-preset-shell--datetime .dr-preset__select,
    .dr-preset-shell--datetime .dr-preset__range {
      flex: 1 1 100%;
      width: 100% !important;
    }

    .dr-preset-shell--datetime .dr-preset__viewport,
    .dr-preset-shell--datetime .dr-preset__picker {
      width: 100% !important;
      min-width: 0;
    }
  }

  @media (max-width: 720px) {
    .dr-preset {
      width: 100%;
      flex-wrap: wrap;
      gap: 6px;
      align-items: stretch;
    }

    .dr-preset__select,
    .dr-preset__range {
      flex: 1 1 100%;
      width: 100% !important;
    }

    .dr-preset__viewport,
    .dr-preset__picker {
      width: 100% !important;
      min-width: 0;
    }

    .dr-preset :deep(.dr-preset__picker.el-date-editor) {
      display: grid;
      grid-template-columns: 16px minmax(140px, 1fr) 16px;
      min-width: 196px;
      height: auto;
      padding-block: 4px;
    }

    .dr-preset :deep(.dr-preset__picker .el-range-input) {
      width: 100%;
    }

    .dr-preset :deep(.dr-preset__picker .el-range-input:first-of-type) {
      grid-area: 1 / 2;
    }

    .dr-preset :deep(.dr-preset__picker .el-range-input:last-of-type) {
      grid-area: 2 / 2;
    }

    .dr-preset :deep(.dr-preset__picker .el-range-separator) {
      grid-area: 2 / 1;
      width: auto;
    }

    .dr-preset :deep(.dr-preset__picker .el-range__close-icon) {
      grid-area: 1 / 3;
    }
  }
</style>

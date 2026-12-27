<template>
  <div
    class="row-actions button-row--gap"
    :class="{
      'row-actions--nowrap': nowrap,
      'row-actions--compact': visibleControlCount >= 3,
    }"
  >
    <!-- 3 个及以下操作全部平铺；超过 3 个时直显常用操作，其余至少 2 项再折进"更多" -->
    <el-button
      v-for="a in inlineActions"
      :key="a.key"
      size="small"
      :type="a.danger ? 'danger' : a.warning ? 'warning' : 'primary'"
      :plain="!a.solid"
      :loading="!!a.loading"
      :disabled="!!a.disabled"
      :title="a.disabled && a.disabledReason ? a.disabledReason : undefined"
      v-track-click="a.track"
      @click.stop="trigger(a)"
    >
      <el-icon v-if="iconFor(a)" class="row-actions__action-icon"
        ><component :is="iconFor(a)"
      /></el-icon>
      {{ a.label }}
    </el-button>

    <!-- 剩余操作折叠到"更多"dropdown -->
    <el-dropdown v-if="moreActions.length" trigger="click" @command="onCommand">
      <el-button size="small" plain class="row-actions__more" @click.stop>
        {{ t('rowActions.more') }}
        <el-icon class="row-actions__caret"><ArrowDown /></el-icon>
      </el-button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item
            v-for="a in moreActions"
            :key="a.key"
            :command="a.key"
            :disabled="!!a.disabled"
            :divided="!!a.divided"
            :class="{
              'row-actions__danger-item': a.danger,
              'row-actions__warning-item': a.warning,
            }"
          >
            <span v-track-click="a.track" class="row-actions__item-content">
              <el-icon v-if="iconFor(a)" class="row-actions__item-icon">
                <component :is="iconFor(a)" />
              </el-icon>
              {{ a.label }}
            </span>
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import type { Component } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { resolveRowActionGrouping } from './rowActions'

  const { t } = useI18n({ useScope: 'global' })
  import {
    ArrowDown,
    ArrowRight,
    Ban,
    CircleCheck,
    Copy,
    Download,
    Eye,
    KeyRound,
    PauseCircle,
    Pencil,
    Play,
    Power,
    RotateCcw,
    SlidersHorizontal,
    Trash2,
  } from '@lucide/vue'

  /**
   * 行操作的统一抽象。收敛表格操作列：
   * - 总数 <= 3 个操作时全部平铺直显，不出现“更多”下拉
   * - 总数 > 3 个时默认直显 2 个常用/主操作，其余收进“更多”下拉
   * - “更多”下拉内始终至少保留 2 项；若剩余仅 1 项则直接平铺，避免单一项下拉
   *
   * 用法:
   *   <RowActions
   *     :actions="[
   *       { key: 'detail', label: '详情', primary: true, onClick: () => view(row) },
   *       { key: 'edit', label: '编辑', onClick: () => edit(row) },
   *       { key: 'toggle', label: row.enabled ? '停用' : '启用', onClick: () => toggle(row) },
   *       { key: 'delete', label: '删除', danger: true, divided: true, onClick: () => del(row) },
   *     ]"
   *   />
   *
   * 折叠规则（仅总数 > 3 时生效）:
   * - 标 primary: true 的优先直显
   * - 没 primary 的:第一个非 danger / 非 disabled 的当主按钮，再按顺序补足至 inlineLimit
   * - 其余进 dropdown,danger 项加红色 + 可加 divided 隔开
   */

  export interface RowAction {
    /** 唯一 key,用于 dropdown command */
    key: string
    /** 显示文字 */
    label: string
    /** 标记为主操作(直显) */
    primary?: boolean
    /** 危险操作(主按钮变红 / 下拉项变红) */
    danger?: boolean
    /** 有显式风险但可恢复的操作(使用警告色) */
    warning?: boolean
    /** 主按钮 plain → solid */
    solid?: boolean
    /** 禁用 */
    disabled?: boolean
    /** 禁用原因提示（hover/辅助技术可见） */
    disabledReason?: string
    /** loading 态(只在主按钮位置有效) */
    loading?: boolean
    /** 操作图标；未显式指定时按 key 使用共享语义映射 */
    icon?: Component
    /** dropdown 项前画一条分隔线(典型:把 danger 项隔出来) */
    divided?: boolean
    /** 复用调用方的点击埋点元数据 */
    track?: Record<string, unknown>
    /** 点击回调 */
    onClick: () => void | Promise<void>
  }

  const props = withDefaults(
    defineProps<{
      actions: RowAction[]
      /** 超过 3 个操作需要折叠时，最多直显几个行操作（默认 2）；总数 <= 3 或剩余仅 1 项时直接平铺。 */
      inlineLimit?: number
      /** 默认单行不折行，避免表格操作列折成两行撑高全表；调用方预留足够操作列宽即可。 */
      nowrap?: boolean
    }>(),
    { inlineLimit: 2, nowrap: true },
  )

  const visibleActions = computed(() => props.actions.filter(Boolean))

  const actionIcons: Record<string, Component> = {
    detail: Eye,
    view: Eye,
    edit: Pencil,
    reset: KeyRound,
    'reset-password': KeyRound,
    revoke: Ban,
    disable: Ban,
    enable: CircleCheck,
    approve: CircleCheck,
    reject: Ban,
    activate: CircleCheck,
    trigger: Play,
    test: Play,
    trace: ArrowRight,
    retry: RotateCcw,
    replay: RotateCcw,
    clone: Copy,
    copy: Copy,
    export: Download,
    'export-bundle': Download,
    delete: Trash2,
    archive: Trash2,
    toggle: Power,
    switch: ArrowRight,
    instances: Play,
    dag: Eye,
    designer: Pencil,
    'version-diff': Copy,
    validate: CircleCheck,
    'active-run-limit': SlidersHorizontal,
    'schedule-toggle': PauseCircle,
    init: Play,
    suspend: Ban,
    audit: Eye,
    redispatch: RotateCcw,
    cancel: Ban,
    rotate: RotateCcw,
  }

  function iconFor(action: RowAction): Component | undefined {
    return action.icon ?? actionIcons[action.key] ?? ArrowRight
  }

  const grouping = computed(() => resolveRowActionGrouping(visibleActions.value, props.inlineLimit))
  const inlineActions = computed(() => grouping.value.inline)
  const moreActions = computed(() => grouping.value.more)
  // 包含“更多”按钮在内达到 3 枚及以上控件时统一启用紧凑尺寸，避免 2 直显 + 更多撑爆操作列
  const visibleControlCount = computed(() => grouping.value.controlCount)

  function trigger(a: RowAction) {
    if (a.disabled) return
    void a.onClick()
  }

  function onCommand(key: string) {
    const a = visibleActions.value.find((x) => x.key === key)
    if (a) trigger(a)
  }
</script>

<style scoped>
  .row-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    min-width: 0;
    max-width: 100%;
  }

  .row-actions--nowrap {
    display: inline-flex;
    flex-wrap: nowrap;
    width: max-content;
    max-width: none;
    vertical-align: middle;
  }

  .row-actions :deep(.el-button) {
    min-width: 0;
    max-width: 100%;
    height: var(--table-action-h, 24px);
    min-height: var(--table-action-h, 24px);
    padding: 0 clamp(6px, 0.6vw, 9px);
    font-size: var(--table-action-font-size, 12px);
    font-weight: 600;
    letter-spacing: 0;
    white-space: nowrap;
  }

  .row-actions__action-icon {
    font-size: 13px;
    margin-right: 3px;
  }

  /* 3 个及以上操作平铺时收紧尺寸，减少操作列横向占用 */
  .row-actions--compact {
    gap: 3px;
  }

  .row-actions--compact :deep(.el-button) {
    height: var(--table-action-h, 24px);
    min-height: var(--table-action-h, 24px);
    padding: 0 6px;
    font-size: var(--table-action-font-size, 12px);
    font-weight: 500;
  }

  .row-actions--compact .row-actions__action-icon {
    font-size: 12px;
    margin-right: 2px;
  }

  .row-actions :deep(.el-button.is-plain:not(.is-disabled)) {
    background: transparent;
    border-color: var(--color-border-light);
    box-shadow: none;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .row-actions :deep(.el-button.is-plain:not(.is-disabled):hover) {
    background: color-mix(in srgb, var(--button-soft-text) 8%, transparent);
    border-color: color-mix(in srgb, var(--button-soft-text) 32%, var(--color-border));
  }

  .row-actions__more {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .row-actions__caret {
    font-size: var(--font-size-xs);
  }

  .row-actions__item-icon {
    margin-right: 4px;
    vertical-align: -2px;
  }

  :global(.row-actions__danger-item) {
    color: var(--color-danger-text) !important;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  :global(.row-actions__danger-item:hover) {
    background: color-mix(in srgb, var(--color-danger) 12%, transparent) !important;
  }

  :global(.row-actions__warning-item) {
    color: var(--color-warning-text) !important;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  :global(.row-actions__warning-item:hover) {
    background: color-mix(in srgb, var(--color-warning) 12%, transparent) !important;
  }
</style>

<template>
  <el-popover
    v-model:visible="open"
    :placement="collapsed ? 'right-end' : 'top-start'"
    trigger="hover"
    :show-after="120"
    :hide-after="520"
    transition="sidebar-status-fade"
    width="auto"
    :show-arrow="false"
    :popper-options="popoverOptions"
    :popper-class="collapsed ? 'sidebar-status-popper is-from-collapsed' : 'sidebar-status-popper'"
  >
    <template #reference>
      <button
        type="button"
        class="sidebar-status__trigger"
        :class="[`is-${status.tone}`, { 'is-collapsed': collapsed, 'is-open': open }]"
        role="status"
        aria-live="polite"
        :aria-label="`${t(status.labelKey)} · v${appVersion}`"
        @click="onTriggerClick"
      >
        <span class="sidebar-status__dot-wrap" aria-hidden="true">
          <span class="sidebar-status__dot" :class="`is-${status.tone}`" />
        </span>
        <span class="sidebar-status__text" :aria-hidden="collapsed">
          <span class="sidebar-status__label">{{ t(status.labelKey) }}</span>
          <span class="sidebar-status__ver">
            v{{ appVersion }}
            <span v-if="hasUnreadRelease" class="sidebar-status__ver-dot" aria-hidden="true" />
          </span>
        </span>
      </button>
    </template>

    <div class="sidebar-status-card" :class="`is-${status.tone}`">
      <div class="sidebar-status-card__body">
        <div class="sidebar-status-card__head">
          <span class="sidebar-status__dot-wrap" aria-hidden="true">
            <span class="sidebar-status__dot" :class="`is-${status.tone}`" />
          </span>
          <span class="sidebar-status-card__title">{{ t(status.labelKey) }}</span>
          <span class="sidebar-status-card__ver">v{{ appVersion }}</span>
        </div>

        <p class="sidebar-status-card__desc">{{ t(status.descriptionKey) }}</p>

        <div v-if="affectedItems.length" class="sidebar-status-card__affected">
          <div class="sidebar-status-card__affected-title">
            {{ t('systemStatus.affectedSummary', { n: affectedItems.length }) }}
          </div>
          <div class="sidebar-status-card__chips">
            <span
              v-for="item in affectedItems"
              :key="item.code"
              class="sidebar-status-card__chip"
              :class="`is-${item.tone}`"
            >
              <span class="sidebar-status-card__chip-dot" aria-hidden="true" />
              <span>{{ item.label }}</span>
            </span>
          </div>
        </div>

        <div
          class="sidebar-status-card__meta"
          :title="`${t('common.updatedAt')}：${syncedTimeLabel}`"
        >
          <Clock :size="12" class="sidebar-status-card__meta-icon" aria-hidden="true" />
          <span class="sidebar-status-card__meta-value">{{ syncedTimeLabel }}</span>
        </div>
      </div>

      <div class="sidebar-status-card__actions">
        <button
          v-if="canOpenStatusPage"
          type="button"
          class="sidebar-status-card__link"
          :class="{ 'is-active': route.path === '/system/status' }"
          @click="navigate('/system/status')"
        >
          <HeartPulse :size="14" class="sidebar-status-card__link-icon" aria-hidden="true" />
          <span>{{ t('page.systemStatus.title') }}</span>
          <ChevronRight :size="14" class="sidebar-status-card__arrow" aria-hidden="true" />
        </button>
        <button
          v-if="canOpenDiagnostic"
          type="button"
          class="sidebar-status-card__link"
          :class="{ 'is-active': route.path === '/ops/diagnostic' }"
          @click="navigate('/ops/diagnostic')"
        >
          <Activity :size="14" class="sidebar-status-card__link-icon" aria-hidden="true" />
          <span>{{ t('page.opsDiagnostic.title') }}</span>
          <ChevronRight :size="14" class="sidebar-status-card__arrow" aria-hidden="true" />
        </button>
        <button
          v-if="canOpenMaintenance"
          type="button"
          class="sidebar-status-card__link"
          :class="{
            'is-active': route.path === '/system/settings' && route.query.tab === 'maintenance',
          }"
          @click="navigate('/system/settings', { tab: 'maintenance' })"
        >
          <Wrench :size="14" class="sidebar-status-card__link-icon" aria-hidden="true" />
          <span>{{ t('page.systemMaintenance.title') }}</span>
          <ChevronRight :size="14" class="sidebar-status-card__arrow" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="sidebar-status-card__link"
          :class="{ 'is-active': releaseNotesOpen }"
          @click="openWhatIsNew"
        >
          <Megaphone :size="14" class="sidebar-status-card__link-icon" aria-hidden="true" />
          <span>{{ t('nav.releaseNotes') }}</span>
          <span v-if="hasUnreadRelease" class="sidebar-status__ver-dot" aria-hidden="true" />
          <ChevronRight :size="14" class="sidebar-status-card__arrow" aria-hidden="true" />
        </button>
      </div>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Activity, ChevronRight, Clock, HeartPulse, Megaphone, Wrench } from '@lucide/vue'
  import { useAppStore } from '@/stores/app'
  import { useRouteAccess } from '@/composables/useRouteAccess'
  import { useReleaseNotes } from '@/composables/useReleaseNotes'
  import { fmtDatetime } from '@/utils/datetime'
  import type { SidebarOperationalStatus } from '../sidebarOperationalStatus'

  const props = defineProps<{
    status: SidebarOperationalStatus
    appVersion: string
    lastSyncedAt?: string | null
    collapsed?: boolean
  }>()

  const { t, te } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const router = useRouter()
  const app = useAppStore()
  const { canOpenPath } = useRouteAccess()
  const { hasUnreadRelease, releaseNotesOpen, openReleaseNotes } = useReleaseNotes()
  const open = ref(false)

  const syncedTimeLabel = computed(() =>
    props.lastSyncedAt ? fmtDatetime(props.lastSyncedAt) : '—',
  )
  const popoverOptions = computed(() => ({
    modifiers: [
      {
        name: 'offset',
        options: {
          // 展开态在侧边栏内左右各留 8px 呼吸边距（触发器起点距侧栏外缘 11px，左移 2px 落于 9px = 1px 边线 + 8px）
          offset: props.collapsed ? [0, 14] : [-2, 10],
        },
      },
    ],
  }))
  const canOpenStatusPage = computed(() => canOpenPath('/system/status'))
  const canOpenDiagnostic = computed(() => canOpenPath('/ops/diagnostic'))
  const canOpenMaintenance = computed(() => canOpenPath('/system/settings'))

  function localizeComponentName(code: string): string {
    const statusKey = `systemStatus.components.${code}.name`
    if (te(statusKey)) return t(statusKey)
    const suffix = code
      .split(/[-_.]/)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join('')
    const fallbackKey = `degradation.source${suffix}`
    return te(fallbackKey) ? t(fallbackKey) : code
  }

  const affectedItems = computed(() => {
    const map = new Map<
      string,
      { code: string; label: string; tone: 'danger' | 'warning' | 'info' }
    >()
    for (const c of app.unhealthyComponents ?? []) {
      const tone =
        c.status === 'OUTAGE' ? 'danger' : c.status === 'MAINTENANCE' ? 'info' : 'warning'
      map.set(c.code, { code: c.code, label: localizeComponentName(c.code), tone })
    }
    for (const src of app.activeDegradationSources ?? []) {
      if (!map.has(src)) {
        map.set(src, { code: src, label: localizeComponentName(src), tone: 'warning' })
      }
    }
    return [...map.values()]
  })

  function navigate(path: string, query?: Record<string, string>) {
    void router.push({ path, query })
  }

  function onTriggerClick() {
    if (canOpenStatusPage.value) {
      navigate('/system/status')
    }
  }

  function openWhatIsNew() {
    openReleaseNotes()
  }
</script>

<style scoped>
  .sidebar-status__trigger {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: 1 1 auto;
    min-width: 0;
    height: 30px;
    padding: 0 4px;
    border: 1px solid transparent;
    border-radius: 7px;
    background: transparent;
    color: var(--layout-sidebar-text);
    font: inherit;
    font-size: 11.5px;
    text-align: left;
    cursor: pointer;
    transition:
      padding var(--motion-collapse-duration) var(--motion-collapse-ease),
      gap var(--motion-collapse-duration) var(--motion-collapse-ease),
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .sidebar-status__trigger:hover,
  .sidebar-status__trigger.is-open {
    background: var(--layout-sidebar-hover-bg);
    color: var(--layout-sidebar-active-text);
  }

  .sidebar-status__trigger:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .sidebar-status__text {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex: 1 1 auto;
    min-width: 0;
    max-width: 160px;
    overflow: hidden;
    opacity: 1;
    transition:
      max-width var(--motion-collapse-duration) var(--motion-collapse-ease),
      opacity var(--motion-duration-sm) var(--motion-ease-standard) 50ms;
  }

  .sidebar-status__trigger.is-collapsed {
    flex: 0 0 auto;
    width: 30px;
    gap: 0;
    padding: 0 8px;
  }

  .sidebar-status__trigger.is-collapsed .sidebar-status__text {
    flex: 0 0 auto;
    max-width: 0;
    opacity: 0;
    transition:
      max-width var(--motion-collapse-duration) var(--motion-collapse-ease),
      opacity var(--motion-duration-fast) var(--motion-ease-standard) 0ms;
  }

  .sidebar-status__trigger.is-degraded,
  .sidebar-status__trigger.is-read-only,
  .sidebar-status__trigger.is-admin-bypass {
    background: color-mix(in srgb, var(--color-warning) 8%, transparent);
    border-color: color-mix(in srgb, var(--color-warning) 24%, transparent);
  }

  .sidebar-status__trigger.is-maintenance,
  .sidebar-status__trigger.is-outage {
    background: color-mix(in srgb, var(--color-danger) 8%, transparent);
    border-color: color-mix(in srgb, var(--color-danger) 28%, transparent);
  }

  /* 独立 12px 盒子承载圆点与外扩脉冲环，彻底杜绝任何边角裁切 */
  .sidebar-status__dot-wrap {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 12px;
    height: 12px;
    flex-shrink: 0;
  }

  .sidebar-status__dot {
    position: relative;
    width: 7px;
    height: 7px;
    border-radius: 999px;
    --dot-color: var(--color-text-tertiary);
    background: var(--dot-color);
  }

  .sidebar-status__dot::after {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: 999px;
    background: var(--dot-color);
    opacity: 0;
    pointer-events: none;
  }

  .sidebar-status__dot.is-normal {
    --dot-color: var(--color-success);
    box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--color-success) 20%, transparent);
  }

  .sidebar-status__dot.is-normal::after {
    animation: sidebar-status-pulse 3.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .sidebar-status__dot.is-scheduled {
    --dot-color: var(--color-info);
    box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--color-info) 22%, transparent);
  }

  .sidebar-status__dot.is-read-only,
  .sidebar-status__dot.is-admin-bypass,
  .sidebar-status__dot.is-degraded {
    --dot-color: var(--color-warning);
    box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--color-warning) 24%, transparent);
  }

  .sidebar-status__dot.is-read-only::after,
  .sidebar-status__dot.is-admin-bypass::after,
  .sidebar-status__dot.is-degraded::after {
    animation: sidebar-status-pulse 2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .sidebar-status__dot.is-maintenance,
  .sidebar-status__dot.is-outage {
    --dot-color: var(--color-danger);
    box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--color-danger) 26%, transparent);
  }

  .sidebar-status__dot.is-maintenance::after,
  .sidebar-status__dot.is-outage::after {
    animation: sidebar-status-pulse 1.6s cubic-bezier(0.22, 1, 0.36, 1) infinite;
  }

  .sidebar-status__dot.is-unknown {
    --dot-color: var(--color-text-tertiary);
    box-shadow: 0 0 0 2.5px color-mix(in srgb, var(--color-text-tertiary) 18%, transparent);
  }

  @keyframes sidebar-status-pulse {
    0% {
      transform: scale(0.9);
      opacity: 0.45;
    }
    70%,
    100% {
      transform: scale(2.15);
      opacity: 0;
    }
  }

  .sidebar-status__label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 550;
    letter-spacing: 0.01em;
  }

  .sidebar-status__ver {
    flex-shrink: 0;
    color: var(--layout-sidebar-text-muted);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 500;
    letter-spacing: -0.03em;
    line-height: 1.3;
    font-variant-numeric: tabular-nums;
  }

  /* ── 状态浮层卡片 ── */
  .sidebar-status-card {
    --status-tone-color: var(--color-text-tertiary);
    display: flex;
    flex-direction: column;
  }

  .sidebar-status-card.is-normal {
    --status-tone-color: var(--color-success);
  }

  .sidebar-status-card.is-scheduled {
    --status-tone-color: var(--color-info);
  }

  .sidebar-status-card.is-read-only,
  .sidebar-status-card.is-admin-bypass,
  .sidebar-status-card.is-degraded {
    --status-tone-color: var(--color-warning);
  }

  .sidebar-status-card.is-maintenance,
  .sidebar-status-card.is-outage {
    --status-tone-color: var(--color-danger);
  }

  .sidebar-status-card__affected {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 2px;
  }

  .sidebar-status-card__affected-title {
    font-size: 11px;
    font-weight: 600;
    color: var(--color-text-tertiary);
  }

  .sidebar-status-card__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .sidebar-status-card__chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 7px;
    border-radius: var(--radius-pill);
    font-size: 11px;
    font-weight: 500;
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .sidebar-status-card__chip-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-warning);
  }

  .sidebar-status-card__chip.is-danger .sidebar-status-card__chip-dot {
    background: var(--color-danger);
  }

  .sidebar-status-card__chip.is-info .sidebar-status-card__chip-dot {
    background: var(--color-info);
  }

  .sidebar-status-card__body {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 12px 12px 10px;
    background: linear-gradient(
      180deg,
      color-mix(in srgb, var(--status-tone-color) 7%, transparent) 0%,
      transparent 52px
    );
  }

  .sidebar-status-card__head {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .sidebar-status-card__title {
    flex: 1 1 auto;
    min-width: 0;
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: var(--color-text-primary);
  }

  .sidebar-status-card__ver {
    flex-shrink: 0;
    padding: 1px 6px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--color-border);
    background: color-mix(in srgb, var(--color-bg-subtle) 85%, transparent);
    color: var(--color-text-secondary);
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 600;
    line-height: 1.35;
    font-variant-numeric: tabular-nums;
  }

  .sidebar-status-card__desc {
    margin: 0;
    font-size: 11.5px;
    line-height: 1.45;
    color: var(--color-text-secondary);
    text-wrap: pretty;
  }

  .sidebar-status-card__meta {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 1px;
    padding: 5px 8px;
    border-radius: var(--radius-control);
    border: 1px solid color-mix(in srgb, var(--color-border-light) 85%, transparent);
    background: color-mix(in srgb, var(--color-bg-subtle) 65%, transparent);
    font-size: 11px;
  }

  .sidebar-status-card__meta-icon {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
  }

  .sidebar-status-card__meta-value {
    font-family: var(--font-mono);
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .sidebar-status-card__actions {
    display: flex;
    flex-direction: column;
    gap: 1px;
    padding: 5px;
    border-top: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-subtle) 35%, transparent);
  }

  .sidebar-status-card__link {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 30px;
    padding: 0 8px;
    border: 0;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-secondary);
    font: inherit;
    font-size: 12.5px;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .sidebar-status-card__link-icon {
    flex-shrink: 0;
    color: var(--color-text-tertiary);
    transition: color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .sidebar-status-card__link:hover,
  .sidebar-status-card__link.is-active {
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .sidebar-status-card__link.is-active {
    background: color-mix(in srgb, var(--color-primary) 10%, transparent);
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .sidebar-status-card__link:hover .sidebar-status-card__link-icon,
  .sidebar-status-card__link.is-active .sidebar-status-card__link-icon {
    color: var(--color-primary-text);
  }

  .sidebar-status-card__link:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: -2px;
  }

  .sidebar-status-card__arrow {
    margin-left: auto;
    color: var(--color-text-tertiary);
    opacity: 0.65;
    transition:
      transform var(--motion-duration-fast) var(--motion-ease-standard),
      opacity var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .sidebar-status-card__link:hover .sidebar-status-card__arrow {
    opacity: 1;
    transform: translateX(2px);
  }

  .sidebar-status__ver {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .sidebar-status__ver-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-primary);
    flex-shrink: 0;
  }

  @media (prefers-reduced-motion: reduce) {
    .sidebar-status__trigger,
    .sidebar-status__text,
    .sidebar-status-card__link,
    .sidebar-status-card__link-icon,
    .sidebar-status-card__arrow {
      transition: none;
    }

    .sidebar-status-card__link:hover .sidebar-status-card__arrow {
      transform: none;
    }

    .sidebar-status__dot.is-normal::after,
    .sidebar-status__dot.is-read-only::after,
    .sidebar-status__dot.is-admin-bypass::after,
    .sidebar-status__dot.is-degraded::after,
    .sidebar-status__dot.is-maintenance::after,
    .sidebar-status__dot.is-outage::after {
      animation: none;
    }
  }
</style>

<style>
  .el-popover.sidebar-status-popper {
    width: calc(var(--ui-sidebar-w) - 18px) !important;
    min-width: calc(var(--ui-sidebar-w) - 18px) !important;
    max-width: calc(var(--ui-sidebar-w) - 18px) !important;
    padding: 0 !important;
    overflow: hidden;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border);
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-pop);
  }

  .el-popover.sidebar-status-popper.is-from-collapsed {
    width: 216px !important;
    min-width: 216px !important;
    max-width: 216px !important;
  }

  /* 轻柔进出动效：出现利落（180ms），离开舒缓渐隐（360ms） */
  .sidebar-status-fade-enter-active {
    transition:
      opacity 180ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .sidebar-status-fade-leave-active {
    transition:
      opacity 360ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 360ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .sidebar-status-fade-enter-from,
  .sidebar-status-fade-leave-to {
    opacity: 0;
    transform: translateY(4px) scale(0.985);
  }

  @media (prefers-reduced-motion: reduce) {
    .sidebar-status-fade-enter-active,
    .sidebar-status-fade-leave-active {
      transition: none;
    }

    .sidebar-status-fade-enter-from,
    .sidebar-status-fade-leave-to {
      transform: none;
    }
  }
</style>

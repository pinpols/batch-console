<template>
  <!-- 侧栏收缩态大菜单右侧浮层：保持侧栏窄态不横向展开，点/悬停即弹出该组子菜单 -->
  <el-popover
    :visible="visible"
    placement="right-start"
    :offset="10"
    :show-after="0"
    :hide-after="0"
    width="auto"
    popper-class="nav-subflyout-popper"
  >
    <template #reference>
      <button
        type="button"
        class="nav__group-hd is-collapsed"
        :class="{ 'is-active-group': isActiveGroup }"
        :aria-label="groupTitle"
        aria-haspopup="menu"
        :aria-expanded="visible"
        :title="groupTitle"
        @click="$emit('toggle')"
        @mouseenter="$emit('enter')"
        @mouseleave="$emit('leave')"
        @focus="$emit('focus')"
        @blur="$emit('leave')"
        @keydown.arrow-right.prevent="$emit('open-now')"
        @keydown.esc="$emit('close')"
      >
        <el-icon class="nav__icon nav__group-icon">
          <component :is="group.icon" />
        </el-icon>
      </button>
    </template>

    <div
      class="nav-subflyout"
      role="menu"
      :aria-label="groupTitle"
      @mouseenter="$emit('open-now')"
      @mouseleave="$emit('leave')"
      @focusin="$emit('open-now')"
      @focusout="$emit('leave')"
      @keydown.esc="$emit('close')"
    >
      <div class="nav-subflyout__head">{{ groupTitle }}</div>
      <div class="nav-subflyout__list">
        <template
          v-for="(section, sectionIdx) in sections"
          :key="`${group.key}:${section.key ?? sectionIdx}`"
        >
          <div
            v-if="sectionIdx > 0 && section.key"
            class="nav-subflyout__divider"
            role="separator"
          />
          <RouterLink
            v-for="item in section.items"
            :key="item.path"
            :to="item.path"
            role="menuitem"
            class="nav-subflyout__item"
            :class="{ 'is-active': activeMenu === item.path }"
            @mouseenter="$emit('prefetch', item.path)"
            @click="$emit('close')"
          >
            <el-icon v-if="item.icon" class="nav-subflyout__icon" aria-hidden="true">
              <component :is="item.icon" />
            </el-icon>
            <span v-else class="nav-subflyout__dot" aria-hidden="true" />
            <span class="nav-subflyout__label">{{ resolveItemTitle(item) }}</span>
            <Check
              v-if="activeMenu === item.path"
              :size="13"
              class="nav-subflyout__check"
              aria-hidden="true"
            />
          </RouterLink>
        </template>
      </div>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
  import { Check } from '@lucide/vue'
  import type { NavigationGroup, NavigationItem } from '@/constants/navigation'

  defineProps<{
    group: NavigationGroup
    groupTitle: string
    sections: Array<{ key?: string; items: NavigationItem[] }>
    activeMenu: string | null
    isActiveGroup: boolean
    visible: boolean
    resolveItemTitle: (item: NavigationItem) => string
  }>()

  defineEmits<{
    toggle: []
    enter: []
    leave: []
    focus: []
    'open-now': []
    close: []
    prefetch: [path: string]
  }>()
</script>

<style scoped>
  .nav__group-hd.is-collapsed {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    margin: 3px auto;
    padding: 0;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: var(--layout-sidebar-text-muted);
    cursor: pointer;
    transition:
      color 0.14s ease,
      background-color 0.14s ease;
  }

  .nav__group-hd.is-collapsed :deep(.nav__group-icon) {
    font-size: 17px;
  }

  .nav__group-hd.is-collapsed:hover {
    color: var(--layout-sidebar-hover-text);
    background: var(--layout-sidebar-hover-bg, var(--color-bg-subtle));
  }

  .nav__group-hd.is-collapsed.is-active-group,
  .nav__group-hd.is-collapsed[aria-expanded='true'] {
    color: var(--layout-sidebar-active-text);
    background: var(--layout-sidebar-active-bg);
  }

  .nav__group-hd.is-collapsed:focus:not(:focus-visible) {
    /* focus-ring-override: 仅隐藏鼠标点击焦点，紧邻 :focus-visible 保留 2px 焦点环 */
    outline: none;
  }

  .nav__group-hd.is-collapsed:focus-visible {
    outline: 2px solid var(--layout-sidebar-active-marker);
    outline-offset: -2px;
  }
</style>

<style>
  /* 侧栏悬浮子菜单浮层（teleport 至 body，收缩大菜单与展开态 Hub 子入口共用） */
  .el-popover.nav-subflyout-popper {
    min-width: 164px !important;
    max-width: 248px;
    padding: 6px !important;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border);
    background: var(--color-bg-elevated);
    box-shadow: var(--shadow-pop);
  }

  .el-popover.nav-subflyout-popper.el-fade-in-linear-leave-active {
    pointer-events: none;
    transition-duration: 0.08s !important;
  }

  .nav-subflyout__head {
    padding: 5px 10px 7px;
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--color-text-tertiary);
    letter-spacing: 0.03em;
    border-bottom: 1px solid var(--color-border-light);
    margin-bottom: 4px;
  }

  .nav-subflyout__list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .nav-subflyout__item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    border-radius: var(--radius-control);
    font-size: 13px;
    line-height: 1.35;
    color: var(--color-text-secondary);
    text-decoration: none;
    transition:
      background-color 0.14s ease,
      color 0.14s ease;
  }

  .nav-subflyout__item:hover {
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .nav-subflyout__item.is-active {
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .nav-subflyout__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--color-border);
    flex-shrink: 0;
    transition:
      background-color 0.14s ease,
      transform 0.14s ease;
  }

  .nav-subflyout__item:hover .nav-subflyout__dot {
    background: var(--color-text-tertiary);
  }

  .nav-subflyout__item.is-active .nav-subflyout__dot {
    background: var(--color-primary);
    transform: scale(1.15);
  }

  .nav-subflyout__label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav-subflyout__check {
    flex-shrink: 0;
    color: var(--color-primary-text);
  }

  .nav-subflyout__icon {
    font-size: 14px;
    color: var(--color-text-tertiary);
    flex-shrink: 0;
  }

  .nav-subflyout__item:hover .nav-subflyout__icon,
  .nav-subflyout__item.is-active .nav-subflyout__icon {
    color: inherit;
  }

  .nav-subflyout__divider {
    height: 1px;
    margin: 4px 8px;
    background: var(--color-border-light);
  }

  @media (prefers-reduced-motion: reduce) {
    .nav-subflyout__item,
    .nav-subflyout__dot {
      transition: none;
    }

    .nav-subflyout__item.is-active .nav-subflyout__dot {
      transform: none;
    }
  }
</style>

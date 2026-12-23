<template>
  <Teleport to="body">
    <transition name="m-picker-sheet">
      <div
        v-if="open"
        class="m-picker__mask"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        @click="close"
        @keydown.esc="close"
        @keydown.tab="onPickerTab"
      >
        <div ref="pickerPanel" class="m-picker__sheet" tabindex="-1" @click.stop>
          <div class="m-picker__handle" aria-hidden="true" />
          <div class="m-picker__header">
            <h2 class="m-picker__title">{{ title }}</h2>
            <button
              type="button"
              class="m-picker__close"
              :aria-label="t('common.close')"
              @click="close"
            >
              <X :size="18" aria-hidden="true" />
            </button>
          </div>

          <div v-if="searchable" class="m-picker__search-wrap">
            <div class="m-picker__search">
              <Search :size="15" class="m-picker__search-icon" aria-hidden="true" />
              <input
                v-model="keyword"
                type="search"
                class="m-picker__search-input"
                :placeholder="searchPlaceholder || t('mobile.common.search')"
                :aria-label="searchPlaceholder || t('mobile.common.search')"
                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
                enterkeyhint="search"
                @input="onSearchInput"
              />
              <button
                v-if="keyword"
                type="button"
                class="m-picker__search-clear"
                :aria-label="t('mobile.common.clear')"
                @click="clearSearch"
              >
                <X :size="14" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div class="m-picker__list" role="listbox" :aria-label="title">
            <div v-if="loading && filteredOptions.length === 0" class="m-picker__state">
              {{ t('mobile.common.loading') }}
            </div>
            <div v-else-if="filteredOptions.length === 0" class="m-picker__state">
              {{ t('mobile.common.emptyForSearch') }}
            </div>
            <button
              v-for="opt in filteredOptions"
              :key="opt.value"
              type="button"
              role="option"
              :aria-selected="opt.value === modelValue"
              class="m-picker__option"
              :class="{ 'm-picker__option--active': opt.value === modelValue }"
              @click="pick(opt.value)"
            >
              <span class="m-picker__option-main">
                <span class="m-picker__option-label">{{ opt.label }}</span>
                <span v-if="opt.description" class="m-picker__option-desc">
                  {{ opt.description }}
                </span>
              </span>
              <span v-if="opt.tag" class="m-picker__option-tag">{{ opt.tag }}</span>
              <Check
                v-if="opt.value === modelValue"
                :size="18"
                class="m-picker__option-check"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<script setup lang="ts">
  import { computed, nextTick, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Check, Search, X } from '@lucide/vue'
  import { captureActiveElement, focusIfConnected } from './mobileFocus'
  import { useMobileDialogFocus } from './useMobileDialogFocus'

  export interface MobilePickerOption {
    value: string
    label: string
    description?: string
    tag?: string
  }

  const props = withDefaults(
    defineProps<{
      open: boolean
      title: string
      modelValue?: string
      options: MobilePickerOption[]
      searchable?: boolean
      searchPlaceholder?: string
      loading?: boolean
      /** 是否由父级远端过滤；为 false 时在组件内按 label/description/value 做本地过滤 */
      remoteSearch?: boolean
    }>(),
    {
      modelValue: '',
      searchable: false,
      searchPlaceholder: '',
      loading: false,
      remoteSearch: false,
    },
  )

  const emit = defineEmits<{
    'update:open': [value: boolean]
    select: [value: string]
    search: [keyword: string]
  }>()

  const { t } = useI18n({ useScope: 'global' })
  const keyword = ref('')
  const pickerPanel = ref<HTMLElement | null>(null)
  let opener: HTMLElement | null = null

  // 每次重新打开清空上次搜索词，保持默认完整列表可见且不自动拉起键盘
  watch(
    () => props.open,
    (isOpen) => {
      if (!isOpen) return
      opener = captureActiveElement()
      keyword.value = ''
    },
    { immediate: true },
  )
  const { onTab: onPickerTab } = useMobileDialogFocus(
    () => props.open,
    pickerPanel,
    () => opener,
  )
  onMounted(() => {
    if (!props.open) return
    void nextTick(() => focusIfConnected(pickerPanel.value, { preventScroll: true }))
  })

  const filteredOptions = computed(() => {
    if (props.remoteSearch) return props.options
    const kw = keyword.value.trim().toLowerCase()
    if (!kw) return props.options
    return props.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(kw) ||
        opt.value.toLowerCase().includes(kw) ||
        (opt.description?.toLowerCase().includes(kw) ?? false),
    )
  })

  function onSearchInput() {
    if (props.remoteSearch) emit('search', keyword.value.trim())
  }

  function clearSearch() {
    keyword.value = ''
    if (props.remoteSearch) emit('search', '')
  }

  function close() {
    emit('update:open', false)
  }

  function pick(value: string) {
    emit('select', value)
    emit('update:open', false)
  }
</script>

<style>
  /* 公共移动端底部选择器抽屉：替代桌面悬浮 el-select，避免真机 iOS 键盘遮挡下拉层 */
  .m-picker__mask {
    position: fixed;
    inset: 0;
    z-index: calc(var(--z-modal) + 10);
    display: flex;
    align-items: flex-end;
    justify-content: center;
    background: rgb(15 23 42 / 46%);
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
  }

  .m-picker__sheet {
    width: 100%;
    max-width: 460px;
    max-height: 78dvh;
    display: flex;
    flex-direction: column;
    padding: 8px 0 calc(16px + env(safe-area-inset-bottom, 0));
    border-radius: 26px 26px 0 0;
    background: color-mix(
      in srgb,
      var(--ios-bg-elevated, var(--color-bg-elevated)) 92%,
      transparent
    );
    backdrop-filter: saturate(180%) blur(20px);
    -webkit-backdrop-filter: saturate(180%) blur(20px);
    border-top: 1px solid var(--m-liquid-border, var(--color-border-light));
    box-shadow:
      0 -12px 36px rgb(15 23 42 / 22%),
      inset 0 1px 0 rgb(255 255 255 / 72%);
    color: var(--ios-label-primary, var(--color-text-primary));
    font-family: var(--m-font-sans);
  }

  html.dark .m-picker__sheet {
    background: color-mix(in srgb, var(--m-surface-dark-glass) 88%, transparent);
    border-top-color: rgb(255 255 255 / 14%);
    box-shadow:
      0 -16px 44px rgb(0 0 0 / 58%),
      inset 0 1px 0 rgb(255 255 255 / 12%);
  }

  .m-picker__handle {
    width: 38px;
    height: 4px;
    margin: 0 auto 8px;
    border-radius: 999px;
    background: var(--ios-separator, var(--color-border));
    flex-shrink: 0;
  }

  .m-picker__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 16px 10px;
    flex-shrink: 0;
  }

  .m-picker__title {
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    color: var(--ios-label-primary, var(--color-text-primary));
  }

  .m-picker__close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: 50%;
    background: var(--ios-fill-quaternary, var(--color-bg-subtle));
    color: var(--ios-label-secondary, var(--color-text-secondary));
    cursor: pointer;
  }

  .m-picker__close:active {
    opacity: 0.7;
  }

  .m-picker__search-wrap {
    padding: 0 16px 10px;
    flex-shrink: 0;
  }

  .m-picker__search {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    padding: 0 14px;
    border-radius: var(--m-radius-pill, 999px);
    background: var(--ios-fill-quaternary, var(--color-bg-subtle));
    border: 1px solid var(--m-border-subtle, var(--color-border-light));
    transition:
      border-color 0.16s ease,
      box-shadow 0.16s ease,
      background 0.16s ease;
  }

  .m-picker__search:focus-within {
    border-color: color-mix(in srgb, var(--ios-blue, var(--color-primary)) 65%, transparent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-blue, var(--color-primary)) 16%, transparent);
  }

  .m-picker__search-icon {
    flex-shrink: 0;
    color: var(--ios-label-tertiary, var(--color-text-tertiary));
  }

  .m-picker__search-input {
    flex: 1;
    min-width: 0;
    border: 0;
    /* focus-ring-override: 焦点环由外层 .m-picker__search:focus-within 呈现 */
    outline: none;
    background: transparent;
    color: var(--ios-label-primary, var(--color-text-primary));
    font-family: inherit;
    /* 保持 >= 16px，杜绝 iOS Safari 聚焦自动放大 */
    font-size: 16px;
    line-height: 1.4;
  }

  .m-picker__search-input::placeholder {
    color: var(--ios-label-tertiary, var(--color-text-tertiary));
    font-size: 14px;
  }

  .m-picker__search-clear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border: 0;
    border-radius: 50%;
    background: var(--ios-fill-tertiary, var(--color-border-light));
    color: var(--ios-label-secondary, var(--color-text-secondary));
    cursor: pointer;
    flex-shrink: 0;
  }

  .m-picker__list {
    flex: 1;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding: 0 10px;
  }

  .m-picker__state {
    padding: 28px 16px;
    text-align: center;
    font-size: 13.5px;
    color: var(--ios-label-tertiary, var(--color-text-tertiary));
  }

  .m-picker__option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    min-height: 48px;
    padding: 10px 12px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: var(--ios-label-primary, var(--color-text-primary));
    font-family: inherit;
    text-align: left;
    cursor: pointer;
    transition: background 0.14s ease;
  }

  .m-picker__option:active {
    background: var(--ios-fill-quaternary, var(--color-bg-subtle));
  }

  .m-picker__option--active {
    background: color-mix(in srgb, var(--ios-blue, var(--color-primary)) 11%, transparent);
  }

  .m-picker__option-main {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    flex: 1;
  }

  .m-picker__option-label {
    font-size: 14.5px;
    font-weight: 600;
    color: var(--ios-label-primary, var(--color-text-primary));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-picker__option--active .m-picker__option-label {
    color: var(--ios-blue, var(--color-primary));
  }

  .m-picker__option-desc {
    font-size: 12px;
    color: var(--ios-label-tertiary, var(--color-text-tertiary));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .m-picker__option-tag {
    padding: 2px 7px;
    border-radius: var(--m-radius-pill, 999px);
    background: var(--ios-fill-tertiary, var(--color-bg-subtle));
    color: var(--ios-label-secondary, var(--color-text-secondary));
    font-size: 11px;
    font-weight: 600;
    flex-shrink: 0;
  }

  .m-picker__option-check {
    color: var(--ios-blue, var(--color-primary));
    flex-shrink: 0;
  }

  .m-picker-sheet-enter-active,
  .m-picker-sheet-leave-active {
    transition: opacity 0.2s ease;
  }
  .m-picker-sheet-enter-active .m-picker__sheet,
  .m-picker-sheet-leave-active .m-picker__sheet {
    transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .m-picker-sheet-enter-from,
  .m-picker-sheet-leave-to {
    opacity: 0;
  }
  .m-picker-sheet-enter-from .m-picker__sheet,
  .m-picker-sheet-leave-to .m-picker__sheet {
    transform: translateY(100%);
  }

  @media (prefers-reduced-motion: reduce) {
    .m-picker-sheet-enter-active,
    .m-picker-sheet-leave-active,
    .m-picker-sheet-enter-active .m-picker__sheet,
    .m-picker-sheet-leave-active .m-picker__sheet {
      transition: none;
    }
  }
</style>

<template>
  <div class="m-searchbar" :class="{ 'm-searchbar--focused': focused }">
    <el-icon class="m-searchbar__icon"><Search /></el-icon>
    <input
      ref="inputRef"
      v-model="localValue"
      type="search"
      :placeholder="placeholder || t('common.search')"
      :aria-label="placeholder || t('common.search')"
      class="m-searchbar__input"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      enterkeyhint="search"
      @focus="focused = true"
      @blur="focused = false"
      @input="onInput"
    />
    <button
      v-if="localValue"
      type="button"
      class="m-searchbar__clear"
      :aria-label="t('common.clear')"
      @click="onClear"
    >
      <el-icon><CircleCloseFilled /></el-icon>
    </button>
  </div>
</template>

<script setup lang="ts">
  import { onBeforeUnmount, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { CircleX as CircleCloseFilled, Search } from '@lucide/vue'
  import { logClick } from '@/utils/logger'

  const { t } = useI18n({ useScope: 'global' })

  const props = withDefaults(
    defineProps<{
      modelValue: string
      placeholder?: string
      /** 输入防抖 ms,默认 250。设 0 关闭防抖 */
      debounce?: number
    }>(),
    { placeholder: '', debounce: 250 },
  )

  const emit = defineEmits<{
    (e: 'update:modelValue', v: string): void
    (e: 'search', v: string): void
  }>()

  const inputRef = ref<HTMLInputElement | null>(null)
  const focused = ref(false)
  const localValue = ref(props.modelValue)

  // 外部改值时同步进来
  watch(
    () => props.modelValue,
    (v) => {
      if (v !== localValue.value) {
        cancelPendingSearch()
        localValue.value = v
      }
    },
  )

  let timer: ReturnType<typeof setTimeout> | null = null
  function cancelPendingSearch() {
    if (timer) clearTimeout(timer)
    timer = null
  }
  onBeforeUnmount(cancelPendingSearch)

  function onInput() {
    emit('update:modelValue', localValue.value)
    cancelPendingSearch()
    const fire = () => {
      timer = null
      emit('search', localValue.value)
      // 提交搜索打点 — debounce 之后才记一次,避免每字符上报
      // 只记 length,不记原文(避免日志里出现敏感关键字)
      if (localValue.value.trim()) {
        logClick('mobile:search.submit', { len: localValue.value.length })
      }
    }
    if (props.debounce > 0) {
      timer = setTimeout(fire, props.debounce)
    } else {
      fire()
    }
  }

  function onClear() {
    cancelPendingSearch()
    localValue.value = ''
    emit('update:modelValue', '')
    emit('search', '')
    inputRef.value?.focus()
  }

  defineExpose({ focus: () => inputRef.value?.focus() })
</script>

<style scoped>
  /* 现代毛玻璃胶囊搜索栏：与悬浮 Dock 和筛选胶囊保持一致的通透材质与柔和聚焦光晕 */
  .m-searchbar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
    min-height: 42px;
    background: color-mix(in srgb, var(--ios-bg-elevated) 74%, transparent);
    backdrop-filter: saturate(180%) blur(20px);
    -webkit-backdrop-filter: saturate(180%) blur(20px);
    border: 1px solid var(--m-border);
    border-radius: 14px;
    box-shadow:
      0 2px 8px rgb(15 23 42 / 5%),
      inset 0 1px 0 rgb(255 255 255 / 45%);
    transition:
      border-color 0.16s ease,
      box-shadow 0.16s ease,
      background 0.16s ease;
  }

  :global(html.dark .m-searchbar) {
    background: color-mix(in srgb, #141923 68%, transparent);
    border-color: rgb(255 255 255 / 12%);
    box-shadow:
      0 4px 14px rgb(0 0 0 / 28%),
      inset 0 1px 0 rgb(255 255 255 / 8%);
  }

  .m-searchbar--focused {
    border-color: color-mix(in srgb, var(--ios-blue) 70%, transparent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--ios-blue) 18%, transparent);
  }

  .m-searchbar__icon {
    color: var(--ios-label-tertiary);
    font-size: 16px;
    flex-shrink: 0;
  }

  .m-searchbar__input {
    flex: 1;
    min-width: 0;
    height: 32px;
    border: none;
    background: transparent;
    outline: none;
    font-size: 15px;
    color: var(--ios-label-primary);
    font-family: inherit;
    letter-spacing: 0;
    -webkit-appearance: none;
  }

  .m-searchbar__input::placeholder {
    color: var(--ios-label-tertiary);
  }

  /* 去掉 type=search 自带的浏览器原生 clear icon,我们自己渲染 */
  .m-searchbar__input::-webkit-search-cancel-button,
  .m-searchbar__input::-webkit-search-decoration {
    -webkit-appearance: none;
    display: none;
  }

  .m-searchbar__clear {
    border: none;
    background: transparent;
    color: var(--ios-label-tertiary);
    padding: 4px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    transition: opacity 0.1s ease;
  }

  .m-searchbar__clear :deep(.el-icon) {
    font-size: 18px;
  }

  .m-searchbar__clear:active {
    opacity: 0.5;
  }
</style>

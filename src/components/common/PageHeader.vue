<template>
  <!-- 在聚合中心页（如平台设置）内作为子页渲染时，将主操作按钮统一 Teleport 到中心页右上角，不重复占行 -->
  <Teleport v-if="teleportToHub && hubActionsTarget && hasSlotActions" :to="hubActionsTarget">
    <slot name="actions" />
  </Teleport>
  <!--
    hideDuplicateTitle 模式下:全局顶栏已经显示标题,本组件只剩描述 / 操作按钮。
    去掉 .app-surface(卡片阴影)+ 缩小内边距,避免"卡片套卡片"的视觉层叠。
  -->
  <section
    v-else-if="shouldRenderHeader"
    class="page-header"
    :class="{
      'page-header--compact': compact,
      'page-header--actions-only': hideDuplicateTitle,
    }"
  >
    <div class="page-header__left" :class="{ 'sr-only': hideDuplicateTitle }">
      <div class="page-header__title-row">
        <h1 class="title">{{ displayTitle }}</h1>
        <el-tooltip
          v-if="shouldShowDescription && !hideDuplicateTitle"
          :content="displayDescription"
          placement="right"
          :show-after="120"
          :trigger-keys="[]"
        >
          <button type="button" class="page-header__info" :aria-label="displayDescription">
            <Info :size="14" aria-hidden="true" />
            <span class="sr-only">{{ displayDescription }}</span>
          </button>
        </el-tooltip>
      </div>
    </div>
    <div v-if="hasSlotActions || showBackButton || showForwardButton" class="actions">
      <slot name="actions" />
      <div v-if="showBackButton || showForwardButton" class="nav-arrows">
        <button
          v-if="showBackButton"
          type="button"
          class="nav-arrow-btn"
          :title="t('pageHeader.backTooltip')"
          :aria-label="t('pageHeader.backTooltip')"
          @click="goBack"
        >
          <el-icon :size="16"><ArrowLeft /></el-icon>
          <!-- 纯图标的返回不易发现，补文字 -->
          <span class="nav-arrow-btn__label">{{ t('pageHeader.backLabel') }}</span>
        </button>
        <button
          v-if="showForwardButton"
          type="button"
          class="nav-arrow-btn"
          :class="{ 'is-disabled': forwardDisabled }"
          :title="t('pageHeader.forwardTooltip')"
          :aria-label="t('pageHeader.forwardTooltip')"
          :disabled="forwardDisabled"
          @click="goForward"
        >
          <el-icon :size="16"><ArrowRight /></el-icon>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { Comment, Fragment, Text, computed, inject, ref, useSlots, watch, type VNode } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { ArrowLeft, ArrowRight, Info } from '@lucide/vue'
  import { pageTitleKey } from '@/constants/pageMeta'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from './pageHeaderHubContext'

  const { t } = useI18n({ useScope: 'global' })

  const props = withDefaults(
    defineProps<{
      title?: string
      description?: string
      /** 紧凑模式：减少上下 padding、缩小标题字号 */
      compact?: boolean
      /** 工具条风格：弱化标题，突出右侧按钮（用于减少与顶栏标题重复感） */
      toolbar?: boolean
      /**
       * 是否显示 description。**默认 true**(只要传了非空 description 就当简介展示),
       * 仅以 `GET/POST/...` 开头的接口文案自动隐藏(老页面遗留)。
       */
      showDescription?: boolean
      /** 返回按钮目标路由；传入后在标题左侧显示返回箭头 */
      backTo?: string
      /**
       * 是否显示标题。默认 auto：普通列表页若已由全局页头展示相同标题，则
       * 这里视觉隐藏标题，只保留页面说明/操作区；详情返回页仍显示。
       */
      showTitle?: boolean
      /** 聚合中心页宿主自身传 true，避免把自身也当作子页吞掉 */
      hubHost?: boolean
    }>(),
    {
      compact: undefined,
      toolbar: true,
      showDescription: true,
      hubHost: false,
    },
  )

  const slots = useSlots()
  const hubActionsTarget = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null)
  const teleportToHub = computed(() => !props.hubHost && hubActionsTarget != null)

  const router = useRouter()
  const route = useRoute()

  /** route.meta.title/description 是中文兜底,优先用 i18n `page.<pathKey>.*` 跟随语言切换。 */
  function i18nByPathKey(field: 'title' | 'description'): string {
    const pathKey = typeof route.meta.pathKey === 'string' ? route.meta.pathKey : ''
    if (!pathKey) return ''
    const key = field === 'title' ? pageTitleKey(route.path, pathKey) : `page.${pathKey}.${field}`
    const v = t(key)
    return v && v !== key ? v : ''
  }
  const displayTitle = computed(() => {
    const explicit = props.title?.trim()
    if (explicit) return explicit
    const i18nVal = i18nByPathKey('title')
    if (i18nVal) return i18nVal
    return typeof route.meta.title === 'string' ? route.meta.title : ''
  })
  const displayDescription = computed(() => {
    const explicit = props.description?.trim()
    if (explicit) return explicit
    const i18nVal = i18nByPathKey('description')
    if (i18nVal) return i18nVal
    return typeof route.meta.description === 'string' ? route.meta.description : ''
  })
  const hideDuplicateTitle = computed(() => {
    if (props.showTitle != null) return !props.showTitle
    if (props.backTo) return false
    const explicit = props.title?.trim()
    const routeTitle = typeof route.meta.title === 'string' ? route.meta.title.trim() : ''
    const i18nTitle = i18nByPathKey('title').trim()
    if (!explicit) return routeTitle !== '' || i18nTitle !== ''
    return (
      (routeTitle !== '' && explicit === routeTitle) || (i18nTitle !== '' && explicit === i18nTitle)
    )
  })

  const shouldShowDescription = computed(() => {
    const d = displayDescription.value.trim()
    if (!d) return false
    if (!props.showDescription) return false
    // 老页面遗留的"GET /api/..."这类接口文案默认不显示
    if (/^(GET|POST|PUT|DELETE|PATCH)\s/i.test(d)) return false
    return true
  })

  // history.state 在 vue-router 导航后会变,但不是响应式的;用 ref + route 监听同步
  const historyBackPath = ref<unknown>(null)
  const historyForwardPath = ref<unknown>(null)
  watch(
    () => route.fullPath,
    () => {
      historyBackPath.value = window.history.state?.back ?? null
      historyForwardPath.value = window.history.state?.forward ?? null
    },
    { immediate: true },
  )

  /**
   * 是否显示返回按钮(三种触发条件,任一满足即可):
   * 1. 显式 backTo 属性(老用法,保留兼容)
   * 2. 历史栈有上一条 in-app 记录 + 当前页未通过 meta.hideBackButton 主动关闭
   * 仪表盘、登录页等入口页设置 meta.hideBackButton = true
   */
  const showBackButton = computed(() => {
    if (hideDuplicateTitle.value && !props.backTo) return false
    if (props.backTo) return true
    if (route.meta.hideBackButton === true) return false
    return !!historyBackPath.value
  })

  // 列表页按 redesign 稿隐藏历史导航;详情页或显式开启的页面才显示前进按钮。
  const showForwardButton = computed(
    () =>
      !hideDuplicateTitle.value &&
      route.meta.hideBackButton !== true &&
      route.meta.showForwardButton === true,
  )
  const forwardDisabled = computed(() => !historyForwardPath.value)

  function hasRenderableVNode(nodes: VNode[] | undefined): boolean {
    if (!nodes || nodes.length === 0) return false
    for (const node of nodes) {
      if (node.type === Comment) continue
      if (node.type === Text && String(node.children ?? '').trim() === '') continue
      if (node.type === Fragment) {
        if (Array.isArray(node.children) && hasRenderableVNode(node.children as VNode[])) {
          return true
        }
        continue
      }
      return true
    }
    return false
  }

  const hasSlotActions = computed(() => hasRenderableVNode(slots.actions?.()))

  // 当全局顶栏已展示相同页面标题且本页无操作按钮与返回导航时，整行归零，消灭空白灰带
  const shouldRenderHeader = computed(() => {
    if (teleportToHub.value) return false
    const hasActions = hasSlotActions.value || showBackButton.value || showForwardButton.value
    if (!hasActions && hideDuplicateTitle.value) return false
    return true
  })

  function goBack() {
    if (props.backTo) {
      void router.push(props.backTo)
      return
    }
    if (historyBackPath.value) router.back()
  }

  function goForward() {
    if (historyForwardPath.value) router.forward()
  }
</script>

<style scoped>
  /* 方案 B：全桌面统一单行紧凑页头，页面说明收纳至标题旁 ⓘ 悬停提示，释放首屏纵向空间 */
  .page-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-md);
    min-width: 0;
    min-height: 32px;
    padding: 0;
    margin-bottom: 0;
    background: transparent;
  }

  .page-header--actions-only {
    justify-content: flex-end;
  }

  .page-header__title-row {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    max-width: 100%;
  }

  .title {
    margin: 0;
    font-size: var(--font-size-lg);
    font-weight: 600;
    line-height: 1.3;
    letter-spacing: -0.01em;
    color: var(--color-text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .page-header__info {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    flex-shrink: 0;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--color-text-tertiary);
    cursor: pointer;
    transition:
      color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .page-header__info:hover {
    color: var(--color-primary-text);
    background: var(--color-primary-soft);
  }

  .page-header__info:focus-visible {
    color: var(--color-primary-text);
    background: var(--color-primary-soft);
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .page-header__left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .nav-arrows {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
  }

  .nav-arrow-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--control-height-sm);
    height: var(--control-height-sm);
    flex-shrink: 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-button);
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      color var(--motion-duration-sm) var(--motion-ease-standard),
      border-color var(--motion-duration-sm) var(--motion-ease-standard),
      background-color var(--motion-duration-sm) var(--motion-ease-standard),
      transform var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .nav-arrow-btn .el-icon {
    transition: transform var(--motion-duration-sm) var(--motion-ease-standard);
  }

  .nav-arrow-btn:not(:disabled):hover .el-icon {
    transform: translateX(-2px);
  }

  .nav-arrow-btn:not(:disabled):active {
    transform: scale(0.96);
  }

  .nav-arrow-btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .nav-arrow-btn:has(.nav-arrow-btn__label) {
    width: auto;
    gap: 4px;
    padding: 0 10px 0 8px;
    font-size: var(--font-size-sm);
  }

  .nav-arrow-btn:hover {
    color: var(--color-primary-text);
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
  }

  .nav-arrow-btn.is-disabled,
  .nav-arrow-btn:disabled {
    cursor: not-allowed;
    color: var(--color-text-tertiary);
    opacity: 0.45;
  }

  .nav-arrow-btn.is-disabled:hover,
  .nav-arrow-btn:disabled:hover {
    color: var(--color-text-tertiary);
    border-color: var(--color-border-light);
    background: transparent;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: var(--space-sm);
    flex-wrap: wrap;
    min-width: 0;
    max-width: 100%;
  }

  @media (max-width: 720px) {
    .page-header {
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    .page-header__left,
    .actions {
      width: 100%;
    }

    .title {
      font-size: 17px;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    .actions {
      justify-content: flex-start;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .page-header__info,
    .nav-arrow-btn,
    .nav-arrow-btn .el-icon {
      transition: none;
    }

    .nav-arrow-btn:not(:disabled):hover .el-icon,
    .nav-arrow-btn:not(:disabled):active {
      transform: none;
    }
  }
</style>

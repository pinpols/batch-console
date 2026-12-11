<script setup lang="ts">
  import { computed, nextTick, ref } from 'vue'
  import type { ButtonInstance } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import {
    ArrowLeft,
    ArrowLeftRight,
    RotateCcw as RefreshLeft,
    RotateCw as RefreshRight,
    LayoutGrid as Rank,
    ArrowUpDown as Sort,
    Files,
    Code2,
    CircleCheck,
    Check as Select,
    Maximize2,
    Minimize2,
    Settings,
    Search,
    Type,
  } from '@lucide/vue'
  import { useDesignerStore } from '../store/useDesignerStore'
  import ShortcutHelpButton from './ShortcutHelpButton.vue'
  import NodeSearchBox from './NodeSearchBox.vue'

  const { t } = useI18n()
  const router = useRouter()
  const store = useDesignerStore()
  const searchOpen = ref(false)
  const labelsVisible = ref(false)
  const labelsToggleText = computed(() =>
    t(
      labelsVisible.value
        ? 'workflowDesignerSearch.hideLabels'
        : 'workflowDesignerSearch.showLabels',
    ),
  )
  const nodeSearch = ref<InstanceType<typeof NodeSearchBox>>()
  const searchButton = ref<ButtonInstance>()

  const searchFieldVisible = computed(() => labelsVisible.value || searchOpen.value)

  async function toggleSearch() {
    searchOpen.value = !searchOpen.value
    await nextTick()
    if (searchOpen.value) nodeSearch.value?.focus()
    else searchButton.value?.ref?.focus()
  }

  function onSearchEscape() {
    if (!labelsVisible.value) void toggleSearch()
  }

  // 设计器是全屏路由(无侧边栏),需显式返回入口;回工作流定义列表
  function goBack() {
    void router.push('/workflow/definitions')
  }

  const props = withDefaults(
    defineProps<{
      saving?: boolean
      canSave?: boolean
      /** dagre 布局方向;横向更适合展示作业依赖链 */
      layoutDirection?: 'TB' | 'LR'
      /** JSON 同步面板当前展开状态(用于 button aria-pressed),默认折叠 */
      jsonPanelOpen?: boolean
      /** 隐藏左右辅助面板,让画布占满工作区。 */
      focusMode?: boolean
      /** 已保存的工作流才有调度与时限告警设置 */
      settingsAvailable?: boolean
    }>(),
    {
      saving: false,
      canSave: true,
      layoutDirection: 'LR',
      jsonPanelOpen: false,
      focusMode: false,
    },
  )

  const emit = defineEmits<{
    (e: 'autoLayout'): void
    (e: 'undo'): void
    (e: 'redo'): void
    (e: 'validate'): void
    (e: 'save'): void
    (e: 'exportMermaid'): void
    (e: 'openQuickPalette'): void
    (e: 'openTemplateLibrary'): void
    (e: 'toggleLayoutDirection'): void
    (e: 'toggleJson'): void
    (e: 'focusNode', nodeId: string): void
    (e: 'toggleFocusMode'): void
    (e: 'openSchedule'): void
    (e: 'openMonitoring'): void
  }>()

  function onSettingsCommand(command: string) {
    if (command === 'schedule') emit('openSchedule')
    if (command === 'monitoring') emit('openMonitoring')
  }

  // 保存按钮始终保持主色语义，未保存时以小圆点提醒，不再使用危险红（避免与删除/终止混淆）
  const isDirtySaveable = computed(() => store.dirty && props.canSave)
  const layoutDirectionIcon = computed(() =>
    props.layoutDirection === 'LR' ? ArrowLeftRight : Sort,
  )
</script>

<template>
  <div
    class="designer-toolbar"
    :class="{ 'designer-toolbar--expanded': labelsVisible }"
    role="toolbar"
    :aria-label="t('workflowDesignerSpike.toolbarAriaLabel')"
  >
    <!-- 分组:返回 -->
    <div class="designer-toolbar__group">
      <el-tooltip :content="t('common.backToList')" placement="bottom" :trigger-keys="[]">
        <el-button size="small" :icon="ArrowLeft" @click="goBack">
          <span class="designer-toolbar__btn-text">{{ t('common.backToList') }}</span>
        </el-button>
      </el-tooltip>
    </div>

    <el-divider direction="vertical" />

    <!-- 分组:编辑(undo / redo) -->
    <div class="designer-toolbar__group">
      <el-button-group>
        <el-tooltip :content="t('workflowDesignerSpike.actionUndo')" placement="bottom"
          ><span class="designer-toolbar__trigger">
            <el-button
              size="small"
              :icon="RefreshLeft"
              :disabled="!store.editable || !store.canUndo"
              @click="$emit('undo')"
            >
              <span class="designer-toolbar__btn-text">{{
                t('workflowDesignerSpike.actionUndo')
              }}</span>
            </el-button>
          </span></el-tooltip
        >
        <el-tooltip :content="t('workflowDesignerSpike.actionRedo')" placement="bottom"
          ><span class="designer-toolbar__trigger">
            <el-button
              size="small"
              :icon="RefreshRight"
              :disabled="!store.editable || !store.canRedo"
              @click="$emit('redo')"
            >
              <span class="designer-toolbar__btn-text">{{
                t('workflowDesignerSpike.actionRedo')
              }}</span>
            </el-button>
          </span></el-tooltip
        >
      </el-button-group>
    </div>

    <el-divider direction="vertical" />

    <!-- 分组:布局(auto-layout / layout-direction) -->
    <div class="designer-toolbar__group">
      <el-button-group>
        <el-tooltip :content="t('workflowDesignerSpike.actionAutoLayout')" placement="bottom"
          ><span class="designer-toolbar__trigger">
            <el-button
              size="small"
              :icon="Rank"
              :disabled="!store.editable"
              @click="$emit('autoLayout')"
            >
              <span class="designer-toolbar__btn-text">{{
                t('workflowDesignerSpike.actionAutoLayout')
              }}</span>
            </el-button>
          </span></el-tooltip
        >
        <el-tooltip
          :content="t('workflowDesignerPolish.actionLayoutDirection', { dir: layoutDirection })"
          placement="bottom"
          ><span class="designer-toolbar__trigger">
            <el-button
              size="small"
              :icon="layoutDirectionIcon"
              :disabled="!store.editable"
              @click="$emit('toggleLayoutDirection')"
            >
              <span class="designer-toolbar__btn-text">{{
                t('workflowDesignerPolish.actionLayoutDirection', { dir: layoutDirection })
              }}</span>
            </el-button>
          </span></el-tooltip
        >
      </el-button-group>
    </div>

    <el-divider direction="vertical" />

    <!-- 分组:模板与代码（取消冗余的“更多”下拉，高频入口直显；JSON 与 Mermaid 合并在右侧统一代码面板） -->
    <div class="designer-toolbar__group">
      <el-tooltip :content="t('workflowDesignerPolish.actionTemplates')" placement="bottom" :trigger-keys="[]">
        <el-button size="small" :icon="Files" @click="$emit('openTemplateLibrary')">
          <span class="designer-toolbar__btn-text">{{
            t('workflowDesignerPolish.actionTemplates')
          }}</span>
        </el-button>
      </el-tooltip>
      <el-tooltip :content="t('workflowDesignerJson.codeToolbarButton')" placement="bottom" :trigger-keys="[]">
        <el-button
          size="small"
          :icon="Code2"
          :type="jsonPanelOpen ? 'primary' : undefined"
          :plain="jsonPanelOpen"
          :aria-pressed="jsonPanelOpen"
          @click="$emit('toggleJson')"
        >
          <span class="designer-toolbar__btn-text">{{
            t('workflowDesignerJson.codeToolbarButton')
          }}</span>
        </el-button>
      </el-tooltip>
    </div>

    <!-- 工作流设置:调度与时限告警只在设计器编辑（列表仅保留启停开关）；新建未保存时不可用 -->
    <el-dropdown
      v-if="settingsAvailable"
      trigger="click"
      class="designer-toolbar__group"
      @command="onSettingsCommand"
    >
      <el-tooltip :content="t('workflowDesignerMvp.actionSettings')" placement="bottom"
        ><el-button size="small" :icon="Settings">
          <span class="designer-toolbar__btn-text">{{
            t('workflowDesignerMvp.actionSettings')
          }}</span>
        </el-button></el-tooltip
      >
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item command="schedule">
            {{ t('workflowDefinitionList.actionSchedule') }}
          </el-dropdown-item>
          <el-dropdown-item command="monitoring">
            {{ t('workflowDefinitionList.monitoring.action') }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <el-divider direction="vertical" />

    <!-- 分组:校验保存(validate / save) -->
    <div class="designer-toolbar__group">
      <el-tooltip :content="t('workflowDesignerMvp.actionValidate')" placement="bottom" :trigger-keys="[]">
        <el-button size="small" :icon="CircleCheck" @click="$emit('validate')">
          <span class="designer-toolbar__btn-text">{{
            t('workflowDesignerMvp.actionValidate')
          }}</span>
        </el-button>
      </el-tooltip>
      <el-tooltip :content="t('workflowDesignerSpike.actionSave')" placement="bottom"
        :trigger-keys="[]"
        ><span class="designer-toolbar__trigger">
          <el-button
            size="small"
            class="designer-toolbar__save-btn"
            :class="{ 'designer-toolbar__save-btn--dirty': isDirtySaveable }"
            type="primary"
            :icon="Select"
            :loading="saving"
            :disabled="!canSave"
            @click="$emit('save')"
          >
            <span class="designer-toolbar__btn-text">{{
              t('workflowDesignerSpike.actionSave')
            }}</span>
            <span v-if="isDirtySaveable" class="designer-toolbar__dirty-dot" aria-hidden="true" />
          </el-button> </span
      ></el-tooltip>
    </div>

    <div class="designer-toolbar__spacer" />

    <el-tag v-if="store.dirty" type="warning" size="small">
      {{ t('workflowDesignerSpike.dirtyTag') }}
    </el-tag>
    <el-tooltip
      v-if="!labelsVisible"
      :content="t('workflowDesignerSearch.placeholder')"
      placement="bottom"
      :trigger-keys="[]"
    >
      <el-button
        ref="searchButton"
        size="small"
        :icon="Search"
        class="designer-toolbar__search-toggle"
        :aria-label="t('workflowDesignerSearch.placeholder')"
        :aria-expanded="searchOpen"
        @click="toggleSearch"
      />
    </el-tooltip>
    <NodeSearchBox
      v-if="searchFieldVisible"
      ref="nodeSearch"
      class="designer-toolbar__search"
      @keydown.esc.stop="onSearchEscape"
      @focus="$emit('focusNode', $event)"
    />
    <ShortcutHelpButton class="designer-toolbar__help" :show-label="labelsVisible" />
    <el-tooltip
      :content="
        focusMode
          ? t('workflowDesignerMvp.layout.exitFocusMode')
          : t('workflowDesignerMvp.layout.enterFocusMode')
      "
      placement="bottom"
      :trigger-keys="[]"
    >
      <el-button
        size="small"
        :circle="!labelsVisible"
        :icon="focusMode ? Minimize2 : Maximize2"
        :type="focusMode ? 'primary' : 'default'"
        :aria-label="
          focusMode
            ? t('workflowDesignerMvp.layout.exitFocusMode')
            : t('workflowDesignerMvp.layout.enterFocusMode')
        "
        @click="$emit('toggleFocusMode')"
        ><span v-if="labelsVisible">{{
          t(
            focusMode
              ? 'workflowDesignerMvp.layout.exitFocusMode'
              : 'workflowDesignerMvp.layout.enterFocusMode',
          )
        }}</span></el-button
      >
    </el-tooltip>
    <el-tooltip :content="labelsToggleText" placement="bottom" :trigger-keys="[]">
      <el-button
        class="designer-toolbar__label-toggle"
        size="small"
        :circle="!labelsVisible"
        :icon="Type"
        :aria-pressed="labelsVisible"
        :aria-label="labelsToggleText"
        @click="labelsVisible = !labelsVisible"
        ><span v-if="labelsVisible">{{ labelsToggleText }}</span></el-button
      >
    </el-tooltip>
  </div>
</template>

<style scoped>
  .designer-toolbar {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--color-border-light);
    background: color-mix(in srgb, var(--color-bg-card) 92%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    min-width: 0;
    z-index: 8;
  }
  .designer-toolbar__group {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .designer-toolbar__trigger {
    display: inline-flex;
  }
  .designer-toolbar__trigger :deep(.el-button:disabled) {
    pointer-events: none;
  }
  .designer-toolbar--expanded {
    flex-wrap: wrap;
  }
  .designer-toolbar--expanded .designer-toolbar__btn-text {
    position: static;
    width: auto;
    height: auto;
    clip-path: none;
    overflow: visible;
  }
  .designer-toolbar.designer-toolbar--expanded :deep(.el-button) {
    width: auto;
    padding-inline: 10px;
  }
  .designer-toolbar.designer-toolbar--expanded :deep(.el-icon + span) {
    margin-left: 5px;
  }
  .designer-toolbar__group :deep(.el-button-group) {
    display: inline-flex;
    flex-wrap: nowrap;
    flex-shrink: 0;
  }
  .designer-toolbar :deep(.el-icon) {
    font-size: 18px;
  }
  .designer-toolbar :deep(.el-divider--vertical) {
    margin: 0 4px;
    border-color: var(--color-border-light);
  }
  .designer-toolbar__spacer {
    flex: 1 1 auto;
    min-width: 0;
  }
  .designer-toolbar__search-toggle:hover,
  .designer-toolbar__search-toggle[aria-expanded='true'] {
    background: var(--color-bg-subtle);
    color: var(--color-primary);
  }
  .designer-toolbar__search {
    min-width: 0;
    max-width: 240px;
  }
  .designer-toolbar__menu-state {
    margin-left: 8px;
    color: var(--el-color-primary);
    font-size: 11.5px;
  }
  /* 保存按钮最突出：始终保持主色，未保存时附加小圆点与柔和光环提示 */
  .designer-toolbar__save-btn {
    font-weight: 600;
  }
  .designer-toolbar__save-btn--dirty {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 26%, transparent);
  }
  .designer-toolbar__dirty-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 5px;
    border-radius: 50%;
    background: var(--color-warning);
    flex-shrink: 0;
  }
  .designer-toolbar__group :deep(.el-button),
  .designer-toolbar__search-toggle,
  .designer-toolbar__label-toggle,
  .designer-toolbar :deep(.designer-toolbar__help) {
    position: relative;
    width: 32px;
    height: 32px;
    padding: 0;
  }
  .designer-toolbar__btn-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .designer-toolbar__group :deep(.el-icon + span) {
    margin-left: 0;
  }
  .designer-toolbar__dirty-dot {
    position: absolute;
    top: 3px;
    right: 3px;
  }
  .designer-toolbar__search {
    width: 240px;
  }

  /* 窄桌面允许工具栏换行，保留所有操作的可达性。 */
  @media (max-width: 1024px) {
    .designer-toolbar {
      flex-wrap: wrap;
      row-gap: 6px;
    }
    .designer-toolbar__spacer {
      flex-basis: 100%;
      height: 0;
    }
    .designer-toolbar__search {
      flex: 1 1 180px;
      max-width: none;
    }
  }
</style>

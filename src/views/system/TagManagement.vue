<template>
  <component :is="inHub ? 'div' : PageContainer">
    <PageHeader compact>
      <template #actions>
        <el-tooltip
          v-if="activeTab === 'resource'"
          :content="t('tagResourceTab.needResourceTypeCode')"
          placement="bottom-end"
          :disabled="canCreateResourceTag"
          :trigger-keys="[]"
        >
          <!-- el-button disabled 时 pointer-events:none 会吃掉 tooltip hover,wrap span 兜底 -->
          <span class="add-tag-btn-wrap">
            <el-button
              type="primary"
              :icon="Plus"
              :disabled="!canCreateResourceTag"
              @click="openResourceCreate"
            >
              {{ t('tagResourceTab.btnAddTag') }}
            </el-button>
          </span>
        </el-tooltip>
      </template>
    </PageHeader>

    <div :class="inHub ? 'tag-pane' : 'workspace-card'">
      <div :class="{ 'workspace-card__body': !inHub }">
        <TagResourceTab
          v-if="activeTab === 'resource'"
          ref="resourceTabRef"
          @can-create-change="resourceCanCreate = $event"
        >
          <template #mode>
            <div class="subview-leading">
              <StatusSegment
                role-mode="tablist"
                :model-value="activeTab"
                :items="modeItems"
                :aria-label="t('page.systemTags.title')"
                @update:model-value="onModeSelect"
              />
              <span class="subview-leading__sep" aria-hidden="true" />
            </div>
          </template>
        </TagResourceTab>
        <TagSearchTab v-else>
          <template #mode>
            <div class="subview-leading">
              <StatusSegment
                role-mode="tablist"
                :model-value="activeTab"
                :items="modeItems"
                :aria-label="t('page.systemTags.title')"
                @update:model-value="onModeSelect"
              />
              <span class="subview-leading__sep" aria-hidden="true" />
            </div>
          </template>
        </TagSearchTab>
      </div>
    </div>
  </component>
</template>

<script setup lang="ts">
  import { computed, inject, ref } from 'vue'
  import type { ComputedRef } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouteTab } from '@/composables/useRouteTab'
  import { Plus } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import TagResourceTab from './components/TagResourceTab.vue'
  import TagSearchTab from './components/TagSearchTab.vue'

  const { t } = useI18n({ useScope: 'global' })

  type TagTab = 'resource' | 'search'

  const inHub = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null) != null
  const queryTabKey = inHub ? 'tagTab' : 'tab'
  const activeTab = useRouteTab<TagTab>({
    tabs: ['resource', 'search'],
    defaultTab: 'resource',
    queryKey: queryTabKey,
  })
  const modeItems = computed<StatusSegmentItem[]>(() => [
    { label: t('tagManagement.tabResource'), value: 'resource' },
    { label: t('tagManagement.tabSearch'), value: 'search' },
  ])
  function onModeSelect(next: string) {
    activeTab.value = next === 'search' ? 'search' : 'resource'
  }
  const resourceTabRef = ref<{
    openNewDialog: () => void
    canCreate: ComputedRef<boolean>
  } | null>(null)

  // 资源类型+编码两者齐备才允许新增标签:避免用户填了表单到最后才发现外层缺前置。
  // 用子组件 emit 的 canCreateChange 落到普通 ref(替代此前读 expose computed 的跨组件依赖,
  // 后者 reactivity 偶发不触发 → 表单填好按钮却不解锁)。
  const resourceCanCreate = ref(false)
  const canCreateResourceTag = computed(
    () => activeTab.value === 'resource' && resourceCanCreate.value,
  )

  function openResourceCreate() {
    resourceTabRef.value?.openNewDialog()
  }
</script>

<style scoped>
  .tag-pane {
    min-width: 0;
  }

  /* tooltip wrap:disabled button 不接收 pointer events,只能 wrap span 兜 hover */
  .add-tag-btn-wrap {
    display: inline-flex;
  }
</style>

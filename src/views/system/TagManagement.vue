<template>
  <PageContainer>
    <PageHeader compact>
      <template #actions>
        <el-tooltip
          v-if="activeTab === 'resource'"
          :content="t('tagResourceTab.needResourceTypeCode')"
          placement="bottom-end"
          :disabled="canCreateResourceTag"
        >
          <!-- el-button disabled 时 pointer-events:none 会吃掉 tooltip hover,wrap span 兜底 -->
          <span class="add-tag-btn-wrap">
            <el-button
              type="primary"
              :icon="Plus"
              class="pretty-add-button"
              :disabled="!canCreateResourceTag"
              @click="openResourceCreate"
            >
              {{ t('tagResourceTab.btnAddTag') }}
            </el-button>
          </span>
        </el-tooltip>
      </template>
    </PageHeader>

    <SectionCard class="tag-card">
      <div class="tag-subbar">
        <el-tabs
          v-model="activeTab"
          class="sub-tabs-underline sub-tabs-underline--nav-only tag-subtabs"
        >
          <el-tab-pane :label="t('tagManagement.tabResource')" name="resource" />
          <el-tab-pane :label="t('tagManagement.tabSearch')" name="search" />
        </el-tabs>
        <span class="tag-tabs__desc">
          {{
            activeTab === 'resource'
              ? t('tagManagement.descResource')
              : t('tagManagement.descSearch')
          }}
        </span>
      </div>
      <TagResourceTab
        v-if="activeTab === 'resource'"
        ref="resourceTabRef"
        @can-create-change="resourceCanCreate = $event"
      />
      <TagSearchTab v-else />
    </SectionCard>
  </PageContainer>
</template>

<script setup lang="ts">
  import { computed, inject, ref, watch } from 'vue'
  import type { ComputedRef } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { Plus } from '@lucide/vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import SectionCard from '@/components/common/SectionCard.vue'
  import TagResourceTab from './components/TagResourceTab.vue'
  import TagSearchTab from './components/TagSearchTab.vue'

  const { t } = useI18n({ useScope: 'global' })

  type TagTab = 'resource' | 'search'

  const route = useRoute()
  const router = useRouter()
  const inHub = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null) != null
  const validTabs = new Set<TagTab>(['resource', 'search'])
  const queryTabKey = inHub ? 'tagTab' : 'tab'
  const activeTab = ref<TagTab>(
    validTabs.has(route.query[queryTabKey] as TagTab)
      ? (route.query[queryTabKey] as TagTab)
      : 'resource',
  )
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

  watch(activeTab, (tab) => {
    void router.replace({ query: { ...route.query, [queryTabKey]: tab } })
  })
</script>

<style scoped>
  .tag-subbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    margin-bottom: 12px;
    border-bottom: 1px solid var(--color-border-light);
  }

  .tag-subtabs :deep(.el-tabs__header) {
    margin-bottom: -1px;
  }

  .tag-subtabs :deep(.el-tabs__nav-wrap::after) {
    display: none;
  }

  .tag-tabs__desc {
    margin: 0;
    font-size: 12.5px;
    color: var(--color-text-tertiary);
    line-height: 1.5;
  }

  /* tooltip wrap:disabled button 不接收 pointer events,只能 wrap span 兜 hover */
  .add-tag-btn-wrap {
    display: inline-flex;
  }
</style>

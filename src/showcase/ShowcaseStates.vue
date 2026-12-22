<template>
  <section class="showcase-section" id="states" data-testid="showcase-states">
    <h2>通用状态样例</h2>
    <p class="showcase-hint">
      空态、筛选无结果、异常重试、加载骨架与长文案全部复用生产 EmptyState / ListEmptyState /
      骨架样式，不新增第二套业务组件。
    </p>
    <div class="showcase-grid">
      <article class="showcase-card" data-showcase-state="empty">
        <h3 class="showcase-card-title">
          空态
          <span class="showcase-state-tag">empty</span>
        </h3>
        <EmptyState variant="empty">
          <template #action>
            <el-button type="primary" @click="track('state:empty-action')">
              {{ t('empty.actionCreate') }}
            </el-button>
          </template>
        </EmptyState>
      </article>

      <article class="showcase-card" data-showcase-state="filter-empty">
        <h3 class="showcase-card-title">
          筛选无结果
          <span class="showcase-state-tag">filter-empty</span>
        </h3>
        <ListEmptyState filtered @reset="track('state:reset-filter')" />
      </article>

      <article class="showcase-card" data-showcase-state="error">
        <h3 class="showcase-card-title">
          异常重试
          <span class="showcase-state-tag">error</span>
        </h3>
        <EmptyState variant="error">
          <template #action>
            <el-button plain @click="track('state:retry-error')">
              {{ t('common.retry') }}
            </el-button>
          </template>
        </EmptyState>
      </article>

      <article class="showcase-card" data-showcase-state="loading">
        <h3 class="showcase-card-title">
          加载中
          <span class="showcase-state-tag">loading</span>
        </h3>
        <el-skeleton :rows="3" animated />
      </article>

      <article class="showcase-card" data-showcase-state="long-text">
        <h3 class="showcase-card-title">
          长文案
          <span class="showcase-state-tag">long-text</span>
        </h3>
        <div class="showcase-stack">
          <el-tooltip :content="longText" placement="top" :trigger-keys="[]" :show-after="300">
            <el-button class="showcase-long-button" plain type="primary">
              {{ longText }}
            </el-button>
          </el-tooltip>
          <span class="showcase-long-text" :title="longText">{{ longText }}</span>
          <p class="showcase-disabled-note">
            长英文按钮保持单行且不撑破卡片；长文本溢出省略并提供 title。
          </p>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { useI18n } from 'vue-i18n'
  import EmptyState from '@/components/common/EmptyState.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'

  const emit = defineEmits<{ track: [name: string] }>()
  const { t } = useI18n({ useScope: 'global' })
  const longText =
    'APPROVAL_TARGET_EXTREMELY_LONG_IDENTIFIER_WITHOUT_BREAKS_000000000000000000000000001'

  function track(name: string) {
    emit('track', name)
  }
</script>

<template>
  <component
    :is="embedded ? 'div' : PageContainer"
    :class="{ 'embedded-tab-pane smc-embedded': embedded }"
  >
    <div :class="embedded ? 'smc-shell' : 'workspace-card'">
      <div class="split-pane-container" :class="{ 'workspace-card__body': !embedded }">
        <div class="split-pane-layout">
          <!-- 左侧窄栏：分片目录清单（主视图，点击筛选右侧租户落片，支持就地增删改） -->
          <SplitPaneCard
            as="aside"
            aside="sm"
            padded
            :title="t('shardManagementCenter.tabCatalog')"
            :count="shards.length"
            :highlighted="highlightedPane === 'catalog'"
            data-shard-pane="catalog"
          >
            <template #title-extra>
              <el-tooltip
                :content="t('shardCatalogList.introBody')"
                placement="top"
                :show-after="120"
                :trigger-keys="[]"
              >
                <button
                  type="button"
                  class="split-pane-card__icon-btn"
                  :aria-label="t('shardCatalogList.introBody')"
                >
                  <Info :size="14" aria-hidden="true" />
                </button>
              </el-tooltip>
            </template>

            <template #actions>
              <el-button
                v-if="canManage"
                size="small"
                type="primary"
                plain
                :icon="Plus"
                :disabled="writesFrozen"
                @click="openCatalogCreate"
              >
                {{ t('common.create') }}
              </el-button>
              <el-tooltip :content="t('common.refresh')" placement="top" :trigger-keys="[]">
                <button
                  type="button"
                  class="split-pane-card__icon-btn"
                  :aria-label="t('common.refresh')"
                  :disabled="loadingShards"
                  @click="loadShards"
                >
                  <Refresh
                    :size="14"
                    :class="{ 'is-spinning': loadingShards }"
                    aria-hidden="true"
                  />
                </button>
              </el-tooltip>
            </template>

            <template v-if="shards.length >= 6" #subhead>
              <div class="smc-rail__search">
                <el-input
                  v-model="shardKeyword"
                  size="small"
                  clearable
                  :placeholder="t('shardCatalogList.keywordPlaceholder')"
                />
              </div>
            </template>

            <div v-if="loadingShards && shards.length === 0" class="smc-rail__skeleton">
              <el-skeleton :rows="3" animated />
            </div>

            <div v-else-if="loadShardsError" class="split-pane-card__state">
              <p class="split-pane-card__state-text">{{ t('shardCatalogList.loadError') }}</p>
              <el-button size="small" @click="loadShards">{{ t('common.retry') }}</el-button>
            </div>

            <div v-else-if="shards.length === 0" class="split-pane-card__state">
              <span class="split-pane-card__state-icon" aria-hidden="true">
                <Database :size="18" />
              </span>
              <p class="split-pane-card__state-text">{{ t('shardCatalogList.empty') }}</p>
            </div>

            <div
              v-else
              class="smc-rail__list"
              role="listbox"
              :aria-label="t('shardManagementCenter.tabCatalog')"
            >
              <button
                type="button"
                role="option"
                :aria-selected="selectedShardKey === ''"
                class="smc-all-item"
                :class="{ 'is-active': selectedShardKey === '' }"
                @click="selectedShardKey = ''"
              >
                <span class="smc-all-item__label">{{
                  t('tenantPlacementList.shardFilterAll')
                }}</span>
                <span class="smc-item__badge">{{ totalPlacementCount }}</span>
              </button>

              <div
                v-for="shard in filteredShards"
                :key="shard.placementKey"
                role="option"
                tabindex="0"
                :aria-selected="selectedShardKey === shard.placementKey"
                class="smc-item"
                :class="{ 'is-active': selectedShardKey === shard.placementKey }"
                @click="toggleShardSelection(shard.placementKey)"
                @keydown.enter.prevent="toggleShardSelection(shard.placementKey)"
              >
                <div class="smc-item__top">
                  <span
                    class="smc-item__dot"
                    :class="shard.enabled ? 'is-enabled' : 'is-disabled'"
                    :title="shard.enabled ? t('common.enabled') : t('common.disabled')"
                  />
                  <span class="smc-item__key" :title="shard.placementKey">
                    {{ shard.placementKey }}
                  </span>
                  <span class="smc-item__badge">
                    {{ placementCountByShard[shard.placementKey] ?? 0 }}
                  </span>
                </div>
                <div
                  class="smc-item__endpoint"
                  :title="`${shard.host}:${shard.port}/${shard.dbName}`"
                >
                  {{ shard.host }}:{{ shard.port }}/{{ shard.dbName }}
                </div>
                <div class="smc-item__foot">
                  <span class="smc-item__meta">
                    {{
                      shard.poolMaxSize
                        ? `${t('shardCatalogList.colPool')} ${shard.poolMaxSize}`
                        : shard.secretRef || '—'
                    }}
                  </span>
                  <div v-if="canManage" class="smc-item__actions" @click.stop>
                    <button
                      type="button"
                      class="smc-item__act-btn"
                      :title="t('common.edit')"
                      :aria-label="t('common.edit')"
                      :disabled="writesFrozen"
                      @click="openCatalogEdit(shard)"
                    >
                      <Pencil :size="13" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      class="smc-item__act-btn is-danger"
                      :title="t('common.delete')"
                      :aria-label="t('common.delete')"
                      :disabled="writesFrozen"
                      @click="confirmCatalogDelete(shard)"
                    >
                      <Trash2 :size="13" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </SplitPaneCard>

          <!-- 右侧主区：全宽租户分片表（无双重卡片包裹，列宽充裕） -->
          <div
            class="split-pane-layout__main"
            data-shard-pane="placements"
            :aria-label="t('shardManagementCenter.tabPlacements')"
          >
            <TenantPlacementList
              ref="placementRef"
              embedded
              merged-pane
              :selected-shard-key="selectedShardKey"
              @clear-shard-filter="selectedShardKey = ''"
              @shard-counts-change="onShardCountsChange"
            />
          </div>
        </div>
      </div>
    </div>

    <FormDrawer
      v-model:visible="dialogVisible"
      :title="editing ? t('shardCatalogList.editTitle') : t('shardCatalogList.createTitle')"
      destroy-on-close
      :saving="saving"
      :submit-disabled="writesFrozen"
      @submit="saveShard"
    >
      <el-form :model="form" label-position="top" class="smc-shard-form">
        <FormSection :columns="2">
          <el-form-item
            class="form-block__full"
            :label="t('shardCatalogList.colKey')"
            :error="validationErrors.placementKey"
            required
          >
            <el-input
              v-model="form.placementKey"
              :disabled="editing"
              maxlength="64"
              :placeholder="t('shardCatalogList.keyPlaceholder')"
            />
          </el-form-item>
          <el-form-item
            :label="t('shardCatalogList.fieldHost')"
            :error="validationErrors.host"
            required
          >
            <el-input
              v-model="form.host"
              maxlength="255"
              :placeholder="t('shardCatalogList.hostPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.fieldPort')" required>
            <el-input-number v-model="form.port" :min="1" :max="65535" controls-position="right" />
          </el-form-item>
          <el-form-item
            :label="t('shardCatalogList.fieldDbName')"
            :error="validationErrors.dbName"
            required
          >
            <el-input
              v-model="form.dbName"
              maxlength="64"
              :placeholder="t('shardCatalogList.dbNamePlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.colSecretRef')">
            <el-input
              v-model="form.secretRef"
              maxlength="128"
              :placeholder="t('shardCatalogList.secretRefPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.colPool')">
            <el-input-number
              v-model="form.poolMaxSize"
              :min="1"
              :max="1000"
              controls-position="right"
              :placeholder="t('shardCatalogList.poolPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.colEnabled')">
            <el-switch v-model="form.enabled" />
          </el-form-item>
          <el-form-item class="form-block__full" :label="t('shardCatalogList.fieldDescription')">
            <el-input
              v-model="form.description"
              type="textarea"
              :rows="3"
              maxlength="512"
              show-word-limit
              :placeholder="t('shardCatalogList.descriptionPlaceholder')"
            />
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>
  </component>
</template>

<script setup lang="ts">
  defineProps<{ embedded?: boolean }>()
  import { computed, reactive, ref } from 'vue'
  import { useRoute } from 'vue-router'
  import { useI18n } from 'vue-i18n'
  import { ElMessage } from 'element-plus'
  import { Database, Info, Pencil, Plus, RefreshCw as Refresh, Trash2 } from '@lucide/vue'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import PageContainer from '@/components/common/PageContainer.vue'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import SplitPaneCard from '@/components/common/SplitPaneCard.vue'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import { useLatestListLoad } from '@/composables/useLatestListLoad'
  import { useAuthStore } from '@/stores/auth'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    deleteShardCatalog,
    listShardCatalog,
    PLACEMENT_KEY_PATTERN,
    upsertShardCatalog,
    type ShardCatalogRow,
    type ShardCatalogSavePayload,
  } from '@/api/opsManagement'
  import TenantPlacementList from './TenantPlacementList.vue'

  const { t } = useI18n({ useScope: 'global' })
  const route = useRoute()
  const auth = useAuthStore()
  const canManage = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()

  const highlightedPane = computed<'catalog' | 'placements' | null>(() => {
    const raw = route?.query?.focus ?? route?.query?.tab
    if (raw === 'placements' || raw === 'shard-placements') return 'placements'
    if (raw === 'catalog' || raw === 'shard-catalog') return 'catalog'
    return null
  })

  const shards = ref<ShardCatalogRow[]>([])
  const shardKeyword = ref('')
  const selectedShardKey = ref('')
  const placementCountByShard = ref<Record<string, number>>({})
  const totalPlacementCount = ref(0)
  const placementRef = ref<{ loadPlacementOptions: () => Promise<void> } | null>(null)

  const {
    loading: loadingShards,
    error: loadShardsError,
    load: loadShardsLatest,
  } = useLatestListLoad({ tenantScoped: false })

  const filteredShards = computed(() => {
    const kw = shardKeyword.value.trim().toLowerCase()
    if (!kw) return shards.value
    return shards.value.filter((row) => {
      const hay =
        `${row.placementKey ?? ''} ${row.host ?? ''}:${row.port ?? ''}/${row.dbName ?? ''} ${row.secretRef ?? ''}`.toLowerCase()
      return hay.includes(kw)
    })
  })

  function onShardCountsChange(counts: Record<string, number>, total: number) {
    placementCountByShard.value = counts
    totalPlacementCount.value = total
  }

  function toggleShardSelection(key: string) {
    selectedShardKey.value = selectedShardKey.value === key ? '' : key
  }

  async function loadShards(): Promise<boolean> {
    return loadShardsLatest(
      () => listShardCatalog(),
      (data) => {
        shards.value = Array.isArray(data) ? data : []
      },
      {
        rethrow: false,
        onError: () => {
          shards.value = []
        },
      },
    )
  }

  const dialogVisible = ref(false)
  const editing = ref(false)
  const saving = ref(false)
  const showValidation = ref(false)
  const form = reactive<ShardCatalogSavePayload>({
    placementKey: '',
    host: '',
    port: 5432,
    dbName: '',
    secretRef: '',
    poolMaxSize: undefined,
    enabled: true,
    description: '',
  })
  const validationErrors = computed(() => {
    if (!showValidation.value) return { placementKey: '', host: '', dbName: '' }
    const placementKey = !form.placementKey.trim()
      ? t('form.required', { field: t('shardCatalogList.colKey') })
      : !PLACEMENT_KEY_PATTERN.test(form.placementKey)
        ? t('tenantPlacementList.keyPatternError')
        : ''
    return {
      placementKey,
      host: form.host.trim() ? '' : t('form.required', { field: t('shardCatalogList.fieldHost') }),
      dbName: form.dbName.trim()
        ? ''
        : t('form.required', { field: t('shardCatalogList.fieldDbName') }),
    }
  })

  function openCatalogCreate() {
    if (!ensureWriteAvailable()) return
    editing.value = false
    showValidation.value = false
    Object.assign(form, {
      placementKey: '',
      host: '',
      port: 5432,
      dbName: '',
      secretRef: '',
      poolMaxSize: undefined,
      enabled: true,
      description: '',
    })
    dialogVisible.value = true
  }

  function openCatalogEdit(row: ShardCatalogRow) {
    if (!ensureWriteAvailable()) return
    editing.value = true
    showValidation.value = false
    Object.assign(form, {
      placementKey: row.placementKey,
      host: row.host,
      port: row.port,
      dbName: row.dbName,
      secretRef: row.secretRef,
      poolMaxSize: row.poolMaxSize ?? undefined,
      enabled: row.enabled,
      description: row.description ?? '',
    })
    dialogVisible.value = true
  }

  async function saveShard() {
    if (!ensureWriteAvailable()) return
    showValidation.value = true
    if (
      validationErrors.value.placementKey ||
      validationErrors.value.host ||
      validationErrors.value.dbName
    ) {
      return
    }
    saving.value = true
    try {
      await upsertShardCatalog({ ...form })
      ElMessage.success(t('shardCatalogList.saveSuccess'))
      dialogVisible.value = false
      await loadShards()
      void placementRef.value?.loadPlacementOptions()
    } catch {
      // 错误 toast 由拦截器统一弹出
    } finally {
      saving.value = false
    }
  }

  async function confirmCatalogDelete(row: ShardCatalogRow) {
    if (!ensureWriteAvailable()) return
    try {
      await confirmDanger({
        verb: t('common.delete'),
        target: String(row.placementKey ?? ''),
        consequence: t('shardCatalogList.deleteConfirm', { key: row.placementKey }),
        irreversible: true,
      })
    } catch {
      return
    }
    try {
      await deleteShardCatalog(row.placementKey)
      ElMessage.success(t('shardCatalogList.deleteSuccess'))
      if (selectedShardKey.value === row.placementKey) selectedShardKey.value = ''
      await loadShards()
      void placementRef.value?.loadPlacementOptions()
    } catch {
      // 错误 toast 由拦截器统一弹出
    }
  }

  void loadShards()
</script>

<style scoped>
  .smc-embedded,
  .smc-shell {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    min-width: 0;
    min-height: 0;
  }

  .smc-rail__search {
    padding: 8px 10px 0;
  }

  .smc-rail__skeleton {
    padding: 8px 4px;
  }

  .smc-rail__list {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .smc-all-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 7px 10px;
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    background: transparent;
    color: var(--color-text-secondary);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .smc-all-item:hover {
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }

  .smc-all-item.is-active {
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
    border-color: color-mix(in srgb, var(--color-primary) 38%, var(--color-border-light));
    color: var(--color-primary-text);
    font-weight: 600;
  }

  .smc-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 9px 10px;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-control);
    background: var(--color-bg-card);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .smc-item:hover {
    background: var(--color-bg-subtle);
    border-color: var(--color-border-strong);
  }

  .smc-item.is-active {
    background: color-mix(in srgb, var(--color-primary) 8%, var(--color-bg-card));
    border-color: var(--color-primary);
  }

  .smc-item:focus-visible {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 35%, transparent);
    outline: none;
  }

  .smc-item__top {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
  }

  .smc-item__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .smc-item__dot.is-enabled {
    background: var(--color-success);
  }

  .smc-item__dot.is-disabled {
    background: var(--color-text-tertiary);
  }

  .smc-item__key {
    flex: 1 1 0%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono);
    font-size: 12.5px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .smc-item__badge {
    flex-shrink: 0;
    min-width: 20px;
    height: 18px;
    padding: 0 6px;
    border-radius: var(--radius-pill);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .smc-item__endpoint {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding-left: 14px;
  }

  .smc-item__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-left: 14px;
    min-height: 22px;
  }

  .smc-item__meta {
    flex: 1 1 0%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .smc-item__actions {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    opacity: 0.72;
    transition: opacity var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .smc-item:hover .smc-item__actions,
  .smc-item:focus-within .smc-item__actions,
  .smc-item.is-active .smc-item__actions {
    opacity: 1;
  }

  .smc-item__act-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .smc-item__act-btn:hover,
  .smc-item__act-btn:focus-visible {
    color: var(--color-primary);
    background: var(--color-primary-soft);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 30%, transparent);
    outline: none;
  }

  .smc-item__act-btn.is-danger:hover,
  .smc-item__act-btn.is-danger:focus-visible {
    color: var(--color-danger);
    background: color-mix(in srgb, var(--color-danger) 10%, transparent);
  }

  .smc-shard-form :deep(.el-input-number) {
    width: 100%;
  }

  .is-spinning {
    animation: smc-spin 0.8s linear infinite;
  }

  @keyframes smc-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .is-spinning {
      animation: none;
    }
  }
</style>

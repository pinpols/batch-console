<template>
  <component :is="embedded ? 'div' : PageContainer" :class="{ 'embedded-tab-pane': embedded }">
    <PageHeader v-if="!embedded">
      <template #actions>
        <el-button
          v-if="canManage"
          type="primary"
          :icon="Plus"
          :disabled="writesFrozen"
          @click="openCreate"
        >
          {{ t('common.create') }}
        </el-button>
        <el-button :icon="Refresh" :loading="loading" @click="load">
          {{ t('common.refresh') }}
        </el-button>
      </template>
    </PageHeader>

    <Teleport v-if="embedded && hubActionsTarget" :to="hubActionsTarget">
      <el-button
        v-if="canManage"
        type="primary"
        :icon="Plus"
        :disabled="writesFrozen"
        @click="openCreate"
      >
        {{ t('common.create') }}
      </el-button>
      <el-button :icon="Refresh" :loading="loading" @click="load">
        {{ t('common.refresh') }}
      </el-button>
    </Teleport>

    <SectionCard>
      <template #header>
        <div class="scl__header">
          <div class="scl__title">
            <HelpLabel :tip="t('shardCatalogList.introBody')">
              {{ t('shardCatalogList.sectionTitle') }}
            </HelpLabel>
            <el-tag size="small" type="info" effect="plain">
              {{ t('shardCatalogList.total', { n: rows.length }) }}
            </el-tag>
          </div>
          <div v-if="embedded && !hubActionsTarget" class="scl__actions">
            <el-button
              v-if="canManage"
              size="small"
              type="primary"
              :icon="Plus"
              :disabled="writesFrozen"
              @click="openCreate"
            >
              {{ t('common.create') }}
            </el-button>
            <el-button size="small" :icon="Refresh" :loading="loading" @click="load">
              {{ t('common.refresh') }}
            </el-button>
          </div>
        </div>
      </template>

      <!-- 说明搬进标题 HelpLabel 悬浮提示,去掉常驻大说明条(密度) -->

      <ProTable
        :data="rows"
        :loading="loading"
        :total="rows.length"
        v-model:page="page"
        v-model:page-size="pageSize"
        :error="loadError"
        :on-retry="load"
      >
        <template #empty>
          <EmptyState :description="t('shardCatalogList.empty')" :image-size="80">
            <template v-if="canManage" #action>
              <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
                {{ t('shardCatalogList.btnCreate') }}
              </el-button>
            </template>
          </EmptyState>
        </template>

        <el-table-column prop="placementKey" :label="t('shardCatalogList.colKey')" min-width="132">
          <template #default="{ row }">
            <CopyableText v-if="row.placementKey" :text="row.placementKey" />
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('shardCatalogList.colEndpoint')" min-width="200">
          <template #default="{ row }"
            ><CopyableText :text="`${row.host}:${row.port}/${row.dbName}`"
          /></template>
        </el-table-column>
        <el-table-column
          prop="secretRef"
          :label="t('shardCatalogList.colSecretRef')"
          min-width="160"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.secretRef" :text="String(row.secretRef)" />
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('shardCatalogList.colPool')" width="76">
          <template #default="{ row }">{{ row.poolMaxSize ?? '—' }}</template>
        </el-table-column>
        <el-table-column :label="t('shardCatalogList.colEnabled')" width="76">
          <template #default="{ row }">
            <el-tag size="small" :type="row.enabled ? 'success' : 'info'" effect="plain">
              {{ row.enabled ? t('common.enabled') : t('common.disabled') }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="t('common.updatedAt')" width="146">
          <template #default="{ row }">{{ fmtDatetime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column v-if="canManage" :label="t('common.actions')" width="164" fixed="right">
          <template #default="{ row }">
            <RowActions :actions="rowActions(row as ShardCatalogRow)" />
          </template>
        </el-table-column>
      </ProTable>
    </SectionCard>

    <FormDrawer
      v-model:visible="dialogVisible"
      :title="editing ? t('shardCatalogList.editTitle') : t('shardCatalogList.createTitle')"
      destroy-on-close
      :saving="saving"
      :submit-disabled="writesFrozen"
      @submit="save"
    >
      <el-form :model="form" label-position="top" class="shard-form">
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
            <el-input v-model="form.host" maxlength="255" />
          </el-form-item>
          <el-form-item :label="t('shardCatalogList.fieldPort')" required>
            <el-input-number v-model="form.port" :min="1" :max="65535" controls-position="right" />
          </el-form-item>
          <el-form-item
            :label="t('shardCatalogList.fieldDbName')"
            :error="validationErrors.dbName"
            required
          >
            <el-input v-model="form.dbName" maxlength="64" />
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
            />
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>
  </component>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  defineProps<{ embedded?: boolean }>()
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import { ref, reactive, computed, inject } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh, Plus } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import PageContainer from '@/components/common/PageContainer.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import { useAuthStore } from '@/stores/auth'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    listShardCatalog,
    PLACEMENT_KEY_PATTERN,
    upsertShardCatalog,
    deleteShardCatalog,
    type ShardCatalogRow,
    type ShardCatalogSavePayload,
  } from '@/api/opsManagement'

  const { t } = useI18n({ useScope: 'global' })
  const hubActionsTarget = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null)
  const auth = useAuthStore()
  const canManage = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()

  const rows = ref<ShardCatalogRow[]>([])
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const page = ref(1)
  const pageSize = ref(15)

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

  async function load() {
    loading.value = true
    loadError.value = null
    try {
      rows.value = (await listShardCatalog()) ?? []
    } catch (err) {
      loadError.value = err
      rows.value = []
      ElMessage.error(t('shardCatalogList.loadError'))
    } finally {
      loading.value = false
    }
  }

  function openCreate() {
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

  function openEdit(row: ShardCatalogRow) {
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

  async function save() {
    if (!ensureWriteAvailable()) return
    showValidation.value = true
    if (
      validationErrors.value.placementKey ||
      validationErrors.value.host ||
      validationErrors.value.dbName
    ) {
      return
    }
    if (form.host.length > 255) {
      ElMessage.warning(`${t('shardCatalogList.fieldHost')}: ${t('form.maxLength', { max: 255 })}`)
      return
    }
    if (form.dbName.length > 64) {
      ElMessage.warning(`${t('shardCatalogList.fieldDbName')}: ${t('form.maxLength', { max: 64 })}`)
      return
    }
    saving.value = true
    try {
      await upsertShardCatalog({ ...form })
      ElMessage.success(t('shardCatalogList.saveSuccess'))
      dialogVisible.value = false
      await load()
    } catch {
      // 错误 toast 由拦截器统一弹,这里不重复
    } finally {
      saving.value = false
    }
  }

  async function confirmDelete(row: ShardCatalogRow) {
    try {
      await confirmDanger({
        verb: t('common.delete'),
        target: String(row.placementKey ?? ''),
        consequence: t('shardCatalogList.deleteConfirm', { key: row.placementKey }),
        irreversible: true,
      })
    } catch {
      return // 用户取消
    }
    try {
      await deleteShardCatalog(row.placementKey)
      ElMessage.success(t('shardCatalogList.deleteSuccess'))
      await load()
    } catch {
      // 拦截器弹错
    }
  }

  function rowActions(row: ShardCatalogRow): RowAction[] {
    return [
      { key: 'edit', label: t('common.edit'), primary: true, onClick: () => openEdit(row) },
      { key: 'delete', label: t('common.delete'), danger: true, onClick: () => confirmDelete(row) },
    ]
  }

  load()
</script>

<style scoped>
  .shard-form :deep(.el-input-number) {
    width: 100%;
  }

  .scl__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }

  .scl__title,
  .scl__actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .scl__intro {
    margin-bottom: var(--space-md, 16px);
  }
</style>

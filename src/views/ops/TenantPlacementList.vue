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
        <div class="tpl__header">
          <div class="tpl__title">
            <HelpLabel :tip="t('tenantPlacementList.introBody')">
              {{ t('tenantPlacementList.sectionTitle') }}
            </HelpLabel>
            <el-tag size="small" type="info" effect="plain">
              {{ t('tenantPlacementList.total', { n: rows.length }) }}
            </el-tag>
          </div>
          <div v-if="embedded && !hubActionsTarget" class="tpl__actions">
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
          <EmptyState :description="t('tenantPlacementList.empty')" :image-size="80" />
        </template>

        <el-table-column
          prop="tenantId"
          :label="t('tenantPlacementList.colTenant')"
          min-width="180"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.tenantId" :text="String(row.tenantId)" />
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('tenantPlacementList.colPlacement')" min-width="160">
          <template #default="{ row }">
            <CopyableText v-if="row.placementKey" :text="row.placementKey" />
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column :label="t('common.updatedAt')" width="170">
          <template #default="{ row }">{{ fmtDatetime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column
          prop="updatedBy"
          :label="t('tenantPlacementList.colUpdatedBy')"
          width="140"
        >
          <template #default="{ row }">
            <CopyableText v-if="row.updatedBy" :text="String(row.updatedBy)" />
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column v-if="canManage" :label="t('common.actions')" width="160" fixed="right">
          <template #default="{ row }">
            <RowActions :actions="rowActions(row as TenantPlacementRow)" />
          </template>
        </el-table-column>
      </ProTable>
    </SectionCard>

    <FormDrawer
      v-model:visible="dialogVisible"
      :title="editing ? t('tenantPlacementList.editTitle') : t('tenantPlacementList.createTitle')"
      destroy-on-close
      :saving="saving"
      :submit-disabled="writesFrozen || placementKeyInvalid"
      @submit="save"
    >
      <el-form :model="form" label-position="top">
        <el-form-item :label="t('tenantPlacementList.colTenant')" required>
          <el-input
            v-model="form.tenantId"
            :disabled="editing"
            maxlength="64"
            :placeholder="t('tenantPlacementList.tenantPlaceholder')"
          />
        </el-form-item>
        <el-form-item :label="t('tenantPlacementList.colPlacement')" required>
          <el-select
            v-model="form.placementKey"
            filterable
            allow-create
            default-first-option
            class="tpl__select"
            :placeholder="t('tenantPlacementList.placementPlaceholder')"
          >
            <el-option v-for="key in placementKeyOptions" :key="key" :label="key" :value="key" />
          </el-select>
          <el-text
            v-if="placementKeyInvalid"
            class="tpl__error"
            type="danger"
            size="small"
            role="alert"
          >
            {{ t('tenantPlacementList.keyPatternError') }}
          </el-text>
        </el-form-item>
      </el-form>
    </FormDrawer>
  </component>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  defineProps<{ embedded?: boolean }>()
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import { PAGE_HEADER_HUB_ACTIONS_KEY } from '@/components/common/pageHeaderHubContext'
  import { ref, reactive, computed, inject } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { RefreshCw as Refresh, Plus } from '@lucide/vue'
  import { ElMessage } from 'element-plus'
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import PageContainer from '@/components/common/PageContainer.vue'
  import PageHeader from '@/components/common/PageHeader.vue'
  import SectionCard from '@/components/common/SectionCard.vue'
  import ProTable from '@/components/table/ProTable.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import HelpLabel from '@/components/common/HelpLabel.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { fmtDatetime } from '@/utils/datetime'
  import { useAuthStore } from '@/stores/auth'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'
  import {
    listTenantPlacements,
    upsertTenantPlacement,
    deleteTenantPlacement,
    listShardCatalog,
    PLACEMENT_KEY_PATTERN,
    type TenantPlacementRow,
    type TenantPlacementSavePayload,
  } from '@/api/opsManagement'

  const { t } = useI18n({ useScope: 'global' })
  const hubActionsTarget = inject(PAGE_HEADER_HUB_ACTIONS_KEY, null)
  const auth = useAuthStore()
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  const canManage = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))

  const rows = ref<TenantPlacementRow[]>([])
  const loading = ref(false)
  const loadError = ref<unknown>(null)
  const page = ref(1)
  const pageSize = ref(15)
  const placementKeyOptions = ref<string[]>([])

  const dialogVisible = ref(false)
  const editing = ref(false)
  const saving = ref(false)
  const form = reactive<TenantPlacementSavePayload>({ tenantId: '', placementKey: '' })

  const placementKeyInvalid = computed(
    () => !!form.placementKey && !PLACEMENT_KEY_PATTERN.test(form.placementKey),
  )

  async function load() {
    loading.value = true
    loadError.value = null
    try {
      rows.value = (await listTenantPlacements()) ?? []
    } catch (err) {
      loadError.value = err
      rows.value = []
      ElMessage.error(t('tenantPlacementList.loadError'))
    } finally {
      loading.value = false
    }
  }

  async function loadPlacementOptions() {
    try {
      const catalog = (await listShardCatalog()) ?? []
      placementKeyOptions.value = catalog.filter((c) => c.enabled).map((c) => c.placementKey)
    } catch {
      placementKeyOptions.value = [] // 目录拉不到时退化为自由输入
    }
  }

  function openCreate() {
    if (!ensureWriteAvailable()) return
    editing.value = false
    form.tenantId = ''
    form.placementKey = ''
    void loadPlacementOptions()
    dialogVisible.value = true
  }

  function openEdit(row: TenantPlacementRow) {
    if (!ensureWriteAvailable()) return
    editing.value = true
    form.tenantId = row.tenantId
    form.placementKey = row.placementKey
    void loadPlacementOptions()
    dialogVisible.value = true
  }

  async function save() {
    if (!ensureWriteAvailable()) return
    if (!form.tenantId.trim() || !form.placementKey.trim()) {
      ElMessage.warning(t('form.checkRequired'))
      return
    }
    if (placementKeyInvalid.value) return
    saving.value = true
    try {
      await upsertTenantPlacement({ ...form })
      ElMessage.success(t('tenantPlacementList.saveSuccess'))
      dialogVisible.value = false
      await load()
    } catch {
      // 拦截器弹错
    } finally {
      saving.value = false
    }
  }

  async function confirmDelete(row: TenantPlacementRow) {
    if (!ensureWriteAvailable()) return
    try {
      await confirmDanger({
        verb: t('tenantPlacementList.actionUnassign'),
        target: String(row.tenantId ?? ''),
        consequence: t('tenantPlacementList.deleteConfirm', { tenant: row.tenantId }),
      })
    } catch {
      return
    }
    try {
      await deleteTenantPlacement(row.tenantId)
      ElMessage.success(t('tenantPlacementList.deleteSuccess'))
      await load()
    } catch {
      // 拦截器弹错
    }
  }

  function rowActions(row: TenantPlacementRow): RowAction[] {
    return [
      {
        key: 'edit',
        label: t('tenantPlacementList.actionReassign'),
        primary: true,
        disabled: writesFrozen.value,
        onClick: () => openEdit(row),
      },
      {
        key: 'delete',
        label: t('tenantPlacementList.actionUnassign'),
        danger: true,
        disabled: writesFrozen.value,
        onClick: () => confirmDelete(row),
      },
    ]
  }

  load()
</script>

<style scoped>
  .tpl__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }

  .tpl__title,
  .tpl__actions {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .tpl__intro {
    margin-bottom: var(--space-md, 16px);
  }

  .tpl__select {
    width: 100%;
  }

  .tpl__error {
    width: 100%;
    margin-top: var(--space-xs);
    line-height: 1.5;
  }
</style>

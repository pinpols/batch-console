<template>
  <PageContainer>
    <div class="workspace-card">
      <div class="workspace-card__bar">
        <div class="workspace-card__bar-left">
          <StatusSegment
            :model-value="accountStatus"
            :items="accountStatusItems"
            :aria-label="t('userAccountList.colStatus')"
            @update:model-value="onAccountStatusChange"
          />
        </div>
        <div class="workspace-card__bar-right">
          <el-button v-if="isPlatformAdmin" :icon="KeyRound" @click="oidcBindingsVisible = true">
            {{ t('oidcIdentityBindings.open') }}
          </el-button>
          <el-button
            v-if="canProvision"
            :icon="Upload"
            :disabled="writesFrozen"
            @click="batchVisible = true"
          >
            {{ t('userBatch.open') }}
          </el-button>
          <el-button type="primary" :icon="Plus" :disabled="writesFrozen" @click="openCreate">
            {{ t('userAccountList.headerCreate') }}
          </el-button>
        </div>
      </div>

      <div class="workspace-card__body">
        <ListPageQueryBar
          :filter-busy="filterBusy"
          :refresh-busy="loading"
          :disabled="loading"
          @search="onSearch"
          @reset="onReset"
          @refresh="() => runRefresh(load)"
        >
          <el-form-item :label="t('userAccountList.keywordLabel')">
            <el-input
              class="query-w-220"
              v-model="queryDraft.keyword"
              clearable
              :placeholder="t('userAccountList.keywordPlaceholder')"
            />
          </el-form-item>
        </ListPageQueryBar>

        <DataState
          inline
          :loading="loading"
          :error="loadError"
          :has-data="visibleItems.length > 0"
          :on-retry="load"
        >
          <el-table
            v-loading="loading"
            :data="visibleItems"
            :row-class-name="accountRowClassName"
            stripe
            border
            size="small"
            class="console-table user-account-table"
          >
            <template #empty>
              <ListEmptyState
                :filtered="hasAccountFilters"
                :title="t('userAccountList.emptyTitle')"
                :description="t('userAccountList.emptyDescription')"
                :filtered-description="t('userAccountList.emptyDescription')"
                @reset="resetAccountFilters"
              />
            </template>
            <el-table-column prop="tenantId" :label="t('userAccountList.colTenantId')" width="156">
              <template #default="{ row }">
                <div
                  v-if="row.tenantId"
                  class="cell-inline-pair tenant-cell"
                  :class="{ 'is-current': isCurrentTenant(row as UserAccount) }"
                >
                  <CopyableText :text="String(row.tenantId)" />
                  <el-tag
                    v-if="isCurrentTenant(row as UserAccount)"
                    type="primary"
                    size="small"
                    effect="plain"
                  >
                    {{ t('userAccountList.currentTenantTag') }}
                  </el-tag>
                </div>
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <el-table-column
              prop="username"
              :label="t('userAccountList.colUsername')"
              min-width="180"
            >
              <template #default="{ row }">
                <div class="cell-inline-pair">
                  <CopyableText
                    v-if="row.displayName?.trim() || row.username"
                    :text="String(row.displayName?.trim() || row.username)"
                    :copyable="false"
                  />
                  <span v-else class="cell-empty">—</span>
                  <span
                    v-if="
                      row.displayName?.trim() &&
                      row.username &&
                      row.displayName.trim() !== row.username
                    "
                    class="cell-inline-pair__sub mono"
                    :title="String(row.username)"
                    >· {{ row.username }}</span
                  >
                  <el-tag
                    v-if="isCurrentUser(row as UserAccount)"
                    type="primary"
                    size="small"
                    effect="plain"
                  >
                    {{ t('userAccountList.currentUserTag') }}
                  </el-tag>
                </div>
              </template>
            </el-table-column>
            <el-table-column :label="t('userAccountList.colRoles')" min-width="168">
              <template #default="{ row }">
                <div class="role-tags">
                  <el-tag
                    v-for="role in parseRoles(row.authoritiesCsv)"
                    :key="role"
                    size="small"
                    effect="plain"
                  >
                    {{ roleLabel(role) }}
                  </el-tag>
                </div>
              </template>
            </el-table-column>
            <el-table-column :label="t('userAccountList.colStatus')" width="80" align="center">
              <template #default="{ row }">
                <el-tag
                  v-if="row.enabled === true || row.enabled === false"
                  :type="row.enabled ? 'success' : 'info'"
                  size="small"
                  effect="light"
                >
                  {{
                    t(
                      row.enabled
                        ? 'userAccountList.metricEnabled'
                        : 'userAccountList.metricDisabled',
                    )
                  }}
                </el-tag>
                <span v-else class="cell-empty">—</span>
              </template>
            </el-table-column>
            <DatetimeColumn prop="createdAt" :label="t('userAccountList.colCreatedAt')" />
            <el-table-column
              :label="t('userAccountList.colActions')"
              :width="accountActionColumnWidth"
              align="center"
              fixed="right"
            >
              <template #default="{ row }">
                <RowActions :actions="accountRowActions(row as UserAccount)" />
              </template>
            </el-table-column>
          </el-table>
        </DataState>

        <TablePagerBar
          :page="pageNo"
          :page-size="pageSize"
          :total="total"
          @update:page="onPage"
          @update:page-size="onPageSize"
        />
      </div>
    </div>

    <UserBatchProvisioningDialog v-model="batchVisible" @applied="load" />
    <OidcIdentityBindingsDrawer
      v-model="oidcBindingsVisible"
      :tenant-id="tenant.tenantId"
      :writes-frozen="writesFrozen"
    />

    <FormDrawer
      v-model:visible="createVisible"
      :title="t('userAccountList.createTitle')"
      :before-close="onCreateClose"
      @opened="onCreateOpened"
      :saving="creating"
      :submit-disabled="writesFrozen"
      :submit-text="t('userAccountList.createSubmit')"
      @submit="submitCreate"
    >
      <el-form
        ref="createFormRef"
        :model="createForm"
        :rules="createFormRules"
        label-position="top"
      >
        <FormSection :title="t('userAccountList.sectionAccount')" :columns="2">
          <el-form-item
            class="form-block__full"
            :label="t('userAccountList.fieldTenant')"
            prop="tenantId"
          >
            <TenantSelect
              v-model="createForm.tenantId"
              :disabled="!isPlatformAdmin"
              :placeholder="t('userAccountList.createTenantPlaceholder')"
              select-class="query-w-full"
            />
            <div v-if="!isPlatformAdmin" class="field-hint">
              {{ t('userAccountList.tenantScopeLockedHint') }}
            </div>
          </el-form-item>
          <el-form-item :label="t('userAccountList.fieldUsername')" prop="username">
            <el-input
              v-model="createForm.username"
              :placeholder="t('userAccountList.createUsernamePlaceholder')"
              maxlength="128"
            />
          </el-form-item>
          <el-form-item :label="t('userAccountList.fieldDisplayName')">
            <el-input
              v-model="createForm.displayName"
              :placeholder="t('userAccountList.fieldDisplayNamePlaceholder')"
              maxlength="256"
            />
          </el-form-item>
        </FormSection>
        <FormSection
          :title="t('userAccountList.sectionAccess')"
          :description="t('userAccountList.sectionAccessDesc')"
        >
          <el-form-item :label="t('userAccountList.fieldPassword')" prop="password">
            <StrongPasswordInput
              v-model="createForm.password"
              :placeholder="t('userAccountList.fieldNewPasswordPlaceholder')"
            />
          </el-form-item>
          <el-form-item :label="t('userAccountList.fieldRoles')">
            <el-select
              v-model="createRolesModel"
              multiple
              filterable
              class="query-w-full"
              :placeholder="t('userAccountList.createRolesPlaceholder')"
            >
              <el-option
                v-for="opt in ROLE_OPTIONS"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
            <div class="field-hint">{{ t('userAccountList.createRolesHint') }}</div>
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>

    <FormDrawer
      v-model:visible="formVisible"
      :title="t('userAccountList.editTitle', { name: form.username })"
      :before-close="onEditClose"
      :saving="submitAction.loading.value"
      :submit-disabled="writesFrozen"
      @submit="submitForm"
    >
      <el-form label-position="top">
        <FormSection :title="t('userAccountList.sectionAccount')" :columns="2">
          <el-form-item class="form-block__full" :label="t('userAccountList.fieldTenant')">
            <TenantSelect
              v-model="form.tenantId"
              :disabled="true"
              :placeholder="t('userAccountList.fieldTenantPlaceholder')"
              select-class="query-w-full"
            />
          </el-form-item>
          <el-form-item :label="t('userAccountList.fieldUsername')">
            <el-input v-model="form.username" :disabled="true" maxlength="128" />
          </el-form-item>
          <el-form-item :label="t('userAccountList.fieldDisplayName')">
            <el-input
              v-model="form.displayName"
              :placeholder="t('userAccountList.fieldDisplayNamePlaceholder')"
              maxlength="256"
            />
          </el-form-item>
        </FormSection>
        <FormSection :title="t('userAccountList.sectionAccess')">
          <el-form-item :label="t('userAccountList.fieldRoles')">
            <el-select
              v-model="editRolesModel"
              multiple
              filterable
              class="query-w-full"
              :placeholder="t('userAccountList.fieldRolesPlaceholder')"
            >
              <el-option
                v-for="opt in ROLE_OPTIONS"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
            <div class="field-hint">{{ t('userAccountList.rolesHint') }}</div>
          </el-form-item>
        </FormSection>
      </el-form>
    </FormDrawer>

    <FormDialog
      v-model:visible="resetVisible"
      :title="
        resetTarget
          ? t('userAccountList.resetTitle', { name: resetTarget.username })
          : t('userAccountList.resetTitleDefault')
      "
      size="sm"
      :saving="resetting"
      :submit-disabled="writesFrozen"
      :cancel-text="t('userAccountList.resetCancel')"
      :submit-text="t('userAccountList.resetSubmit')"
      @submit="submitReset"
    >
      <el-form
        ref="resetFormRef"
        :model="resetForm"
        :rules="resetFormRules"
        label-position="top"
        @submit.prevent="submitReset"
      >
        <el-form-item :label="t('userAccountList.fieldNewPassword')" prop="newPassword">
          <StrongPasswordInput
            v-model="resetForm.newPassword"
            :placeholder="t('userAccountList.fieldNewPasswordPlaceholder')"
          />
        </el-form-item>
      </el-form>
    </FormDialog>
  </PageContainer>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import FormDrawer from '@/components/common/FormDrawer.vue'
  import FormDialog from '@/components/common/FormDialog.vue'
  import FormSection from '@/components/common/FormSection.vue'
  import CopyableText from '@/components/common/CopyableText.vue'
  import { computed, onMounted, reactive, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { ElMessage, ElMessageBox } from 'element-plus'
  import { KeyRound, Plus, Upload } from '@lucide/vue'
  import RowActions, { type RowAction } from '@/components/common/RowActions.vue'
  import { estimateRowActionsColumnWidthForLabels } from '@/components/common/rowActions'
  import UserBatchProvisioningDialog from './UserBatchProvisioningDialog.vue'
  import OidcIdentityBindingsDrawer from './components/OidcIdentityBindingsDrawer.vue'
  import { useWriteAvailability } from '@/composables/useWriteAvailability'

  const { t } = useI18n({ useScope: 'global' })
  const { writesFrozen, ensureWriteAvailable } = useWriteAvailability()
  import { confirmDanger } from '@/composables/useDangerConfirm'
  import type { FormRules } from 'element-plus'
  import { useFormValidate, rules } from '@/composables/useFormValidate'
  import { useAsyncAction } from '@/composables/useAsyncAction'
  import { useDirtyForm } from '@/composables/useDirtyForm'
  import { useFormFocus } from '@/composables/useFormFocus'
  import {
    listUsers,
    createUser,
    updateUser,
    enableUser,
    disableUser,
    resetUserPassword,
    type UserAccount,
    type UserListQuery,
  } from '@/api/userAccounts'
  import { useListFilterFeedback } from '@/composables/useListFilterFeedback'
  import { usePagedList } from '@/composables/usePagedList'
  import DataState from '@/components/common/DataState.vue'
  import PageContainer from '@/components/common/PageContainer.vue'
  import StrongPasswordInput from '@/components/common/StrongPasswordInput.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'
  import ListPageQueryBar from '@/components/table/ListPageQueryBar.vue'
  import StatusSegment, { type StatusSegmentItem } from '@/components/table/StatusSegment.vue'
  import ListEmptyState from '@/components/common/ListEmptyState.vue'
  import TenantSelect from '@/components/common/TenantSelect.vue'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import { filterRoleOptionsFor } from '@/utils/roleOptions'

  const tenant = useTenantStore()
  const auth = useAuthStore()

  function isCurrentTenant(row: UserAccount): boolean {
    return Boolean(tenant.tenantId && row.tenantId === tenant.tenantId)
  }

  function isCurrentUser(row: UserAccount): boolean {
    const loginName = auth.userInfo?.username
    return Boolean(loginName && row.username === loginName)
  }

  function accountRowClassName({ row }: { row: UserAccount }): string {
    if (isCurrentTenant(row)) return 'is-current-tenant-row'
    if (isCurrentUser(row)) return 'is-current-user-row'
    return ''
  }

  /** 当前操作者是否平台 ADMIN(能授任意角色 + 任意租户);TENANT_ADMIN 只能管自己租户。 */
  const isPlatformAdmin = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))
  const canProvision = computed(
    () => isPlatformAdmin.value || auth.hasPermission(AUTHORITY_ROLES.TENANT_ADMIN),
  )

  /**
   * 角色选项 + 当前操作者过滤逻辑抽到 `utils/roleOptions.ts`(独立 vitest 守护)。
   * BE Service 层有兜底:TENANT_ADMIN 提交 ADMIN/AUDITOR 一律 403。
   */
  const ROLE_OPTIONS = computed(() => filterRoleOptionsFor(isPlatformAdmin.value))
  const allRoleOptions = computed(() => filterRoleOptionsFor(true))
  function roleLabel(role: string): string {
    return allRoleOptions.value.find((option) => option.value === role)?.label ?? role
  }
  function csvToRoles(csv: string): string[] {
    const roleEntries = (csv || '').split(',')
    const normalizedRoles = roleEntries.map((role) => role.trim())
    return normalizedRoles.filter(Boolean)
  }
  function rolesToCsv(arr: string[]): string {
    const uniqueRoles = new Set(arr || [])
    const roleList = Array.from(uniqueRoles)
    return roleList.join(',')
  }
  const creating = ref(false)
  const batchVisible = ref(false)
  const oidcBindingsVisible = ref(false)
  const resetting = ref(false)
  const listRemote = ref(true)
  const { filterBusy, runSearch, runReset, runRefresh } = useListFilterFeedback(listRemote)

  const queryDraft = reactive({ tenantId: '', keyword: '' })
  interface UserQuery {
    tenantId: string
    keyword: string
    enabled: string
  }
  const {
    loading,
    error: loadError,
    query,
    pageNo,
    pageSize,
    total,
    rows,
    setQuery,
    patchQuery,
    resetPage,
    goToPage,
    changePageSize,
    load: loadPaged,
  } = usePagedList<UserAccount, UserQuery>({
    initialQuery: { tenantId: '', keyword: '', enabled: '' },
    initialPageSize: 15,
    tenantScoped: false,
  })
  function commitFilters() {
    setQuery({
      tenantId: queryDraft.tenantId.trim(),
      keyword: queryDraft.keyword.trim(),
      enabled: accountStatus.value,
    })
  }

  const accountStatus = ref('')
  const lastLoadedAt = ref<Date | null>(null)

  const accountStatusItems = computed<StatusSegmentItem[]>(() => [
    { value: '', label: t('userAccountList.statusAll'), tone: 'neutral' },
    {
      value: 'enabled',
      label: t('userAccountList.metricEnabled'),
      tone: 'success',
    },
    {
      value: 'disabled',
      label: t('userAccountList.metricDisabled'),
      tone: 'muted',
    },
  ])

  const visibleItems = computed(() => rows.value)

  const hasAccountFilters = computed(() => !!(query.value.keyword.trim() || accountStatus.value))

  function parseRoles(csv?: string): string[] {
    if (!csv) return []
    const roleEntries = csv.split(',')
    const normalizedRoles = roleEntries.map((role) => role.trim())
    return normalizedRoles.filter(Boolean)
  }

  async function load(): Promise<boolean> {
    return loadPaged(
      (ctx) => {
        const q: UserListQuery = {
          pageNo: ctx.pageNo,
          pageSize: ctx.pageSize,
        }
        if (ctx.query.tenantId) q.tenantId = ctx.query.tenantId
        if (ctx.query.keyword) q.keyword = ctx.query.keyword
        if (ctx.query.enabled) q.enabled = ctx.query.enabled === 'enabled'
        return listUsers(q)
      },
      (resp) => {
        rows.value = resp.items ?? []
        total.value = Number(resp.total ?? 0)
        lastLoadedAt.value = new Date()
      },
      { clearOnError: true, rethrow: false },
    )
  }

  function onSearch() {
    return runSearch(async () => {
      commitFilters()
      resetPage()
      return await load()
    })
  }

  function onReset() {
    return runReset(async () => {
      queryDraft.tenantId = ''
      queryDraft.keyword = ''
      accountStatus.value = ''
      setQuery({ tenantId: '', keyword: '', enabled: '' })
      resetPage()
      return await load()
    })
  }

  function resetAccountFilters() {
    return onReset()
  }

  function onPage(p: number) {
    goToPage(p)
    void load()
  }
  function onPageSize(s: number) {
    changePageSize(s)
    void load()
  }

  function onAccountStatusChange(status: string) {
    if (accountStatus.value === status) return
    accountStatus.value = status
    patchQuery({ enabled: status })
    resetPage()
    void load()
  }

  // --- 新增 ---
  const createVisible = ref(false)
  const createForm = reactive({
    tenantId: '',
    username: '',
    password: '',
    displayName: '',
    authoritiesCsv: '',
  })
  // el-select multiple 模型,落地仍写 authoritiesCsv 兼容 BE payload 字段名
  const createRolesModel = computed({
    get: () => csvToRoles(createForm.authoritiesCsv),
    set: (v: string[]) => {
      createForm.authoritiesCsv = rolesToCsv(v)
    },
  })

  const {
    formRef: createFormRef,
    validate: validateCreateForm,
    clearValidate: clearCreateValidate,
  } = useFormValidate()
  const createFormRules: FormRules = {
    tenantId: [rules.required(t('userAccountList.tenantRequired'), 'change')],
    username: [
      rules.required(t('userAccountList.usernameRequired')),
      rules.pattern(/^[A-Za-z][A-Za-z0-9_.@-]{2,127}$/, t('userAccountList.usernamePattern')),
    ],
    password: [rules.required(t('userAccountList.passwordRequired')), rules.minLength(8)],
  }

  function resetCreateForm() {
    createForm.tenantId = tenant.tenantId
    createForm.username = ''
    createForm.password = ''
    createForm.displayName = ''
    createForm.authoritiesCsv = ''
    clearCreateValidate()
  }

  // 脏数据保护
  const createDirty = useDirtyForm(() => createForm, { enabled: () => createVisible.value })
  const { focusFirst: focusCreateForm } = useFormFocus(createFormRef)

  function onCreateOpened() {
    clearCreateValidate()
    focusCreateForm()
  }

  function openCreate() {
    if (!ensureWriteAvailable()) return
    resetCreateForm()
    createVisible.value = true
    createDirty.markPristine()
  }

  // 保存中的关闭拦截由 FormDrawer 统一处理；确认关闭后清空新建表单
  async function onCreateClose() {
    if (!(await createDirty.confirmDiscard())) return false
    resetCreateForm()
    return true
  }

  async function submitCreate() {
    if (!ensureWriteAvailable()) return
    if (!(await validateCreateForm())) return
    creating.value = true
    const username = createForm.username.trim()
    const tenantId = createForm.tenantId
    try {
      await createUser({
        tenantId: tenantId || undefined,
        username,
        password: createForm.password,
        displayName: createForm.displayName.trim() || undefined,
        authoritiesCsv: createForm.authoritiesCsv.trim() || undefined,
      })
      ElMessage.success(t('userAccountList.createSuccess', { name: username }))
      createDirty.markPristine()
      createVisible.value = false
      resetCreateForm()
      queryDraft.keyword = username
      setQuery({ tenantId: '', keyword: username, enabled: accountStatus.value })
      resetPage()
      await load()
    } finally {
      creating.value = false
    }
  }

  // --- 编辑 ---
  interface UserForm {
    id: number | null
    tenantId: string
    username: string
    displayName: string
    authoritiesCsv: string
  }
  const formVisible = ref(false)
  const form = reactive<UserForm>({
    id: null,
    tenantId: '',
    username: '',
    displayName: '',
    authoritiesCsv: '',
  })
  const editRolesModel = computed({
    get: () => csvToRoles(form.authoritiesCsv),
    set: (v: string[]) => {
      form.authoritiesCsv = rolesToCsv(v)
    },
  })

  // 编辑表单脏数据保护
  const editDirty = useDirtyForm(() => form, { enabled: () => formVisible.value })

  function openEdit(row: UserAccount) {
    if (!ensureWriteAvailable()) return
    form.id = row.id
    form.tenantId = row.tenantId
    form.username = row.username
    form.displayName = row.displayName ?? ''
    form.authoritiesCsv = row.authoritiesCsv ?? ''
    formVisible.value = true
    editDirty.markPristine()
  }

  function onEditClose() {
    return editDirty.confirmDiscard()
  }

  // useAsyncAction:防止用户在保存请求回包前 / 弹窗关闭动画期间二次点击触发重复 update
  const submitAction = useAsyncAction(
    async () => {
      if (form.id == null) return
      await updateUser(form.id, {
        displayName: form.displayName || undefined,
        authoritiesCsv: form.authoritiesCsv || undefined,
      })
      ElMessage.success(t('userAccountList.updateSuccess'))
      editDirty.markPristine()
      formVisible.value = false
      await load()
    },
    { cooldownMs: 300 },
  )

  async function submitForm() {
    if (!ensureWriteAvailable()) return
    await submitAction.run()
  }

  // --- 重置密码 ---
  const resetVisible = ref(false)
  const resetTarget = ref<UserAccount | null>(null)
  const resetForm = reactive({ newPassword: '' })

  const { formRef: resetFormRef, validate: validateResetForm } = useFormValidate()
  const resetFormRules: FormRules = {
    newPassword: [rules.required(t('userAccountList.newPasswordRequired')), rules.minLength(8)],
  }

  function openResetPassword(row: UserAccount) {
    if (!ensureWriteAvailable()) return
    resetTarget.value = row
    resetForm.newPassword = ''
    resetVisible.value = true
  }

  const accountActionColumnWidth = computed(() =>
    estimateRowActionsColumnWidthForLabels(
      [
        t('userAccountList.actionEdit'),
        t('userAccountList.actionResetPassword'),
        t('userAccountList.actionDisable'),
        t('userAccountList.actionEnable'),
      ],
      {
        minWidth: 218,
        moreLabel: t('rowActions.more'),
      },
    ),
  )

  function accountRowActions(row: UserAccount): RowAction[] {
    return [
      {
        key: 'edit',
        label: t('userAccountList.actionEdit'),
        primary: true,
        disabled: writesFrozen.value,
        onClick: () => openEdit(row),
      },
      {
        key: 'reset-password',
        label: t('userAccountList.actionResetPassword'),
        disabled: writesFrozen.value,
        onClick: () => openResetPassword(row),
      },
      row.enabled
        ? {
            key: 'disable',
            label: t('userAccountList.actionDisable'),
            danger: true,
            divided: true,
            disabled: writesFrozen.value,
            onClick: () => confirmDisable(row),
          }
        : {
            key: 'enable',
            label: t('userAccountList.actionEnable'),
            divided: true,
            disabled: writesFrozen.value,
            onClick: () => confirmEnable(row),
          },
    ]
  }

  // 密码生成 + 复制已下沉到 StrongPasswordInput 组件,这里不再重复实现

  async function submitReset() {
    if (!ensureWriteAvailable()) return
    if (!resetTarget.value) return
    if (!(await validateResetForm())) return
    resetting.value = true
    try {
      await resetUserPassword(resetTarget.value.id, { newPassword: resetForm.newPassword })
      ElMessage.success(t('userAccountList.resetSuccess'))
      resetVisible.value = false
    } finally {
      resetting.value = false
    }
  }

  // --- 启停 / 删除 ---
  async function confirmEnable(row: UserAccount) {
    if (!ensureWriteAvailable()) return
    try {
      await ElMessageBox.confirm(
        t('userAccountList.enableConfirmText', { name: row.username }),
        t('userAccountList.enableConfirmTitle'),
        {
          type: 'info',
          confirmButtonText: t('common.confirm'),
          cancelButtonText: t('common.cancel'),
        },
      )
      await enableUser(row.id)
      ElMessage.success(t('userAccountList.enableSuccess'))
      await load()
    } catch {
      /* cancel */
    }
  }

  async function confirmDisable(row: UserAccount) {
    if (!ensureWriteAvailable()) return
    try {
      await confirmDanger({
        reversible: true,
        verb: t('userAccountList.disableConfirmTitle'),
        target: '',
        consequence: t('userAccountList.disableConfirmText', { name: row.username }),
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
      })
      await disableUser(row.id)
      ElMessage.success(t('userAccountList.disableSuccess'))
      await load()
    } catch {
      /* cancel */
    }
  }

  onMounted(load)
</script>

<style scoped>
  .account-keyword {
    width: min(220px, 20vw);
  }

  .role-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .tenant-cell.is-current :deep(.copyable-text__value) {
    color: var(--color-primary-text);
    font-weight: 600;
  }

  /* 当前选中租户与当前登录账户行着色，便于跨租户列表中一眼定位 */
  .user-account-table :deep(tr.is-current-tenant-row > td.el-table__cell) {
    background: color-mix(in srgb, var(--color-primary) 6%, var(--color-bg-card)) !important;
  }

  .user-account-table :deep(tr.is-current-tenant-row > td.el-table__cell:first-child) {
    box-shadow: inset 3px 0 0 var(--color-primary);
  }

  .user-account-table :deep(tr.is-current-user-row > td.el-table__cell) {
    background: color-mix(in srgb, var(--color-primary) 5%, var(--color-bg-card)) !important;
  }

  .user-account-table :deep(tr.is-current-user-row > td.el-table__cell:first-child) {
    box-shadow: inset 3px 0 0 var(--color-primary);
  }

  @media (max-width: 720px) {
    .account-keyword {
      width: 100%;
      max-width: none;
    }
  }
</style>

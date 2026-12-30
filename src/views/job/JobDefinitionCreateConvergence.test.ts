// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, reactive, ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import JobDefinitionList from './JobDefinitionList.vue'

const mocks = vi.hoisted(() => ({
  route: { path: '/jobs/definitions', query: {} as Record<string, unknown> },
  push: vi.fn(),
  replace: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
  confirm: vi.fn(),
  canMutateConfig: false,
  canManageSystem: false,
  canWriteSystem: false,
  canOpenTenantPackage: false,
  profileLoaded: true,
}))

vi.mock('vue-router', () => ({
  useRoute: () => mocks.route,
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
}))
vi.mock('vue-i18n', async (original) => ({
  ...(await original<typeof import('vue-i18n')>()),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))
vi.mock('element-plus', async (original) => ({
  ...(await original<typeof import('element-plus')>()),
  ElMessage: { success: vi.fn(), warning: mocks.warning, info: mocks.info, error: vi.fn() },
  ElMessageBox: { confirm: mocks.confirm, prompt: vi.fn() },
}))
vi.mock('@/stores/tenant', () => ({
  useTenantStore: () =>
    reactive({ tenantId: 'ta', registerTenantChangeGuard: vi.fn(() => () => {}) }),
}))
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get profileLoaded() {
      return mocks.profileLoaded
    },
    userInfo: { userId: 'u1' },
  }),
}))
vi.mock('@/composables/usePermission', () => ({
  usePermission: () => ({
    canMutateConfig: computed(() => mocks.canMutateConfig),
    canManageSystem: computed(() => mocks.canManageSystem),
    canWriteSystem: computed(() => mocks.canWriteSystem),
  }),
}))
vi.mock('@/composables/useRouteAccess', () => ({
  useRouteAccess: () => ({
    canOpenPath: (path: string) =>
      path === '/config/tenant-package' ? mocks.canOpenTenantPackage : false,
  }),
}))
vi.mock('@/composables/useTenantReload', () => ({ useTenantReload: () => {} }))
vi.mock('@/composables/useSavedFilters', () => ({
  useSavedFilters: () => ({
    items: ref([]),
    save: vi.fn(),
    apply: vi.fn(),
    remove: vi.fn(),
  }),
}))
vi.mock('@/composables/queries/useJobDefinitionsPaged', () => ({
  useJobDefinitionsPaged: () => ({
    data: ref({ records: [], total: 0 }),
    isPending: ref(false),
    isFetching: ref(false),
    error: ref(null),
    refetch: vi.fn().mockResolvedValue({}),
  }),
}))
vi.mock('@/composables/queries/useConsoleMeta', () => ({
  useMetaWorkerGroupsQuery: () => ({ data: ref([]) }),
  useConsoleMetaEnumsQuery: () => ({ data: ref({}) }),
}))
vi.mock('@/api/meta', () => ({
  getMetaEnums: vi.fn().mockResolvedValue({}),
  getMetaQueues: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/api/job', () => ({
  jobApi: {
    createDefinition: vi.fn(),
    updateDefinition: vi.fn(),
    getDefinition: vi.fn(),
    toggleEnabled: vi.fn(),
    clone: vi.fn(),
  },
}))
vi.mock('./useJobDefinitionBundleTransfer', () => ({
  useJobDefinitionBundleTransfer: () => ({
    exportingJobCode: ref(''),
    bundleImportVisible: ref(false),
    bundleImportJson: ref(''),
    bundleImportTargets: ref([]),
    bundleImportMode: ref('UPSERT'),
    bundleImportDryRun: ref(false),
    bundleImportSaving: ref(false),
    recoveryCommands: ref([]),
    recoveryStorageBlocked: ref(false),
    recoveryLoadingKey: ref(''),
    recoveryCurrent: ref(null),
    recoveryKindLabel: vi.fn(),
    checkRecovery: vi.fn(),
    canStopRecovery: vi.fn(),
    stopTrackingRecovery: vi.fn(),
    acknowledgeRecovery: vi.fn(),
    openBundleImport: vi.fn(),
    submitBundleImport: vi.fn(),
    exportBundle: vi.fn(),
  }),
}))

enableAutoUnmount(afterEach)

const slotStub = { template: '<div><slot /></div>' }

function mountList() {
  return mount(JobDefinitionList, {
    global: {
      stubs: {
        PageContainer: slotStub,
        SectionCard: slotStub,
        StatusSegment: true,
        SavedFiltersMenu: true,
        ProTable: {
          template: '<div><slot name="query" /><slot :isColVisible="() => true" /></div>',
        },
        ElTableColumn: true,
        RouterLink: true,
        ListPageQueryBar: slotStub,
        ListEmptyState: slotStub,
        JobBundleRecoveryPanel: true,
        JobDefinitionEditDrawer: true,
        JobDefinitionDrawer: {
          props: ['visible'],
          template: '<aside v-if="visible" data-test="quick-create-drawer"><slot /></aside>',
        },
        FormDialog: true,
        FormSection: slotStub,
        MetaSelect: true,
        JsonTextareaInput: true,
        ElForm: slotStub,
        ElFormItem: slotStub,
        ElInput: true,
        ElSelect: true,
        ElOption: true,
        ElSwitch: true,
        ElAlert: {
          props: ['title'],
          template: '<div class="el-alert-stub">{{ title }}<slot /></div>',
        },
        ElTooltip: slotStub,
        ElIcon: slotStub,
        ElDropdown: {
          emits: ['click', 'command'],
          template:
            '<div class="el-dropdown-stub"><button class="primary-create" @click="$emit(\'click\')"><slot /></button><slot name="dropdown" /></div>',
        },
        ElDropdownMenu: { template: '<ul class="dropdown-menu-stub"><slot /></ul>' },
        ElDropdownItem: {
          props: ['command', 'disabled'],
          template: '<li :data-command="command" :data-disabled="String(!!disabled)"><slot /></li>',
        },
        ElButton: {
          props: ['disabled'],
          emits: ['click'],
          template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
        },
      },
    },
  })
}

describe('JobDefinitionList 作业新建入口收敛与权限边界 (FE-IA-1228-02 ①)', () => {
  beforeEach(() => {
    mocks.route = reactive({ path: '/jobs/definitions', query: {} as Record<string, unknown> })
    mocks.push.mockReset()
    mocks.replace.mockReset()
    mocks.warning.mockReset()
    mocks.info.mockReset()
    mocks.confirm.mockReset().mockResolvedValue(undefined)
    mocks.canMutateConfig = false
    mocks.canManageSystem = false
    mocks.canWriteSystem = false
    mocks.canOpenTenantPackage = false
    mocks.profileLoaded = true
  })

  it('平台管理员看到统一新建主入口，下拉包含管理员向导、作业包与配置包导入', async () => {
    mocks.canMutateConfig = true
    mocks.canManageSystem = true
    mocks.canWriteSystem = true
    mocks.canOpenTenantPackage = true

    const wrapper = mountList()
    await flushPromises()

    const items = wrapper
      .findAll('.dropdown-menu-stub li')
      .map((el) => el.attributes('data-command'))
    expect(items).toEqual(['wizard', 'bundle', 'tenant-package'])

    await wrapper.get('.primary-create').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="quick-create-drawer"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('jobDefinitionList.createSwitchToWizard')
  })

  it('租户管理员不展示仅平台管理员可用的向导与作业包下拉项', async () => {
    mocks.canMutateConfig = true
    mocks.canManageSystem = false
    mocks.canWriteSystem = false
    mocks.canOpenTenantPackage = true

    const wrapper = mountList()
    await flushPromises()

    const items = wrapper
      .findAll('.dropdown-menu-stub li')
      .map((el) => el.attributes('data-command'))
    expect(items).toEqual(['tenant-package'])
    expect(items).not.toContain('wizard')
    expect(items).not.toContain('bundle')

    await wrapper.get('.primary-create').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-test="quick-create-drawer"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('jobDefinitionList.createSwitchToWizard')
  })

  it('只读角色访问 ?action=create 深链不得打开新建抽屉并提示无权限', async () => {
    mocks.route.query = { action: 'create' }
    mocks.canMutateConfig = false
    mocks.canWriteSystem = false

    const wrapper = mountList()
    await flushPromises()

    expect(wrapper.find('[data-test="quick-create-drawer"]').exists()).toBe(false)
    expect(mocks.warning).toHaveBeenCalledWith('common.permissionDenied')
    expect(mocks.replace).toHaveBeenCalled()
  })

  it('租户管理员访问 ?action=create&mode=wizard 降级到快速新建，平台管理员直达向导', async () => {
    mocks.canMutateConfig = true
    mocks.canWriteSystem = false
    mocks.route.query = { action: 'create', mode: 'wizard' }

    const tenantWrapper = mountList()
    await flushPromises()
    expect(mocks.push).not.toHaveBeenCalledWith('/jobs/definitions/new')
    expect(mocks.info).toHaveBeenCalledWith('jobDefinitionList.wizardAdminOnlyFallback')
    expect(tenantWrapper.find('[data-test="quick-create-drawer"]').exists()).toBe(true)
    tenantWrapper.unmount()

    mocks.push.mockReset()
    mocks.replace.mockReset()
    mocks.canWriteSystem = true
    mocks.route.query = { action: 'create', mode: 'wizard' }
    mountList()
    await flushPromises()
    expect(mocks.replace).toHaveBeenCalledTimes(1)
    expect(mocks.replace).toHaveBeenCalledWith('/jobs/definitions/new')
    expect(mocks.push).not.toHaveBeenCalled()
  })
})

<template>
  <Transition name="banner-glide">
    <div v-if="visible && !autoSelecting && !dismissed" class="no-tenant-banner" role="status">
      <span class="no-tenant-banner__badge" aria-hidden="true">
        <Building2 :size="14" />
      </span>
      <div class="no-tenant-banner__copy">
        <strong>{{ title }}</strong>
        <span>{{ description }}</span>
      </div>
      <AutoDismissBannerActions
        class="no-tenant-banner__actions"
        countdown-text=""
        :close-label="t('common.close')"
        @dismiss="dismissed = true"
      >
        <!-- 只保留顶栏一个租户搜索框：仅在存在可选业务租户时显示「选择租户」按钮 -->
        <el-button
          v-if="canSwitch && hasUsableTenants"
          type="warning"
          plain
          size="small"
          :disabled="tenant.tenantSwitchPending"
          class="no-tenant-banner__select"
          @mousedown="captureHeaderTenantPickerState"
          @click="toggleHeaderTenantPicker"
        >
          {{ t('noTenantBanner.actionSelect') }}
        </el-button>
        <el-button
          v-if="canCreate"
          :type="hasUsableTenants ? 'default' : 'warning'"
          size="small"
          plain
          :icon="Plus"
          class="no-tenant-banner__action"
          @click="goCreate"
        >
          {{ t('noTenantBanner.actionCreate') }}
        </el-button>
      </AutoDismissBannerActions>
    </div>
  </Transition>
</template>

<script setup lang="ts">
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { computed, onMounted, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter, useRoute } from 'vue-router'
  import { storeToRefs } from 'pinia'
  import { ElMessage } from 'element-plus'
  import { Building2, Plus } from '@lucide/vue'
  import { useAuthStore } from '@/stores/auth'
  import { useTenantStore } from '@/stores/tenant'
  import { useTenantSwitch } from '@/composables/useTenantSwitch'
  import { canSwitchTenant as checkCanSwitchTenant } from '@/utils/tenantAccess'
  import { listTenants } from '@/api/tenants'
  import { currentAuthSession } from '@/api/authSession'
  import AutoDismissBannerActions from './AutoDismissBannerActions.vue'

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const route = useRoute()
  const auth = useAuthStore()
  const tenant = useTenantStore()
  const { switchTenant } = useTenantSwitch()
  const { tenantId } = storeToRefs(tenant)

  // 排除本不依赖单租户上下文的页面：维护页 / 自助账户 / 初始化引导 / 平台级基础设施与租户台账页
  const TENANT_AGNOSTIC_PREFIXES = [
    '/system/me',
    '/maintenance',
    '/setup/',
    '/system/tenants',
    '/system/platform-settings',
    '/ops/shards',
    '/workers',
  ]

  // 与 TenantSelect 一致的隐藏租户(演示/系统孤儿),自动选时要排除
  const HIDDEN_TENANTS = new Set(['default', 'default-tenant', 'system'])

  const isPlatformOverviewRoute = computed(
    () => route.path === '/ops/summary' && route.query?.tab === 'platform',
  )

  const visible = computed(() => {
    if (!auth.isLoggedIn) return false
    if (tenantId.value) return false
    if (isPlatformOverviewRoute.value) return false
    return !TENANT_AGNOSTIC_PREFIXES.some((p) => route.path.startsWith(p))
  })

  const canCreate = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))
  const canSwitch = computed(() => checkCanSwitchTenant(auth.userInfo?.permissions ?? []))

  const title = computed(() => t('noTenantBanner.title'))
  const description = computed(() =>
    canCreate.value ? t('noTenantBanner.descAdmin') : t('noTenantBanner.descUser'),
  )

  // 选定租户:写 store(API interceptor 立即读到)+ 刷 profile 重取菜单
  async function applyTenant(id: string): Promise<boolean> {
    if (!(await switchTenant(id))) return false
    try {
      await auth.fetchMe()
    } catch (err) {
      if (import.meta.env.DEV) console.warn('[no-tenant-banner] fetchMe failed:', err)
    }
    return true
  }

  /** 在 mousedown（早于 Element Plus ClickOutside 关闭下拉）记录顶栏租户面板是否已展开，避免重复点击闪关又重开 */
  let wasPickerOpenOnMousedown = false

  function isHeaderTenantPickerOpen(): boolean {
    const popper = document.querySelector<HTMLElement>('.tenant-select-popper--header')
    if (popper && popper.getAttribute('aria-hidden') === 'false') return true
    return (
      document.querySelector('[data-onboarding="tenant"] .el-select__caret.is-reverse') != null ||
      document.querySelector('[data-onboarding="tenant"] [aria-expanded="true"]') != null
    )
  }

  function captureHeaderTenantPickerState() {
    wasPickerOpenOnMousedown = isHeaderTenantPickerOpen()
  }

  /** 切换顶栏租户切换器展开/收起（已展开时由 ClickOutside 自然收起，不再二次触发重开） */
  function toggleHeaderTenantPicker() {
    const wasOpen = wasPickerOpenOnMousedown
    wasPickerOpenOnMousedown = false
    if (wasOpen) return

    const trigger = document.querySelector<HTMLElement>(
      '[data-onboarding="tenant"] .el-select__wrapper, .mobile-appbar__tenant',
    )
    if (trigger) {
      trigger.click()
      return
    }
    if (canCreate.value) goCreate()
  }

  // 冷启动自愈:
  // 1) 无已选租户且仅一个可选业务租户时自动选中;
  // 2) 若 localStorage 缓存的旧租户已不存在于后端库(如换库/删租户后残留 ta),自动回退到首个可用租户或清空,
  //    避免所有业务页持续带着过期 X-Tenant-Id 报 404 tenant not found。
  const autoSelecting = ref(true)
  const hasUsableTenants = ref(true)
  const dismissed = ref(false)
  let checkedOnce = false

  async function healTenantSelection() {
    if (checkedOnce) return
    if (!auth.isLoggedIn || !canSwitch.value) {
      autoSelecting.value = false
      return
    }
    const currentTid = tenantId.value
    if (!currentTid && !visible.value) {
      autoSelecting.value = false
      return
    }
    checkedOnce = true
    autoSelecting.value = true
    try {
      const session = currentAuthSession()
      const res = await listTenants({ pageNo: 1, pageSize: 50 })
      if (currentAuthSession() !== session || !canSwitch.value) return
      if (tenantId.value !== currentTid) return
      const hasMore = res.pageNo * res.pageSize < res.total
      const usable = res.items.filter((it) => !HIDDEN_TENANTS.has(it.tenantId))
      hasUsableTenants.value = usable.length > 0 || hasMore
      if (!currentTid) {
        if (visible.value && !hasMore && usable.length === 1) {
          const applied = await applyTenant(usable[0].tenantId)
          if (applied) ElMessage.success(`${t('nav.switchTenant')}: ${usable[0].tenantId}`)
        }
        return
      }
      if (!hasMore && !res.items.some((it) => it.tenantId === currentTid)) {
        if (usable.length > 0) {
          const applied = await applyTenant(usable[0].tenantId)
          if (applied) ElMessage.success(`${t('nav.switchTenant')}: ${usable[0].tenantId}`)
        } else {
          tenant.setTenantId('')
        }
      }
    } catch {
      // 拉取失败不阻断:用户仍可用横幅按钮打开顶栏选择器手动选
    } finally {
      autoSelecting.value = false
    }
  }

  onMounted(() => {
    void healTenantSelection()
  })

  watch(visible, (nowVisible) => {
    if (nowVisible && !checkedOnce) {
      void healTenantSelection()
    }
  })

  watch(tenantId, (next, prev) => {
    if (prev && !next) {
      dismissed.value = false
    }
  })

  function goCreate() {
    void router.push('/system/tenants')
  }
</script>

<style scoped src="./banner-base.css"></style>
<style scoped>
  .no-tenant-banner__actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    margin-left: auto;
  }

  /* button-height-ok: 顶部紧凑无租户提示条内嵌操作按钮 */
  .no-tenant-banner__actions :deep(.el-button:not(.auto-dismiss-actions__close)) {
    height: 26px;
    min-height: 26px;
    padding: 0 10px;
    font-size: var(--font-size-xs);
    font-weight: 500;
  }

  .no-tenant-banner__action:not(.el-button--warning) {
    color: var(--color-text-secondary);
    transition:
      color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .no-tenant-banner__action:not(.el-button--warning):hover {
    color: var(--color-text-primary);
  }

  @media (max-width: 720px) {
    .no-tenant-banner__actions {
      width: 100%;
      padding-left: 34px;
    }
  }
</style>

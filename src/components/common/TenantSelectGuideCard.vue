<template>
  <section class="tenant-guide-card" role="region" :aria-label="t('platformOverview.guideTitle')">
    <span class="tenant-guide-card__icon" aria-hidden="true">
      <Building2 :size="22" />
    </span>
    <h3 class="tenant-guide-card__title">{{ t('platformOverview.guideTitle') }}</h3>
    <p class="tenant-guide-card__desc">
      {{
        tenants.length > 0
          ? t('platformOverview.guideDescHasTenants')
          : t('platformOverview.guideDescEmpty')
      }}
    </p>

    <div v-if="tenants.length > 0" class="tenant-guide-card__list">
      <button
        v-for="item in tenants.slice(0, 12)"
        :key="item.tenantId"
        type="button"
        class="tenant-guide-card__chip"
        :disabled="switching"
        @click="selectTenant(item.tenantId)"
      >
        <span class="tenant-guide-card__chip-name">{{ item.tenantName || item.tenantId }}</span>
        <span class="tenant-guide-card__chip-code">{{ item.tenantId }}</span>
      </button>
    </div>

    <div class="tenant-guide-card__actions">
      <el-button
        v-if="showPlatformLink"
        plain
        @click="emit('goPlatform')"
      >
        {{ t('platformOverview.guideGoPlatform') }}
      </el-button>
      <el-button
        v-if="canCreateTenant && tenants.length === 0"
        type="primary"
        :icon="Plus"
        @click="goCreateTenant"
      >
        {{ t('platformOverview.btnCreateFirstTenant') }}
      </el-button>
    </div>
  </section>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import { Building2, Plus } from '@lucide/vue'
  import { listTenants, type Tenant } from '@/api/tenants'
  import { AUTHORITY_ROLES } from '@/constants/role'
  import { useTenantSwitch } from '@/composables/useTenantSwitch'
  import { useAuthStore } from '@/stores/auth'

  defineProps<{
    showPlatformLink?: boolean
  }>()

  const emit = defineEmits<{
    selected: [tenantId: string]
    goPlatform: []
  }>()

  const HIDDEN_TENANTS = new Set(['default', 'default-tenant', 'system'])

  const { t } = useI18n({ useScope: 'global' })
  const router = useRouter()
  const auth = useAuthStore()
  const { switchTenant } = useTenantSwitch()

  const tenants = ref<Tenant[]>([])
  const switching = ref(false)
  const canCreateTenant = computed(() => auth.hasPermission(AUTHORITY_ROLES.ADMIN))

  async function selectTenant(tenantId: string) {
    if (switching.value) return
    switching.value = true
    try {
      const ok = await switchTenant(tenantId)
      if (ok) emit('selected', tenantId)
    } finally {
      switching.value = false
    }
  }

  function goCreateTenant() {
    void router.push('/system/tenants')
  }

  onMounted(async () => {
    try {
      const res = await listTenants({ pageNo: 1, pageSize: 50, status: 'ACTIVE' })
      tenants.value = (res.items ?? []).filter(
        (item) => item.tenantId && !HIDDEN_TENANTS.has(item.tenantId),
      )
    } catch {
      tenants.value = []
    }
  })
</script>

<style scoped>
  .tenant-guide-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    max-width: 560px;
    margin: 36px auto;
    padding: 28px 24px;
    text-align: center;
    border-radius: var(--radius-content);
    border: 1px solid var(--color-border-light);
    background: var(--color-bg-card);
    box-shadow: var(--shadow-sm);
  }

  .tenant-guide-card__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: var(--color-primary-soft);
    color: var(--color-primary-text);
  }

  .tenant-guide-card__title {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .tenant-guide-card__desc {
    margin: 0;
    font-size: var(--font-size-sm);
    color: var(--color-text-secondary);
    line-height: 1.5;
  }

  .tenant-guide-card__list {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
    margin-top: 6px;
  }

  .tenant-guide-card__chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 32px;
    padding: 4px 12px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-pill);
    background: var(--color-bg-subtle);
    color: var(--color-text-primary);
    cursor: pointer;
    transition:
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      background-color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .tenant-guide-card__chip:hover:not(:disabled) {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
  }

  .tenant-guide-card__chip-name {
    font-size: var(--font-size-sm);
    font-weight: 600;
  }

  .tenant-guide-card__chip-code {
    font-family: var(--font-mono);
    font-size: var(--font-size-xs);
    color: var(--color-text-tertiary);
  }

  .tenant-guide-card__actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
  }
</style>

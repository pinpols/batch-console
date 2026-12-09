<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useQuery } from '@tanstack/vue-query'
  import { useI18n } from 'vue-i18n'
  import { queryApprovalsPage } from '@/api/approvals'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import StatusTag from '@/components/common/StatusTag.vue'
  import EmptyState from '@/components/common/EmptyState.vue'
  import TablePagerBar from '@/components/table/TablePagerBar.vue'

  const { t } = useI18n()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const page = ref(1)
  const pageSize = ref(15)
  const requester = computed(() => auth.userInfo?.username || auth.userInfo?.userId)
  const requests = useQuery({
    queryKey: computed(
      () =>
        [
          'self-service-requests',
          tenant.tenantId,
          requester.value,
          page.value,
          pageSize.value,
        ] as const,
    ),
    enabled: computed(() => Boolean(tenant.tenantId && requester.value)),
    queryFn: ({ queryKey: [, tenantId, requesterId, pageNo, size] }) => {
      if (!tenantId || !requesterId) throw new Error(t('selfServicePanel.listError'))
      return queryApprovalsPage(tenantId, pageNo, size, {
        requesterId,
        approvalType: 'SELF_SERVICE',
      })
    },
  })
</script>

<template>
  <el-alert v-if="requests.isError.value" type="error" :title="t('selfServicePanel.listError')" />
  <el-table
    v-else
    v-loading="requests.isFetching.value"
    :data="requests.data.value?.items ?? []"
    stripe
    border
    size="small"
    class="console-table"
  >
    <template #empty>
      <EmptyState :description="t('selfServicePanel.listEmpty')" :image-size="72" />
    </template>
    <el-table-column prop="approvalNo" :label="t('approvals.colApprovalNo')" />
    <el-table-column :label="t('approvals.colStatus')">
      <template #default="{ row }"
        ><StatusTag :value="row.approvalStatus" category="approval"
      /></template>
    </el-table-column>
  </el-table>
  <TablePagerBar
    v-model:page="page"
    v-model:page-size="pageSize"
    :total="requests.data.value?.total ?? 0"
    @update:page-size="page = 1"
  />
</template>

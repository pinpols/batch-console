<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useQuery } from '@tanstack/vue-query'
  import { useI18n } from 'vue-i18n'
  import { queryApprovalsPage } from '@/api/approvals'
  import { useTenantStore } from '@/stores/tenant'
  import { useAuthStore } from '@/stores/auth'
  import StatusTag from '@/components/common/StatusTag.vue'

  const { t } = useI18n()
  const tenant = useTenantStore()
  const auth = useAuthStore()
  const page = ref(1)
  const requester = computed(() => auth.userInfo?.username || auth.userInfo?.userId)
  const requests = useQuery({
    queryKey: computed(
      () => ['self-service-requests', tenant.tenantId, requester.value, page.value] as const,
    ),
    enabled: computed(() => Boolean(tenant.tenantId && requester.value)),
    queryFn: ({ queryKey: [, tenantId, requesterId, pageNo] }) => {
      if (!tenantId || !requesterId) throw new Error(t('selfServicePanel.listError'))
      return queryApprovalsPage(tenantId, pageNo, 15, { requesterId, approvalType: 'SELF_SERVICE' })
    },
  })
</script>

<template>
  <el-alert v-if="requests.isError.value" type="error" :title="t('selfServicePanel.listError')" />
  <el-table v-else v-loading="requests.isFetching.value" :data="requests.data.value?.items ?? []">
    <el-table-column prop="approvalNo" :label="t('approvals.colApprovalNo')" />
    <el-table-column :label="t('approvals.colStatus')">
      <template #default="{ row }"
        ><StatusTag :value="row.approvalStatus" category="approval"
      /></template>
    </el-table-column>
  </el-table>
  <el-pagination
    v-model:current-page="page"
    :page-size="15"
    :total="requests.data.value?.total ?? 0"
    layout="prev, pager, next"
    hide-on-single-page
  />
</template>

<template>
  <div class="showcase-mobile-wallet">
    <div class="m-wallet-stack" data-testid="showcase-wallet-stack">
      <template v-for="group in wallet.groups.value" :key="group.key">
        <div
          v-for="(row, idx) in group.type === 'wallet' ? group.rows : [group.row]"
          :key="row.approvalNo"
          class="m-card m-wallet-card"
          :class="[
            `m-card--tone-${statusTone(row.approvalStatus)}`,
            { 'm-wallet-card--expanded': isExpanded(row.approvalNo) },
          ]"
          :style="{
            zIndex: isExpanded(row.approvalNo)
              ? (group.type === 'wallet' ? group.rows.length : 1) + 2
              : idx + 1,
          }"
          role="button"
          tabindex="0"
          :aria-expanded="isExpanded(row.approvalNo)"
          :data-state="isExpanded(row.approvalNo) ? 'expanded' : 'collapsed'"
          :data-approval-no="row.approvalNo"
          @click="toggleWallet(row.approvalNo)"
          @keydown.enter.self.prevent="toggleWallet(row.approvalNo)"
          @keydown.space.self.prevent="toggleWallet(row.approvalNo)"
        >
          <div class="m-card__row m-wallet-card__tab">
            <div class="m-card__title">{{ approvalTitle(row) }}</div>
            <div class="m-wallet-card__tab-right">
              <span
                v-if="!isExpanded(row.approvalNo) && row.approvalNo"
                class="m-wallet-card__tab-meta"
              >
                {{ row.approvalNo }}
              </span>
              <span :class="['m-chip', chipClass(row.approvalStatus)]">
                {{ resolveEnumLabel('approvalStatus', row.approvalStatus) }}
              </span>
            </div>
          </div>
          <div
            class="m-wallet-card__collapse"
            :class="{ 'm-wallet-card__collapse--open': isExpanded(row.approvalNo) }"
            :aria-hidden="!isExpanded(row.approvalNo)"
            :inert="!isExpanded(row.approvalNo)"
            @click.stop
          >
            <div class="m-wallet-card__collapse-inner">
              <div class="m-wallet-card__body">
                <div class="m-card__sub">
                  {{ t('mobile.approvals.approvalNo') }}: {{ row.approvalNo }}
                </div>
                <div class="m-card__meta">
                  <div class="m-card__meta-wide m-card__meta-inline">
                    <span class="m-card__meta-key">{{ t('mobile.approvals.target') }}</span>
                    <span class="m-approval-card__value">
                      {{ resolveEnumLabel('approvalTargetType', row.targetType) }}/{{
                        row.targetId
                      }}
                    </span>
                  </div>
                  <div class="m-card__meta-wide m-card__meta-inline">
                    <span class="m-card__meta-key">{{ t('mobile.approvals.submitter') }}</span>
                    <span class="m-approval-card__value">{{ row.requesterId }}</span>
                  </div>
                  <div class="m-card__meta-wide m-card__meta-inline">
                    <span class="m-card__meta-key">{{ t('mobile.tenants.created') }}</span>
                    <span class="m-approval-card__value">{{ fmtDatetime(row.createdAt) }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useWalletStack } from '@/views-mobile/composables/useWalletStack'
  import { useEnumLabel } from '@/composables/useEnumLabel'
  import { fmtDatetime } from '@/utils/datetime'

  interface ShowcaseWalletRow {
    approvalNo: string
    approvalType: string
    actionType?: string
    approvalStatus: string
    targetType: string
    targetId: string
    requesterId: string
    createdAt: string
  }

  const emit = defineEmits<{ track: [name: string] }>()
  const { t } = useI18n({ useScope: 'global' })
  const { resolveEnumLabel } = useEnumLabel({ emptyText: '—' })
  // 固定夹具对齐 ⑥ mobileWalletVisualRows；全部为已通过安静卡片，不发起真实审批请求。
  const rows = ref<ShowcaseWalletRow[]>([
    {
      approvalNo: 'APR-WALLET-0001',
      approvalType: 'CONFIG_RELEASE',
      approvalStatus: 'APPROVED',
      targetType: 'TENANT',
      targetId: 'ta',
      requesterId: 'alice',
      createdAt: '2026-12-10T04:00:00Z',
    },
    {
      approvalNo: 'APR-WALLET-0002',
      approvalType: 'JOB_RERUN',
      approvalStatus: 'APPROVED',
      targetType: 'JOB_INSTANCE',
      targetId: 'JOB_DEMO_1',
      requesterId: 'bob',
      createdAt: '2026-12-10T03:30:00Z',
    },
    {
      approvalNo: 'APR-WALLET-0003',
      approvalType: 'DLQ_REPLAY',
      approvalStatus: 'APPROVED',
      targetType: 'DLQ',
      targetId: 'DLQ-9001',
      requesterId: 'carol',
      createdAt: '2026-12-10T03:00:00Z',
    },
  ])
  const wallet = useWalletStack<ShowcaseWalletRow, string>({
    rows,
    getId: (row) => row.approvalNo,
    isQuiet: (row) => row.approvalStatus === 'APPROVED' || row.approvalStatus === 'EXECUTED',
  })
  const { isExpanded: isWalletExpanded, toggle } = wallet

  function isExpanded(id: string): boolean {
    return isWalletExpanded(id)
  }
  function toggleWallet(id: string) {
    toggle(id)
    emit('track', `wallet:${id}:toggle`)
  }
  function approvalTitle(row: ShowcaseWalletRow): string {
    const typeLabel = resolveEnumLabel('approvalType', row.approvalType)
    if (!row.actionType || row.actionType === row.approvalType) return typeLabel
    const actionLabel = resolveEnumLabel('approvalActionType', row.actionType)
    return actionLabel && actionLabel !== typeLabel ? `${typeLabel} · ${actionLabel}` : typeLabel
  }
  function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' {
    if (status === 'APPROVED' || status === 'EXECUTED') return 'success'
    if (status === 'PENDING') return 'warning'
    if (status === 'REJECTED') return 'danger'
    return 'info'
  }
  function chipClass(status: string): string {
    return `m-chip--${statusTone(status)}`
  }
</script>

<style scoped>
  .showcase-mobile-wallet {
    width: 100%;
    max-width: 390px;
  }
</style>

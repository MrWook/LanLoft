<template>
  <LayoutWidget
    :title="title ?? $t('pages.orders.balance.title')"
    :enable-content-actions="Boolean($slots.actions)"
    wrap-title
    data-testid="order-balance"
  >
    <template #widget-header-action>
      <VChip
        :color="balance.hasCard ? 'success' : undefined"
        :prepend-icon="mdiNfcVariant"
        size="small"
        variant="tonal"
        class="mr-4"
        data-testid="order-balance-card"
      >
        {{
          $t(
            balance.hasCard
              ? 'pages.orders.balance.card'
              : 'pages.orders.balance.noCard',
          )
        }}
      </VChip>
    </template>
    <template #widget-content>
      <strong class="text-headline-small" data-testid="order-balance-amount">
        {{ $n(balance.balance / 100, 'currency') }}
      </strong>
      <!-- the newest first, as the route sends them -->
      <ul
        v-if="balance.transactions.length"
        class="order-balance__transactions"
      >
        <li
          v-for="transaction in balance.transactions"
          :key="transaction.id"
          class="order-balance__transaction"
          data-testid="order-balance-transaction"
        >
          <span class="order-balance__kind" data-testid="order-balance-kind">
            {{ kindOf(transaction) }}
          </span>
          <time
            :datetime="transaction.createdAt"
            class="text-medium-emphasis"
            data-testid="order-balance-transaction-time"
          >
            {{ $d(new Date(transaction.createdAt), 'dateDayTime') }}
          </time>
          <span
            :class="transaction.amount < 0 ? undefined : 'text-success'"
            class="order-balance__amount"
            data-testid="order-balance-transaction-amount"
          >
            {{ transaction.amount < 0 ? '−' : '+'
            }}{{ $n(Math.abs(transaction.amount) / 100, 'currency') }}
          </span>
        </li>
      </ul>
    </template>
    <template #widget-content-action>
      <slot name="actions" />
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiNfcVariant } from '@mdi/js'
import {
  type BalanceTransaction,
  type OwnBalancePayload,
} from '@repo/shared/src/api/general/orders/balance.schema'

interface Props {
  balance: OwnBalancePayload
  // the balance of the attendee by default, the counter names the account
  title?: string
}

withDefaults(defineProps<Props>(), {
  title: undefined,
})
defineSlots<{
  // e.g. the counter's top-up and payout
  actions?: () => unknown
}>()

const $i18n = useI18n()

// A payment and a refund name the order they belong to
const kindOf = (transaction: BalanceTransaction) => {
  const kind = $i18n.t(`pages.orders.balance.kinds.${transaction.kind}`)
  return transaction.orderId === null ? kind : `${kind} #${transaction.orderId}`
}
</script>

<style lang="scss" scoped>
.order-balance__transactions {
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
  // the latest 50 bookings scroll inside the card instead of stretching the page
  max-height: 240px;
  overflow-y: auto;
}

.order-balance__transaction {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 12px;
  padding: 4px 0;
}

.order-balance__kind {
  flex: 1 1 120px;
}

.order-balance__amount {
  min-width: 8ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>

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
            <NuxtLink
              v-if="foodRunPathOf(transaction)"
              :to="foodRunPathOf(transaction)"
              data-testid="order-balance-food-run"
            >
              {{ kindOf(transaction) }}
            </NuxtLink>
            <template v-else>{{ kindOf(transaction) }}</template>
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
import type {
  BalanceTransaction,
  OwnBalancePayload,
} from '@repo/shared/src/api/general/orders/balance.schema'
import usePermissions from '~/composables/usePermissions'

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
const $permissions = usePermissions()

// A payment and a refund name the order they belong to
const kindOf = (transaction: BalanceTransaction) => {
  const kind = $i18n.t(`pages.orders.balance.kinds.${transaction.kind}`)
  return transaction.orderId === null ? kind : `${kind} #${transaction.orderId}`
}

// A booking of a food run links to the run, as a run has a title and no number to name it by. Only while the viewer
// may open that page, since the counter shows the account to staff who may not; a booking whose run is gone has none.
const foodRunPathOf = (transaction: BalanceTransaction): string | undefined => {
  if (transaction.foodRunId === null) {
    return undefined
  }
  const path = `/general/food-runs/${String(transaction.foodRunId)}`
  return $permissions.checkIfRouteIsAllowed(path) ? path : undefined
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

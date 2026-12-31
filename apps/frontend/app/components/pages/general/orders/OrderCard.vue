<template>
  <LayoutWidget
    :title="`#${order.id}`"
    :enable-content-actions="isCancelOffered"
    class="order-card"
    data-testid="order-card"
  >
    <template #widget-header-action>
      <OrderStatusChip
        :status="order.status"
        :is-locked="order.isLocked"
        class="mr-4"
      />
    </template>
    <template #widget-content>
      <time
        :datetime="order.createdAt"
        class="text-medium-emphasis"
        data-testid="order-time"
      >
        {{ $d(new Date(order.createdAt), 'dateDayTime') }}
      </time>
      <OrderLines :lines="order.lines" class="mt-2" />
      <p v-if="order.note" class="mt-2" data-testid="order-note">
        {{ order.note }}
      </p>
      <p
        v-if="isBeingPrepared"
        class="mt-2 text-warning"
        data-testid="order-locked"
      >
        {{ $t('pages.orders.own.locked') }}
      </p>
      <p v-if="isCashOwed" class="mt-2 text-info" data-testid="order-cash-owed">
        {{
          $t('pages.orders.own.cashOwed', {
            amount: $n(order.total / 100, 'currency'),
          })
        }}
      </p>
      <div class="order-card__summary">
        <span data-testid="order-payment-method">
          {{ order.paymentMethodName }}
        </span>
        <VChip
          v-if="!isFinal"
          :color="order.isPaid ? 'success' : undefined"
          size="small"
          variant="tonal"
          data-testid="order-paid"
        >
          {{
            $t(
              order.isPaid
                ? 'pages.orders.own.paid'
                : 'pages.orders.own.unpaid',
            )
          }}
        </VChip>
        <span class="order-card__total">
          {{ $t('pages.orders.cart.total') }}:
          <strong data-testid="order-total">
            {{ $n(order.total / 100, 'currency') }}
          </strong>
        </span>
      </div>
    </template>
    <template #widget-content-action>
      <VSpacer />
      <VBtn
        color="error"
        variant="text"
        data-testid="order-cancel"
        @click="$emit('cancel')"
      >
        {{ $t('pages.orders.own.cancel') }}
      </VBtn>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import OrderLines from '~/components/pages/general/orders/OrderLines.vue'
import OrderStatusChip from '~/components/pages/general/orders/OrderStatusChip.vue'
import type { OrderEntry } from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  isOrderCancelable,
  isOrderFinal,
  OPEN_ORDER_STATUSES,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'

interface Props {
  order: OrderEntry
  // the viewer may cancel their orders
  canCancel: boolean
}

const props = defineProps<Props>()
defineEmits<{
  cancel: []
}>()

const isCancelOffered = computed(
  () => props.canCancel && isOrderCancelable(props.order),
)

// A canceled or rejected order owes nothing, and one paid from the balance got its money back, so it says nothing about
// being paid: "unpaid" would read as money still owed
const isFinal = computed(() => isOrderFinal(props.order.status))

// A cancel refunds a charge on the balance, which clears paid, so a canceled order that is still paid was paid at the
// counter by a manual method: the counter owes its cash until it hands it back and clears paid. A free order took no
// cash, so it owes none, whatever its paid flag says
const isCashOwed = computed(
  () =>
    props.order.status === OrderStatus.CANCELED &&
    props.order.isPaid &&
    props.order.total > 0,
)

// The counter has started on an open order, so the attendee can't cancel it anymore
const isBeingPrepared = computed(
  () =>
    props.order.isLocked && OPEN_ORDER_STATUSES.includes(props.order.status),
)
</script>

<style lang="scss" scoped>
.order-card {
  // the actions stay at the bottom, so the buttons of a row line up
  display: flex;
  flex-direction: column;

  :deep(.v-card-text) {
    flex-grow: 1;
  }
}

.order-card__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 12px;
  row-gap: 4px;
  margin-top: 12px;
}

.order-card__total {
  margin-left: auto;
}
</style>

<template>
  <LayoutWidget
    :title="$t('pages.orders.cart.title')"
    :enable-content-actions="true"
    class="order-cart"
    data-testid="order-cart"
  >
    <template #widget-content>
      <ul class="order-cart__rows">
        <li
          v-for="row in rows"
          :key="`${row.kind}-${row.id}`"
          class="order-cart__row"
          data-testid="order-cart-row"
        >
          <div class="order-cart__name">
            <span data-testid="order-cart-name">{{ row.name }}</span>
            <VChip
              v-if="row.discount"
              color="primary"
              :prepend-icon="mdiTagOutline"
              size="x-small"
              variant="tonal"
              class="order-cart__discount"
              data-testid="order-cart-discount"
            >
              {{ row.discount.name }}
            </VChip>
            <span
              v-if="row.problem"
              class="text-error text-body-2"
              data-testid="order-cart-problem"
            >
              {{ $t(`pages.orders.cart.${row.problem}`) }}
            </span>
          </div>
          <div class="order-cart__quantity">
            <VBtn
              :icon="mdiMinus"
              :aria-label="$t('pages.orders.cart.less', { name: row.name })"
              :disabled="disabled"
              density="comfortable"
              variant="text"
              size="small"
              data-testid="order-cart-less"
              @click="$emit('quantity', row.kind, row.id, row.quantity - 1)"
            />
            <span class="order-cart__count" data-testid="order-cart-quantity">
              {{ row.quantity }}
            </span>
            <VBtn
              :icon="mdiPlus"
              :aria-label="$t('pages.orders.cart.more', { name: row.name })"
              :disabled="disabled || isAtLimit(row)"
              density="comfortable"
              variant="text"
              size="small"
              data-testid="order-cart-more"
              @click="$emit('quantity', row.kind, row.id, row.quantity + 1)"
            />
          </div>
          <span class="order-cart__price">
            <s
              v-if="row.discount"
              class="order-cart__list-price"
              :aria-label="
                $t('pages.orders.listPrice', {
                  price: $n(
                    (row.discount.listPrice * row.quantity) / 100,
                    'currency',
                  ),
                })
              "
              data-testid="order-cart-list-price"
            >
              {{
                $n((row.discount.listPrice * row.quantity) / 100, 'currency')
              }}
            </s>
            <span
              :class="{ 'text-primary': row.discount }"
              data-testid="order-cart-price"
            >
              {{ $n((row.price * row.quantity) / 100, 'currency') }}
            </span>
          </span>
          <ButtonDelete
            :label="row.name"
            :disabled="disabled"
            @click="$emit('quantity', row.kind, row.id, 0)"
          />
        </li>
      </ul>
    </template>
    <template #widget-content-action>
      <VSpacer />
      <span class="order-cart__total">
        {{ $t('pages.orders.cart.total') }}:
        <strong data-testid="order-cart-total">
          {{ $n(cartTotal(rows) / 100, 'currency') }}
        </strong>
      </span>
      <VBtn
        v-if="enableCheckout"
        color="primary"
        variant="flat"
        :disabled="hasProblem || isClosed"
        data-testid="order-cart-checkout"
        @click="$emit('checkout')"
      >
        {{ $t('pages.orders.cart.checkout') }}
      </VBtn>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiMinus, mdiPlus, mdiTagOutline } from '@mdi/js'
import ButtonDelete from '~/components/common/buttons/ButtonDelete.vue'
import { type CartRow, cartTotal, maxCartQuantity } from '~/utils/orderCart'
import type { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'

interface Props {
  rows: CartRow[]
  // the counter sells the cart with a button per payment method instead
  enableCheckout?: boolean
  // no quantity can be changed, e.g. while the counter sells the cart
  disabled?: boolean
  // the shop is closed: the cart stays, an order can't be placed
  isClosed?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  enableCheckout: true,
  disabled: false,
  isClosed: false,
})
defineEmits<{
  // the quantity the line should have, 0 takes it out
  quantity: [kind: OrderLineKind, id: number, quantity: number]
  checkout: []
}>()

// A line that is marked can only be ordered again once it is fixed or taken out
const hasProblem = computed(() => props.rows.some((row) => row.problem))

// Nothing more of a line the shop no longer has, or that holds all there are or all a line may hold
const isAtLimit = (row: CartRow) =>
  row.problem === 'unavailable' ||
  row.quantity >= maxCartQuantity(row.available)
</script>

<style lang="scss" scoped>
.order-cart__rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.order-cart__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 12px;
  padding: 4px 0;
}

.order-cart__name {
  display: flex;
  flex: 1 1 160px;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}

.order-cart__quantity {
  display: flex;
  align-items: center;
}

.order-cart__count {
  min-width: 2ch;
  text-align: center;
}

.order-cart__price {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  min-width: 6ch;
  text-align: right;
}

.order-cart__discount {
  align-self: flex-start;
}

.order-cart__list-price {
  font-size: 0.75rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.order-cart__total {
  margin-right: 8px;
}
</style>

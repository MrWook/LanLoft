<template>
  <section class="counter-sale" data-testid="counter-sale">
    <h2 class="text-h6 mb-4">{{ $t('pages.ordersAdmin.counter.sale') }}</h2>

    <LoadFailed
      v-if="isOfferLoadFailed"
      :on-retry="refresh"
      data-testid="counter-sale-load-failed"
    />
    <template v-else>
      <!-- The cart keeps its place before the first item, so the offer doesn't move away under the staff's finger. -->
      <div class="counter-sale__cart">
        <OrderCart
          v-if="rows.length"
          :rows="rows"
          :enable-checkout="false"
          :disabled="isSelling"
          @quantity="onQuantity"
        />
        <p
          v-else
          class="counter-sale__empty text-medium-emphasis"
          data-testid="counter-sale-empty"
        >
          {{ $t('pages.ordersAdmin.counter.cartEmpty') }}
        </p>
      </div>
      <!-- one button per active payment method of the shop -->
      <div class="counter-sale__methods">
        <VBtn
          v-for="method in offer.paymentMethods"
          :key="method.id"
          color="primary"
          variant="flat"
          :prepend-icon="
            method.kind === PaymentMethodKind.BALANCE ? mdiNfcVariant : mdiCash
          "
          :disabled="!canSellWith(method)"
          :data-testid="`counter-sell-${method.id}`"
          @click="onSell(method)"
        >
          {{
            $t('pages.ordersAdmin.counter.sellWith', {
              method: method.name,
              total: $n(total / 100, 'currency'),
            })
          }}
        </VBtn>
      </div>
      <!-- Says up front why the balance can't pay, rather than the refusal after the tap. -->
      <p
        v-if="balanceHint"
        class="counter-sale__hint text-body-2 text-medium-emphasis"
        data-testid="counter-sale-balance-hint"
      >
        {{ balanceHint }}
      </p>
      <LayoutWidgetGrid class="counter-sale__offer">
        <OrderOfferCard
          v-for="bundle in offer.bundles"
          :key="`bundle-${bundle.id}`"
          :entry="bundle"
          :kind="OrderLineKind.BUNDLE"
          :discount="discountOf(offer, bundle)"
          :can-order="true"
          :disabled="isSelling"
          :show-image-placeholder="false"
          :show-tags="false"
          @add="onAdd(OrderLineKind.BUNDLE, bundle)"
        />
        <OrderOfferCard
          v-for="item in offer.items"
          :key="`item-${item.id}`"
          :entry="item"
          :kind="OrderLineKind.ITEM"
          :discount="discountOf(offer, item)"
          :can-order="true"
          :disabled="isSelling"
          :show-image-placeholder="false"
          :show-tags="false"
          @add="onAdd(OrderLineKind.ITEM, item)"
        />
      </LayoutWidgetGrid>
    </template>

    <!-- A wrong item or method is undone at once: the sale is deleted, its stock and its charge go back -->
    <VSnackbar
      v-model="isUndoOpen"
      :timeout="UNDO_TIMEOUT"
      location="bottom"
      data-testid="counter-sale-sold"
    >
      {{
        lastSale
          ? $t('pages.ordersAdmin.counter.sold', {
              id: lastSale.id,
              total: $n(lastSale.total / 100, 'currency'),
            })
          : ''
      }}
      <template v-if="$counter.isAllowedToUndoSale.value" #actions>
        <VBtn
          variant="text"
          :loading="isUndoing"
          data-testid="counter-sale-undo"
          @click="onUndo"
        >
          {{ $t('pages.ordersAdmin.counter.undo') }}
        </VBtn>
      </template>
    </VSnackbar>
  </section>
</template>

<script lang="ts" setup>
import { mdiCash, mdiNfcVariant } from '@mdi/js'
import LoadFailed from '~/components/common/LoadFailed.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import OrderCart from '~/components/pages/general/orders/OrderCart.vue'
import OrderOfferCard from '~/components/pages/general/orders/OrderOfferCard.vue'
import useOrderCounter from '~/composables/pages/admin/useOrderCounter'
import useCurrentOffer from '~/composables/pages/general/useCurrentOffer'
import useOrders from '~/composables/pages/general/useOrders'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import {
  addToCart,
  type CartLine,
  cartRows,
  cartTotal,
  setCartQuantity,
  toExpectedPrices,
  toRequestLines,
} from '~/utils/orderCart'
import { discountOf } from '~/utils/orderDiscounts'
import type {
  OfferBundle,
  OfferItem,
  OfferPaymentMethod,
  OrderCatalogPayload,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface Props {
  // The card scanned for this sale, while the account it belongs to is shown. A balance method charges it, a manual
  // one makes its holder the user of the order. null sells to nobody.
  cardUid: string | null
  // The balance of that card's account, so the counter tells before the tap that it doesn't cover the cart
  balance: number | null
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  // The cart changed or a sale was tried. The counter gives the card field the focus back, so the next scan doesn't
  // land on a button, whose Enter would add or sell once more.
  acted: []
  // A sale is on its way. A card scanned from now on is the next customer's.
  selling: []
  // the counter shows the account again and needs the card for the next sale
  sold: []
  // a sale was undone: its charge went back to the account shown
  undone: []
}>()

const $orders = useOrders()
const $counter = useOrderCounter()
const $i18n = useI18n()

// The counter sells what the shop offers, with what is left of it
const { data, refresh } = await useAsyncData(
  'admin-orders-counter-offer',
  async () => {
    return await $orders.apiCatalog()
  },
)
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

// a failed reload keeps the offer shown
const loadedOffer = useLastLoaded<OrderCatalogPayload>(data, {
  items: [],
  bundles: [],
  paymentMethods: [],
  discounts: [],
  // No moment of the server yet, so the prices go by the device's clock until the offer arrives
  serverNow: '',
})
// The prices of the current moment, checked every few seconds, so the counter sells at the price the shop shows
// when a discount starts or ends
const offer = useCurrentOffer(loadedOffer)
// An offer that never arrived would look like a shop that sells nothing
const isOfferLoadFailed = useLoadFailed(data)

// The sale has a cart of its own: the staff's own cart in the shop stays as it is. Its rows follow the offer, so a line
// shows when its item sold out or was switched off.
const cart = ref<CartLine[]>([])
const rows = computed(() => cartRows(cart.value, offer.value))

// The buttons wait for a sale on its way, so a second click can't sell the cart twice. The cart waits as well: the
// sale empties it, which would drop a line added meanwhile without selling it.
const isSelling = ref(false)

const onAdd = (kind: OrderLineKind, entry: OfferItem | OfferBundle) => {
  if (isSelling.value) {
    return
  }
  cart.value = addToCart(cart.value, kind, entry, offer.value)
  $emit('acted')
}
const onQuantity = (kind: OrderLineKind, id: number, quantity: number) => {
  if (isSelling.value) {
    return
  }
  cart.value = setCartQuantity(cart.value, kind, id, quantity)
  $emit('acted')
}

const total = computed(() => cartTotal(rows.value))

const hasBalanceMethod = computed(() =>
  offer.value.paymentMethods.some(
    (method) => method.kind === PaymentMethodKind.BALANCE,
  ),
)
// The server refuses a charge the balance doesn't cover, so the button says so before
const isBalanceShort = computed(
  () =>
    props.cardUid !== null &&
    props.balance !== null &&
    props.balance < total.value,
)
const balanceHint = computed(() => {
  if (!hasBalanceMethod.value) {
    return null
  }
  if (props.cardUid === null) {
    return $i18n.t('pages.ordersAdmin.counter.balanceNeedsCard')
  }
  if (props.balance === null) {
    return null
  }
  const balance = $i18n.n(props.balance / 100, 'currency')
  return isBalanceShort.value
    ? $i18n.t('pages.ordersAdmin.counter.balanceShort', {
        balance,
        total: $i18n.n(total.value / 100, 'currency'),
      })
    : $i18n.t('pages.ordersAdmin.counter.balanceAvailable', { balance })
})

const canSellWith = (method: OfferPaymentMethod) =>
  !isSelling.value &&
  rows.value.length > 0 &&
  !rows.value.some((row) => row.problem) &&
  (method.kind !== PaymentMethodKind.BALANCE ||
    (props.cardUid !== null && !isBalanceShort.value))

// The last sale, which the staff can undo while its snackbar shows. Its cart comes back for a corrected sale.
const UNDO_TIMEOUT = 10000
const isUndoOpen = ref(false)
const isUndoing = ref(false)
const lastSale = ref<{
  id: number
  total: number
  cart: readonly CartLine[]
} | null>(null)

// The offer is loaded again after a sale, which took its stock, and after a refused one, whose cart then shows why
const onSell = async (method: OfferPaymentMethod) => {
  if (!canSellWith(method)) {
    return
  }
  isSelling.value = true
  $emit('selling')
  try {
    const response = await $counter.apiSell({
      paymentMethodId: method.id,
      lines: toRequestLines(cart.value),
      expectedPrices: toExpectedPrices(rows.value),
      ...(props.cardUid !== null && { cardUid: props.cardUid }),
    })
    if (response) {
      lastSale.value = { id: response.id, total: total.value, cart: cart.value }
      isUndoOpen.value = true
      cart.value = []
      $emit('sold')
    }
    await refresh()
  } finally {
    isSelling.value = false
    $emit('acted')
  }
}

const onUndo = async () => {
  const sale = lastSale.value
  if (!sale || isUndoing.value) {
    return
  }
  isUndoing.value = true
  try {
    const isUndone = await $counter.apiUndoSale(sale.id, () => {
      isUndoOpen.value = false
      lastSale.value = null
    })
    if (!isUndone) {
      return
    }
    isUndoOpen.value = false
    lastSale.value = null
    // A cart begun for the next customer meanwhile stays as it is
    if (!cart.value.length) {
      cart.value = [...sale.cart]
    }
    $emit('undone')
    await refresh()
  } finally {
    isUndoing.value = false
    $emit('acted')
  }
}
</script>

<style lang="scss" scoped>
// The sale's column is narrower than two widgets side by side with their min-width of 300px (LayoutWidget.vue), so the
// counter's offer gets narrower columns: two or more per row, and the staff reaches every item without scrolling far
.counter-sale .counter-sale__offer {
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));

  // VCard sets the widget's min-width inline; in the grid the column keeps the card from getting any narrower
  :deep(.order-offer-card) {
    min-width: 0 !important;
  }
}

.counter-sale__methods {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}

// about the height of a cart with one line, so the first item doesn't push the offer down
.counter-sale__cart {
  min-height: 160px;
}

.counter-sale__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 160px;
  margin: 0;
  border: 1px dashed rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 4px;
}

.counter-sale__hint {
  margin: 8px 0 0;
  text-align: end;
}

.counter-sale__offer {
  margin-top: 24px;
}
</style>

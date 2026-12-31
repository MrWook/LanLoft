<template>
  <section class="counter-sale" data-testid="counter-sale">
    <h2 class="text-h6 mb-4">{{ $t('pages.ordersAdmin.counter.sale') }}</h2>

    <template v-if="rows.length">
      <OrderCart
        :rows="rows"
        :enable-checkout="false"
        :disabled="isSelling"
        @quantity="onQuantity"
      />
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
            $t('pages.ordersAdmin.counter.sellWith', { method: method.name })
          }}
        </VBtn>
      </div>
    </template>

    <LayoutWidgetGrid class="counter-sale__offer">
      <OrderOfferCard
        v-for="bundle in offer.bundles"
        :key="`bundle-${bundle.id}`"
        :entry="bundle"
        :kind="OrderLineKind.BUNDLE"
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
        :can-order="true"
        :disabled="isSelling"
        :show-image-placeholder="false"
        :show-tags="false"
        @add="onAdd(OrderLineKind.ITEM, item)"
      />
    </LayoutWidgetGrid>
  </section>
</template>

<script lang="ts" setup>
import { mdiCash, mdiNfcVariant } from '@mdi/js'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import OrderCart from '~/components/pages/general/orders/OrderCart.vue'
import OrderOfferCard from '~/components/pages/general/orders/OrderOfferCard.vue'
import useOrderCounter from '~/composables/pages/admin/useOrderCounter'
import useOrders from '~/composables/pages/general/useOrders'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import {
  addToCart,
  type CartLine,
  cartRows,
  setCartQuantity,
  toRequestLines,
} from '~/utils/orderCart'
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
}>()

const $orders = useOrders()
const $counter = useOrderCounter()

// The counter sells what the shop offers, with what is left of it
const { data, refresh } = await useAsyncData(
  'admin-orders-counter-offer',
  async () => {
    return await $orders.apiCatalog()
  },
)
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

// a failed reload keeps the offer shown
const offer = useLastLoaded<OrderCatalogPayload>(data, {
  items: [],
  bundles: [],
  paymentMethods: [],
})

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
  cart.value = addToCart(cart.value, kind, entry)
  $emit('acted')
}
const onQuantity = (kind: OrderLineKind, id: number, quantity: number) => {
  if (isSelling.value) {
    return
  }
  cart.value = setCartQuantity(cart.value, kind, id, quantity)
  $emit('acted')
}

const canSellWith = (method: OfferPaymentMethod) =>
  !isSelling.value &&
  rows.value.length > 0 &&
  !rows.value.some((row) => row.problem) &&
  (method.kind !== PaymentMethodKind.BALANCE || props.cardUid !== null)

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
      ...(props.cardUid !== null && { cardUid: props.cardUid }),
    })
    if (response) {
      cart.value = []
      $emit('sold')
    }
    await refresh()
  } finally {
    isSelling.value = false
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
  margin: 12px 0 24px;
}
</style>

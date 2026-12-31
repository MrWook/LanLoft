<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="orders"
        :title="$t('menu.general.orders')"
      />
    </VCol>

    <VCol v-if="canOrder && rows.length" cols="12">
      <OrderCart
        :rows="rows"
        @quantity="onQuantity"
        @checkout="isCheckoutOpen = true"
      />
    </VCol>

    <VCol v-if="hasOffer" cols="12">
      <LayoutWidgetGrid>
        <OrderOfferCard
          v-for="bundle in catalog.bundles"
          :key="`bundle-${bundle.id}`"
          :entry="bundle"
          :kind="OrderLineKind.BUNDLE"
          :can-order="canOrder"
          @add="onAdd(OrderLineKind.BUNDLE, bundle)"
        />
        <OrderOfferCard
          v-for="item in catalog.items"
          :key="`item-${item.id}`"
          :entry="item"
          :kind="OrderLineKind.ITEM"
          :can-order="canOrder"
          @add="onAdd(OrderLineKind.ITEM, item)"
        />
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-else cols="12">
      <LayoutWidget :enable-header="false">
        <template #widget-content>
          <div class="text-center" data-testid="orders-empty">
            <VIcon
              :icon="mdiStorefrontOutline"
              size="64"
              color="grey-lighten-1"
              class="mb-4"
            />
            <div class="text-h6 text-grey-lighten-1">
              {{ $t('pages.orders.empty') }}
            </div>
          </div>
        </template>
      </LayoutWidget>
    </VCol>

    <VCol v-if="$orders.isAllowedToListOwn.value && ownOrders.length" cols="12">
      <h2 class="text-h6 mb-4" data-testid="orders-own">
        {{ $t('pages.orders.own.title') }}
      </h2>
      <!-- in the order of the route, the newest first -->
      <LayoutWidgetGrid>
        <OrderCard
          v-for="order in ownOrders"
          :key="order.id"
          :order="order"
          :can-cancel="$orders.isAllowedToCancel.value"
          @cancel="onDelete(order)"
        />
      </LayoutWidgetGrid>
    </VCol>

    <DialogOrderCheckout
      v-if="canOrder"
      v-model="isCheckoutOpen"
      :rows="rows"
      :payment-methods="catalog.paymentMethods"
      @placed="onPlaced"
      @failed="refreshCatalog()"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="$t('pages.orders.own.cancel')"
      :text="$t('pages.orders.own.confirmCancel')"
      :confirm-text="$t('pages.orders.own.cancel')"
      @confirm="onConfirmCancel"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiStorefrontOutline } from '@mdi/js'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogOrderCheckout from '~/components/dialogs/pages/DialogOrderCheckout.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import OrderCard from '~/components/pages/general/orders/OrderCard.vue'
import OrderCart from '~/components/pages/general/orders/OrderCart.vue'
import OrderOfferCard from '~/components/pages/general/orders/OrderOfferCard.vue'
import useOrders from '~/composables/pages/general/useOrders'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useUser from '~/composables/useUser'
import {
  addToCart,
  type CartLine,
  cartRows,
  setCartQuantity,
} from '~/utils/orderCart'
import {
  type OfferBundle,
  type OfferItem,
  type OrderCatalogPayload,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import {
  type OrderEntry,
  type OrderListPayload,
} from '@repo/shared/src/api/general/orders/orderList.schema'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.general.orders'),
})

const $orders = useOrders()
const { user } = useUser()
const canOrder = computed(() => $orders.isAllowedToOrder.value)

// Both requests start at once and the page waits for both. Only whoever may list their orders asks for them.
const catalogLoad = useAsyncData('orders-catalog', async () => {
  return await $orders.apiCatalog()
})
const ownLoad = useAsyncData('orders-own', async () => {
  return $orders.isAllowedToListOwn.value
    ? await $orders.apiOwnOrders()
    : ([] as OrderListPayload)
})
const { data: catalogData, refresh: refreshCatalog } = await catalogLoad
const { data: ownData, refresh: refreshOwn } = await ownLoad
const refresh = async () => {
  const catalogRefresh = refreshCatalog()
  await refreshOwn()
  await catalogRefresh
}
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

// the active bundles, then the active items, each by name, as the route sends them
const catalog = useLastLoaded<OrderCatalogPayload>(catalogData, {
  items: [],
  bundles: [],
  paymentMethods: [],
})
// the newest first
const ownOrders = useLastLoaded<OrderListPayload>(ownData, [])

const hasOffer = computed(
  () => catalog.value.bundles.length > 0 || catalog.value.items.length > 0,
)

// The cart lives in the page and is lost on a reload. Its rows follow the offer, so a line shows when its item sold
// out or was switched off.
const cart = ref<CartLine[]>([])
const rows = computed(() => cartRows(cart.value, catalog.value))

const onAdd = (kind: OrderLineKind, entry: OfferItem | OfferBundle) => {
  cart.value = addToCart(cart.value, kind, entry)
}
const onQuantity = (kind: OrderLineKind, id: number, quantity: number) => {
  cart.value = setCartQuantity(cart.value, kind, id, quantity)
}

// Logging in and out happens on the page, without a reload. The own orders and the cart belong to the viewer, so
// whoever comes next starts without them: the orders are dropped at once, in case loading the next viewer's fails, and
// loaded again if the viewer may list them. A change of the permissions alone keeps the cart.
watch(
  [() => user.value.userId, () => $orders.isAllowedToListOwn.value],
  ([userId], [previousUserId]) => {
    if (userId !== previousUserId) {
      cart.value = []
    }
    ownData.value = []
    void refreshOwn()
  },
)

const isCheckoutOpen = ref(false)
// The new order and the stock it took show up at once, without waiting for the live update
const onPlaced = async () => {
  cart.value = []
  await refresh()
}

// Canceling gives the stock back, so the offer is loaded again as well. A refused cancel (the counter locked the order
// meanwhile) loads it again too, the card then says why.
const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<OrderEntry>()
const onConfirmCancel = async (order: OrderEntry) => {
  await $orders.apiCancel(order.id)
  await refresh()
}
</script>

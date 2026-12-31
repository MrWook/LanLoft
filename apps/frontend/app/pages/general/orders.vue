<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader name="orders" :title="$t('menu.party.orders')" />
    </VCol>

    <VCol v-if="isShopClosed" cols="12">
      <ShopClosedBanner
        :reason="shopReason"
        :reopens-at="shopReopensAt"
        :next-opening="shopNextOpening"
      />
    </VCol>

    <VCol v-if="shownBalance" cols="12">
      <OrderBalance :balance="shownBalance" :load-older="$orders.apiBalance" />
    </VCol>

    <VCol v-if="canOrder && rows.length" cols="12">
      <!-- The bar below brings the attendee here, so it takes the focus without a tab stop of its own. -->
      <div ref="cartElement" tabindex="-1" class="orders-cart">
        <OrderCart
          :rows="rows"
          :is-closed="isShopClosed"
          @quantity="onQuantity"
          @checkout="isCheckoutOpen = true"
        />
      </div>
    </VCol>

    <VCol v-if="openOrders.length" cols="12">
      <h2 class="text-h6 mb-4" data-testid="orders-own">
        {{ $t('pages.orders.own.title') }}
      </h2>
      <!-- in the order of the route, the newest first -->
      <LayoutWidgetGrid>
        <OrderCard
          v-for="order in openOrders"
          :key="order.id"
          :order="order"
          :can-cancel="$orders.isAllowedToCancel.value"
          @cancel="onDelete(order)"
        />
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-if="hasOffer" cols="12">
      <OrderTagFilter v-model="tagFilter" />
    </VCol>

    <VCol v-if="hasOffer && !hasShownEntries" cols="12">
      <div class="text-center" data-testid="orders-filter-hides-all">
        <div class="text-h6 text-grey-lighten-1 mb-4">
          {{ $t('pages.orders.filter.hidesAll') }}
        </div>
        <VBtn variant="tonal" @click="tagFilter = EMPTY_TAG_FILTER">
          {{ $t('pages.orders.filter.clear') }}
        </VBtn>
      </div>
    </VCol>

    <VCol v-if="hasOffer && hasShownEntries" cols="12">
      <LayoutWidgetGrid>
        <OrderOfferCard
          v-for="bundle in shownBundles"
          :key="`bundle-${bundle.id}`"
          :entry="bundle"
          :kind="OrderLineKind.BUNDLE"
          :discount="discountOf(catalog, bundle)"
          :can-order="canOrder"
          @add="onAdd(OrderLineKind.BUNDLE, bundle)"
        />
        <OrderOfferCard
          v-for="item in shownItems"
          :key="`item-${item.id}`"
          :entry="item"
          :kind="OrderLineKind.ITEM"
          :discount="discountOf(catalog, item)"
          :can-order="canOrder"
          @add="onAdd(OrderLineKind.ITEM, item)"
        />
      </LayoutWidgetGrid>
    </VCol>

    <VCol v-else-if="!hasOffer && isCatalogLoadFailed" cols="12">
      <LoadFailed :on-retry="refreshCatalog" />
    </VCol>

    <VCol v-else-if="!hasOffer" cols="12">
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

    <VCol v-if="pastOrders.length" cols="12">
      <h2 class="text-h6 mb-4" data-testid="orders-past">
        {{ $t('pages.orders.own.past') }}
      </h2>
      <LayoutWidgetGrid>
        <!-- a done, rejected or canceled order can't be canceled -->
        <OrderCard
          v-for="order in pastOrders"
          :key="order.id"
          :order="order"
          :can-cancel="false"
        />
      </LayoutWidgetGrid>
    </VCol>

    <!-- On a phone the cart sits far above the offer, so an add would show nothing without this bar. -->
    <VCol
      v-if="canOrder && rows.length && !isCartVisible"
      cols="12"
      class="orders-cart-bar"
    >
      <OrderCartBar :rows="rows" @show="onShowCart" />
    </VCol>

    <DialogOrderCheckout
      v-if="canOrder"
      v-model="isCheckoutOpen"
      :rows="rows"
      :payment-methods="catalog.paymentMethods"
      :balance="balance?.balance ?? null"
      @placed="onPlaced"
      @failed="onFailed"
    />
    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="$t('pages.orders.own.cancel')"
      :text="
        $t('pages.orders.own.confirmCancel', { id: confirmDialogData?.id })
      "
      :confirm-text="$t('pages.orders.own.cancel')"
      :cancel-text="$t('pages.orders.own.keep')"
      @confirm="onConfirmCancel"
    />
  </VRow>
</template>

<script lang="ts" setup>
import { mdiStorefrontOutline } from '@mdi/js'
import { useElementVisibility } from '@vueuse/core'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import DialogOrderCheckout from '~/components/dialogs/pages/DialogOrderCheckout.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import ShopClosedBanner from '~/components/pages/general/orders/ShopClosedBanner.vue'
import OrderBalance from '~/components/pages/general/orders/OrderBalance.vue'
import OrderCard from '~/components/pages/general/orders/OrderCard.vue'
import OrderCart from '~/components/pages/general/orders/OrderCart.vue'
import OrderCartBar from '~/components/pages/general/orders/OrderCartBar.vue'
import OrderOfferCard from '~/components/pages/general/orders/OrderOfferCard.vue'
import OrderTagFilter from '~/components/pages/general/orders/OrderTagFilter.vue'
import useCurrentOffer from '~/composables/pages/general/useCurrentOffer'
import useOrders from '~/composables/pages/general/useOrders'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useShopStatus from '~/composables/pages/general/useShopStatus'
import useServerClock from '~/composables/utils/useServerClock'
import useUser from '~/composables/useUser'
import {
  EMPTY_TAG_FILTER,
  matchesTagFilter,
  type TagFilter,
} from '~/utils/itemTags'
import {
  addToCart,
  type CartLine,
  cartRows,
  setCartQuantity,
} from '~/utils/orderCart'
import { discountOf } from '~/utils/orderDiscounts'
import type { OwnBalancePayload } from '@repo/shared/src/api/general/orders/balance.schema'
import type {
  OfferBundle,
  OfferItem,
  OrderCatalogPayload,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import type {
  OrderEntry,
  OrderListPayload,
} from '@repo/shared/src/api/general/orders/orderList.schema'
import {
  OPEN_ORDER_STATUSES,
  OrderLineKind,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: computed(() => $i18n.t('menu.party.orders')),
})

const $orders = useOrders()
// The server's time, which the catalog carries: the prices and the opening hours both go by it
const serverClock = useServerClock()
const {
  isClosed: isShopClosed,
  reason: shopReason,
  reopensAt: shopReopensAt,
  nextOpening: shopNextOpening,
  markRefused,
  clearRefused,
} = useShopStatus(serverClock)
const { user } = useUser()
const canOrder = computed(() => $orders.isAllowedToOrder.value)

// The balance comes with the viewer it was loaded for, so the next viewer never sees it, also when loading theirs fails
interface ViewerBalance {
  userId: number | null
  balance: OwnBalancePayload
}

// The requests start at once and the page waits for all of them. Only whoever may list their orders asks for them and
// for their balance, which shares the permission.
const catalogLoad = useAsyncData('orders-catalog', async () => {
  return await $orders.apiCatalog()
})
const ownLoad = useAsyncData('orders-own', async () => {
  if (!$orders.isAllowedToListOwn.value) {
    return [] as OrderListPayload
  }
  return await $orders.apiOwnOrders()
})
const balanceLoad = useAsyncData<ViewerBalance | null>(
  'orders-balance',
  async () => {
    if (!$orders.isAllowedToListOwn.value) {
      return null
    }
    // the viewer may be another one by the time the answer arrives
    const { userId } = user.value
    const balance = await $orders.apiBalance()
    return balance && { userId, balance }
  },
)
const { data: catalogData, refresh: refreshCatalog } = await catalogLoad
const { data: ownData, refresh: refreshOwn } = await ownLoad
const { data: balanceData, refresh: refreshBalance } = await balanceLoad
// An order may pay from the balance and a cancel refunds it, so the balance follows every change of the orders
const refresh = async () => {
  const catalogRefresh = refreshCatalog()
  const balanceRefresh = refreshBalance()
  await refreshOwn()
  await catalogRefresh
  await balanceRefresh
}
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

// the active bundles, then the active items, each by name, as the route sends them
const loadedCatalog = useLastLoaded<OrderCatalogPayload>(catalogData, {
  items: [],
  bundles: [],
  paymentMethods: [],
  discounts: [],
  // No moment of the server yet, so the prices go by the device's clock until the offer arrives
  serverNow: '',
})
// The prices of the current moment, checked every few seconds, so a discount starts and ends on the cards and in the
// cart without a reload
const catalog = useCurrentOffer(loadedCatalog, serverClock)
// the newest first
const ownOrders = useLastLoaded<OrderListPayload>(ownData, [])
// The open orders are what the attendee waits for, so they come before the offer; the done, rejected and canceled ones
// follow below it.
const shownOwnOrders = computed(() =>
  $orders.isAllowedToListOwn.value ? ownOrders.value : [],
)
const openOrders = computed(() =>
  shownOwnOrders.value.filter(({ status }) =>
    OPEN_ORDER_STATUSES.includes(status),
  ),
)
const pastOrders = computed(() =>
  shownOwnOrders.value.filter(
    ({ status }) => !OPEN_ORDER_STATUSES.includes(status),
  ),
)

// the offer is what the page is about, so only a failed catalog tells that it could not be loaded
const isCatalogLoadFailed = useLoadFailed(catalogData)
const hasOffer = computed(
  () => catalog.value.bundles.length > 0 || catalog.value.items.length > 0,
)

// The filter only hides entries in the grid. The cart, its total and the checkout keep using the whole catalog, so a
// line the filter hides is still ordered.
const tagFilter = ref<TagFilter>(EMPTY_TAG_FILTER)
const shownBundles = computed(() =>
  catalog.value.bundles.filter(({ tagIds }) =>
    matchesTagFilter(tagIds, tagFilter.value),
  ),
)
const shownItems = computed(() =>
  catalog.value.items.filter(({ tagIds }) =>
    matchesTagFilter(tagIds, tagFilter.value),
  ),
)
const hasShownEntries = computed(
  () => shownBundles.value.length > 0 || shownItems.value.length > 0,
)

// a failed reload keeps the balance shown
const loadedBalance = useLastLoaded<ViewerBalance | null>(balanceData, null)
const balance = computed(() =>
  $orders.isAllowedToListOwn.value &&
  loadedBalance.value?.userId === user.value.userId
    ? loadedBalance.value.balance
    : null,
)
// The balance shows while it can pay for something or has a history
const shownBalance = computed(() => {
  const hasBalanceMethod = catalog.value.paymentMethods.some(
    ({ kind }) => kind === PaymentMethodKind.BALANCE,
  )
  return balance.value &&
    (hasBalanceMethod || balance.value.transactions.length > 0)
    ? balance.value
    : null
})

// The cart outlives a look at another page but not a reload. It belongs to the viewer it was filled by, so whoever logs
// in next, on this page or another, starts with an empty one. Its rows follow the offer, so a line shows when its item
// sold out or was switched off.
const cartState = useState<{ userId: number | null; lines: CartLine[] }>(
  'orders-cart',
  () => ({ userId: user.value.userId, lines: [] }),
)
const cart = computed<CartLine[]>({
  get: () =>
    cartState.value.userId === user.value.userId ? cartState.value.lines : [],
  set: (lines) => {
    cartState.value = { userId: user.value.userId, lines }
  },
})
const rows = computed(() => cartRows(cart.value, catalog.value))

const onAdd = (kind: OrderLineKind, entry: OfferItem | OfferBundle) => {
  cart.value = addToCart(cart.value, kind, entry, catalog.value)
}
const onQuantity = (kind: OrderLineKind, id: number, quantity: number) => {
  cart.value = setCartQuantity(cart.value, kind, id, quantity)
}

// The bar shows the cart's count and total while the cart itself is out of view, e.g. far above the offer on a phone
const cartElement = useTemplateRef<HTMLElement>('cartElement')
const isCartVisible = useElementVisibility(cartElement)
const onShowCart = () => {
  cartElement.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  cartElement.value?.focus({ preventScroll: true })
}

// Logging in and out happens on the page, without a reload. The own orders belong to the viewer, so whoever comes next
// starts without them: they are dropped at once, in case loading the next viewer's fails, and loaded again if the
// viewer may list them.
watch([() => user.value.userId, () => $orders.isAllowedToListOwn.value], () => {
  ownData.value = []
  void refreshOwn()
  void refreshBalance()
})

const isCheckoutOpen = ref(false)
// The new order and the stock it took show up at once, without waiting for the live update
const onPlaced = async () => {
  clearRefused()
  cart.value = []
  await refresh()
}

// A refused order loads the offer again, whose cart then shows what changed, and the balance, which may have been spent
// meanwhile
const onFailed = async (code: string | null) => {
  // The banner shows at once, even before the settings say the shop is closed: the counter's switch reaches this page
  // by a live update, a window's start by the clock.
  if (code === 'shopClosed') {
    markRefused()
  }
  const balanceRefresh = refreshBalance()
  await refreshCatalog()
  await balanceRefresh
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

<style lang="scss" scoped>
.orders-cart:focus:not(:focus-visible) {
  outline: none;
}

// The bar stays at the bottom of the screen above the bottom navigation, while the page scrolls past the offer
.orders-cart-bar {
  position: sticky;
  bottom: var(--v-layout-bottom, 0px);
  z-index: 1;
}
</style>

<template>
  <div>
    <div class="admin-queue__toolbar">
      <VBtnToggle
        v-model="scope"
        mandatory
        divided
        variant="outlined"
        color="primary"
        density="comfortable"
        data-testid="admin-orders-scope"
      >
        <VBtn
          :value="OrderScope.OPEN"
          :aria-pressed="scope === OrderScope.OPEN"
          data-testid="admin-orders-scope-open"
        >
          {{ $t('pages.ordersAdmin.queue.open') }}
        </VBtn>
        <VBtn
          :value="OrderScope.CLOSED"
          :aria-pressed="scope === OrderScope.CLOSED"
          data-testid="admin-orders-scope-closed"
        >
          {{ $t('pages.ordersAdmin.queue.closed') }}
        </VBtn>
      </VBtnToggle>

      <!-- narrows the open orders to a status, at least one of them stays on -->
      <VChipGroup
        v-if="scope === OrderScope.OPEN"
        v-model="shownStatuses"
        multiple
        mandatory
        filter
        class="admin-queue__filter"
        data-testid="admin-orders-filter"
      >
        <VChip
          v-for="status in OPEN_ORDER_STATUSES"
          :key="status"
          :value="status"
          variant="outlined"
          role="checkbox"
          :aria-checked="shownStatuses.includes(status)"
          :data-testid="`admin-orders-filter-${status}`"
        >
          {{ $t(`pages.orders.status.${status}`) }}
        </VChip>
      </VChipGroup>

      <VTextField
        v-model="searchText"
        :label="$t('pages.ordersAdmin.queue.search')"
        :prepend-inner-icon="mdiMagnify"
        maxlength="100"
        density="compact"
        variant="outlined"
        hide-details
        clearable
        class="admin-queue__search"
        data-testid="admin-orders-search"
      />

      <VSpacer />
      <VBtn
        v-if="scope === OrderScope.OPEN && $orders.isAllowedToUpdate.value"
        :prepend-icon="mdiLockOutline"
        :disabled="lockableCount === 0 || isAnyBusy"
        variant="tonal"
        data-testid="admin-order-lock-open"
        @click="askLockOpen"
      >
        {{ $t('pages.ordersAdmin.queue.lockOpen') }}
      </VBtn>
    </div>

    <!-- The cash a rejection or a delete leaves to hand back stays until the counter closes it, since a toast would be gone before
    the attendee reaches the counter -->
    <VAlert
      v-for="handBack in handBacks"
      :key="handBack.orderId"
      type="warning"
      variant="tonal"
      density="compact"
      class="mb-4"
      closable
      data-testid="admin-order-hand-back"
      @click:close="dismissHandBack(handBack.orderId)"
    >
      {{ handBackText(handBack) }}
    </VAlert>

    <LayoutWidgetGrid v-if="orders.length">
      <LayoutWidget
        v-for="order in orders"
        :key="order.id"
        :title="`#${order.id}`"
        :enable-content-actions="hasActions(order)"
        wrap-title
        class="admin-order"
        data-testid="admin-order"
      >
        <template #widget-header-action>
          <OrderStatusChip
            :status="order.status"
            :is-locked="order.isLocked"
            class="mr-4"
          />
        </template>
        <template #widget-content>
          <div class="admin-order__meta">
            <time
              :datetime="order.createdAt"
              class="text-medium-emphasis"
              data-testid="admin-order-time"
            >
              {{ $d(new Date(order.createdAt), 'dateDayTime') }}
            </time>
            <strong data-testid="admin-order-user">
              {{ order.username ?? $t('pages.orders.deletedUser') }}
            </strong>
          </div>
          <OrderLines :lines="order.lines" class="mt-2" />
          <p v-if="order.note" class="mt-2" data-testid="admin-order-note">
            {{ order.note }}
          </p>
          <p
            v-if="isCashOwedAfterCancel(order)"
            class="mt-2 text-warning"
            data-testid="admin-order-cash-owed"
          >
            {{
              $t('pages.ordersAdmin.queue.cashOwed', {
                amount: $n(order.total / 100, 'currency'),
              })
            }}
          </p>
          <div class="admin-order__summary">
            <span data-testid="admin-order-payment-method">
              {{ order.paymentMethodName }}
            </span>
            <span class="admin-order__total">
              <strong data-testid="admin-order-total">
                {{ $n(order.total / 100, 'currency') }}
              </strong>
            </span>
          </div>
          <div
            v-if="$orders.isAllowedToUpdate.value"
            class="admin-order__flags"
          >
            <VSwitch
              :key="`paid-${changeCount}`"
              :model-value="order.isPaid"
              :label="$t('pages.ordersAdmin.queue.paid')"
              color="primary"
              density="compact"
              :disabled="isOrderBusy(order)"
              hide-details
              data-testid="admin-order-paid"
              @update:model-value="onPaid(order, Boolean($event))"
            />
            <VSwitch
              :key="`locked-${changeCount}`"
              :model-value="order.isLocked"
              :label="$t('pages.ordersAdmin.queue.locked')"
              color="primary"
              density="compact"
              :disabled="isOrderBusy(order)"
              hide-details
              data-testid="admin-order-locked"
              @update:model-value="onLocked(order, Boolean($event))"
            />
          </div>
          <!-- without the switches, the counter still sees whether the order is paid -->
          <VChip
            v-else-if="order.isPaid"
            color="success"
            size="small"
            variant="tonal"
            class="mt-3"
            data-testid="admin-order-paid-state"
          >
            {{ $t('pages.ordersAdmin.queue.paid') }}
          </VChip>
        </template>
        <template #widget-content-action>
          <template v-if="$orders.isAllowedToUpdate.value">
            <VBtn
              v-for="status in adminOrderActions(order)"
              :key="status"
              :color="status === OrderStatus.REJECTED ? 'error' : 'primary'"
              :variant="isForward(order, status) ? 'flat' : 'text'"
              :disabled="isOrderBusy(order)"
              :data-testid="`admin-order-status-${status}`"
              @click="onStatus(order, status)"
            >
              {{ $t(statusLabel(order, status)) }}
            </VBtn>
          </template>
          <VSpacer />
          <!-- An icon in a neutral colour at the far end, so a hurried tap meant for the red Reject doesn't open it;
          the confirmation still names the order. -->
          <VBtn
            v-if="$orders.isAllowedToRemove.value"
            :icon="mdiDeleteOutline"
            :aria-label="$t('form.delete')"
            :title="$t('form.delete')"
            variant="text"
            size="small"
            :disabled="isOrderBusy(order)"
            data-testid="admin-order-remove"
            @click="askRemove(order)"
          />
        </template>
      </LayoutWidget>
    </LayoutWidgetGrid>

    <!-- the orders of the scope just chosen are on their way, which is not the same as having none -->
    <VProgressLinear
      v-else-if="isSwitching"
      indeterminate
      color="primary"
      aria-hidden="true"
      data-testid="admin-orders-loading"
    />

    <!-- orders that could not be loaded are not the same as having none either -->
    <LoadFailed v-else-if="isLoadFailed" :on-retry="refresh" />

    <div v-else class="text-center py-8" data-testid="admin-orders-empty">
      <VIcon
        :icon="mdiClipboardTextOutline"
        size="64"
        color="grey-lighten-1"
        class="mb-4"
      />
      <div class="text-h6 text-grey-lighten-1">
        {{
          $t(
            search
              ? 'pages.ordersAdmin.queue.noMatch'
              : 'pages.ordersAdmin.queue.empty',
          )
        }}
      </div>
    </div>

    <!-- after the orders, so that the chain of the orders, the bar and the empty queue stays whole -->
    <VPagination
      v-if="pageCount > 1"
      v-model="page"
      :length="pageCount"
      :total-visible="5"
      :disabled="isAnyBusy"
      density="comfortable"
      class="mt-4"
      data-testid="admin-orders-pagination"
    />

    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="confirmDialogData?.title"
      :text="confirmDialogData?.text"
      :confirm-text="confirmDialogData?.confirmText"
      :confirm-color="confirmDialogData?.confirmColor"
      :item-name="confirmDialogData?.itemName"
      @confirm="onConfirm"
    >
      <p
        v-for="notice in confirmDialogData?.notices ?? []"
        :key="notice"
        class="mt-2"
        data-testid="admin-order-confirm-notice"
      >
        {{ notice }}
      </p>
    </DialogConfirm>
  </div>
</template>

<script lang="ts" setup>
import {
  mdiClipboardTextOutline,
  mdiDeleteOutline,
  mdiLockOutline,
  mdiMagnify,
} from '@mdi/js'
import { refDebounced } from '@vueuse/core'
import LoadFailed from '~/components/common/LoadFailed.vue'
import DialogConfirm from '~/components/dialogs/DialogConfirm.vue'
import LayoutWidgetGrid from '~/components/layout/Widget/LayoutWidgetGrid.vue'
import OrderLines from '~/components/pages/general/orders/OrderLines.vue'
import OrderStatusChip from '~/components/pages/general/orders/OrderStatusChip.vue'
import useOrdersAdmin from '~/composables/pages/admin/useOrdersAdmin'
import useConfirmationDialog from '~/composables/utils/useConfirmationDialog'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import { adminOrderActions } from '~/utils/orderActions'
import {
  ADMIN_ORDERS_PAGE_SIZE,
  type AdminOrderEntry,
  type AdminOrderListPayload,
  type UpdateOrderStatusPayload,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import {
  OPEN_ORDER_STATUSES,
  OrderScope,
  OrderStatus,
} from '@repo/shared/src/api/general/orders/orderTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

interface Confirmation {
  title?: string
  text?: string
  confirmText?: string
  confirmColor?: string
  // names the order a delete concerns
  itemName?: string
  // what the step does to the money of the order, below the question
  notices?: readonly string[]
  // what happens once the counter confirms
  action: () => Promise<unknown>
}

const $i18n = useI18n()
const $orders = useOrdersAdmin()

// What is asked for: the scope, the status the chips narrow it to, the page and the search
interface OrdersQuery {
  scope: OrderScope
  status?: OrderStatus
  page: number
  search?: string
}

// The orders come with the query they were loaded for: the orders of another scope, status or page must not stand in
// for them while they are on their way, or when their load fails
interface QueriedOrders {
  query: OrdersQuery
  payload: AdminOrderListPayload
}

const isSameQuery = (a: OrdersQuery, b: OrdersQuery) =>
  a.scope === b.scope &&
  a.status === b.status &&
  a.page === b.page &&
  a.search === b.search

// The open orders are the queue, the closed ones the history
const scope = ref<OrderScope>(OrderScope.OPEN)

// Both statuses of an open order are on, the counter turns off the one it does not work on right now. The route
// filters, since the browser only holds one page.
const shownStatuses = ref<OrderStatus[]>([...OPEN_ORDER_STATUSES])
const filterStatus = computed(() =>
  scope.value === OrderScope.OPEN && shownStatuses.value.length === 1
    ? shownStatuses.value[0]
    : undefined,
)

// The route searches, since the browser only holds one page. It asks once the counter stopped typing, not per key.
const searchText = ref<string | null>('')
const debouncedSearch = refDebounced(searchText, 300)
// an emptied field searches nothing
const search = computed(() => {
  const text = debouncedSearch.value?.trim()
  return text === '' ? undefined : text
})

// Another scope, status or search starts on its first page. The watcher runs at once, so the query changes only once.
const page = ref(1)
watch([scope, filterStatus, search], () => (page.value = 1), {
  flush: 'sync',
})

const query = computed<OrdersQuery>(() => ({
  scope: scope.value,
  status: filterStatus.value,
  page: page.value,
  search: search.value,
}))

// The query whose last load failed. Nuxt may keep the data of another query when a load fails, so the failure is
// noted by its query, and only a later success of the same query clears it.
const failedQuery = ref<OrdersQuery | null>(null)

const { data, refresh } = await useAsyncData<QueriedOrders | null>(
  'admin-orders-queue',
  async () => {
    // the query may be another one by the time the answer arrives
    const requested = query.value
    const payload = await $orders.apiList(
      requested.scope,
      requested.page,
      requested.status,
      requested.search,
    )
    if (!payload) {
      failedQuery.value = requested
      return null
    }
    if (failedQuery.value && isSameQuery(failedQuery.value, requested)) {
      failedQuery.value = null
    }
    return { query: requested, payload }
  },
)
// A first load that failed on the server reaches the browser as null without the handler running there, so the
// failure is noted for the query shown, or the hydrated queue would claim there are no orders.
if (data.value === null) {
  failedQuery.value = query.value
}
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

// Until the orders of the chosen query arrive nothing is shown, and a bar says so. When their load fails, the first
// one included, the queue says so and offers to load them again instead of claiming there are none.
const isSwitching = ref(false)
watch(query, async (next, previous) => {
  if (isSameQuery(next, previous)) {
    return
  }
  isSwitching.value = true
  try {
    await refresh()
  } finally {
    isSwitching.value = false
  }
})

// a failed reload keeps the orders shown, so that it neither empties the queue nor claims it is empty. The route sends
// the open orders oldest first and the closed ones newest first.
const loaded = useLastLoaded<QueriedOrders | null>(data, null)
const current = computed(() =>
  loaded.value && isSameQuery(loaded.value.query, query.value)
    ? loaded.value.payload
    : null,
)
const orders = computed(() => current.value?.orders ?? [])
const isLoadFailed = computed(
  () =>
    current.value === null &&
    failedQuery.value !== null &&
    isSameQuery(failedQuery.value, query.value),
)

// The pages stay while another page of the same scope, status and search is on its way
const pageCount = computed(() => {
  const isSameList =
    loaded.value?.query.scope === scope.value &&
    loaded.value.query.status === filterStatus.value &&
    loaded.value.query.search === search.value
  const total = isSameList ? (loaded.value?.payload.total ?? 0) : 0
  return Math.max(1, Math.ceil(total / ADMIN_ORDERS_PAGE_SIZE))
})

// The last page empties when its orders move on, here or at another counter, so the queue goes back to the page that
// is the last one now
watch(current, (payload) => {
  if (payload && page.value > pageCount.value) {
    page.value = pageCount.value
  }
})

// What "lock open orders" catches: the orders that are ordered and not locked yet, on any page and of any status
const lockableCount = computed(() => current.value?.lockable ?? 0)

const hasActions = (order: AdminOrderEntry) =>
  ($orders.isAllowedToUpdate.value && adminOrderActions(order).length > 0) ||
  $orders.isAllowedToRemove.value

// Ready is the next step of an ordered order, but for one that was handed out it is the undo, so it reads "back" and is
// not the prominent button
const isUndoOfDone = (order: AdminOrderEntry, status: OrderStatus) =>
  order.status === OrderStatus.DONE && status === OrderStatus.READY
const isForward = (order: AdminOrderEntry, status: OrderStatus) =>
  status === OrderStatus.READY && !isUndoOfDone(order, status)
const statusLabel = (order: AdminOrderEntry, status: OrderStatus) =>
  isUndoOfDone(order, status)
    ? 'pages.ordersAdmin.queue.backToReady'
    : `pages.ordersAdmin.queue.to.${status}`

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<Confirmation>()
const ask = onDelete
const onConfirm = async (confirmation: Confirmation) => {
  await confirmation.action()
}

// A second click while a change is on its way would send the same change again, which the backend refuses with an error
// after the success of the first. So the controls of an order wait for its change, while the other orders stay free, so
// that the counter can work on two orders at once. Locking the open orders touches every order, so it waits for every
// change and every order waits for it.
const busyOrderIds = ref<number[]>([])
const isLockingOpen = ref(false)
const isAnyBusy = computed(
  () => isLockingOpen.value || busyOrderIds.value.length > 0,
)
const isOrderBusy = (order: AdminOrderEntry) =>
  isLockingOpen.value || busyOrderIds.value.includes(order.id)

// Every change loads the orders again, also a refused one: another counter may have moved the order meanwhile, so what
// is shown is out of date. The live update arrives as well, but only for the ones who are connected.
// A switch the counter clicked has flipped itself in the browser. When the change was refused the order stays as it
// was, nothing re-renders the switch and it would keep showing the refused state, so it is created anew after a change.
const changeCount = ref(0)
const reloadAfter = async (change: () => Promise<unknown>) => {
  await change()
  await refresh()
  changeCount.value++
}

const changeOrder = async (
  order: AdminOrderEntry,
  change: () => Promise<unknown>,
) => {
  if (isOrderBusy(order)) {
    return
  }
  busyOrderIds.value = [...busyOrderIds.value, order.id]
  try {
    await reloadAfter(change)
  } finally {
    busyOrderIds.value = busyOrderIds.value.filter((id) => id !== order.id)
  }
}

// The cash that rejections and deletes left to hand back, one message per order until the counter closes it
interface HandBack {
  orderId: number
  username: string | null
  amount: number
}
const handBacks = ref<HandBack[]>([])
const dismissHandBack = (orderId: number) => {
  handBacks.value = handBacks.value.filter(
    (handBack) => handBack.orderId !== orderId,
  )
}
const noteHandBack = (
  order: AdminOrderEntry,
  answer: UpdateOrderStatusPayload | null,
) => {
  if (!answer || answer.cashToHandBack === 0) {
    return
  }
  handBacks.value = [
    ...handBacks.value.filter((handBack) => handBack.orderId !== order.id),
    {
      orderId: order.id,
      username: order.username,
      amount: answer.cashToHandBack,
    },
  ]
}

const formatCents = (cents: number) => $i18n.n(cents / 100, 'currency')

const handBackText = (handBack: HandBack) =>
  $i18n.t('pages.ordersAdmin.queue.handBack', {
    amount: formatCents(handBack.amount),
    name: handBack.username ?? $i18n.t('pages.orders.deletedUser'),
    id: handBack.orderId,
  })

// Paid without a charge on the balance, which a refund would have cleared: paid at the counter by a manual method, so
// taking the order back hands its total back in cash
const isPaidInCash = (order: AdminOrderEntry) =>
  order.isPaid && order.charged === 0 && order.total > 0

// The attendee's cancel can't hand cash back, so the order keeps paid until the counter has and clears it
const isCashOwedAfterCancel = (order: AdminOrderEntry) =>
  order.status === OrderStatus.CANCELED && isPaidInCash(order)

const handsBackCashNotice = (order: AdminOrderEntry) =>
  $i18n.t('pages.ordersAdmin.queue.handsBackCash', {
    amount: formatCents(order.total),
  })

// An order that went back to ready after it was handed out has been eaten already, and rejecting it gives back what it
// charged on the balance. Any rejection hands back the cash of an order paid at the counter.
const rejectNotices = (order: AdminOrderEntry) => {
  const cash = isPaidInCash(order) ? [handsBackCashNotice(order)] : []
  if (order.handedOutAt === null) {
    return cash
  }
  const handedOut = $i18n.t('pages.ordersAdmin.queue.rejectHandedOut', {
    time: $i18n.d(new Date(order.handedOutAt), 'dateDayTime'),
  })
  if (order.charged === 0) {
    return [handedOut, ...cash]
  }
  return [
    handedOut,
    $i18n.t('pages.ordersAdmin.queue.rejectRefunds', {
      amount: formatCents(order.charged),
    }),
  ]
}

// A plain delete of a handed-out order keeps its payment, only the counter's undo of a sale gives it back; any other
// delete hands back the cash of an order paid at the counter, a canceled one's too
const removeNotices = (order: AdminOrderEntry) => {
  if (order.status === OrderStatus.DONE) {
    return order.charged > 0
      ? [
          $i18n.t('pages.ordersAdmin.queue.removeKeepsPayment', {
            amount: formatCents(order.charged),
          }),
        ]
      : []
  }
  return isPaidInCash(order) ? [handsBackCashNotice(order)] : []
}

const changeStatus = async (order: AdminOrderEntry, status: OrderStatus) => {
  await changeOrder(order, async () => {
    const answer = await $orders.apiUpdateStatus(order.id, status)
    noteHandBack(order, answer)
  })
}

const onStatus = async (order: AdminOrderEntry, status: OrderStatus) => {
  if (status === OrderStatus.REJECTED) {
    ask({
      title: $i18n.t('pages.ordersAdmin.queue.to.rejected'),
      text: $i18n.t('pages.ordersAdmin.queue.confirmReject'),
      confirmText: $i18n.t('pages.ordersAdmin.queue.to.rejected'),
      notices: rejectNotices(order),
      action: async () => {
        await changeStatus(order, status)
      },
    })
    return
  }
  await changeStatus(order, status)
}

const onPaid = async (order: AdminOrderEntry, isPaid: boolean) => {
  await changeOrder(order, () => $orders.apiSetPaid(order.id, isPaid))
}

const onLocked = async (order: AdminOrderEntry, isLocked: boolean) => {
  await changeOrder(order, () => $orders.apiSetLocked(order.id, isLocked))
}

const askRemove = (order: AdminOrderEntry) => {
  ask({
    itemName: `#${order.id}`,
    notices: removeNotices(order),
    action: async () => {
      await changeOrder(order, async () => {
        const answer = await $orders.apiRemove(order.id)
        noteHandBack(order, answer)
      })
    },
  })
}

const askLockOpen = () => {
  ask({
    title: $i18n.t('pages.ordersAdmin.queue.lockOpen'),
    text: $i18n.t('pages.ordersAdmin.queue.confirmLockOpen', {
      count: lockableCount.value,
    }),
    confirmText: $i18n.t('pages.ordersAdmin.queue.lockOpen'),
    confirmColor: 'primary',
    action: async () => {
      if (isAnyBusy.value) {
        return
      }
      isLockingOpen.value = true
      try {
        await reloadAfter(() => $orders.apiLockOpen())
      } finally {
        isLockingOpen.value = false
      }
    },
  })
}
</script>

<style lang="scss" scoped>
.admin-queue__toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
  margin-bottom: 16px;
}

.admin-queue__search {
  // wide enough for a name, without pushing the lock button onto its own line
  flex: 0 1 240px;
  min-width: 180px;
}

.admin-queue__filter {
  // the chips sit next to the toggle, not below it
  flex: 0 1 auto;
}

.admin-order {
  // the actions stay at the bottom, so the buttons of a row line up
  display: flex;
  flex-direction: column;

  :deep(.v-card-text) {
    flex-grow: 1;
  }

  // up to three status buttons and the delete button don't fit into one row of a narrow card
  :deep(.v-card-actions) {
    flex-wrap: wrap;
  }
}

.admin-order__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 12px;
}

.admin-order__summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 12px;
  row-gap: 4px;
  margin-top: 12px;
}

.admin-order__total {
  margin-left: auto;
}

.admin-order__flags {
  display: flex;
  flex-wrap: wrap;
  column-gap: 24px;
  margin-top: 8px;
}
</style>

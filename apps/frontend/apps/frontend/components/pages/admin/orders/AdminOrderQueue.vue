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

      <!-- narrows the open orders on the screen, the route sends all of them -->
      <VChipGroup
        v-if="scope === OrderScope.OPEN"
        v-model="shownStatuses"
        multiple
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

      <VSpacer />
      <VBtn
        v-if="scope === OrderScope.OPEN && $orders.isAllowedToUpdate.value"
        :prepend-icon="mdiLockOutline"
        :disabled="lockableCount === 0 || isBusy"
        variant="tonal"
        data-testid="admin-order-lock-open"
        @click="askLockOpen"
      >
        {{ $t('pages.ordersAdmin.queue.lockOpen') }}
      </VBtn>
    </div>

    <LayoutWidgetGrid v-if="shownOrders.length">
      <LayoutWidget
        v-for="order in shownOrders"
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
              :disabled="isBusy"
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
              :disabled="isBusy"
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
              :variant="status === OrderStatus.READY ? 'flat' : 'text'"
              :disabled="isBusy"
              :data-testid="`admin-order-status-${status}`"
              @click="onStatus(order, status)"
            >
              {{ $t(`pages.ordersAdmin.queue.to.${status}`) }}
            </VBtn>
          </template>
          <VSpacer />
          <VBtn
            v-if="$orders.isAllowedToRemove.value"
            color="error"
            variant="text"
            :disabled="isBusy"
            data-testid="admin-order-remove"
            @click="askRemove(order)"
          >
            {{ $t('form.delete') }}
          </VBtn>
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

    <div v-else class="text-center py-8" data-testid="admin-orders-empty">
      <VIcon
        :icon="mdiClipboardTextOutline"
        size="64"
        color="grey-lighten-1"
        class="mb-4"
      />
      <div class="text-h6 text-grey-lighten-1">
        {{ $t('pages.ordersAdmin.queue.empty') }}
      </div>
    </div>

    <DialogConfirm
      v-model="isConfirmDialogOpen"
      :data="confirmDialogData"
      :title="confirmDialogData?.title"
      :text="confirmDialogData?.text"
      :confirm-text="confirmDialogData?.confirmText"
      :confirm-color="confirmDialogData?.confirmColor"
      :item-name="confirmDialogData?.itemName"
      @confirm="onConfirm"
    />
  </div>
</template>

<script lang="ts" setup>
import { mdiClipboardTextOutline, mdiLockOutline } from '@mdi/js'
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
  type OrderEntry,
  type OrderListPayload,
} from '@repo/shared/src/api/general/orders/orderList.schema'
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
  // what happens once the counter confirms
  action: () => Promise<unknown>
}

const $i18n = useI18n()
const $orders = useOrdersAdmin()

// The orders come with the scope they were loaded for: the orders of the other scope must not stand in for them while
// they are on their way, or when their load fails
interface ScopedOrders {
  scope: OrderScope
  orders: OrderListPayload
}

// The open orders are the queue, the closed ones the history
const scope = ref<OrderScope>(OrderScope.OPEN)
const { data, refresh } = await useAsyncData<ScopedOrders | null>(
  'admin-orders-queue',
  async () => {
    // the scope may be another one by the time the answer arrives
    const requestedScope = scope.value
    const orders = await $orders.apiList(requestedScope)
    return orders && { scope: requestedScope, orders }
  },
)
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

// Until the orders of the chosen scope arrive nothing is shown, and a bar says so. When their load fails there is
// nothing to show, like for a first load that fails.
const isSwitching = ref(false)
watch(scope, async () => {
  isSwitching.value = true
  try {
    await refresh()
  } finally {
    isSwitching.value = false
  }
})

// a failed reload keeps the orders shown, so that it neither empties the queue nor claims it is empty. The route sends
// the open orders oldest first and the closed ones newest first.
const loaded = useLastLoaded<ScopedOrders | null>(data, null)
const orders = computed(() =>
  loaded.value?.scope === scope.value ? loaded.value.orders : [],
)

// Both statuses of an open order are on, the counter turns off the one it does not work on right now
const shownStatuses = ref<OrderStatus[]>([...OPEN_ORDER_STATUSES])
const shownOrders = computed(() =>
  scope.value === OrderScope.OPEN
    ? orders.value.filter((order) => shownStatuses.value.includes(order.status))
    : orders.value,
)

// What "lock open orders" catches: the orders that are ordered and not locked yet, shown or not
const lockableCount = computed(
  () =>
    orders.value.filter(
      (order) => order.status === OrderStatus.ORDERED && !order.isLocked,
    ).length,
)

const hasActions = (order: OrderEntry) =>
  ($orders.isAllowedToUpdate.value && adminOrderActions(order).length > 0) ||
  $orders.isAllowedToRemove.value

const { isConfirmDialogOpen, confirmDialogData, onDelete } =
  useConfirmationDialog<Confirmation>()
const ask = onDelete
const onConfirm = async (confirmation: Confirmation) => {
  await confirmation.action()
}

// A second click while a change is on its way would send the same change again, which the backend refuses with an error
// after the success of the first. So all the controls wait for the change, also the ones of other orders.
const isBusy = ref(false)

// Every change loads the orders again, also a refused one: another counter may have moved the order meanwhile, so what
// is shown is out of date. The live update arrives as well, but only for the ones who are connected.
// A switch the counter clicked has flipped itself in the browser. When the change was refused the order stays as it
// was, nothing re-renders the switch and it would keep showing the refused state, so it is created anew after a change.
const changeCount = ref(0)
const reloadAfter = async (change: () => Promise<unknown>) => {
  if (isBusy.value) {
    return
  }
  isBusy.value = true
  try {
    await change()
    await refresh()
    changeCount.value++
  } finally {
    isBusy.value = false
  }
}

const onStatus = async (order: OrderEntry, status: OrderStatus) => {
  if (status === OrderStatus.REJECTED) {
    ask({
      title: $i18n.t('pages.ordersAdmin.queue.to.rejected'),
      text: $i18n.t('pages.ordersAdmin.queue.confirmReject'),
      confirmText: $i18n.t('pages.ordersAdmin.queue.to.rejected'),
      action: async () => {
        await reloadAfter(() => $orders.apiUpdateStatus(order.id, status))
      },
    })
    return
  }
  await reloadAfter(() => $orders.apiUpdateStatus(order.id, status))
}

const onPaid = async (order: OrderEntry, isPaid: boolean) => {
  await reloadAfter(() => $orders.apiSetPaid(order.id, isPaid))
}

const onLocked = async (order: OrderEntry, isLocked: boolean) => {
  await reloadAfter(() => $orders.apiSetLocked(order.id, isLocked))
}

const askRemove = (order: OrderEntry) => {
  ask({
    itemName: `#${order.id}`,
    action: async () => {
      await reloadAfter(() => $orders.apiRemove(order.id))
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
      await reloadAfter(() => $orders.apiLockOpen())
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

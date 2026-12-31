<template>
  <!-- An empty list would read as nothing to buy, so a failed first load says so instead. -->
  <LoadFailed v-if="isLoadFailed" :on-retry="refresh" />
  <VTable v-else data-testid="shopping-list">
    <thead>
      <tr>
        <th scope="col">{{ $t('pages.ordersAdmin.shoppingList.item') }}</th>
        <th scope="col" class="text-right">
          {{ $t('pages.ordersAdmin.shoppingList.stock') }}
        </th>
        <th scope="col" class="text-right">
          {{ $t('pages.ordersAdmin.shoppingList.minStock') }}
        </th>
        <th scope="col">{{ $t('pages.ordersAdmin.shoppingList.since') }}</th>
        <th scope="col" class="text-right">
          {{ $t('pages.ordersAdmin.shoppingList.toBuy') }}
        </th>
        <th v-if="$orders.isAllowedToRestock.value" scope="col">
          {{ $t('pages.ordersAdmin.shoppingList.quantity') }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr v-if="list.items.length === 0">
        <td colspan="6" class="text-center" data-testid="shopping-list-empty">
          {{ $t('pages.ordersAdmin.shoppingList.empty') }}
        </td>
      </tr>
      <tr
        v-for="item in list.items"
        :key="item.id"
        data-testid="shopping-list-row"
      >
        <td>{{ item.name }}</td>
        <td class="text-right">{{ item.stock }}</td>
        <td class="text-right">{{ item.minStock }}</td>
        <td>
          <!-- the alert goes out after the commit, so a row can be short before it has a time -->
          {{
            item.restockAlertedAt
              ? $d(new Date(item.restockAlertedAt), 'dateDayTime')
              : ''
          }}
        </td>
        <td class="text-right">{{ item.toBuy }}</td>
        <td v-if="$orders.isAllowedToRestock.value">
          <div class="d-flex align-center ga-2">
            <VTextField
              :model-value="quantityOf(item)"
              type="number"
              min="1"
              density="compact"
              hide-details="auto"
              style="min-width: 7rem"
              :aria-label="$t('pages.ordersAdmin.shoppingList.quantity')"
              :rules="[ruleQuantity]"
              data-testid="shopping-list-quantity"
              @update:model-value="quantities.set(item.id, String($event))"
            />
            <VBtn
              color="primary"
              :disabled="parseQuantity(quantityOf(item)) === null"
              :loading="pendingIds.has(item.id)"
              data-testid="shopping-list-bought"
              @click="onBought(item)"
            >
              {{ $t('pages.ordersAdmin.shoppingList.bought') }}
            </VBtn>
          </div>
        </td>
      </tr>
    </tbody>
  </VTable>
</template>

<script lang="ts" setup>
import LoadFailed from '~/components/common/LoadFailed.vue'
import useOrdersAdmin from '~/composables/pages/admin/useOrdersAdmin'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useNewestRequest from '~/composables/utils/useNewestRequest'
import type { ShoppingListPayload } from '@repo/shared/src/api/admin/orders/shoppingList.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

type ShoppingListItem = ShoppingListPayload['items'][number]

// the limits of RestockBody
const quantityLimits = { min: 1, max: 10000 }

const $i18n = useI18n()
const $orders = useOrdersAdmin()

// A reload follows every change of the orders and each restock, so two can overlap: only the newest answer counts
const newestRequest = useNewestRequest()
const { data, refresh } = await useAsyncData(
  'admin-orders-shopping-list',
  async () => await newestRequest(async () => await $orders.apiShoppingList()),
)
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

const isLoadFailed = useLoadFailed(data)
// a failed reload keeps the list shown
const list = useLastLoaded<ShoppingListPayload>(data, { items: [] })

// What was typed per item, the field shows the quantity to buy until the staff changes it
const quantities = ref(new Map<number, string>())
// A shortage above the limit starts at the limit, so the field starts valid and the rest stays on the list
const quantityOf = (item: ShoppingListItem) =>
  quantities.value.get(item.id) ??
  String(Math.min(item.toBuy, quantityLimits.max))
// An item restocked elsewhere leaves the list, and when it runs short again it starts from its new quantity to buy, not
// from what was typed for the old shortage
watch(
  () => list.value.items,
  (items) => {
    const listedIds = new Set(items.map((item) => item.id))
    for (const id of quantities.value.keys()) {
      if (!listedIds.has(id)) {
        quantities.value.delete(id)
      }
    }
  },
)

// null for anything but a whole number in the range of the body
const parseQuantity = (value: string): number | null => {
  const text = value.trim()
  const quantity = /^\d+$/.test(text) ? Number(text) : null
  return quantity !== null &&
    quantity >= quantityLimits.min &&
    quantity <= quantityLimits.max
    ? quantity
    : null
}
const ruleQuantity = (value: string) =>
  parseQuantity(value) === null
    ? $i18n.t('pages.ordersAdmin.validation.quantityInvalid', quantityLimits)
    : true

// A second click on the button of a row in flight would add the quantity twice
const pendingIds = ref(new Set<number>())
const onBought = async (item: ShoppingListItem) => {
  const quantity = parseQuantity(quantityOf(item))
  // the button is disabled for a quantity the rules refuse, this keeps a bypassed one from being sent
  if (quantity === null || pendingIds.value.has(item.id)) {
    return
  }
  pendingIds.value.add(item.id)
  try {
    const response = await $orders.apiRestock(item.id, quantity)
    if (response) {
      // the next row of this item, if it stays short, starts from its own quantity to buy again
      quantities.value.delete(item.id)
      await refresh()
    }
  } finally {
    pendingIds.value.delete(item.id)
  }
}
</script>

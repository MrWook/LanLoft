<template>
  <VRow>
    <VCol cols="12">
      <LayoutWidgetPageHeader
        name="ordersAdmin"
        :title="$t('menu.admin.ordersAdmin')"
      />
    </VCol>

    <VCol cols="12">
      <VTabs
        :model-value="activeTab"
        show-arrows
        data-testid="orders-admin-tabs"
        @update:model-value="selectTab"
      >
        <VTab
          v-for="tab in tabs"
          :key="tab"
          :value="tab"
          :data-testid="`orders-admin-tab-${tab}`"
        >
          {{ $t(`pages.ordersAdmin.tabs.${tab}`) }}
        </VTab>
      </VTabs>
    </VCol>

    <VCol cols="12">
      <!-- The counter stays mounted once opened: a cart half put together survives a look at the queue. -->
      <AdminOrderCounter
        v-if="hasOpenedCounter"
        v-show="activeTab === 'counter'"
        :is-active="activeTab === 'counter'"
      />
      <AdminOrderQueue v-if="activeTab === 'queue'" />
      <LoadFailed
        v-else-if="isCatalogTab(activeTab) && isCatalogLoadFailed"
        :on-retry="refreshCatalog"
      />
      <AdminOrderItems
        v-else-if="activeTab === 'items'"
        :catalog="catalog"
        @changed="refreshCatalog()"
      />
      <AdminOrderBundles
        v-else-if="activeTab === 'bundles'"
        :catalog="catalog"
        @changed="refreshCatalog()"
      />
      <AdminOrderPaymentMethods
        v-else-if="activeTab === 'paymentMethods'"
        :catalog="catalog"
        @changed="refreshCatalog()"
      />
      <AdminOrderDiscounts
        v-else-if="activeTab === 'discounts'"
        :catalog="catalog"
      />
      <AdminOrderReport v-else-if="activeTab === 'report'" />
      <AdminOrderShoppingList v-else-if="activeTab === 'shoppingList'" />
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import LoadFailed from '~/components/common/LoadFailed.vue'
import AdminOrderBundles from '~/components/pages/admin/orders/AdminOrderBundles.vue'
import AdminOrderDiscounts from '~/components/pages/admin/orders/AdminOrderDiscounts.vue'
import AdminOrderCounter from '~/components/pages/admin/orders/AdminOrderCounter.vue'
import AdminOrderItems from '~/components/pages/admin/orders/AdminOrderItems.vue'
import AdminOrderPaymentMethods from '~/components/pages/admin/orders/AdminOrderPaymentMethods.vue'
import AdminOrderQueue from '~/components/pages/admin/orders/AdminOrderQueue.vue'
import AdminOrderReport from '~/components/pages/admin/orders/AdminOrderReport.vue'
import AdminOrderShoppingList from '~/components/pages/admin/orders/AdminOrderShoppingList.vue'
import useOrderCatalogAdmin from '~/composables/pages/admin/useOrderCatalogAdmin'
import useOrderCounter from '~/composables/pages/admin/useOrderCounter'
import useOrdersAdmin from '~/composables/pages/admin/useOrdersAdmin'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useQueryTab from '~/composables/utils/useQueryTab'
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.ordersAdmin'),
})

const $orders = useOrdersAdmin()
const $catalog = useOrderCatalogAdmin()
const $counter = useOrderCounter()

// The tabs of the catalog share one load, which is the page's: they show the same catalog and each reloads it
// after a change. The queue, the counter and the report load their own data once their tab is open. Only whoever may
// list the catalog asks for it.
const { data: catalogData, refresh: refreshCatalog } = await useAsyncData(
  'admin-orders-catalog',
  async () => {
    if (!$catalog.isAllowedToList.value) {
      return null
    }
    return await $catalog.apiCatalog()
  },
)

// a failed reload keeps the catalog shown
const catalog = useLastLoaded<AdminOrderCatalogPayload>(catalogData, {
  items: [],
  bundles: [],
  paymentMethods: [],
})
// A catalog that never arrived would show as three empty lists, which look like a catalog without entries.
const isCatalogLoadFailed = useLoadFailed(catalogData)

// The tabs, each with the permission of the route it loads. The queue is the first.
const tabNames = [
  'queue',
  'counter',
  'items',
  'bundles',
  'paymentMethods',
  'discounts',
  'report',
  'shoppingList',
] as const
type TabName = (typeof tabNames)[number]

const isAllowed = (tab: TabName) => {
  switch (tab) {
    case 'queue':
      return $orders.isAllowedToList.value
    // the counter looks up cards and balances, sells, or both
    case 'counter':
      return $counter.isAllowedToView.value || $counter.isAllowedToSell.value
    case 'report':
      return $orders.isAllowedToReport.value
    case 'shoppingList':
      return $orders.isAllowedToShoppingList.value
    // the discounts load a route of the catalog's editors, the tab shows their names from the catalog
    case 'discounts':
      return $catalog.isAllowedToList.value && $catalog.isAllowedToEdit.value
    default:
      return $catalog.isAllowedToList.value
  }
}
const { tabs, activeTab, selectTab } = useQueryTab(tabNames, isAllowed)
// Only the tabs of the catalog show it: a live update elsewhere doesn't load it, opening one of them loads it again
const isCatalogTab = (tab: TabName | null) =>
  tab === 'items' ||
  tab === 'bundles' ||
  tab === 'paymentMethods' ||
  tab === 'discounts'
useLiveUpdates(LiveUpdateTopic.ORDERS, async () => {
  if (isCatalogTab(activeTab.value)) {
    await refreshCatalog()
  }
})
const hasOpenedCounter = ref(false)
watch(
  activeTab,
  (tab) => {
    if (tab === 'counter') {
      hasOpenedCounter.value = true
    }
  },
  { immediate: true },
)
watch(activeTab, (tab, previousTab) => {
  if (isCatalogTab(tab) && !isCatalogTab(previousTab)) {
    void refreshCatalog()
  }
})
</script>

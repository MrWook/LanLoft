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
      <AdminOrderQueue v-if="activeTab === 'queue'" />
      <AdminOrderCounter v-else-if="activeTab === 'counter'" />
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
      <AdminOrderReport v-else-if="activeTab === 'report'" />
      <AdminOrderShoppingList v-else-if="activeTab === 'shoppingList'" />
    </VCol>
  </VRow>
</template>

<script lang="ts" setup>
import AdminOrderBundles from '~/components/pages/admin/orders/AdminOrderBundles.vue'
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
import type { AdminOrderCatalogPayload } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $i18n = useI18n()
useHead({
  title: $i18n.t('menu.admin.ordersAdmin'),
})

const route = useRoute()
const $orders = useOrdersAdmin()
const $catalog = useOrderCatalogAdmin()
const $counter = useOrderCounter()

// The three tabs of the catalog share one load, which is the page's: they show the same catalog and each reloads it
// after a change. The queue, the counter and the report load their own data once their tab is open. Only whoever may
// list the catalog asks for it.
const { data: catalogData, refresh: refreshCatalog } = await useAsyncData(
  'admin-orders-catalog',
  async () => {
    return $catalog.isAllowedToList.value ? await $catalog.apiCatalog() : null
  },
)

// a failed reload keeps the catalog shown
const catalog = useLastLoaded<AdminOrderCatalogPayload>(catalogData, {
  items: [],
  bundles: [],
  paymentMethods: [],
})

// The tabs, each with the permission of the route it loads. The queue is the first.
const tabNames = [
  'queue',
  'counter',
  'items',
  'bundles',
  'paymentMethods',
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
    default:
      return $catalog.isAllowedToList.value
  }
}
const tabs = computed(() => tabNames.filter(isAllowed))

const toTabName = (value: unknown): TabName | null => {
  const text: unknown = Array.isArray(value) ? value[0] : value
  return tabNames.find((name) => name === text) ?? null
}

// The tab of the address or of the click. Without one, or with one the viewer may not open, the first tab of the viewer
// opens.
const requestedTab = ref(toTabName(route.query.tab))
watch(
  () => route.query.tab,
  (tab) => {
    requestedTab.value = toTabName(tab)
  },
)
const activeTab = computed<TabName | null>(() => {
  if (requestedTab.value && isAllowed(requestedTab.value)) {
    return requestedTab.value
  }
  return tabs.value[0] ?? null
})
// Only the tabs of the catalog show it: a live update elsewhere doesn't load it, opening one of them loads it again
const isCatalogTab = (tab: TabName | null) =>
  tab === 'items' || tab === 'bundles' || tab === 'paymentMethods'
useLiveUpdates(LiveUpdateTopic.ORDERS, async () => {
  if (isCatalogTab(activeTab.value)) {
    await refreshCatalog()
  }
})
watch(activeTab, (tab, previousTab) => {
  if (isCatalogTab(tab) && !isCatalogTab(previousTab)) {
    void refreshCatalog()
  }
})

const selectTab = (value: unknown) => {
  const tab = toTabName(value)
  if (!tab) {
    return
  }
  requestedTab.value = tab
  // no history entry per tab, the way back leaves the page
  void navigateTo({ query: { ...route.query, tab } }, { replace: true })
}
</script>

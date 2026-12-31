<template>
  <!-- An empty report would read as a party without sales, so a failed first load says so instead. -->
  <LoadFailed v-if="isLoadFailed" :on-retry="refresh" />
  <OrderReportView v-else :report="report" />
</template>

<script lang="ts" setup>
import LoadFailed from '~/components/common/LoadFailed.vue'
import OrderReportView from '~/components/pages/admin/orders/OrderReportView.vue'
import useOrdersAdmin from '~/composables/pages/admin/useOrdersAdmin'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLoadFailed from '~/composables/utils/useLoadFailed'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import type { OrderReportPayload } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'

const $orders = useOrdersAdmin()

const { data, refresh } = await useAsyncData(
  'admin-orders-report',
  async () => {
    return await $orders.apiReport()
  },
)
useLiveUpdates(LiveUpdateTopic.ORDERS, refresh)

const isLoadFailed = useLoadFailed(data)
// a failed reload keeps the report shown
const report = useLastLoaded<OrderReportPayload>(data, {
  itemTotals: [],
  revenue: [],
  discounts: [],
  totalGiven: 0,
  balance: { topUps: 0, payouts: 0, spent: 0, outstanding: 0, debt: 0 },
})
</script>

<template>
  <OrderReportView :report="report" />
</template>

<script lang="ts" setup>
import OrderReportView from '~/components/pages/admin/orders/OrderReportView.vue'
import useOrdersAdmin from '~/composables/pages/admin/useOrdersAdmin'
import useLastLoaded from '~/composables/utils/useLastLoaded'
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

// a failed reload keeps the report shown
const report = useLastLoaded<OrderReportPayload>(data, {
  itemTotals: [],
  revenue: [],
  balance: { topUps: 0, payouts: 0, spent: 0, outstanding: 0, debt: 0 },
})
</script>

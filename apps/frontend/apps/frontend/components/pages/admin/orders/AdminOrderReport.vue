<template>
  <div>
    <!-- bundles are counted as their items: this is what to buy in and to prepare -->
    <section class="mb-8">
      <h2 class="text-h6 mb-2" data-testid="report-quantities-title">
        {{ $t('pages.ordersAdmin.report.quantities') }}
      </h2>
      <VTable data-testid="report-quantities">
        <thead>
          <tr>
            <th scope="col">{{ $t('pages.ordersAdmin.items.name') }}</th>
            <th scope="col" class="text-right">
              {{ $t('pages.orders.status.ordered') }}
            </th>
            <th scope="col" class="text-right">
              {{ $t('pages.orders.status.ready') }}
            </th>
            <th scope="col" class="text-right">
              {{ $t('pages.orders.status.done') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <!-- an item deleted since is still counted and has no id, so the position tells the rows apart -->
          <tr
            v-for="(total, index) in report.itemTotals"
            :key="index"
            data-testid="report-item"
          >
            <td>{{ total.name }}</td>
            <td class="text-right">{{ total.ordered }}</td>
            <td class="text-right">{{ total.ready }}</td>
            <td class="text-right">{{ total.done }}</td>
          </tr>
        </tbody>
      </VTable>
    </section>

    <section class="mb-8">
      <h2 class="text-h6 mb-2" data-testid="report-revenue-title">
        {{ $t('pages.ordersAdmin.report.revenue') }}
      </h2>
      <VTable data-testid="report-revenue">
        <thead>
          <tr>
            <th scope="col">
              {{ $t('pages.ordersAdmin.paymentMethods.name') }}
            </th>
            <th scope="col" class="text-right">
              {{ $t('pages.ordersAdmin.report.orders') }}
            </th>
            <th scope="col" class="text-right">
              {{ $t('pages.ordersAdmin.report.total') }}
            </th>
            <th scope="col" class="text-right">
              {{ $t('pages.ordersAdmin.report.unpaid') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="revenue in report.revenue"
            :key="revenue.paymentMethodId"
            data-testid="report-revenue-row"
          >
            <td>{{ revenue.name }}</td>
            <td class="text-right">{{ revenue.orders }}</td>
            <td class="text-right">
              {{ $n(revenue.total / 100, 'currency') }}
            </td>
            <td class="text-right">
              {{ $n(revenue.unpaidTotal / 100, 'currency') }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="font-weight-bold" data-testid="report-revenue-sum">
            <td>{{ $t('pages.ordersAdmin.report.total') }}</td>
            <td class="text-right">{{ sum.orders }}</td>
            <td class="text-right">{{ $n(sum.total / 100, 'currency') }}</td>
            <td class="text-right">
              {{ $n(sum.unpaidTotal / 100, 'currency') }}
            </td>
          </tr>
        </tfoot>
      </VTable>
    </section>

    <!-- with the cash revenue this reconciles the cash box: what came in as top-ups, went out as payouts, was spent on
    orders without the refunds, and what the attendees still hold -->
    <section>
      <h2 class="text-h6 mb-2" data-testid="report-balance-title">
        {{ $t('pages.ordersAdmin.report.balance') }}
      </h2>
      <VTable data-testid="report-balance">
        <tbody>
          <tr
            v-for="total in balanceTotals"
            :key="total"
            data-testid="report-balance-row"
          >
            <td>{{ $t(`pages.ordersAdmin.report.${total}`) }}</td>
            <td class="text-right">
              {{ $n(report.balance[total] / 100, 'currency') }}
            </td>
          </tr>
        </tbody>
      </VTable>
    </section>
  </div>
</template>

<script lang="ts" setup>
import useOrdersAdmin from '~/composables/pages/admin/useOrdersAdmin'
import useLastLoaded from '~/composables/utils/useLastLoaded'
import useLiveUpdates from '~/composables/utils/useLiveUpdates'
import {
  type BalanceTotals,
  type OrderReportPayload,
} from '@repo/shared/src/api/admin/orders/orderReport.schema'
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
  balance: { topUps: 0, payouts: 0, spent: 0, outstanding: 0 },
})

const balanceTotals: (keyof BalanceTotals)[] = [
  'topUps',
  'payouts',
  'spent',
  'outstanding',
]

// the sum row adds up the payment methods
const sum = computed(() =>
  report.value.revenue.reduce(
    (totals, revenue) => ({
      orders: totals.orders + revenue.orders,
      total: totals.total + revenue.total,
      unpaidTotal: totals.unpaidTotal + revenue.unpaidTotal,
    }),
    { orders: 0, total: 0, unpaidTotal: 0 },
  ),
)
</script>

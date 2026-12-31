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
              {{ $t('pages.ordersAdmin.report.handedOut') }}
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
            <th scope="col" class="text-right">
              {{ $t('pages.ordersAdmin.report.discount') }}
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
            <td class="text-right">
              {{ $n(revenue.discountGiven / 100, 'currency') }}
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
            <td class="text-right">
              {{ $n(sum.discountGiven / 100, 'currency') }}
            </td>
          </tr>
        </tfoot>
      </VTable>
    </section>

    <!-- what each discount took off the list prices, so the organizers see what a happy hour cost -->
    <section v-if="report.discounts.length > 0" class="mb-8">
      <h2 class="text-h6 mb-2" data-testid="report-discounts-title">
        {{ $t('pages.ordersAdmin.report.discounts') }}
      </h2>
      <VTable data-testid="report-discounts">
        <thead>
          <tr>
            <th scope="col">
              {{ $t('pages.ordersAdmin.discounts.name') }}
            </th>
            <th scope="col" class="text-right">
              {{ $t('pages.ordersAdmin.report.units') }}
            </th>
            <th scope="col" class="text-right">
              {{ $t('pages.ordersAdmin.report.given') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <!-- the discounts deleted since share one row without an id, which comes last -->
          <tr
            v-for="discount in report.discounts"
            :key="discount.id ?? 'deleted'"
            data-testid="report-discount-row"
          >
            <td>
              {{
                discount.id === null
                  ? $t('pages.ordersAdmin.report.deletedDiscount')
                  : discount.name
              }}
            </td>
            <td class="text-right">{{ discount.count }}</td>
            <td class="text-right">
              {{ $n(discount.given / 100, 'currency') }}
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="font-weight-bold" data-testid="report-discounts-total">
            <td>{{ $t('pages.ordersAdmin.report.totalGiven') }}</td>
            <td class="text-right">{{ discountUnits }}</td>
            <td class="text-right">
              {{ $n(report.totalGiven / 100, 'currency') }}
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
import type {
  BalanceTotals,
  OrderReportPayload,
} from '@repo/shared/src/api/admin/orders/orderReport.schema'

const props = defineProps<{ report: OrderReportPayload }>()

// A debt comes only from a food run canceled after its host spent the credit, so its row shows only then
const balanceTotals = computed<(keyof BalanceTotals)[]>(() => [
  'topUps',
  'payouts',
  'spent',
  'outstanding',
  ...(props.report.balance.debt === 0 ? [] : ['debt' as const]),
])

// the sum row adds up the payment methods
const sum = computed(() =>
  props.report.revenue.reduce(
    (totals, revenue) => ({
      orders: totals.orders + revenue.orders,
      total: totals.total + revenue.total,
      unpaidTotal: totals.unpaidTotal + revenue.unpaidTotal,
      discountGiven: totals.discountGiven + revenue.discountGiven,
    }),
    { orders: 0, total: 0, unpaidTotal: 0, discountGiven: 0 },
  ),
)

const discountUnits = computed(() =>
  props.report.discounts.reduce((units, discount) => units + discount.count, 0),
)
</script>

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/vue'
import { flushPromises } from '@vue/test-utils'
import type { OrderReportPayload } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import AdminOrderReport from './AdminOrderReport.vue'

const { apiReport } = vi.hoisted(() => ({ apiReport: vi.fn() }))
vi.mock('~/composables/pages/admin/useOrdersAdmin', async (importOriginal) => {
  const { default: useOrdersAdmin } =
    await importOriginal<
      typeof import('~/composables/pages/admin/useOrdersAdmin')
    >()
  return { default: () => ({ ...useOrdersAdmin(), apiReport }) }
})

const noBalance: OrderReportPayload['balance'] = {
  topUps: 0,
  payouts: 0,
  spent: 0,
  outstanding: 0,
  debt: 0,
}

const report: OrderReportPayload = {
  itemTotals: [
    { itemId: 1, name: 'Cola', ordered: 5, ready: 2, done: 7 },
    { itemId: 2, name: 'Chips', ordered: 0, ready: 1, done: 3 },
    { itemId: null, name: 'Pizza', ordered: 1, ready: 0, done: 0 },
  ],
  revenue: [
    {
      paymentMethodId: 1,
      name: 'Bar',
      orders: 4,
      total: 1050,
      unpaidTotal: 250,
      discountGiven: 0,
    },
    {
      paymentMethodId: 2,
      name: 'PayPal',
      orders: 2,
      total: 600,
      unpaidTotal: 600,
      discountGiven: 0,
    },
  ],
  discounts: [],
  totalGiven: 0,
  balance: {
    topUps: 5000,
    payouts: 1000,
    spent: 2500,
    outstanding: 1500,
    debt: 0,
  },
}

const renderReport = () => renderAsyncComponent(AdminOrderReport)

// the cells of a row as text
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent.trim())

describe('AdminOrderReport', () => {
  beforeEach(() => {
    apiReport.mockReset().mockResolvedValue(report)
  })

  it('should load the report', async () => {
    await renderReport()

    expect(apiReport).toHaveBeenCalledOnce()
  })

  describe('the quantities', () => {
    it('should be titled', async () => {
      await renderReport()

      expect(screen.getByTestId('report-quantities-title')).toHaveTextContent(
        'pages.ordersAdmin.report.quantities',
      )
    })

    it('should head the columns with the statuses', async () => {
      await renderReport()

      const table = within(screen.getByTestId('report-quantities'))
      expect(
        table.getAllByRole('columnheader').map((header) => header.textContent),
      ).toEqual([
        'pages.ordersAdmin.items.name',
        'pages.orders.status.ordered',
        'pages.orders.status.ready',
        'pages.ordersAdmin.report.handedOut',
      ])
    })

    it('should show a row for every item with its ordered, ready and done quantity', async () => {
      await renderReport()

      expect(screen.getAllByTestId('report-item').map(cells)).toEqual([
        ['Cola', '5', '2', '7'],
        ['Chips', '0', '1', '3'],
        // an item deleted since is still counted
        ['Pizza', '1', '0', '0'],
      ])
    })

    it('should show no row without items', async () => {
      apiReport.mockResolvedValue({
        itemTotals: [],
        revenue: [],
        discounts: [],
        totalGiven: 0,
        balance: noBalance,
      })

      await renderReport()

      expect(screen.queryAllByTestId('report-item')).toEqual([])
    })
  })

  describe('the revenue', () => {
    it('should be titled', async () => {
      await renderReport()

      expect(screen.getByTestId('report-revenue-title')).toHaveTextContent(
        'pages.ordersAdmin.report.revenue',
      )
    })

    it('should head the columns', async () => {
      await renderReport()

      const table = within(screen.getByTestId('report-revenue'))
      expect(
        table.getAllByRole('columnheader').map((header) => header.textContent),
      ).toEqual([
        'pages.ordersAdmin.paymentMethods.name',
        'pages.ordersAdmin.report.orders',
        'pages.ordersAdmin.report.total',
        'pages.ordersAdmin.report.unpaid',
        'pages.ordersAdmin.report.discount',
      ])
    })

    it('should show a row for every payment method with its orders, total and unpaid total', async () => {
      await renderReport()

      expect(screen.getAllByTestId('report-revenue-row').map(cells)).toEqual([
        ['Bar', '4', 'currency 10.5', 'currency 2.5', 'currency 0'],
        ['PayPal', '2', 'currency 6', 'currency 6', 'currency 0'],
      ])
    })

    it('should end with a sum row of the rows', async () => {
      await renderReport()

      expect(cells(screen.getByTestId('report-revenue-sum'))).toEqual([
        'pages.ordersAdmin.report.total',
        '6',
        'currency 16.5',
        'currency 8.5',
        'currency 0',
      ])
    })

    it('should sum to zero without payment methods', async () => {
      apiReport.mockResolvedValue({
        itemTotals: [],
        revenue: [],
        discounts: [],
        totalGiven: 0,
        balance: noBalance,
      })

      await renderReport()

      expect(cells(screen.getByTestId('report-revenue-sum'))).toEqual([
        'pages.ordersAdmin.report.total',
        '0',
        'currency 0',
        'currency 0',
        'currency 0',
      ])
    })
  })

  describe('the balance', () => {
    it('should be titled', async () => {
      await renderReport()

      expect(screen.getByTestId('report-balance-title')).toHaveTextContent(
        'pages.ordersAdmin.report.balance',
      )
    })

    it('should show what was topped up, paid out, spent and is still held', async () => {
      await renderReport()

      expect(screen.getAllByTestId('report-balance-row').map(cells)).toEqual([
        ['pages.ordersAdmin.report.topUps', 'currency 50'],
        ['pages.ordersAdmin.report.payouts', 'currency 10'],
        ['pages.ordersAdmin.report.spent', 'currency 25'],
        ['pages.ordersAdmin.report.outstanding', 'currency 15'],
      ])
    })

    it('should show zeros without any balance', async () => {
      apiReport.mockResolvedValue({ ...report, balance: noBalance })

      await renderReport()

      expect(
        screen.getAllByTestId('report-balance-row').map((row) => cells(row)[1]),
      ).toEqual(['currency 0', 'currency 0', 'currency 0', 'currency 0'])
    })

    it('should follow a live update', async () => {
      await renderReport()
      apiReport.mockResolvedValue({
        ...report,
        balance: { ...report.balance, outstanding: 3500 },
      })

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(cells(screen.getAllByTestId('report-balance-row')[3])).toEqual([
        'pages.ordersAdmin.report.outstanding',
        'currency 35',
      ])
    })
  })

  describe('refreshing', () => {
    it('should load the report again on a live update of the orders', async () => {
      await renderReport()
      apiReport.mockResolvedValue({
        itemTotals: [
          { itemId: 1, name: 'Cola', ordered: 9, ready: 0, done: 0 },
        ],
        revenue: [],
        discounts: [],
        totalGiven: 0,
        balance: noBalance,
      })

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(apiReport).toHaveBeenCalledTimes(2)
      expect(screen.getAllByTestId('report-item').map(cells)).toEqual([
        ['Cola', '9', '0', '0'],
      ])
    })

    it('should not load the report again on a live update of another topic', async () => {
      await renderReport()

      publishLiveUpdate(LiveUpdateTopic.TOURNAMENTS)
      await flushPromises()

      expect(apiReport).toHaveBeenCalledOnce()
    })

    it('should keep the report shown when a reload fails', async () => {
      await renderReport()
      apiReport.mockResolvedValue(null)

      publishLiveUpdate(LiveUpdateTopic.ORDERS)
      await flushPromises()

      expect(screen.getAllByTestId('report-item')).toHaveLength(3)
      expect(screen.getAllByTestId('report-revenue-row')).toHaveLength(2)
    })

    // empty tables would read as a party without sales
    it('should show the failed load in place of the tables when the first load fails', async () => {
      apiReport.mockResolvedValue(null)

      await renderReport()

      expect(screen.getByTestId('load-failed')).toBeInTheDocument()
      expect(screen.queryByTestId('report-quantities')).not.toBeInTheDocument()
    })

    it('should show the report after a retry', async () => {
      apiReport.mockResolvedValue(null)
      await renderReport()
      apiReport.mockResolvedValue(report)

      await fireEvent.click(screen.getByTestId('load-failed-retry'))
      await flushPromises()

      expect(screen.queryByTestId('load-failed')).not.toBeInTheDocument()
      expect(screen.getAllByTestId('report-item')).toHaveLength(3)
    })
  })
})

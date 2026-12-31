// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { OrderReportPayload } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderReportView from './OrderReportView.vue'

const report: OrderReportPayload = {
  itemTotals: [
    { itemId: 1, name: 'Cola', ordered: 5, ready: 2, done: 7 },
    // An item deleted since is still counted, without an id.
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

// the cells of a row as text
const cells = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent.trim())

describe('OrderReportView', () => {
  it('should list the quantities of every item, a deleted one included', () => {
    renderComponent(OrderReportView, { props: { report } })

    expect(screen.getAllByTestId('report-item').map(cells)).toEqual([
      ['Cola', '5', '2', '7'],
      ['Pizza', '1', '0', '0'],
    ])
  })

  it('should list the revenue of each payment method and add them up', () => {
    renderComponent(OrderReportView, { props: { report } })

    expect(screen.getAllByTestId('report-revenue-row').map(cells)).toEqual([
      ['Bar', '4', 'currency 10.5', 'currency 2.5', 'currency 0'],
      ['PayPal', '2', 'currency 6', 'currency 6', 'currency 0'],
    ])
    expect(cells(screen.getByTestId('report-revenue-sum'))).toEqual([
      'pages.ordersAdmin.report.total',
      '6',
      'currency 16.5',
      'currency 8.5',
      'currency 0',
    ])
  })

  it('shows the discount column and the totals', () => {
    renderComponent(OrderReportView, {
      props: {
        report: {
          ...report,
          revenue: [
            { ...report.revenue[0], discountGiven: 150 },
            { ...report.revenue[1], discountGiven: 50 },
          ],
          discounts: [
            { id: 5, name: 'Happy hour', count: 3, given: 150 },
            // a discount deleted since keeps its sales, without an id and a name
            { id: null, name: '', count: 1, given: 50 },
          ],
          totalGiven: 200,
        },
      },
    })

    const revenue = within(screen.getByTestId('report-revenue'))
    expect(
      revenue.getAllByRole('columnheader').map((header) => header.textContent),
    ).toEqual([
      'pages.ordersAdmin.paymentMethods.name',
      'pages.ordersAdmin.report.orders',
      'pages.ordersAdmin.report.total',
      'pages.ordersAdmin.report.unpaid',
      'pages.ordersAdmin.report.discount',
    ])
    expect(screen.getAllByTestId('report-revenue-row').map(cells)).toEqual([
      ['Bar', '4', 'currency 10.5', 'currency 2.5', 'currency 1.5'],
      ['PayPal', '2', 'currency 6', 'currency 6', 'currency 0.5'],
    ])
    expect(cells(screen.getByTestId('report-revenue-sum'))).toEqual([
      'pages.ordersAdmin.report.total',
      '6',
      'currency 16.5',
      'currency 8.5',
      'currency 2',
    ])
    expect(screen.getAllByTestId('report-discount-row').map(cells)).toEqual([
      ['Happy hour', '3', 'currency 1.5'],
      ['pages.ordersAdmin.report.deletedDiscount', '1', 'currency 0.5'],
    ])
    expect(cells(screen.getByTestId('report-discounts-total'))).toEqual([
      'pages.ordersAdmin.report.totalGiven',
      '4',
      'currency 2',
    ])
  })

  it('should leave out the discounts without one', () => {
    renderComponent(OrderReportView, { props: { report } })

    expect(screen.queryByTestId('report-discounts')).not.toBeInTheDocument()
  })

  it('should show the balance totals in the order of the cash box', () => {
    renderComponent(OrderReportView, { props: { report } })

    expect(screen.getAllByTestId('report-balance-row').map(cells)).toEqual([
      ['pages.ordersAdmin.report.topUps', 'currency 50'],
      ['pages.ordersAdmin.report.payouts', 'currency 10'],
      ['pages.ordersAdmin.report.spent', 'currency 25'],
      ['pages.ordersAdmin.report.outstanding', 'currency 15'],
    ])
  })

  // A debt comes only from a food run canceled after its host spent the credit, so the row shows only then
  it('should show what the users below 0 owe after what the others hold', () => {
    renderComponent(OrderReportView, {
      props: {
        report: { ...report, balance: { ...report.balance, debt: 2200 } },
      },
    })

    expect(screen.getAllByTestId('report-balance-row').map(cells)).toEqual([
      ['pages.ordersAdmin.report.topUps', 'currency 50'],
      ['pages.ordersAdmin.report.payouts', 'currency 10'],
      ['pages.ordersAdmin.report.spent', 'currency 25'],
      ['pages.ordersAdmin.report.outstanding', 'currency 15'],
      ['pages.ordersAdmin.report.debt', 'currency 22'],
    ])
  })

  it('should sum to zero without any payment method', () => {
    renderComponent(OrderReportView, {
      props: { report: { ...report, itemTotals: [], revenue: [] } },
    })

    expect(screen.queryByTestId('report-item')).not.toBeInTheDocument()
    expect(cells(screen.getByTestId('report-revenue-sum'))).toEqual([
      'pages.ordersAdmin.report.total',
      '0',
      'currency 0',
      'currency 0',
      'currency 0',
    ])
  })
})

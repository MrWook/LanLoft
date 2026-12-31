import { describe, expect, it, vi } from 'vitest'
import type { OrderReportPayload } from '@repo/shared/src/api/admin/orders/orderReport.schema'
import BalanceRepository from '../../../db/repository/Balance'
import OrdersRepository from '../../../db/repository/Orders'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import reportRoute from './report.route'

const balance: OrderReportPayload['balance'] = {
  topUps: 5000,
  payouts: 1000,
  spent: 2500,
  outstanding: 1500,
  debt: 0,
}

const report: Omit<OrderReportPayload, 'balance'> = {
  itemTotals: [
    { itemId: 1, name: 'Cola', ordered: 2, ready: 1, done: 5 },
    { itemId: null, name: 'Pizza', ordered: 0, ready: 0, done: 3 },
  ],
  revenue: [
    {
      paymentMethodId: 1,
      name: 'Bar',
      orders: 4,
      total: 2000,
      unpaidTotal: 500,
      discountGiven: 300,
    },
  ],
  // a deleted discount's row has no id and no name
  discounts: [
    { id: 3, name: 'Happy Hour', count: 4, given: 200 },
    { id: null, name: '', count: 1, given: 100 },
  ],
  totalGiven: 300,
}

describe('GET /admin/orders/report', () => {
  it('should need a permission and publish no topic', async () => {
    // Fastify also registers a HEAD route for a GET one
    expect(await routeConfigsOf(reportRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'ordersAdminReport', isPermissionNeeded: true },
    })
  })

  it('should answer the report with the balance totals', async () => {
    const reportMock = vi
      .spyOn(OrdersRepository.prototype, 'report')
      .mockResolvedValue(report)
    const totalsMock = vi
      .spyOn(BalanceRepository.prototype, 'totals')
      .mockResolvedValue(balance)

    const response = await injectAs(reportRoute, {
      method: 'GET',
      url: '/tournaments/report',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ ...report, balance })
    expect(reportMock).toHaveBeenCalledOnce()
    expect(totalsMock).toHaveBeenCalledOnce()
  })
})

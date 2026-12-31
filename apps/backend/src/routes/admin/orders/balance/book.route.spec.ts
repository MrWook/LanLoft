import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { BalanceTransactionKind } from '@repo/shared/src/api/general/orders/orderTypes'
import BalanceRepository from '../../../../db/repository/Balance'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import OrderError from '../../../../services/orders/OrderError'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import bookRoute from './book.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const book = async (
  payload: object = { kind: 'topUp', amount: 1500 },
  url = '/tournaments/5/transactions',
  prepare?: Parameters<typeof injectAs>[4],
) =>
  await injectAs(
    bookRoute,
    { method: 'POST', url, payload },
    { ...ATTENDEE, userId: 9 },
    undefined,
    prepare,
  )

describe('POST /admin/orders/balance/:userId/transactions', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(bookRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'ordersBalanceEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it.each([
    ['topUp', BalanceTransactionKind.TOP_UP],
    ['payout', BalanceTransactionKind.PAYOUT],
  ])('should book a %s as the staff user who asks', async (kind, expected) => {
    const bookMock = vi
      .spyOn(BalanceRepository.prototype, 'book')
      .mockResolvedValue(1750)

    const response = await book({ kind, amount: 500 })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ balance: 1750 })
    expect(bookMock).toHaveBeenCalledExactlyOnceWith(
      5,
      expected,
      500,
      9,
      expect.any(Date),
    )
  })

  it.each([
    ['topUp', 500, 1500, { from: 1000, to: 1500 }],
    ['payout', 300, 700, { from: 1000, to: 700 }],
  ])(
    'audits the balance from and to of a %s',
    async (kind, amount, balance, expected) => {
      vi.spyOn(BalanceRepository.prototype, 'book').mockResolvedValue(balance)
      const { audits, prepare } = captureAudits()

      const response = await book({ kind, amount }, undefined, prepare)

      expect(response.statusCode).toBe(200)
      expect(audits[0]?.change).toEqual({ balance: expected })
    },
  )

  it.each([1, 50000])('should accept the amount %d', async (amount) => {
    const bookMock = vi
      .spyOn(BalanceRepository.prototype, 'book')
      .mockResolvedValue(amount)

    const response = await book({ kind: 'topUp', amount })

    expect(response.statusCode).toBe(200)
    expect(bookMock).toHaveBeenCalledOnce()
  })

  it.each([
    ['an amount of 0', { kind: 'topUp', amount: 0 }],
    ['an amount of 50001', { kind: 'topUp', amount: 50001 }],
    ['a negative amount', { kind: 'payout', amount: -100 }],
    ['an amount that is no integer', { kind: 'topUp', amount: 1.5 }],
    // only a top-up and a payout are booked by hand
    ['the kind payment', { kind: 'payment', amount: 100 }],
    ['the kind refund', { kind: 'refund', amount: 100 }],
    ['no kind', { amount: 100 }],
    ['no amount', { kind: 'topUp' }],
  ])('should reject %s', async (_name, payload) => {
    const bookMock = vi.spyOn(BalanceRepository.prototype, 'book')

    const response = await book(payload)

    expect(response.statusCode).toBe(400)
    expect(bookMock).not.toHaveBeenCalled()
  })

  it.each([
    [ErrorCodes.orderBalanceInsufficient, 400],
    [ErrorCodes.notFound, 404],
  ])(
    'should answer with the code %s the repository refuses with',
    async (code, statusCode) => {
      vi.spyOn(BalanceRepository.prototype, 'book').mockRejectedValue(
        new OrderError(code),
      )

      const response = await book({ kind: 'payout', amount: 500 })

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should reject a non-numeric user id', async () => {
    const bookMock = vi.spyOn(BalanceRepository.prototype, 'book')

    const response = await book(undefined, '/tournaments/abc/transactions')

    expect(response.statusCode).toBe(400)
    expect(bookMock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const bookMock = vi.spyOn(BalanceRepository.prototype, 'book')

    const response = await injectAs(
      bookRoute,
      {
        method: 'POST',
        url: '/tournaments/5/transactions',
        payload: { kind: 'topUp', amount: 500 },
      },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(bookMock).not.toHaveBeenCalled()
  })
})

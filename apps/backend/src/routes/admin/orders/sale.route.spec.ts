import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import OrdersRepository from '../../../db/repository/Orders'
import SettingsRepository from '../../../db/repository/Settings'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import OrderError from '../../../services/orders/OrderError'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import saleRoute from './sale.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const line = { kind: OrderLineKind.ITEM, id: 3, quantity: 2 }
const payload = { paymentMethodId: 1, lines: [line] }

const sell = async (
  body: object = payload,
  prepare?: Parameters<typeof injectAs>[4],
) =>
  await injectAs(
    saleRoute,
    { method: 'POST', url: '/tournaments/sales', payload: body },
    { ...ATTENDEE, userId: 9 },
    undefined,
    prepare,
  )

describe('POST /admin/orders/sales', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(saleRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'ordersAdminSell',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should sell as the staff user who asks and answer the order with the balance', async () => {
    const sellMock = vi
      .spyOn(OrdersRepository.prototype, 'sell')
      .mockResolvedValue({
        id: 12,
        balance: 350,
        isCharged: true,
        lowStock: [],
      })

    const response = await sell({ ...payload, cardUid: 'a1:b2:c3:d4' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 12, balance: 350 })
    expect(sellMock).toHaveBeenCalledExactlyOnceWith(
      9,
      {
        paymentMethodId: 1,
        lines: [{ kind: 'item', id: 3, quantity: 2 }],
        cardUid: 'a1:b2:c3:d4',
      },
      expect.any(Date),
    )
  })

  it('audits the charged balance', async () => {
    vi.spyOn(OrdersRepository.prototype, 'sell').mockResolvedValue({
      id: 12,
      balance: 350,
      isCharged: true,
      lowStock: [],
    })
    const { audits, prepare } = captureAudits()

    const response = await sell({ ...payload, cardUid: 'a1:b2:c3:d4' }, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]?.change).toEqual({ balance: { to: 350 } })
  })

  it('audits no balance for a cash sale', async () => {
    vi.spyOn(OrdersRepository.prototype, 'sell').mockResolvedValue({
      id: 12,
      balance: null,
      isCharged: false,
      lowStock: [],
    })
    const { audits, prepare } = captureAudits()

    const response = await sell(payload, prepare)

    expect(response.statusCode).toBe(200)
    expect(audits[0]?.change).toBeUndefined()
  })

  it('audits no balance for a card sale paid another way', async () => {
    vi.spyOn(OrdersRepository.prototype, 'sell').mockResolvedValue({
      id: 12,
      balance: 700,
      isCharged: false,
      lowStock: [],
    })
    const { audits, prepare } = captureAudits()

    const response = await sell({ ...payload, cardUid: 'a1:b2:c3:d4' }, prepare)

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 12, balance: 700 })
    expect(audits[0]?.change).toBeUndefined()
  })

  it('should answer a null balance for a sale without a card', async () => {
    const sellMock = vi
      .spyOn(OrdersRepository.prototype, 'sell')
      .mockResolvedValue({
        id: 12,
        balance: null,
        isCharged: false,
        lowStock: [],
      })

    const response = await sell()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 12, balance: null })
    expect(sellMock.mock.calls[0][1]).toStrictEqual(payload)
  })

  it('should notify the staff of an item that fell below its minimum', async () => {
    vi.spyOn(OrdersRepository.prototype, 'sell').mockResolvedValue({
      id: 12,
      balance: null,
      isCharged: false,
      lowStock: [{ id: 3, name: 'Cola', stock: 9 }],
    })
    vi.spyOn(
      UsersRepository.prototype,
      'findActiveIdsByGroupNames',
    ).mockResolvedValue([4, 5])
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)

    const response = await sell()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [4, 5],
      NotificationKey.STOCK_LOW,
      { name: 'Cola', stock: '9' },
    )
  })

  it('should leave a price sent with a line out of the sale', async () => {
    const sellMock = vi
      .spyOn(OrdersRepository.prototype, 'sell')
      .mockResolvedValue({
        id: 12,
        balance: null,
        isCharged: false,
        lowStock: [],
      })

    const response = await sell({ ...payload, lines: [{ ...line, price: 1 }] })

    expect(response.statusCode).toBe(200)
    expect(sellMock.mock.calls[0][1].lines).toStrictEqual([
      { kind: 'item', id: 3, quantity: 2 },
    ])
  })

  it.each([
    ['no lines', { ...payload, lines: [] }],
    ['31 lines', { ...payload, lines: Array.from({ length: 31 }, () => line) }],
    ['a quantity of 0', { ...payload, lines: [{ ...line, quantity: 0 }] }],
    ['no payment method', { ...payload, paymentMethodId: undefined }],
    ['an empty card uid', { ...payload, cardUid: '' }],
  ])('should reject %s', async (_name, body) => {
    const sellMock = vi.spyOn(OrdersRepository.prototype, 'sell')

    const response = await sell(body)

    expect(response.statusCode).toBe(400)
    expect(sellMock).not.toHaveBeenCalled()
  })

  it.each([
    // a balance sale without a card
    ErrorCodes.orderCardUnknown,
    ErrorCodes.orderCardInvalid,
    ErrorCodes.orderBalanceInsufficient,
    ErrorCodes.orderOutOfStock,
    ErrorCodes.orderPaymentMethodUnavailable,
  ])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(OrdersRepository.prototype, 'sell').mockRejectedValue(
        new OrderError(code),
      )

      const response = await sell()

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('sells while closed', async () => {
    const findAllMock = vi
      .spyOn(SettingsRepository.prototype, 'findAll')
      .mockResolvedValue([{ name: 'shopClosed', value: 'true' }])
    vi.spyOn(OrdersRepository.prototype, 'sell').mockResolvedValue({
      id: 12,
      balance: null,
      isCharged: false,
      lowStock: [],
    })

    const response = await sell()

    expect(response.statusCode).toBe(200)
    expect(findAllMock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const sellMock = vi.spyOn(OrdersRepository.prototype, 'sell')

    const response = await injectAs(
      saleRoute,
      { method: 'POST', url: '/tournaments/sales', payload },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(sellMock).not.toHaveBeenCalled()
  })
})

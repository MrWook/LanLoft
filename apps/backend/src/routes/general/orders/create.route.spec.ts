import { beforeEach, describe, expect, it, vi } from 'vitest'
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
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import createRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const line = { kind: OrderLineKind.ITEM, id: 3, quantity: 2 }
const payload = {
  paymentMethodId: 1,
  note: 'ohne Zwiebeln',
  lines: [line],
  expectedPrices: { 'item:3': 250 },
}

const create = async (body: object = payload) =>
  await injectAs(createRoute, {
    method: 'POST',
    url: '/tournaments',
    payload: body,
  })

const stubSettings = (settings: Record<string, string>) =>
  vi
    .spyOn(SettingsRepository.prototype, 'findAll')
    .mockResolvedValue(
      Object.entries(settings).map(([name, value]) => ({ name, value })),
    )

describe('POST /general/orders', () => {
  beforeEach(() => {
    stubSettings({})
  })

  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'ordersCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should place the order for the user with a trimmed note', async () => {
    const placeMock = vi
      .spyOn(OrdersRepository.prototype, 'place')
      .mockResolvedValue({ id: 9, lowStock: [] })

    const response = await create({ ...payload, note: '  ohne Zwiebeln ' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(placeMock).toHaveBeenCalledExactlyOnceWith(
      ATTENDEE.userId,
      {
        paymentMethodId: 1,
        note: 'ohne Zwiebeln',
        lines: [{ kind: 'item', id: 3, quantity: 2 }],
        expectedPrices: { 'item:3': 250 },
      },
      expect.any(Date),
      'Europe/Berlin',
    )
  })

  it('should notify the staff of an item that fell below its minimum', async () => {
    vi.spyOn(OrdersRepository.prototype, 'place').mockResolvedValue({
      id: 9,
      lowStock: [{ id: 3, name: 'Cola', stock: 9 }],
    })
    vi.spyOn(
      UsersRepository.prototype,
      'findActiveIdsByGroupNames',
    ).mockResolvedValue([4, 5])
    const notifyMock = vi
      .spyOn(Notifier.prototype, 'notify')
      .mockResolvedValue(true)

    const response = await create()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [4, 5],
      NotificationKey.STOCK_LOW,
      { name: 'Cola', stock: '9' },
    )
  })

  it('should notify nobody when the order falls short of the stock', async () => {
    vi.spyOn(OrdersRepository.prototype, 'place').mockRejectedValue(
      new OrderError(ErrorCodes.orderOutOfStock),
    )
    const notifyMock = vi.spyOn(Notifier.prototype, 'notify')

    const response = await create()

    expect(response.statusCode).toBe(400)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should leave a price sent with a line out of the order', async () => {
    const placeMock = vi
      .spyOn(OrdersRepository.prototype, 'place')
      .mockResolvedValue({ id: 9, lowStock: [] })

    const response = await create({
      ...payload,
      lines: [
        { ...line, price: 1 },
        { kind: OrderLineKind.BUNDLE, id: 4, quantity: 1, price: 1 },
      ],
    })

    expect(response.statusCode).toBe(200)
    expect(placeMock.mock.calls[0][1].lines).toStrictEqual([
      { kind: 'item', id: 3, quantity: 2 },
      { kind: 'bundle', id: 4, quantity: 1 },
    ])
  })

  it.each([
    ['no lines', { ...payload, lines: [] }],
    ['31 lines', { ...payload, lines: Array.from({ length: 31 }, () => line) }],
    ['a quantity of 0', { ...payload, lines: [{ ...line, quantity: 0 }] }],
    ['a quantity of 21', { ...payload, lines: [{ ...line, quantity: 21 }] }],
    ['an unknown kind', { ...payload, lines: [{ ...line, kind: 'drink' }] }],
    ['no payment method', { ...payload, paymentMethodId: undefined }],
    ['a note that is too long', { ...payload, note: 'x'.repeat(192) }],
    ['no expected prices', { ...payload, expectedPrices: undefined }],
    [
      'a negative expected price',
      { ...payload, expectedPrices: { 'item:3': -1 } },
    ],
  ])('should reject %s', async (_name, body) => {
    const placeMock = vi.spyOn(OrdersRepository.prototype, 'place')

    const response = await create(body)

    expect(response.statusCode).toBe(400)
    expect(placeMock).not.toHaveBeenCalled()
  })

  it('should accept 30 lines and a quantity of 20', async () => {
    const placeMock = vi
      .spyOn(OrdersRepository.prototype, 'place')
      .mockResolvedValue({ id: 9, lowStock: [] })

    const response = await create({
      ...payload,
      lines: Array.from({ length: 30 }, () => ({ ...line, quantity: 20 })),
    })

    expect(response.statusCode).toBe(200)
    expect(placeMock).toHaveBeenCalledOnce()
  })

  it.each([
    ErrorCodes.orderOutOfStock,
    ErrorCodes.orderItemUnavailable,
    ErrorCodes.orderPaymentMethodUnavailable,
  ])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(OrdersRepository.prototype, 'place').mockRejectedValue(
        new OrderError(code),
      )

      const response = await create()

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('refuses an order with a changed price with 409', async () => {
    vi.spyOn(OrdersRepository.prototype, 'place').mockRejectedValue(
      new OrderError(ErrorCodes.orderPriceChanged),
    )

    const response = await create()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.orderPriceChanged)
  })

  it('prices the order in the time zone of the party', async () => {
    stubSettings({ timeZone: 'America/New_York' })
    const placeMock = vi
      .spyOn(OrdersRepository.prototype, 'place')
      .mockResolvedValue({ id: 9, lowStock: [] })

    await create()

    expect(placeMock.mock.calls[0][3]).toBe('America/New_York')
  })

  it('refuses an order while closed with 409 shopClosed', async () => {
    stubSettings({ shopClosed: 'true', shopClosedReason: 'Fryer broken' })
    const placeMock = vi.spyOn(OrdersRepository.prototype, 'place')

    const response = await create()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.shopClosed)
    expect(placeMock).not.toHaveBeenCalled()
  })

  it('refuses an order outside the opening hours', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-20T15:00:00.000Z'))
    stubSettings({ shopOpeningHours: '10:00-12:00', timeZone: 'UTC' })
    const placeMock = vi.spyOn(OrdersRepository.prototype, 'place')

    const response = await create()
    vi.useRealTimers()

    expect(response.statusCode).toBe(409)
    expect(placeMock).not.toHaveBeenCalled()
  })

  it('should answer 401 without a user', async () => {
    const placeMock = vi.spyOn(OrdersRepository.prototype, 'place')

    const response = await injectAs(
      createRoute,
      { method: 'POST', url: '/tournaments', payload },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(placeMock).not.toHaveBeenCalled()
  })
})

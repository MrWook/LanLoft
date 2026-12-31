import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import BalanceRepository from '../../../../db/repository/Balance'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import OrderError from '../../../../services/orders/OrderError'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import linkCardRoute from './linkCard.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const link = async (
  payload: object = { uid: 'a1:b2:c3:d4' },
  url = '/tournaments/5/card',
) => await injectAs(linkCardRoute, { method: 'PUT', url, payload })

describe('PUT /admin/orders/balance/:userId/card', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(linkCardRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'ordersBalanceEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should link the card to the user', async () => {
    const linkCardMock = vi
      .spyOn(BalanceRepository.prototype, 'linkCard')
      .mockResolvedValue()

    const response = await link()

    expect(response.statusCode).toBe(200)
    expect(linkCardMock).toHaveBeenCalledExactlyOnceWith(
      5,
      'a1:b2:c3:d4',
      expect.any(Date),
    )
  })

  it.each([
    [ErrorCodes.orderCardTaken, 400],
    [ErrorCodes.orderCardInvalid, 400],
    [ErrorCodes.notFound, 404],
  ])(
    'should answer with the code %s the repository refuses with',
    async (code, statusCode) => {
      vi.spyOn(BalanceRepository.prototype, 'linkCard').mockRejectedValue(
        new OrderError(code),
      )

      const response = await link()

      expect(response.statusCode).toBe(statusCode)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it.each([
    ['no uid', {}],
    ['an empty uid', { uid: '' }],
    ['a uid that is no string', { uid: { value: 1 } }],
  ])('should reject %s', async (_name, payload) => {
    const linkCardMock = vi.spyOn(BalanceRepository.prototype, 'linkCard')

    const response = await link(payload)

    expect(response.statusCode).toBe(400)
    expect(linkCardMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric user id', async () => {
    const linkCardMock = vi.spyOn(BalanceRepository.prototype, 'linkCard')

    const response = await link(undefined, '/tournaments/abc/card')

    expect(response.statusCode).toBe(400)
    expect(linkCardMock).not.toHaveBeenCalled()
  })
})

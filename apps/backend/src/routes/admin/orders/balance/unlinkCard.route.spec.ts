import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import BalanceRepository from '../../../../db/repository/Balance'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import unlinkCardRoute from './unlinkCard.route'

const unlink = async (url = '/tournaments/5/card') =>
  await injectAs(unlinkCardRoute, { method: 'DELETE', url })

describe('DELETE /admin/orders/balance/:userId/card', () => {
  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(unlinkCardRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'ordersBalanceEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should unlink the card of the user', async () => {
    const unlinkCardMock = vi
      .spyOn(BalanceRepository.prototype, 'unlinkCard')
      .mockResolvedValue(true)

    const response = await unlink()

    expect(response.statusCode).toBe(200)
    expect(unlinkCardMock).toHaveBeenCalledExactlyOnceWith(5)
  })

  it('should answer 404 for a user without a card', async () => {
    vi.spyOn(BalanceRepository.prototype, 'unlinkCard').mockResolvedValue(false)

    const response = await unlink()

    expect(response.statusCode).toBe(404)
  })

  it('should reject a non-numeric user id', async () => {
    const unlinkCardMock = vi.spyOn(BalanceRepository.prototype, 'unlinkCard')

    const response = await unlink('/tournaments/abc/card')

    expect(response.statusCode).toBe(400)
    expect(unlinkCardMock).not.toHaveBeenCalled()
  })
})

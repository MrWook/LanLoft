import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import DiscountsRepository from '../../../../db/repository/Discounts'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import removeRoute from './remove.route'

const remove = async (url = '/tournaments/5') =>
  await injectAs(removeRoute, { method: 'DELETE', url })

describe('DELETE /admin/orders/discounts/:id', () => {
  it('publishes ORDERS on a change', async () => {
    expect(await routeConfigsOf(removeRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'ordersCatalogEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('removes the discount', async () => {
    const removeMock = vi
      .spyOn(DiscountsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(5)
  })

  it('answers 404 discountNotFound for an unknown discount', async () => {
    vi.spyOn(DiscountsRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await remove()

    expect(response.statusCode).toBe(404)
    expect(response.json<{ code: string }>().code).toBe('discountNotFound')
  })
})

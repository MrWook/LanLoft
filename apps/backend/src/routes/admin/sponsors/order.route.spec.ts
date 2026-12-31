import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import orderRoute from './order.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const put = async (payload: object) => {
  const app = await setupFastify()
  app.register(orderRoute, { prefix: '/admin/sponsors' })
  return await app.inject({
    method: 'PUT',
    url: '/admin/sponsors/order',
    payload,
  })
}

describe('PUT /admin/sponsors/order', () => {
  it('should need the edit permission and publish the sponsors topic', async () => {
    expect(await routeConfigsOf(orderRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'sponsorsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
        },
      },
    ])
  })

  it('should set the order', async () => {
    const reorderMock = vi
      .spyOn(SponsorsRepository.prototype, 'reorder')
      .mockResolvedValue('reordered')

    const response = await put({ ids: [3, 1, 2] })

    expect(response.statusCode).toBe(200)
    expect(reorderMock).toHaveBeenCalledWith([3, 1, 2])
  })

  it('should answer 400 sponsorOrderMismatch for a list that misses or adds a sponsor', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'reorder').mockResolvedValue(
      'mismatch',
    )

    const response = await put({ ids: [3, 1] })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.sponsorOrderMismatch,
    )
  })

  it('should refuse ids that are no numbers', async () => {
    const reorderMock = vi.spyOn(SponsorsRepository.prototype, 'reorder')

    expect((await put({ ids: ['a'] })).statusCode).toBe(400)
    expect(reorderMock).not.toHaveBeenCalled()
  })
})

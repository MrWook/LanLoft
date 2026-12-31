import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ListsRepository from '../../../db/repository/List'
import { ListTypes } from '../../../db/schema/independent/list'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import orderRoute from './order.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const put = async (payload: object) => {
  const app = await setupFastify()
  app.register(orderRoute, { prefix: '/general/rules' })
  return await app.inject({
    method: 'PUT',
    url: '/general/rules/order',
    payload,
  })
}

describe('PUT /general/rules/order', () => {
  it('should need the edit permission and publish the rules topic', async () => {
    expect(await routeConfigsOf(orderRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'rulesEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.RULES],
        },
      },
    ])
  })

  it('should set the order of the rules of the language', async () => {
    const reorderMock = vi
      .spyOn(ListsRepository.prototype, 'reorder')
      .mockResolvedValue('reordered')

    const response = await put({ language: 'en', ids: [3, 1, 2] })

    expect(response.statusCode).toBe(200)
    expect(reorderMock).toHaveBeenCalledWith('en', ListTypes.RULE, [3, 1, 2])
  })

  it('should answer 400 ruleOrderMismatch for a list that misses or adds a rule', async () => {
    vi.spyOn(ListsRepository.prototype, 'reorder').mockResolvedValue('mismatch')

    const response = await put({ language: 'de', ids: [3, 1] })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.ruleOrderMismatch)
  })

  it.each([
    ['ids that are no numbers', { language: 'de', ids: ['a'] }],
    ['an unknown language', { language: 'fr', ids: [1] }],
    ['a body without a language', { ids: [1] }],
  ])('should refuse %s', async (_name, payload) => {
    const reorderMock = vi.spyOn(ListsRepository.prototype, 'reorder')

    expect((await put(payload)).statusCode).toBe(400)
    expect(reorderMock).not.toHaveBeenCalled()
  })
})

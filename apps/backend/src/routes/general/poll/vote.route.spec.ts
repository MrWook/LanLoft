import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import PollRepository, { type PollDetails } from '../../../db/repository/Poll'
import setupFastify from '../../../../tests/setup/setupFastify'
import votePollRoute from './vote.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async () => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
      exp: new Date(),
    }
  })
  app.register(votePollRoute, { prefix: '/poll' })
  return app
}

const poll: PollDetails = {
  id: 3,
  title: 'Next game',
  description: 'Pick one',
  expires: new Date('2019-11-22T14:00:00.000Z'),
  createdAt: new Date('2019-11-22T12:00:00.000Z'),
  multiSelect: false,
  items: [
    { id: 7, pollId: 3, name: 'Quake' },
    { id: 8, pollId: 3, name: 'Unreal' },
  ],
  voters: 0,
}

const vote = async (itemIds: number[], url = '/poll/3/vote') => {
  const app = await setupApp()
  return await app.inject({ method: 'POST', url, payload: { itemIds } })
}

describe('POST /general/poll/:id/vote', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // pollVote is the permission the seed grants to the user group
  it('should need a permission and publish the polls topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(votePollRoute, { prefix: '/poll' })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'pollVote',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.POLLS],
        },
      },
    ])
  })

  it('should store the vote of the logged in user', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    const voteMock = vi
      .spyOn(PollRepository.prototype, 'vote')
      .mockResolvedValue('voted')

    const response = await vote([8])

    expect(response.statusCode).toBe(200)
    expect(voteMock).toHaveBeenCalledWith(3, 5, [8], expect.any(Date))
  })

  it('should store several items of a multiple choice poll', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue({
      ...poll,
      multiSelect: true,
    })
    const voteMock = vi
      .spyOn(PollRepository.prototype, 'vote')
      .mockResolvedValue('voted')

    const response = await vote([7, 8])

    expect(response.statusCode).toBe(200)
    expect(voteMock).toHaveBeenCalledWith(3, 5, [7, 8], expect.any(Date))
  })

  it('should refuse a second vote', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    vi.spyOn(PollRepository.prototype, 'vote').mockResolvedValue('alreadyVoted')

    const response = await vote([8])

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('pollAlreadyVoted')
  })

  it('should refuse a vote when the poll was closed meanwhile', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    vi.spyOn(PollRepository.prototype, 'vote').mockResolvedValue('expired')

    const response = await vote([8])

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('pollExpired')
  })

  it('should refuse a vote for an item that was removed meanwhile', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    vi.spyOn(PollRepository.prototype, 'vote').mockResolvedValue('itemsInvalid')

    const response = await vote([8])

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('paramsInvalid')
  })

  it('should answer userNotFound when the voter was deleted meanwhile', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    vi.spyOn(PollRepository.prototype, 'vote').mockResolvedValue('userMissing')

    const response = await vote([8])

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('userNotFound')
  })

  it('should answer 404 when the poll was removed meanwhile', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    vi.spyOn(PollRepository.prototype, 'vote').mockResolvedValue('notFound')

    const response = await vote([8])

    expect(response.statusCode).toBe(404)
  })

  it('should refuse a vote once the poll expired', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue({
      ...poll,
      expires: new Date('2019-11-22T13:00:00.000Z'),
    })
    const voteMock = vi.spyOn(PollRepository.prototype, 'vote')

    const response = await vote([8])

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('pollExpired')
    expect(voteMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown poll', async () => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(null)
    const voteMock = vi.spyOn(PollRepository.prototype, 'vote')

    const response = await vote([8])

    expect(response.statusCode).toBe(404)
    expect(voteMock).not.toHaveBeenCalled()
  })

  it.each([
    ['several items of a single choice poll', [7, 8]],
    ['an item of another poll', [99]],
  ])('should reject %s', async (_name, itemIds) => {
    vi.spyOn(PollRepository.prototype, 'findDetails').mockResolvedValue(poll)
    const voteMock = vi.spyOn(PollRepository.prototype, 'vote')

    const response = await vote(itemIds)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('paramsInvalid')
    expect(voteMock).not.toHaveBeenCalled()
  })

  it.each([
    ['no item', []],
    ['the same item twice', [7, 7]],
  ])('should reject %s before looking up the poll', async (_name, itemIds) => {
    const findDetailsMock = vi.spyOn(PollRepository.prototype, 'findDetails')

    const response = await vote(itemIds)

    expect(response.statusCode).toBe(400)
    expect(findDetailsMock).not.toHaveBeenCalled()
  })
})

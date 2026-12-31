import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import PollRepository, {
  type PollWithResults,
} from '../../../db/repository/Poll'
import UsersRepository from '../../../db/repository/Users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import listPollRoute from './list.route'
import type { ListPollsPayloadSchema } from '@repo/shared/src/api/general/poll/listPolls.schema'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(listPollRoute, { prefix: '/poll' })
  await app.ready()
  return app
}

const openPoll: PollWithResults = {
  id: 3,
  title: 'Next game',
  description: 'Pick one',
  expires: new Date('2019-11-22T14:00:00.000Z'),
  createdAt: new Date('2019-11-22T12:00:00.000Z'),
  multiSelect: false,
  items: [
    { id: 7, name: 'Quake', votes: 2 },
    { id: 8, name: 'Unreal', votes: 1 },
  ],
  voters: 3,
  ownVotes: [],
}

describe('GET /general/poll', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2019-11-22T13:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should be public', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(listPollRoute, { prefix: '/poll' })

    expect(routes).toContainEqual({
      method: 'GET',
      config: { name: 'pollList', isPermissionNeeded: false },
    })
  })

  it('should list the polls without the results of open ones for a visitor', async () => {
    const findAllMock = vi
      .spyOn(PollRepository.prototype, 'findAllWithResults')
      .mockResolvedValue([openPoll])
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/poll' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      serverTime: '2019-11-22T13:00:00.000Z',
      polls: [
        {
          id: 3,
          title: 'Next game',
          description: 'Pick one',
          expires: '2019-11-22T14:00:00.000Z',
          createdAt: '2019-11-22T12:00:00.000Z',
          multiSelect: false,
          items: [
            { id: 7, name: 'Quake', votes: null },
            { id: 8, name: 'Unreal', votes: null },
          ],
          voters: 3,
          ownVotes: [],
        },
      ],
    })
    expect(findAllMock).toHaveBeenCalledWith(null)
  })

  it('should ask for the votes of a logged in user and show the results they may see', async () => {
    const findAllMock = vi
      .spyOn(PollRepository.prototype, 'findAllWithResults')
      .mockResolvedValue([{ ...openPoll, ownVotes: [8] }])
    // The route reads the user again, so the session needs the stored user as well
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      username: 'user1',
      status: UserStatus.ACTIVE,
      permissionGroupId: 2,
      isSuper: false,
      mustChangePassword: false,
      passwordChangedAt: null,
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/poll',
      cookies: {
        authorization: app.jwt.sign(
          {
            userId: 5,
            username: 'user1',
            permissionGroupId: 2,
            isSuper: false,
          },
          { expiresIn: '3d' },
        ),
      },
    })

    expect(response.statusCode).toBe(200)
    expect(findAllMock).toHaveBeenCalledWith(5)
    expect(response.json<ListPollsPayloadSchema>().polls[0]).toMatchObject({
      items: [
        { id: 7, votes: 2 },
        { id: 8, votes: 1 },
      ],
      ownVotes: [8],
    })
  })

  it('should treat a forged token like a visitor', async () => {
    const findAllMock = vi
      .spyOn(PollRepository.prototype, 'findAllWithResults')
      .mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/poll',
      cookies: { authorization: 'not-a-token' },
    })

    expect(response.statusCode).toBe(200)
    expect(findAllMock).toHaveBeenCalledWith(null)
  })
})

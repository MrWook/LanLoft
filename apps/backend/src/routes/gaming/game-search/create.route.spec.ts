import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import GameFollowsRepository from '../../../db/repository/GameFollows'
import GameSearchRepository from '../../../db/repository/GameSearch'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import GameSearchError from '../../../services/gameSearch/GameSearchError'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import createRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const payload = {
  gameName: 'Counter-Strike 2',
  note: 'Wingman',
  maxPlayers: 2,
}

const create = async (body: object = payload) =>
  await injectAs(createRoute, {
    method: 'POST',
    url: '/tournaments',
    payload: body,
  })

describe('POST /gaming/game-search', () => {
  it('should need a permission and publish the game search topic', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'gameSearchCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.GAME_SEARCH],
        },
      },
    ])
  })

  it('should create the search for the user with a trimmed note', async () => {
    const createMock = vi
      .spyOn(GameSearchRepository.prototype, 'create')
      .mockResolvedValue({ id: 9, gameName: 'Counter-Strike 2' })

    const response = await create({ ...payload, note: '  Wingman ' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledWith(
      5,
      { gameName: 'Counter-Strike 2', note: 'Wingman', maxPlayers: 2 },
      expect.any(Date),
    )
  })

  it.each([
    ['fewer than two players', { ...payload, maxPlayers: 1 }],
    ['more than 64 players', { ...payload, maxPlayers: 65 }],
    ['no game', { ...payload, gameName: '' }],
    ['a note that is too long', { ...payload, note: 'x'.repeat(192) }],
  ])('should reject %s', async (_name, body) => {
    const createMock = vi.spyOn(GameSearchRepository.prototype, 'create')

    const response = await create(body)

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([ErrorCodes.gameSearchAlreadyCreated, ErrorCodes.gameDoesNotExists])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(GameSearchRepository.prototype, 'create').mockRejectedValue(
        new GameSearchError(code),
      )

      const response = await create()

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer 404 for a user who no longer exists', async () => {
    vi.spyOn(GameSearchRepository.prototype, 'create').mockRejectedValue(
      new GameSearchError(ErrorCodes.notFound),
    )

    const response = await create()

    expect(response.statusCode).toBe(404)
  })

  it('should answer 401 without a user', async () => {
    const createMock = vi.spyOn(GameSearchRepository.prototype, 'create')

    const response = await injectAs(
      createRoute,
      { method: 'POST', url: '/tournaments', payload },
      null,
    )

    expect(response.statusCode).toBe(401)
    expect(createMock).not.toHaveBeenCalled()
  })

  describe('the followers of the game', () => {
    const setup = () => {
      vi.spyOn(GameSearchRepository.prototype, 'create').mockResolvedValue({
        id: 9,
        // the catalog's spelling, not the typed one
        gameName: 'Counter-Strike 2',
      })
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(
        storedUser({ id: 5, username: 'user1', nickname: 'Neo' }),
      )
      const followersMock = vi
        .spyOn(GameFollowsRepository.prototype, 'findFollowers')
        .mockResolvedValue([5, 7, 8])
      const notifyMock = vi
        .spyOn(Notifier.prototype, 'notify')
        .mockResolvedValue(true)
      return { followersMock, notifyMock }
    }

    it('should notify the followers of the game', async () => {
      const { followersMock, notifyMock } = setup()

      const response = await create({
        ...payload,
        gameName: 'counter-strike 2',
      })

      expect(response.statusCode).toBe(200)
      expect(followersMock).toHaveBeenCalledWith('Counter-Strike 2')
      expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
        [7, 8],
        NotificationKey.FOLLOWED_GAME_SEARCH,
        { creator: 'Neo', game: 'Counter-Strike 2' },
      )
    })

    it('should leave the creator out', async () => {
      const { notifyMock } = setup()
      vi.spyOn(GameFollowsRepository.prototype, 'findFollowers')
        .mockReset()
        .mockResolvedValue([5])

      await create()

      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should send nothing when the creator is gone', async () => {
      const { notifyMock } = setup()
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)

      const response = await create()

      expect(response.statusCode).toBe(200)
      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should create the search when the notification fails', async () => {
      const { notifyMock } = setup()
      notifyMock.mockRejectedValue(new Error('push down'))

      const response = await create()

      expect(response.statusCode).toBe(200)
      expect(response.json()).toEqual({ id: 9 })
    })

    it('should create the search when the lookup of the creator fails', async () => {
      const { notifyMock } = setup()
      vi.spyOn(UsersRepository.prototype, 'findById').mockRejectedValue(
        new Error('db down'),
      )

      const response = await create()

      expect(response.statusCode).toBe(200)
      expect(notifyMock).not.toHaveBeenCalled()
    })
  })
})

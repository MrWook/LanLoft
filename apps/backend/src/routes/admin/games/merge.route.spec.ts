import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { GAME_NAME_MAX_LENGTH } from '@repo/shared/src/api/admin/games/listGames.schema'
import GamesRepository from '../../../db/repository/Games'
import setupFastify from '../../../../tests/setup/setupFastify'
import mergeGamesRoute from './merge.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const mergeGames = async (targetName: string, sourceName: string) => {
  const app = await setupFastify()
  app.register(mergeGamesRoute)
  return app.inject({
    method: 'POST',
    url: '/merge',
    payload: { targetName, sourceName },
  })
}

describe('POST /admin/games/merge', () => {
  it('should need a permission and publish the topics of the moved players, servers, tournaments and game searches', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(mergeGamesRoute)

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'gamesMerge',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.PLAYING,
            LiveUpdateTopic.GAME_SERVERS,
            LiveUpdateTopic.TOURNAMENTS,
            LiveUpdateTopic.GAME_SEARCH,
            LiveUpdateTopic.DOWNLOADS,
          ],
        },
      },
    ])
  })

  it('should answer the merged game', async () => {
    const mergeMock = vi
      .spyOn(GamesRepository.prototype, 'merge')
      .mockResolvedValue({
        merged: { gamedigId: 'counterstrike2', etiId: 'cs2' },
      })

    const response = await mergeGames('Counter-Strike 2', 'CS2')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      success: true,
      message: 'Games merged successfully',
      mergedGame: {
        name: 'Counter-Strike 2',
        gamedigId: 'counterstrike2',
        etiId: 'cs2',
      },
    })
    expect(mergeMock).toHaveBeenCalledExactlyOnceWith('Counter-Strike 2', 'CS2')
  })

  it.each([
    ['a game does not exist', 'missing', 'The game does not exists'],
    [
      'the games are not mergeable',
      'notMergeable',
      'Games can only be merged if one has only a gamedig id and the other has only an eti id',
    ],
  ] as const)('should answer 400 when %s', async (_, result, message) => {
    vi.spyOn(GamesRepository.prototype, 'merge').mockResolvedValue(result)

    const response = await mergeGames('Target', 'Source')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(message)
  })

  it('should answer a failing database write with a server error', async () => {
    vi.spyOn(GamesRepository.prototype, 'merge').mockRejectedValue(
      new Error('Database error'),
    )

    const response = await mergeGames('Counter-Strike 2', 'CS2')

    expect(response.statusCode).toBe(500)
    expect(response.json<ErrorBody>().message).toBe(
      'The server encountered an error',
    )
  })

  it('should reject a request without source', async () => {
    const mergeMock = vi.spyOn(GamesRepository.prototype, 'merge')
    const app = await setupFastify()
    app.register(mergeGamesRoute)

    const response = await app.inject({
      method: 'POST',
      url: '/merge',
      payload: { targetName: 'Counter-Strike 2' },
    })

    expect(response.statusCode).toBe(400)
    expect(mergeMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a target', 'x'.repeat(GAME_NAME_MAX_LENGTH + 1), 'CS2'],
    ['a source', 'Counter-Strike 2', 'x'.repeat(GAME_NAME_MAX_LENGTH + 1)],
  ])(
    'should reject %s longer than the name column',
    async (_, targetName, sourceName) => {
      const mergeMock = vi.spyOn(GamesRepository.prototype, 'merge')

      const response = await mergeGames(targetName, sourceName)

      expect(response.statusCode).toBe(400)
      expect(mergeMock).not.toHaveBeenCalled()
    },
  )
})

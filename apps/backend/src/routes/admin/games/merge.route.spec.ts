import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { GAME_NAME_MAX_LENGTH } from '@repo/shared/src/api/admin/games/listGames.schema'
import GamesRepository from '../../../db/repository/Games'
import type { GamesTable } from '../../../db/schema/independent/games'
import setupFastify from '../../../../tests/setup/setupFastify'
import mergeGamesRoute from './merge.route'

// Backs the repository mocks with an in memory games table
const mockGamesTable = (games: GamesTable[]) => {
  const table = new Map(games.map((game) => [game.name, game]))
  vi.spyOn(GamesRepository.prototype, 'findByName').mockImplementation(
    async (name) => table.get(name) ?? null,
  )
  const mergeMock = vi
    .spyOn(GamesRepository.prototype, 'merge')
    .mockImplementation(async (targetName, sourceName, data) => {
      table.set(targetName, { ...table.get(targetName)!, ...data })
      table.delete(sourceName)
    })
  return { table, mergeMock }
}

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
          ],
        },
      },
    ])
  })

  it('should merge an eti-only game into a gamedig-only game', async () => {
    const { table, mergeMock } = mockGamesTable([
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: null },
      { name: 'CS2', gamedigId: null, etiId: 'cs2' },
    ])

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
    expect(mergeMock).toHaveBeenCalledWith('Counter-Strike 2', 'CS2', {
      gamedigId: 'counterstrike2',
      etiId: 'cs2',
    })
    expect([...table.keys()]).toEqual(['Counter-Strike 2'])
  })

  it('should merge a gamedig-only game into an eti-only game', async () => {
    const { mergeMock } = mockGamesTable([
      { name: 'CS2', gamedigId: null, etiId: 'cs2' },
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: null },
    ])

    const response = await mergeGames('CS2', 'Counter-Strike 2')

    expect(response.json()).toMatchObject({
      success: true,
      mergedGame: { name: 'CS2', gamedigId: 'counterstrike2', etiId: 'cs2' },
    })
    expect(mergeMock).toHaveBeenCalledWith('CS2', 'Counter-Strike 2', {
      gamedigId: 'counterstrike2',
      etiId: 'cs2',
    })
  })

  it('should not merge when a game does not exist', async () => {
    const { mergeMock } = mockGamesTable([
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: null },
    ])

    const response = await mergeGames('Counter-Strike 2', 'Missing')

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe('The game does not exists')
    expect(mergeMock).not.toHaveBeenCalled()
  })

  it.each([
    [
      'both games only have a gamedig id',
      { name: 'Target', gamedigId: 'target', etiId: null },
      { name: 'Source', gamedigId: 'source', etiId: null },
    ],
    [
      'both games only have an eti id',
      { name: 'Target', gamedigId: null, etiId: 'target' },
      { name: 'Source', gamedigId: null, etiId: 'source' },
    ],
    [
      'the target already has both ids',
      { name: 'Target', gamedigId: 'target', etiId: 'target' },
      { name: 'Source', gamedigId: null, etiId: 'source' },
    ],
  ])('should not merge when %s', async (_, target, source) => {
    const { mergeMock } = mockGamesTable([target, source])

    const response = await mergeGames('Target', 'Source')

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe(
      'Games can only be merged if one has only a gamedig id and the other has only an eti id',
    )
    expect(mergeMock).not.toHaveBeenCalled()
  })

  it('should answer a failing database write with a server error', async () => {
    const { mergeMock } = mockGamesTable([
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: null },
      { name: 'CS2', gamedigId: null, etiId: 'cs2' },
    ])
    mergeMock.mockRejectedValue(new Error('Database error'))

    const response = await mergeGames('Counter-Strike 2', 'CS2')

    expect(response.statusCode).toBe(500)
    expect(response.json().message).toBe('The server encountered an error')
  })

  it('should reject a request without source', async () => {
    const findByNameMock = vi.spyOn(GamesRepository.prototype, 'findByName')
    const app = await setupFastify()
    app.register(mergeGamesRoute)

    const response = await app.inject({
      method: 'POST',
      url: '/merge',
      payload: { targetName: 'Counter-Strike 2' },
    })

    expect(response.statusCode).toBe(400)
    expect(findByNameMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a target', 'x'.repeat(GAME_NAME_MAX_LENGTH + 1), 'CS2'],
    ['a source', 'Counter-Strike 2', 'x'.repeat(GAME_NAME_MAX_LENGTH + 1)],
  ])(
    'should reject %s longer than the name column',
    async (_, targetName, sourceName) => {
      const findByNameMock = vi.spyOn(GamesRepository.prototype, 'findByName')

      const response = await mergeGames(targetName, sourceName)

      expect(response.statusCode).toBe(400)
      expect(findByNameMock).not.toHaveBeenCalled()
    },
  )
})

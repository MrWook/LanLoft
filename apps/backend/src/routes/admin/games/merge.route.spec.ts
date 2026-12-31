import { describe, expect, it, vi } from 'vitest'
import GamesRepository from '../../../db/repository/Games'
import type { GamesTable } from '../../../db/schema/independent/games'
import setupFastify from '../../../../tests/setup/setupFastify'
import mergeGamesRoute from './merge.route'

// Backs the repository mocks with an in memory games table
const mockGamesTable = (games: GamesTable[]) => {
  const table = new Map(games.map((game) => [game.name, game]))
  vi.spyOn(GamesRepository.prototype, 'findByName').mockImplementation(
    async (name) => table.get(name),
  )
  const mergeMock = vi
    .spyOn(GamesRepository.prototype, 'merge')
    .mockImplementation(async (name, data) => {
      table.set(name, { ...table.get(name)!, ...data })
    })
  const removeMock = vi
    .spyOn(GamesRepository.prototype, 'remove')
    .mockImplementation(async (name) => {
      table.delete(name)
    })
  return { table, mergeMock, removeMock }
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
  it('should merge an eti-only game into a gamedig-only game', async () => {
    const { table, mergeMock, removeMock } = mockGamesTable([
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
    expect(mergeMock).toHaveBeenCalledWith('Counter-Strike 2', {
      gamedigId: 'counterstrike2',
      etiId: 'cs2',
    })
    expect(removeMock).toHaveBeenCalledWith('CS2')
    expect([...table.keys()]).toEqual(['Counter-Strike 2'])
  })

  it('should merge a gamedig-only game into an eti-only game', async () => {
    const { mergeMock, removeMock } = mockGamesTable([
      { name: 'CS2', gamedigId: null, etiId: 'cs2' },
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: null },
    ])

    const response = await mergeGames('CS2', 'Counter-Strike 2')

    expect(response.json()).toMatchObject({
      success: true,
      mergedGame: { name: 'CS2', gamedigId: 'counterstrike2', etiId: 'cs2' },
    })
    expect(mergeMock).toHaveBeenCalledWith('CS2', {
      gamedigId: 'counterstrike2',
      etiId: 'cs2',
    })
    expect(removeMock).toHaveBeenCalledWith('Counter-Strike 2')
  })

  it('should not merge when a game does not exist', async () => {
    const { mergeMock, removeMock } = mockGamesTable([
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: null },
    ])

    const response = await mergeGames('Counter-Strike 2', 'Missing')

    expect(response.json()).toEqual({
      success: false,
      message: 'One or both games not found',
    })
    expect(mergeMock).not.toHaveBeenCalled()
    expect(removeMock).not.toHaveBeenCalled()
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
    const { mergeMock, removeMock } = mockGamesTable([target, source])

    const response = await mergeGames('Target', 'Source')

    expect(response.json()).toEqual({
      success: false,
      message:
        'Games can only be merged if one has only gamedigId and the other has only etiId',
    })
    expect(mergeMock).not.toHaveBeenCalled()
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should report a failing database write', async () => {
    const { mergeMock, removeMock } = mockGamesTable([
      { name: 'Counter-Strike 2', gamedigId: 'counterstrike2', etiId: null },
      { name: 'CS2', gamedigId: null, etiId: 'cs2' },
    ])
    mergeMock.mockRejectedValue(new Error('Database error'))

    const response = await mergeGames('Counter-Strike 2', 'CS2')

    expect(response.json()).toEqual({
      success: false,
      message: 'Failed to merge games: Database error',
    })
    expect(removeMock).not.toHaveBeenCalled()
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
})

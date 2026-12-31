import { describe, expect, it, vi } from 'vitest'
import EtiGameSessionsRepository from '../../../db/repository/EtiGameSessions'
import setupFastify from '../../../../tests/setup/setupFastify'
import playingGamesListRoute from './playingGamesList.route'
import type { GamesListPayloadSchema } from '@repo/shared/src/api/gaming/playing/gamesList.schema'

// every open session started at the same time, apart from where a test says otherwise
const startedAt = new Date('2026-12-14T18:30:00.000Z')

describe('GET /gaming/playing/games', () => {
  it('should return currently played games successfully', async () => {
    const mockPlaying = [
      {
        playerId: 1,
        player: 'Player1',
        userId: 21,
        isLinked: true,
        etiGameId: 'game1',
        gameName: 'Game 1',
        gamedigId: 'g1',
        startedAt,
      },
      {
        playerId: 2,
        player: 'Player2',
        userId: null,
        isLinked: true,
        etiGameId: 'game1',
        gameName: 'Game 1',
        gamedigId: 'g1',
        startedAt,
      },
    ]

    const findOpenWithGameInfoMock = vi
      .spyOn(EtiGameSessionsRepository.prototype, 'findOpenWithGameInfo')
      .mockResolvedValue(mockPlaying)

    const app = await setupFastify()
    app.register(playingGamesListRoute)
    const response = await app.inject({
      method: 'GET',
      url: '/games',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json<GamesListPayloadSchema>()
    expect(payload).toHaveLength(1)
    expect(payload[0].gameName).toBe('Game 1')
    expect(payload[0].playerAmount).toBe(2)
    expect(payload[0].players).toEqual([
      {
        name: 'Player1',
        id: 1,
        userId: 21,
        isLinked: true,
        startedAt: '2026-12-14T18:30:00.000Z',
      },
      // linked to a user who is not active
      {
        name: 'Player2',
        id: 2,
        userId: null,
        isLinked: true,
        startedAt: '2026-12-14T18:30:00.000Z',
      },
    ])
    expect(findOpenWithGameInfoMock).toHaveBeenCalledTimes(1)
  })

  it('should group players per game and sort by player amount', async () => {
    const entry = (player: string, gameName: string, etiGameId: string) => ({
      playerId: Number(player.slice(6)),
      player,
      userId: null,
      isLinked: false,
      etiGameId,
      gameName,
      gamedigId: etiGameId,
      startedAt,
    })
    vi.spyOn(
      EtiGameSessionsRepository.prototype,
      'findOpenWithGameInfo',
    ).mockResolvedValue([
      entry('Player1', 'Minecraft', 'mc'),
      entry('Player2', 'Counter-Strike 2', 'cs2'),
      entry('Player3', 'Counter-Strike 2', 'cs2'),
      entry('Player4', 'Warcraft III', 'wc3'),
      entry('Player5', 'Counter-Strike 2', 'cs2'),
      entry('Player6', 'Warcraft III', 'wc3'),
    ])

    const app = await setupFastify()
    app.register(playingGamesListRoute)
    const response = await app.inject({ method: 'GET', url: '/games' })

    expect(response.json()).toEqual([
      {
        gameName: 'Counter-Strike 2',
        gamedigId: 'cs2',
        etiGameId: 'cs2',
        playerAmount: 3,
        players: ['Player2', 'Player3', 'Player5'].map((name) => ({
          name,
          id: Number(name.slice(6)),
          userId: null,
          isLinked: false,
          startedAt: '2026-12-14T18:30:00.000Z',
        })),
      },
      {
        gameName: 'Warcraft III',
        gamedigId: 'wc3',
        etiGameId: 'wc3',
        playerAmount: 2,
        players: ['Player4', 'Player6'].map((name) => ({
          name,
          id: Number(name.slice(6)),
          userId: null,
          isLinked: false,
          startedAt: '2026-12-14T18:30:00.000Z',
        })),
      },
      {
        gameName: 'Minecraft',
        gamedigId: 'mc',
        etiGameId: 'mc',
        playerAmount: 1,
        players: [
          {
            name: 'Player1',
            id: 1,
            userId: null,
            isLinked: false,
            startedAt: '2026-12-14T18:30:00.000Z',
          },
        ],
      },
    ])
  })

  it('should sort games with as many players by name', async () => {
    const entry = (player: string, gameName: string) => ({
      playerId: Number(player.slice(6)),
      player,
      userId: null,
      isLinked: false,
      etiGameId: gameName,
      gameName,
      gamedigId: null,
      startedAt,
    })
    vi.spyOn(
      EtiGameSessionsRepository.prototype,
      'findOpenWithGameInfo',
    ).mockResolvedValue([
      entry('Player1', 'Warcraft III'),
      entry('Player2', 'Age of Empires II'),
      entry('Player3', 'Minecraft'),
      entry('Player4', 'Minecraft'),
    ])

    const app = await setupFastify()
    app.register(playingGamesListRoute)
    const response = await app.inject({ method: 'GET', url: '/games' })

    expect(
      response
        .json<GamesListPayloadSchema>()
        .map((game: { gameName: string }) => game.gameName),
    ).toEqual(['Minecraft', 'Age of Empires II', 'Warcraft III'])
  })

  it('should list a game that is only known to eti', async () => {
    vi.spyOn(
      EtiGameSessionsRepository.prototype,
      'findOpenWithGameInfo',
    ).mockResolvedValue([
      {
        playerId: 9,
        player: 'PlayerOne',
        userId: null,
        isLinked: false,
        etiGameId: 'stardew',
        gameName: 'Stardew Valley',
        gamedigId: null,
        startedAt,
      },
    ])

    const app = await setupFastify()
    app.register(playingGamesListRoute)
    const response = await app.inject({ method: 'GET', url: '/games' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      {
        gameName: 'Stardew Valley',
        gamedigId: null,
        etiGameId: 'stardew',
        playerAmount: 1,
        players: [
          {
            name: 'PlayerOne',
            id: 9,
            userId: null,
            isLinked: false,
            startedAt: '2026-12-14T18:30:00.000Z',
          },
        ],
      },
    ])
  })

  it('should return an empty list when nobody is playing', async () => {
    vi.spyOn(
      EtiGameSessionsRepository.prototype,
      'findOpenWithGameInfo',
    ).mockResolvedValue([])

    const app = await setupFastify()
    app.register(playingGamesListRoute)
    const response = await app.inject({ method: 'GET', url: '/games' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([])
  })
})

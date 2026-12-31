import { describe, expect, it, vi } from 'vitest'
import PlayingRepository from '../../../db/repository/Playing'
import setupFastify from '../../../../tests/setup/setupFastify'
import playingGamesListRoute from './playingGamesList.route'

describe('GET /gaming/playing/games', () => {
  it('should return currently played games successfully', async () => {
    const mockPlaying = [
      {
        hash: 'hash1',
        ip: '127.0.0.1',
        player: 'Player1',
        etiGameId: 'game1',
        gameName: 'Game 1',
        gamedigId: 'g1',
      },
      {
        hash: 'hash2',
        ip: '127.0.0.1',
        player: 'Player2',
        etiGameId: 'game1',
        gameName: 'Game 1',
        gamedigId: 'g1',
      },
    ]

    const findAllWithGameInfoMock = vi
      .spyOn(PlayingRepository.prototype, 'findAllWithGameInfo')
      .mockResolvedValue(mockPlaying)

    const app = await setupFastify()
    app.register(playingGamesListRoute)
    const response = await app.inject({
      method: 'GET',
      url: '/games',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload).toHaveLength(1)
    expect(payload[0].gameName).toBe('Game 1')
    expect(payload[0].playerAmount).toBe(2)
    expect(payload[0].players).toEqual([
      { name: 'Player1', hash: 'hash1' },
      { name: 'Player2', hash: 'hash2' },
    ])
    expect(findAllWithGameInfoMock).toHaveBeenCalledTimes(1)
  })

  it('should group players per game and sort by player amount', async () => {
    const entry = (player: string, gameName: string, etiGameId: string) => ({
      hash: `hash-${player}`,
      ip: '127.0.0.1',
      player,
      etiGameId,
      gameName,
      gamedigId: etiGameId,
    })
    vi.spyOn(
      PlayingRepository.prototype,
      'findAllWithGameInfo',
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
          hash: `hash-${name}`,
        })),
      },
      {
        gameName: 'Warcraft III',
        gamedigId: 'wc3',
        etiGameId: 'wc3',
        playerAmount: 2,
        players: ['Player4', 'Player6'].map((name) => ({
          name,
          hash: `hash-${name}`,
        })),
      },
      {
        gameName: 'Minecraft',
        gamedigId: 'mc',
        etiGameId: 'mc',
        playerAmount: 1,
        players: [{ name: 'Player1', hash: 'hash-Player1' }],
      },
    ])
  })

  it('should sort games with as many players by name', async () => {
    const entry = (player: string, gameName: string) => ({
      hash: `hash-${player}`,
      ip: '127.0.0.1',
      player,
      etiGameId: gameName,
      gameName,
      gamedigId: null,
    })
    vi.spyOn(
      PlayingRepository.prototype,
      'findAllWithGameInfo',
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
      response.json().map((game: { gameName: string }) => game.gameName),
    ).toEqual(['Minecraft', 'Age of Empires II', 'Warcraft III'])
  })

  it('should list a game that is only known to eti', async () => {
    vi.spyOn(
      PlayingRepository.prototype,
      'findAllWithGameInfo',
    ).mockResolvedValue([
      {
        hash: 'h1',
        ip: '10.0.0.1',
        player: 'PlayerOne',
        etiGameId: 'stardew',
        gameName: 'Stardew Valley',
        gamedigId: null,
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
        players: [{ name: 'PlayerOne', hash: 'h1' }],
      },
    ])
  })

  it('should return an empty list when nobody is playing', async () => {
    vi.spyOn(
      PlayingRepository.prototype,
      'findAllWithGameInfo',
    ).mockResolvedValue([])

    const app = await setupFastify()
    app.register(playingGamesListRoute)
    const response = await app.inject({ method: 'GET', url: '/games' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([])
  })
})

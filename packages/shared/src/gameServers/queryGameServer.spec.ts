import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GAME_SERVER_PLAYERS_MAX_ITEMS } from '../api/gaming/gameServer/listGameServer.schema'
import { offlineResult, queryGameServer } from './queryGameServer'

const { queryMock } = vi.hoisted(() => ({ queryMock: vi.fn() }))
vi.mock('gamedig', () => ({ GameDig: { query: queryMock } }))

const server = {
  id: 1,
  gamedigId: 'counterstrike2',
  ip: '10.0.0.1',
  port: '27015',
}

describe('queryGameServer', () => {
  beforeEach(() => {
    queryMock.mockReset()
  })

  it('answers the result of an answering server', async () => {
    queryMock.mockResolvedValue({
      name: 'LAN',
      map: 'de_dust2',
      maxplayers: 10,
      players: [{ name: 'P' }],
      bots: [],
    })

    const result = await queryGameServer(server)

    expect(result).toEqual({
      serverId: 1,
      online: true,
      name: 'LAN',
      map: 'de_dust2',
      maxPlayers: 10,
      players: [{ name: 'P' }],
      bots: [],
    })
    expect(queryMock).toHaveBeenCalledWith({
      type: 'counterstrike2',
      host: '10.0.0.1',
      port: 27015,
    })
  })

  it('queries the default port when none is set', async () => {
    queryMock.mockResolvedValue({
      name: 'LAN',
      map: 'm',
      maxplayers: 1,
      players: [],
      bots: [],
    })

    await queryGameServer({ ...server, port: '' })

    expect(queryMock).toHaveBeenCalledWith(
      expect.objectContaining({ port: undefined }),
    )
  })

  it('answers offline and reports the error when the server does not answer', async () => {
    const error = new Error('timeout')
    queryMock.mockRejectedValue(error)
    const onError = vi.fn()

    const result = await queryGameServer(server, onError)

    expect(result).toEqual(offlineResult(1))
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith(error)
  })

  it('cuts a long name to 191 characters without splitting a surrogate pair', async () => {
    queryMock.mockResolvedValue({
      name: 'a'.repeat(190) + '😀😀',
      map: 'm',
      maxplayers: 1,
      players: [],
      bots: [],
    })

    const result = await queryGameServer(server)

    expect(Array.from(result.name).length).toBe(191)
    expect(result.name.endsWith('😀')).toBe(true)
  })

  it('keeps at most 256 players and bots of a server that lists more', async () => {
    const many = Array.from({ length: 1000 }, (_, index) => ({
      name: `P${index}`,
    }))
    queryMock.mockResolvedValue({
      name: 'LAN',
      map: 'm',
      maxplayers: 1000,
      players: many,
      bots: many,
    })

    const result = await queryGameServer(server)

    expect(GAME_SERVER_PLAYERS_MAX_ITEMS).toBe(256)
    expect(result.players).toHaveLength(256)
    expect(result.players.at(0)).toEqual({ name: 'P0' })
    expect(result.bots).toHaveLength(256)
  })
})

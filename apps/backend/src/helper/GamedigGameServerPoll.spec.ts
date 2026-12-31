import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { QueryOptions, QueryResult } from 'gamedig'
import GameServersRepository from '../db/repository/GameServers'
import GamedigGameServerPoll from './GamedigGameServerPoll'

const queryMock = vi.hoisted(() =>
  vi.fn<(options: QueryOptions) => Promise<QueryResult>>(),
)
vi.mock('gamedig', () => ({ GameDig: { query: queryMock } }))

const createServerRow = (id: number, customServer = false) => ({
  gameServers: {
    id,
    gamedigId: 'counterstrike2',
    ip: `10.0.0.${id}`,
    port: '27015',
    customServer,
  },
  gameServerInfo: null,
  games: {
    name: 'Counter-Strike 2',
    gamedigId: 'counterstrike2',
    etiId: null,
  },
})

const queryResult: QueryResult = {
  name: 'LAN Server',
  map: 'de_dust2',
  password: false,
  numplayers: 1,
  maxplayers: 10,
  players: [{ name: 'Player1' }],
  bots: [{ name: 'Bot1' }],
  connect: '10.0.0.1:27015',
  ping: 5,
  queryPort: 27015,
  version: '1.0',
}

const emptyInfo = (serverId: number) => ({
  serverId,
  name: '',
  map: '',
  maxPlayers: 0,
  players: '[]',
  bots: '[]',
})

const createPoll = (onPolled?: () => void) =>
  new GamedigGameServerPoll(
    new GameServersRepository({} as MySql2Database),
    onPolled,
  )

describe('GamedigGameServerPoll', () => {
  beforeEach(() => {
    // failed queries are logged via console.info
    vi.spyOn(console, 'info').mockReturnValue(undefined)
  })

  it('should store the queried info of every server', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([createServerRow(1)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)

    await createPoll().handlePolling()

    expect(queryMock).toHaveBeenCalledWith({
      type: 'counterstrike2',
      host: '10.0.0.1',
      port: 27015,
    })
    expect(updateMock).toHaveBeenCalledWith(1, {
      serverId: 1,
      name: 'LAN Server',
      map: 'de_dust2',
      maxPlayers: 10,
      players: JSON.stringify([{ name: 'Player1' }]),
      bots: JSON.stringify([{ name: 'Bot1' }]),
    })
  })

  it('should store empty info for custom servers without querying them', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([createServerRow(2, true)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)

    await createPoll().handlePolling()

    expect(queryMock).not.toHaveBeenCalled()
    expect(updateMock).toHaveBeenCalledWith(2, emptyInfo(2))
  })

  it('should store empty info when the server does not answer', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([createServerRow(1), createServerRow(3)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)
    queryMock
      .mockRejectedValueOnce(new Error('Failed all 1 attempts'))
      .mockResolvedValueOnce({ ...queryResult, name: '' })

    await createPoll().handlePolling()

    expect(updateMock).toHaveBeenCalledTimes(2)
    expect(updateMock).toHaveBeenCalledWith(1, emptyInfo(1))
    expect(updateMock).toHaveBeenCalledWith(3, emptyInfo(3))
  })

  it('should skip a poll while the previous one is still running', async () => {
    const findAllWithInfoMock = vi
      .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
      .mockResolvedValue([createServerRow(1)])
    vi.spyOn(
      GameServersRepository.prototype,
      'updateGameServerInfos',
    ).mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)
    const poll = createPoll()

    await Promise.all([poll.handlePolling(), poll.handlePolling()])
    expect(findAllWithInfoMock).toHaveBeenCalledTimes(1)

    await poll.handlePolling()
    expect(findAllWithInfoMock).toHaveBeenCalledTimes(2)
  })

  it('should poll again after a failed poll', async () => {
    const findAllWithInfoMock = vi
      .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
      .mockResolvedValue([createServerRow(1)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockRejectedValueOnce(new Error('Database error'))
      .mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)
    const poll = createPoll()

    await expect(poll.handlePolling()).rejects.toThrow('Database error')
    await poll.handlePolling()

    expect(findAllWithInfoMock).toHaveBeenCalledTimes(2)
    expect(updateMock).toHaveBeenCalledTimes(2)
  })

  it('should report a poll once the info of every server is stored', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([createServerRow(1), createServerRow(2)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)
    const onPolled = vi.fn(() => {
      expect(updateMock).toHaveBeenCalledTimes(2)
    })

    await createPoll(onPolled).handlePolling()

    expect(onPolled).toHaveBeenCalledOnce()
  })

  it('should not report a failed poll', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockRejectedValue(new Error('Database error'))
    const onPolled = vi.fn()

    await expect(createPoll(onPolled).handlePolling()).rejects.toThrow(
      'Database error',
    )
    expect(onPolled).not.toHaveBeenCalled()
  })

  describe('startPoll', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.clearAllTimers()
      vi.useRealTimers()
    })

    it('should poll every five minutes', async () => {
      const handlePollingMock = vi
        .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
        .mockResolvedValue(undefined)

      await createPoll().startPoll()
      expect(handlePollingMock).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
      expect(handlePollingMock).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
      expect(handlePollingMock).toHaveBeenCalledTimes(2)
    })

    it('should not start a second interval', async () => {
      const handlePollingMock = vi
        .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
        .mockResolvedValue(undefined)
      const poll = createPoll()

      await poll.startPoll()
      await poll.startPoll()
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000)

      expect(handlePollingMock).toHaveBeenCalledTimes(1)
    })

    it('should stop polling', async () => {
      const handlePollingMock = vi
        .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
        .mockResolvedValue(undefined)
      const poll = createPoll()

      await poll.startPoll()
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
      await poll.stopPoll()
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000)

      expect(handlePollingMock).toHaveBeenCalledTimes(1)
    })

    it('should keep polling after a failed poll', async () => {
      vi.spyOn(console, 'error').mockReturnValue(undefined)
      const handlePollingMock = vi
        .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
        .mockRejectedValueOnce(new Error('Database error'))
        .mockResolvedValue(undefined)

      await createPoll().startPoll()
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000)

      expect(handlePollingMock).toHaveBeenCalledTimes(2)
    })
  })
})

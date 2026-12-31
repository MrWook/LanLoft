import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { QueryOptions, QueryResult } from 'gamedig'
import GameServersRepository from '../db/repository/GameServers'
import GamedigGameServerPoll, {
  type GamedigGameServerPollOptions,
  AGENT_OFFLINE_AFTER_MS,
  DOWN_CONFIRMATION_MIN_AGE_MS,
  DOWN_NOTIFICATION_MAX_AGE_MS,
} from './GamedigGameServerPoll'
import { GAME_SERVER_POLL_INTERVAL_MS } from '@repo/shared/src/gameServers/queryGameServer'

const queryMock = vi.hoisted(() =>
  vi.fn<(options: QueryOptions) => Promise<QueryResult>>(),
)
vi.mock('gamedig', () => ({ GameDig: { query: queryMock } }))

const createServerRow = (
  id: number,
  customServer = false,
  gameServerInfo: ReturnType<typeof emptyInfo> | null = null,
  isSimulated = false,
) => ({
  gameServers: {
    id,
    gamedigId: 'counterstrike2',
    ip: `10.0.0.${id}`,
    port: '27015',
    customServer,
    isSimulated,
  },
  gameServerInfo,
  games: {
    id: 1,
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

function emptyInfo(serverId: number) {
  return {
    serverId,
    online: false,
    name: '',
    map: '',
    maxPlayers: 0,
    players: '[]',
    bots: '[]',
  }
}

const queriedInfo = (serverId: number) => ({
  serverId,
  online: true,
  name: 'LAN Server',
  map: 'de_dust2',
  maxPlayers: 10,
  players: JSON.stringify([{ name: 'Player1' }]),
  bots: JSON.stringify([{ name: 'Bot1' }]),
})

const log = { info: vi.fn(), debug: vi.fn(), error: vi.fn() }

const createPoll = (
  onPolled?: () => void,
  statusOptions: Partial<GamedigGameServerPollOptions> = {},
) =>
  new GamedigGameServerPoll(new GameServersRepository({} as MySql2Database), {
    log,
    onPolled,
    ...statusOptions,
  })

describe('GamedigGameServerPoll', () => {
  beforeEach(() => {
    log.info.mockReset()
    log.debug.mockReset()
    log.error.mockReset()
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
    expect(updateMock).toHaveBeenCalledWith(1, queriedInfo(1))
  })

  it('should leave a server without a port to the default port of the game', async () => {
    const row = createServerRow(1)
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([
      { ...row, gameServers: { ...row.gameServers, port: '' } },
    ])
    vi.spyOn(
      GameServersRepository.prototype,
      'updateGameServerInfos',
    ).mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)

    await createPoll().handlePolling()

    expect(queryMock).toHaveBeenCalledWith({
      type: 'counterstrike2',
      host: '10.0.0.1',
      port: undefined,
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
    ).mockResolvedValue([createServerRow(1)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)
    queryMock.mockRejectedValueOnce(new Error('Failed all 1 attempts'))

    await createPoll().handlePolling()

    expect(updateMock).toHaveBeenCalledWith(1, emptyInfo(1))
  })

  it('should store a server that answers without a name as online', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([createServerRow(1)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)
    queryMock.mockResolvedValueOnce({ ...queryResult, name: '' })

    await createPoll().handlePolling()

    expect(updateMock).toHaveBeenCalledWith(1, {
      ...queriedInfo(1),
      name: '',
    })
  })

  it('should log a server that stopped answering once, and one that still does not answer only for debugging', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([
      createServerRow(1, false, queriedInfo(1)),
      createServerRow(3, false, emptyInfo(3)),
    ])
    vi.spyOn(
      GameServersRepository.prototype,
      'updateGameServerInfos',
    ).mockResolvedValue(undefined)
    const error = new Error('Failed all 1 attempts')
    queryMock.mockRejectedValue(error)

    await createPoll().handlePolling()

    expect(log.info).toHaveBeenCalledExactlyOnceWith(
      { err: error, serverId: 1, host: '10.0.0.1', port: '27015' },
      'The game server does not answer',
    )
    expect(log.debug).toHaveBeenCalledExactlyOnceWith(
      { err: error, serverId: 3, host: '10.0.0.3', port: '27015' },
      'The game server does not answer',
    )
    expect(log.error).not.toHaveBeenCalled()
  })

  it('should skip a poll while the previous one is still running', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([createServerRow(1)])
    vi.spyOn(
      GameServersRepository.prototype,
      'updateGameServerInfos',
    ).mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)
    const poll = createPoll()

    await Promise.all([poll.handlePolling(), poll.handlePolling()])
    expect(queryMock).toHaveBeenCalledTimes(1)

    await poll.handlePolling()
    expect(queryMock).toHaveBeenCalledTimes(2)
  })

  describe('pollNow', () => {
    it('should poll right away when no poll is running', async () => {
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue([createServerRow(1)])
      vi.spyOn(
        GameServersRepository.prototype,
        'updateGameServerInfos',
      ).mockResolvedValue(undefined)
      queryMock.mockResolvedValue(queryResult)

      await createPoll().pollNow()

      expect(queryMock).toHaveBeenCalledOnce()
    })

    it('should poll once more after a running poll, however often it was asked meanwhile', async () => {
      // the running poll is held once it read the servers, so it may have read them before the change
      let finishRead: (() => void) | undefined
      const findAllWithInfoMock = vi
        .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
        .mockReturnValueOnce(
          new Promise((resolve) => {
            finishRead = () => {
              resolve([createServerRow(1)])
            }
          }),
        )
        .mockResolvedValue([createServerRow(1)])
      vi.spyOn(
        GameServersRepository.prototype,
        'updateGameServerInfos',
      ).mockResolvedValue(undefined)
      queryMock.mockResolvedValue(queryResult)
      const poll = createPoll()

      const running = poll.handlePolling()
      await vi.waitFor(() => {
        expect(findAllWithInfoMock).toHaveBeenCalledOnce()
      })
      await Promise.all([poll.pollNow(), poll.pollNow(), poll.pollNow()])
      finishRead?.()
      await running

      expect(queryMock).toHaveBeenCalledTimes(2)
    })
  })

  it('should poll again after a failed poll', async () => {
    const findAllWithInfoMock = vi
      .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
      .mockRejectedValueOnce(new Error('Database error'))
      .mockResolvedValue([createServerRow(1)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)
    const poll = createPoll()

    await expect(poll.handlePolling()).rejects.toThrow('Database error')
    await poll.handlePolling()

    // the failed read, then the read of the second poll and the one of its store
    expect(findAllWithInfoMock).toHaveBeenCalledTimes(3)
    expect(updateMock).toHaveBeenCalledOnce()
  })

  it('should log a server whose info cannot be stored and still store and report the others', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([createServerRow(1), createServerRow(2)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockRejectedValueOnce(new Error('Data too long'))
      .mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)
    const onPolled = vi.fn()

    await createPoll(onPolled).handlePolling()

    expect(updateMock).toHaveBeenCalledWith(2, queriedInfo(2))
    expect(log.error).toHaveBeenCalledWith(
      { err: expect.any(Error) as Error, serverId: 1 },
      'Storing the info of the game server failed',
    )
    expect(onPolled).toHaveBeenCalledOnce()
  })

  it('should cut a name and map longer than their columns', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([createServerRow(1)])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)
    // an emoji is one character of the column, but two of a JavaScript string
    queryMock.mockResolvedValue({
      ...queryResult,
      name: '🎮'.repeat(200),
      map: 'm'.repeat(300),
    })

    await createPoll().handlePolling()

    expect(updateMock).toHaveBeenCalledWith(1, {
      ...queriedInfo(1),
      name: '🎮'.repeat(191),
      map: 'm'.repeat(191),
    })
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

  it('should report a poll that changed the info of one server', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([
      createServerRow(1, false, queriedInfo(1)),
      createServerRow(2, false, { ...queriedInfo(2), map: 'de_inferno' }),
    ])
    vi.spyOn(
      GameServersRepository.prototype,
      'updateGameServerInfos',
    ).mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)
    const onPolled = vi.fn()

    await createPoll(onPolled).handlePolling()

    expect(onPolled).toHaveBeenCalledOnce()
  })

  it('should not report a poll that changed nothing, so the pages do not reload every round', async () => {
    vi.spyOn(
      GameServersRepository.prototype,
      'findAllWithInfo',
    ).mockResolvedValue([
      createServerRow(1, false, queriedInfo(1)),
      createServerRow(2, true, emptyInfo(2)),
    ])
    const updateMock = vi
      .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
      .mockResolvedValue(undefined)
    queryMock.mockResolvedValue(queryResult)
    const onPolled = vi.fn()

    await createPoll(onPolled).handlePolling()

    expect(updateMock).toHaveBeenCalledTimes(2)
    expect(onPolled).not.toHaveBeenCalled()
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

    it('should poll every 30 seconds', async () => {
      const handlePollingMock = vi
        .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
        .mockResolvedValue(undefined)

      await createPoll().startPoll()
      expect(handlePollingMock).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(30_000)
      expect(handlePollingMock).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(30_000)
      expect(handlePollingMock).toHaveBeenCalledTimes(2)
    })

    it('should not start a second interval', async () => {
      const handlePollingMock = vi
        .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
        .mockResolvedValue(undefined)
      const poll = createPoll()

      await poll.startPoll()
      await poll.startPoll()
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS)

      expect(handlePollingMock).toHaveBeenCalledTimes(1)
    })

    it('should stop polling', async () => {
      const handlePollingMock = vi
        .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
        .mockResolvedValue(undefined)
      const poll = createPoll()

      await poll.startPoll()
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS)
      await poll.stopPoll()
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS * 2)

      expect(handlePollingMock).toHaveBeenCalledTimes(1)
    })

    // a poll held while it reads the servers, as on a long round of unreachable servers
    const holdPoll = () => {
      let finishPoll: (() => void) | undefined
      const findAllWithInfo = vi
        .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
        .mockReturnValue(
          new Promise((resolve) => {
            finishPoll = () => {
              resolve([])
            }
          }),
        )
      return { findAllWithInfo, finish: () => finishPoll?.() }
    }

    const isSettledSoon = async (promise: Promise<void>) => {
      let isSettled = false
      void promise.then(() => {
        isSettled = true
      })
      await vi.advanceTimersByTimeAsync(0)
      return isSettled
    }

    it('should wait for a poll that still runs when a tick passes over it', async () => {
      const held = holdPoll()
      const poll = createPoll()
      await poll.startPoll()
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS * 2)
      expect(held.findAllWithInfo).toHaveBeenCalledOnce()

      const stopping = poll.stopPoll()
      expect(await isSettledSoon(stopping)).toBe(false)

      held.finish()
      await stopping
    })

    it('should wait for a poll asked for by pollNow', async () => {
      const held = holdPoll()
      const poll = createPoll()
      void poll.pollNow()

      const stopping = poll.stopPoll()
      expect(await isSettledSoon(stopping)).toBe(false)

      held.finish()
      await stopping
    })

    it('should stop at once when the poll never started', async () => {
      const poll = createPoll()

      expect(await isSettledSoon(poll.stopPoll())).toBe(true)
    })

    it('should start no poll once stopped', async () => {
      const held = holdPoll()
      const poll = createPoll()
      await poll.startPoll()
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS)

      const stopping = poll.stopPoll()
      held.finish()
      await stopping
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS * 2)

      // the read of the held poll and the one of its store
      expect(held.findAllWithInfo).toHaveBeenCalledTimes(2)
    })

    it('should log a failed poll and keep polling', async () => {
      const error = new Error('Database error')
      const handlePollingMock = vi
        .spyOn(GamedigGameServerPoll.prototype, 'handlePolling')
        .mockRejectedValueOnce(error)
        .mockResolvedValue(undefined)

      await createPoll().startPoll()
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS * 2)

      expect(handlePollingMock).toHaveBeenCalledTimes(2)
      expect(log.error).toHaveBeenCalledExactlyOnceWith(
        { err: error },
        'Polling the game servers failed',
      )
    })
  })

  describe('status history', () => {
    interface FakeEvent {
      id: number
      online: boolean
      at: Date
      notifyPending: boolean
    }
    type InitialEvent = Omit<FakeEvent, 'id' | 'notifyPending'> & {
      notifyPending?: boolean
    }

    // The events a fake log holds, as the repository would return them. It keeps its rows across poll instances, as
    // the database does across a restart.
    const createLog = (initial: InitialEvent | null = null) => {
      const events: FakeEvent[] = initial
        ? [{ notifyPending: false, ...initial, id: 1 }]
        : []
      return {
        events,
        statusEvents: {
          findLast: vi.fn(() =>
            Promise.resolve(
              events.length ? { ...events[events.length - 1] } : null,
            ),
          ),
          insert: vi.fn(
            (
              _id: number,
              online: boolean,
              at: Date,
              notifyPending?: boolean,
            ) => {
              events.push({
                id: events.length + 1,
                online,
                at,
                notifyPending: notifyPending ?? false,
              })
              return Promise.resolve()
            },
          ),
          claimNotification: vi.fn((id: number) => {
            const event = events.find((entry) => entry.id === id)
            const claimed = event?.notifyPending === true
            if (event) {
              event.notifyPending = false
            }
            return Promise.resolve(claimed)
          }),
        },
      }
    }

    const setup = (initial: InitialEvent | null = null) => {
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue([createServerRow(1), createServerRow(3, true)])
      vi.spyOn(
        GameServersRepository.prototype,
        'updateGameServerInfos',
      ).mockResolvedValue(undefined)
      const fake = createLog(initial)
      const onDown = vi.fn(() => Promise.resolve())
      return { ...fake, onDown }
    }

    const answer = (online: boolean) => {
      if (online) {
        queryMock.mockResolvedValue(queryResult)
      } else {
        queryMock.mockRejectedValue(new Error('Failed all 1 attempts'))
      }
    }

    // the clock moves on by an interval before every poll, as with the polls of the interval
    const pollOnce = async (
      fake: ReturnType<typeof setup>,
      poll = createPoll(undefined, {
        statusEvents: fake.statusEvents,
        onDown: fake.onDown,
      }),
    ) => {
      vi.setSystemTime(Date.now() + GAME_SERVER_POLL_INTERVAL_MS)
      await poll.handlePolling()
      return poll
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('should store the first state of a server that has no events yet', async () => {
      const fake = setup()
      answer(true)

      await pollOnce(fake)

      expect(fake.statusEvents.insert).toHaveBeenCalledExactlyOnceWith(
        1,
        true,
        expect.any(Date),
        false,
      )
    })

    it('should not count a server that answers without a name as down', async () => {
      const fake = setup({ online: true, at: new Date() })
      queryMock.mockResolvedValue({ ...queryResult, name: '' })

      await pollOnce(fake)

      expect(fake.statusEvents.insert).not.toHaveBeenCalled()
      expect(fake.onDown).not.toHaveBeenCalled()
    })

    it('should store only changes', async () => {
      const fake = setup()
      const poll = createPoll(undefined, {
        statusEvents: fake.statusEvents,
        onDown: fake.onDown,
      })
      answer(true)
      await pollOnce(fake, poll)
      await pollOnce(fake, poll)
      answer(false)
      await pollOnce(fake, poll)
      await pollOnce(fake, poll)
      answer(true)
      await pollOnce(fake, poll)

      expect(fake.events.map((event) => event.online)).toEqual([
        true,
        false,
        true,
      ])
    })

    it('should not store anything for a custom server, which is not polled', async () => {
      const fake = setup()
      answer(true)

      await pollOnce(fake)

      expect(fake.statusEvents.insert).not.toHaveBeenCalledWith(
        3,
        expect.anything(),
        expect.anything(),
        expect.anything(),
      )
    })

    it('should log every change of a server that flaps', async () => {
      const fake = setup()
      const poll = createPoll(undefined, {
        statusEvents: fake.statusEvents,
        onDown: fake.onDown,
      })
      answer(true)
      await pollOnce(fake, poll)
      answer(false)
      await pollOnce(fake, poll)
      answer(true)
      await pollOnce(fake, poll)
      answer(false)
      await pollOnce(fake, poll)

      expect(fake.events.map((event) => event.online)).toEqual([
        true,
        false,
        true,
        false,
      ])
    })

    it('should need two down polls in a row to notify, though the first stores the event', async () => {
      const fake = setup({ online: true, at: new Date() })
      const poll = createPoll(undefined, {
        statusEvents: fake.statusEvents,
        onDown: fake.onDown,
      })
      answer(false)

      await pollOnce(fake, poll)
      expect(fake.events.map((event) => event.online)).toEqual([true, false])
      expect(fake.onDown).not.toHaveBeenCalled()

      await pollOnce(fake, poll)
      expect(fake.onDown).toHaveBeenCalledTimes(1)
    })

    it('should not count a down poll that pollNow runs right after the first as the second', async () => {
      const fake = setup({ online: true, at: new Date() })
      const poll = createPoll(undefined, {
        statusEvents: fake.statusEvents,
        onDown: fake.onDown,
      })
      answer(false)
      await pollOnce(fake, poll)

      vi.setSystemTime(Date.now() + 2000)
      await poll.pollNow()
      expect(fake.onDown).not.toHaveBeenCalled()

      await pollOnce(fake, poll)
      expect(fake.onDown).toHaveBeenCalledTimes(1)
    })

    it('should not notify for a server whose first event is down', async () => {
      const fake = setup()
      const poll = createPoll(undefined, {
        statusEvents: fake.statusEvents,
        onDown: fake.onDown,
      })
      answer(false)

      await pollOnce(fake, poll)
      await pollOnce(fake, poll)
      await pollOnce(fake, poll)

      expect(fake.events.map((event) => event.online)).toEqual([false])
      expect(fake.onDown).not.toHaveBeenCalled()
    })

    it('should not count a down poll that an up poll separates from the next one', async () => {
      const fake = setup({ online: true, at: new Date() })
      const poll = createPoll(undefined, {
        statusEvents: fake.statusEvents,
        onDown: fake.onDown,
      })
      answer(false)
      await pollOnce(fake, poll)
      answer(true)
      await pollOnce(fake, poll)
      answer(false)
      await pollOnce(fake, poll)

      expect(fake.onDown).not.toHaveBeenCalled()
    })

    it('should notify once per outage and again after the server was up', async () => {
      const fake = setup({ online: true, at: new Date() })
      const poll = createPoll(undefined, {
        statusEvents: fake.statusEvents,
        onDown: fake.onDown,
      })
      answer(false)
      for (let round = 0; round < 4; round += 1) {
        await pollOnce(fake, poll)
      }
      expect(fake.onDown).toHaveBeenCalledTimes(1)

      answer(true)
      await pollOnce(fake, poll)
      answer(false)
      await pollOnce(fake, poll)
      await pollOnce(fake, poll)

      expect(fake.onDown).toHaveBeenCalledTimes(2)
    })

    it('should read the previous state from the last event and not notify again after a restart', async () => {
      // the outage was told before the restart, so its push is no longer owed
      const fake = setup({ online: false, at: new Date() })
      answer(false)

      // a new instance has no memory of the outage
      await pollOnce(fake)
      await pollOnce(fake)
      await pollOnce(fake)

      expect(fake.statusEvents.insert).not.toHaveBeenCalled()
      expect(fake.onDown).not.toHaveBeenCalled()
    })

    it('should tell an outage after a restart between its two down polls', async () => {
      const fake = setup({ online: true, at: new Date() })
      answer(false)

      // the first instance logs the outage and stops before the second down poll
      await pollOnce(fake)
      expect(fake.onDown).not.toHaveBeenCalled()
      expect(fake.events.at(-1)?.notifyPending).toBe(true)

      // a new instance reads the owed push from the log
      await pollOnce(fake)
      await pollOnce(fake)

      expect(fake.onDown).toHaveBeenCalledTimes(1)
      expect(fake.events.at(-1)?.notifyPending).toBe(false)
    })

    it('should send the push only once when another poll claimed it first', async () => {
      const fake = setup({
        online: false,
        at: new Date(),
        notifyPending: true,
      })
      fake.statusEvents.claimNotification.mockResolvedValueOnce(false)
      answer(false)

      await pollOnce(fake)

      expect(fake.onDown).not.toHaveBeenCalled()
    })

    it('should drop an owed push that is too old instead of sending it', async () => {
      const fake = setup({
        online: false,
        at: new Date(Date.now() - DOWN_NOTIFICATION_MAX_AGE_MS - 1000),
        notifyPending: true,
      })
      answer(false)

      await pollOnce(fake)

      expect(fake.onDown).not.toHaveBeenCalled()
      expect(fake.events[0].notifyPending).toBe(false)
    })

    it('should store the recovery after a restart during an outage', async () => {
      const fake = setup({ online: false, at: new Date() })
      answer(true)

      await pollOnce(fake)

      expect(fake.events.map((event) => event.online)).toEqual([false, true])
    })

    it('should still store the info when the log fails', async () => {
      const fake = setup()
      const updateMock = vi.mocked(
        // the spy of setup, which is the one the poll calls
        vi.spyOn(GameServersRepository.prototype, 'updateGameServerInfos'),
      )
      fake.statusEvents.findLast.mockRejectedValue(new Error('database down'))
      answer(true)

      await pollOnce(fake)

      expect(updateMock).toHaveBeenCalledWith(1, queriedInfo(1))
      expect(log.error).toHaveBeenCalled()
    })
  })

  describe('simulated servers', () => {
    const simulated = () => createServerRow(5, false, null, true)

    const setupSimulated = (rows = [createServerRow(1), simulated()]) => {
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue(rows)
      return vi
        .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
        .mockResolvedValue(undefined)
    }

    const insertEvent = () => vi.fn(() => Promise.resolve())

    it('never queries a simulated server', async () => {
      const updateMock = setupSimulated()
      queryMock.mockResolvedValue(queryResult)

      await createPoll().handlePolling()

      expect(queryMock).toHaveBeenCalledOnce()
      expect(queryMock).toHaveBeenCalledWith(
        expect.objectContaining({ host: '10.0.0.1' }),
      )
      expect(updateMock).toHaveBeenCalledOnce()
      expect(updateMock).toHaveBeenCalledWith(1, queriedInfo(1))
    })

    it('stores the results of simulated servers with receiveSimulated', async () => {
      const updateMock = setupSimulated()
      const onPolled = vi.fn()
      const insert = insertEvent()
      const poll = createPoll(onPolled, {
        statusEvents: {
          findLast: vi.fn(() => Promise.resolve(null)),
          insert,
          claimNotification: vi.fn(() => Promise.resolve(false)),
        },
      })

      await poll.receiveSimulated([
        { server: simulated(), info: { ...queriedInfo(5), online: false } },
      ])

      expect(updateMock).toHaveBeenCalledWith(5, {
        ...queriedInfo(5),
        online: false,
      })
      expect(insert).toHaveBeenCalledOnce()
      expect(onPolled).toHaveBeenCalledOnce()
    })

    it('drops a result of a server that is not simulated in receiveSimulated', async () => {
      const updateMock = setupSimulated()
      const insert = insertEvent()
      const poll = createPoll(undefined, {
        statusEvents: {
          findLast: vi.fn(() => Promise.resolve(null)),
          insert,
          claimNotification: vi.fn(() => Promise.resolve(false)),
        },
      })

      await poll.receiveSimulated([
        { server: createServerRow(1), info: queriedInfo(1) },
      ])

      expect(updateMock).not.toHaveBeenCalled()
      expect(insert).not.toHaveBeenCalled()
    })

    it('drops a result of a server whose flag changed in between', async () => {
      const updateMock = setupSimulated([createServerRow(5)])
      const poll = createPoll()

      await poll.receiveSimulated([
        { server: simulated(), info: queriedInfo(5) },
      ])

      expect(updateMock).not.toHaveBeenCalled()
    })

    describe('outages', () => {
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] })
      })

      afterEach(() => {
        vi.useRealTimers()
      })

      it('sends SERVER_DOWN for a simulated outage confirmed after the minimum age', async () => {
        setupSimulated()
        const events: {
          id: number
          online: boolean
          at: Date
          notifyPending: boolean
        }[] = []
        const onDown = vi.fn(() => Promise.resolve())
        const poll = createPoll(undefined, {
          onDown,
          statusEvents: {
            findLast: vi.fn(() =>
              Promise.resolve(
                events.length ? { ...events[events.length - 1] } : null,
              ),
            ),
            insert: vi.fn(
              (
                _id: number,
                online: boolean,
                at: Date,
                notifyPending?: boolean,
              ) => {
                events.push({
                  id: events.length + 1,
                  online,
                  at,
                  notifyPending: notifyPending ?? false,
                })
                return Promise.resolve()
              },
            ),
            claimNotification: vi.fn((id: number) => {
              const event = events.find((entry) => entry.id === id)
              const claimed = event?.notifyPending === true
              if (event) {
                event.notifyPending = false
              }
              return Promise.resolve(claimed)
            }),
          },
        })
        const send = (online: boolean) =>
          poll.receiveSimulated([
            { server: simulated(), info: { ...queriedInfo(5), online } },
          ])

        await send(true)
        await send(false)
        expect(onDown).not.toHaveBeenCalled()
        vi.setSystemTime(Date.now() + DOWN_CONFIRMATION_MIN_AGE_MS)
        await send(false)

        expect(onDown).toHaveBeenCalledOnce()
      })
    })
  })

  describe('agent', () => {
    const AGENT_TOKEN = 't'.repeat(32)

    const setupAgent = (token = AGENT_TOKEN) => {
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue([createServerRow(1)])
      const updateMock = vi
        .spyOn(GameServersRepository.prototype, 'updateGameServerInfos')
        .mockResolvedValue(undefined)
      queryMock.mockResolvedValue(queryResult)
      const readAgentToken = vi.fn(() => Promise.resolve(token))
      const onPolled = vi.fn()
      const onAgentOffline = vi.fn(() => Promise.resolve())
      const poll = createPoll(onPolled, { readAgentToken, onAgentOffline })
      return { poll, updateMock, readAgentToken, onPolled, onAgentOffline }
    }

    const report = (online = true) => [
      {
        server: createServerRow(1, false, emptyInfo(1)),
        info: online ? queriedInfo(1) : emptyInfo(1),
      },
    ]

    // an agent whose last report is older than the limit, seen by a tick
    const goOffline = async (agent: ReturnType<typeof setupAgent>) => {
      await agent.poll.receiveReport(report(), AGENT_TOKEN)
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)
      await agent.poll.handlePolling()
    }

    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.clearAllTimers()
      vi.useRealTimers()
    })

    it('should query nothing while an agent token is set', async () => {
      const { poll, updateMock } = setupAgent()

      await poll.handlePolling()

      expect(queryMock).not.toHaveBeenCalled()
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('should poll by itself again once the token is cleared', async () => {
      const { poll, readAgentToken } = setupAgent()
      await poll.handlePolling()
      readAgentToken.mockResolvedValue('')

      await poll.handlePolling()

      expect(queryMock).toHaveBeenCalledOnce()
    })

    it('should store a report like an own poll', async () => {
      const { poll, updateMock, onPolled } = setupAgent()

      await poll.receiveReport(report(), AGENT_TOKEN)

      expect(updateMock).toHaveBeenCalledWith(1, queriedInfo(1))
      expect(onPolled).toHaveBeenCalledOnce()
    })

    it('should end an offline period when the agent touches the poll', async () => {
      const agent = setupAgent()
      await goOffline(agent)
      expect(agent.poll.isAgentOffline).toBe(true)
      agent.onPolled.mockClear()

      const isTouched = await agent.poll.touchAgent(AGENT_TOKEN)

      expect(isTouched).toBe(true)
      expect(agent.poll.isAgentOffline).toBe(false)
      expect(agent.poll.isAgentOnline()).toBe(true)
      expect(agent.onPolled).toHaveBeenCalledOnce()
    })

    it('should keep the agent online while only touched', async () => {
      const agent = setupAgent()
      await agent.poll.touchAgent(AGENT_TOKEN)
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS - 1)
      await agent.poll.touchAgent(AGENT_TOKEN)
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS - 1)

      await agent.poll.handlePolling()

      expect(agent.poll.isAgentOffline).toBe(false)
      expect(agent.onAgentOffline).not.toHaveBeenCalled()
    })

    it('should refuse a replaced token when touched', async () => {
      const agent = setupAgent()

      const isTouched = await agent.poll.touchAgent('other'.repeat(8))

      expect(isTouched).toBe(false)
      expect(agent.poll.isAgentOnline()).toBe(false)
    })

    it('should push SERVER_DOWN on the second down report', async () => {
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue([createServerRow(1)])
      vi.spyOn(
        GameServersRepository.prototype,
        'updateGameServerInfos',
      ).mockResolvedValue(undefined)
      const onDown = vi.fn(() => Promise.resolve())
      const events: {
        id: number
        online: boolean
        at: Date
        notifyPending: boolean
      }[] = [{ id: 1, online: true, at: new Date(), notifyPending: false }]
      const statusEvents = {
        findLast: vi.fn(() =>
          Promise.resolve({ ...events[events.length - 1] }),
        ),
        insert: vi.fn(
          (_id: number, online: boolean, at: Date, notifyPending?: boolean) => {
            events.push({
              id: events.length + 1,
              online,
              at,
              notifyPending: notifyPending ?? false,
            })
            return Promise.resolve()
          },
        ),
        claimNotification: vi.fn((id: number) => {
          const event = events.find((entry) => entry.id === id)
          const claimed = event?.notifyPending === true
          if (event) {
            event.notifyPending = false
          }
          return Promise.resolve(claimed)
        }),
      }
      const poll = createPoll(undefined, {
        readAgentToken: () => Promise.resolve(AGENT_TOKEN),
        statusEvents,
        onDown,
      })

      vi.advanceTimersByTime(GAME_SERVER_POLL_INTERVAL_MS)
      await poll.receiveReport(report(false), AGENT_TOKEN)
      expect(onDown).not.toHaveBeenCalled()
      vi.advanceTimersByTime(GAME_SERVER_POLL_INTERVAL_MS)
      await poll.receiveReport(report(false), AGENT_TOKEN)

      expect(onDown).toHaveBeenCalledOnce()
    })

    it('should go offline once two minutes pass without a report, and tell it once', async () => {
      const agent = setupAgent()

      await goOffline(agent)
      expect(agent.poll.isAgentOffline).toBe(true)
      expect(agent.onAgentOffline).toHaveBeenCalledOnce()

      vi.advanceTimersByTime(GAME_SERVER_POLL_INTERVAL_MS)
      await agent.poll.handlePolling()
      expect(agent.onAgentOffline).toHaveBeenCalledOnce()
    })

    it('should let the page know when the agent goes offline', async () => {
      const agent = setupAgent()
      await agent.poll.receiveReport(report(), AGENT_TOKEN)
      agent.onPolled.mockClear()
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

      await agent.poll.handlePolling()

      expect(agent.onPolled).toHaveBeenCalledOnce()
    })

    it('should not go offline within two minutes of a report', async () => {
      const agent = setupAgent()
      await agent.poll.receiveReport(report(), AGENT_TOKEN)
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS)

      await agent.poll.handlePolling()

      expect(agent.poll.isAgentOffline).toBe(false)
    })

    it('should go offline even when telling it fails', async () => {
      const agent = setupAgent()
      agent.onAgentOffline.mockRejectedValueOnce(new Error('push failed'))

      await goOffline(agent)

      expect(agent.poll.isAgentOffline).toBe(true)
      expect(log.error).toHaveBeenCalledWith(
        { err: expect.any(Error) as Error },
        'Telling that the poll agent is offline failed',
      )
    })

    it('should not go offline within two minutes of the first tick that saw the token', async () => {
      const { poll } = setupAgent()
      await poll.handlePolling()
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS)

      await poll.handlePolling()

      expect(poll.isAgentOffline).toBe(false)
    })

    it('should go offline once two minutes pass after the first tick that saw the token without any report', async () => {
      const { poll, onPolled } = setupAgent()
      await poll.handlePolling()
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

      await poll.handlePolling()

      expect(poll.isAgentOffline).toBe(true)
      expect(onPolled).toHaveBeenCalledOnce()
    })

    it('should send no push for an agent that never reported', async () => {
      const { poll, onAgentOffline } = setupAgent()
      await poll.handlePolling()
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

      await poll.handlePolling()
      vi.advanceTimersByTime(GAME_SERVER_POLL_INTERVAL_MS)
      await poll.handlePolling()

      expect(poll.isAgentOffline).toBe(true)
      expect(onAgentOffline).not.toHaveBeenCalled()
    })

    it('should end the offline period of an agent that never reported with its first report', async () => {
      const { poll, onPolled } = setupAgent()
      await poll.handlePolling()
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)
      await poll.handlePolling()
      onPolled.mockClear()

      await poll.receiveReport(
        [
          {
            server: createServerRow(1, false, queriedInfo(1)),
            info: queriedInfo(1),
          },
        ],
        AGENT_TOKEN,
      )

      expect(poll.isAgentOffline).toBe(false)
      expect(onPolled).toHaveBeenCalledOnce()
    })

    it('should count the time without a report anew once the token was cleared and set again', async () => {
      const agent = setupAgent()
      await agent.poll.handlePolling()
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS)
      agent.readAgentToken.mockResolvedValue('')
      await agent.poll.handlePolling()
      agent.readAgentToken.mockResolvedValue(AGENT_TOKEN)
      await agent.poll.handlePolling()
      vi.advanceTimersByTime(GAME_SERVER_POLL_INTERVAL_MS)

      await agent.poll.handlePolling()

      expect(agent.poll.isAgentOffline).toBe(false)
    })

    it('should end the offline period with a new report', async () => {
      const agent = setupAgent()
      await goOffline(agent)
      agent.onPolled.mockClear()
      // the same info as the last report, so only the end of the offline period is news
      await agent.poll.receiveReport(
        [
          {
            server: createServerRow(1, false, queriedInfo(1)),
            info: queriedInfo(1),
          },
        ],
        AGENT_TOKEN,
      )

      expect(agent.poll.isAgentOffline).toBe(false)
      expect(agent.onPolled).toHaveBeenCalledOnce()
    })

    it('should end the offline period once the token is cleared', async () => {
      const agent = setupAgent()
      await goOffline(agent)
      agent.readAgentToken.mockResolvedValue('')
      // the own poll finds what the agent reported last, so only the end of the offline period is news
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue([createServerRow(1, false, queriedInfo(1))])
      agent.onPolled.mockClear()

      await agent.poll.handlePolling()

      expect(agent.poll.isAgentOffline).toBe(false)
      expect(agent.onPolled).toHaveBeenCalledOnce()
    })

    it('should forget the heartbeat once the token is cleared, so a token set again counts from its first tick', async () => {
      const agent = setupAgent()
      await agent.poll.receiveReport(report(), AGENT_TOKEN)
      agent.readAgentToken.mockResolvedValue('')
      await agent.poll.handlePolling()
      agent.readAgentToken.mockResolvedValue(AGENT_TOKEN)
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

      await agent.poll.handlePolling()

      expect(agent.poll.isAgentOffline).toBe(false)
    })

    // a store held until released, as on a slow database
    const holdStore = (
      updateMock: ReturnType<typeof setupAgent>['updateMock'],
    ) => {
      let release: (() => void) | undefined
      updateMock.mockReturnValueOnce(
        new Promise((resolve) => {
          release = () => {
            resolve(undefined)
          }
        }),
      )
      return () => release?.()
    }

    it('should store a report only once the own poll stored its results', async () => {
      const { poll, updateMock, readAgentToken } = setupAgent()
      readAgentToken.mockResolvedValue('')
      const release = holdStore(updateMock)
      const polling = poll.handlePolling()
      await vi.advanceTimersByTimeAsync(0)
      expect(updateMock).toHaveBeenCalledOnce()

      // the token saved after the poll began, which the agent reports with
      readAgentToken.mockResolvedValue(AGENT_TOKEN)
      const receiving = poll.receiveReport(report(), AGENT_TOKEN)
      await vi.advanceTimersByTimeAsync(0)
      expect(updateMock).toHaveBeenCalledOnce()

      release()
      await Promise.all([polling, receiving])
      expect(updateMock).toHaveBeenCalledTimes(2)
    })

    // a query held until released, as on a server that is slow to answer
    const holdQuery = () => {
      let release: (() => void) | undefined
      queryMock.mockReturnValueOnce(
        new Promise((resolve) => {
          release = () => {
            resolve(queryResult)
          }
        }),
      )
      return () => release?.()
    }

    it('should drop the results of an own poll when a token was saved while it queried', async () => {
      const { poll, updateMock, readAgentToken } = setupAgent()
      readAgentToken.mockResolvedValueOnce('')
      const release = holdQuery()
      const polling = poll.handlePolling()
      await vi.advanceTimersByTimeAsync(0)

      const asking = poll.agentTokenChanged()
      release()
      await Promise.all([polling, asking])

      expect(queryMock).toHaveBeenCalledOnce()
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('should read the token once a round while no other one is saved', async () => {
      const { poll, updateMock, readAgentToken } = setupAgent('')

      await poll.handlePolling()

      expect(readAgentToken).toHaveBeenCalledOnce()
      expect(updateMock).toHaveBeenCalledOnce()
    })

    it('should not poll again when the token saved during a poll hands the servers to the agent', async () => {
      const { poll, readAgentToken } = setupAgent()
      readAgentToken.mockResolvedValueOnce('')
      const release = holdQuery()
      const polling = poll.handlePolling()
      await vi.advanceTimersByTimeAsync(0)

      const asking = poll.agentTokenChanged()
      release()
      await Promise.all([polling, asking])

      expect(queryMock).toHaveBeenCalledOnce()
      expect(poll.isAgentOffline).toBe(false)
    })

    it('should not store a report checked against a token that was cleared or replaced since', async () => {
      const { poll, updateMock, readAgentToken } = setupAgent()
      readAgentToken.mockResolvedValueOnce('')
      readAgentToken.mockResolvedValueOnce('n'.repeat(32))

      const isStoredAfterClear = await poll.receiveReport(report(), AGENT_TOKEN)
      const isStoredAfterReplace = await poll.receiveReport(
        report(),
        AGENT_TOKEN,
      )

      expect(isStoredAfterClear).toBe(false)
      expect(isStoredAfterReplace).toBe(false)
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('should compare a report with the info stored meanwhile, not with the one read before it waited', async () => {
      const { poll, onPolled } = setupAgent()
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue([createServerRow(1, false, queriedInfo(1))])

      // the report was read with empty info, but a report before it stored the same info already
      const isStored = await poll.receiveReport(report(), AGENT_TOKEN)

      expect(isStored).toBe(true)
      expect(onPolled).not.toHaveBeenCalled()
    })

    it('should drop a result whose server was deleted or moved while the report waited', async () => {
      const { poll, updateMock } = setupAgent()
      const row = createServerRow(1)
      vi.spyOn(
        GameServersRepository.prototype,
        'findAllWithInfo',
      ).mockResolvedValue([
        { ...row, gameServers: { ...row.gameServers, ip: '10.0.0.99' } },
      ])

      await poll.receiveReport(
        [...report(), { server: createServerRow(2), info: queriedInfo(2) }],
        AGENT_TOKEN,
      )

      expect(updateMock).not.toHaveBeenCalled()
    })

    it('should store the next report after one that failed', async () => {
      const { poll, updateMock, onPolled } = setupAgent()
      onPolled.mockImplementationOnce(() => {
        throw new Error('socket closed')
      })

      await expect(poll.receiveReport(report(), AGENT_TOKEN)).rejects.toThrow(
        'socket closed',
      )
      await poll.receiveReport(report(), AGENT_TOKEN)

      expect(updateMock).toHaveBeenCalledTimes(2)
    })

    it('should wait on stop for a report that is still stored', async () => {
      const { poll, updateMock } = setupAgent()
      const release = holdStore(updateMock)
      const receiving = poll.receiveReport(report(), AGENT_TOKEN)
      let isStopped = false
      void poll.stopPoll().then(() => {
        isStopped = true
      })
      await vi.advanceTimersByTimeAsync(0)
      expect(isStopped).toBe(false)

      release()
      await receiving
      await vi.advanceTimersByTimeAsync(0)
      expect(isStopped).toBe(true)
    })

    it('should not poll on pollNow while a token is set', async () => {
      const { poll, readAgentToken } = setupAgent()

      await poll.pollNow()

      expect(readAgentToken).toHaveBeenCalled()
      expect(queryMock).not.toHaveBeenCalled()
    })
  })
})

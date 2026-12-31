import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { QueryOptions, QueryResult } from 'gamedig'
import GameServersRepository from '../db/repository/GameServers'
import GamedigGameServerPoll, {
  type GamedigGameServerPollOptions,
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
) => ({
  gameServers: {
    id,
    gamedigId: 'counterstrike2',
    ip: `10.0.0.${id}`,
    port: '27015',
    customServer,
  },
  gameServerInfo,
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

  describe('pollNow', () => {
    it('should poll right away when no poll is running', async () => {
      const findAllWithInfoMock = vi
        .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
        .mockResolvedValue([createServerRow(1)])
      vi.spyOn(
        GameServersRepository.prototype,
        'updateGameServerInfos',
      ).mockResolvedValue(undefined)
      queryMock.mockResolvedValue(queryResult)

      await createPoll().pollNow()

      expect(findAllWithInfoMock).toHaveBeenCalledOnce()
    })

    it('should poll once more after a running poll, however often it was asked meanwhile', async () => {
      const findAllWithInfoMock = vi
        .spyOn(GameServersRepository.prototype, 'findAllWithInfo')
        .mockResolvedValue([createServerRow(1)])
      vi.spyOn(
        GameServersRepository.prototype,
        'updateGameServerInfos',
      ).mockResolvedValue(undefined)
      queryMock.mockResolvedValue(queryResult)
      const poll = createPoll()

      const running = poll.handlePolling()
      await Promise.all([poll.pollNow(), poll.pollNow(), poll.pollNow()])
      await running

      expect(findAllWithInfoMock).toHaveBeenCalledTimes(2)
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

    expect(findAllWithInfoMock).toHaveBeenCalledTimes(2)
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
      { err: expect.any(Error), serverId: 1 },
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

    it('should start no poll once stopped', async () => {
      const held = holdPoll()
      const poll = createPoll()
      await poll.startPoll()
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS)

      const stopping = poll.stopPoll()
      held.finish()
      await stopping
      await vi.advanceTimersByTimeAsync(GAME_SERVER_POLL_INTERVAL_MS * 2)

      expect(held.findAllWithInfo).toHaveBeenCalledOnce()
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
            (_id: number, online: boolean, at: Date, notifyPending = false) => {
              events.push({ id: events.length + 1, online, at, notifyPending })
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
})

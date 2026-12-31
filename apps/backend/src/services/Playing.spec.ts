import type { Mock } from 'vitest'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import EtiPlayersRepository from '../db/repository/EtiPlayers'
import EtiGameSessionsRepository from '../db/repository/EtiGameSessions'
import { EtiPlayerSource } from '../db/schema/independent/etiPlayers'
import PlayingService, {
  EtiReport,
  MAX_PLAYING_MACHINES,
  PlayingServiceEvent,
} from './Playing'

describe('PlayingService', () => {
  // The cap specs fill the players table, which the repository specs would see, so this spec has a database of its own.
  let isolated: IsolatedDatabase
  let players: EtiPlayersTestRepository
  let sessions: EtiGameSessionsTestRepository
  let now: Date
  let service: PlayingService
  let listener: Mock

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    players = new EtiPlayersTestRepository(isolated.db)
    sessions = new EtiGameSessionsTestRepository(isolated.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  beforeEach(async () => {
    await sessions.deleteAll()
    await players.deleteAll()
    now = new Date('2026-11-26T10:00:00Z')
    service = new PlayingService(players, sessions, () => now)
    listener = vi.fn()
    service.event.on(PlayingServiceEvent.UPDATED, listener)
  })

  afterAll(async () => {
    await isolated.stop()
  })

  const report = (overwrite: Partial<EtiReport> = {}): EtiReport => ({
    hash: 'hash-1',
    ip: '10.0.0.1',
    name: 'Anna',
    etiGameId: 'aoe',
    hardware: { cpu: 'Ryzen', mainboard: 'Asus B550', hostname: 'pc-anna' },
    ...overwrite,
  })

  const playerId = async (hash = 'hash-1') =>
    (await players.findBySourceKey(EtiPlayerSource.ETI, hash))!.id

  const seedPlayers = async (source: EtiPlayerSource) => {
    for (let index = 0; index < MAX_PLAYING_MACHINES; index++) {
      await players.seedEntry({ source, sourceKey: `seed-${index}` })
    }
  }

  it('should open a session for a new machine and emit updated', async () => {
    expect(await service.report(report())).toBe(true)

    const player = await players.findBySourceKey(EtiPlayerSource.ETI, 'hash-1')
    expect(player?.cpu).toBe('Ryzen')
    expect(player?.hostname).toBe('pc-anna')
    const open = await sessions.findOpenByPlayer(player!.id)
    expect(open?.etiGameId).toBe('aoe')
    expect(open?.startedAt).toEqual(now)
    expect(listener).toHaveBeenCalledOnce()
  })

  it('should not open a second session or emit for a repeated report of the same game', async () => {
    await service.report(report())
    listener.mockClear()
    now = new Date('2026-11-26T10:05:00Z')

    expect(await service.report(report())).toBe(true)

    expect(await sessions.findOpenSummary()).toHaveLength(1)
    expect(listener).not.toHaveBeenCalled()
  })

  it('should not open two sessions for reports of one machine at once', async () => {
    // The shared connection runs one statement after the other, so every report gets a connection of its own.
    const concurrentServices = await Promise.all(
      [1, 2, 3, 4].map(async () => {
        const db = await isolated.connect()
        return new PlayingService(
          new EtiPlayersRepository(db),
          new EtiGameSessionsRepository(db),
          () => now,
        )
      }),
    )

    await Promise.all(
      concurrentServices.map(async (concurrent) => {
        await concurrent.report(report())
      }),
    )

    expect(await sessions.findOpenSummary()).toHaveLength(1)
  })

  it('should end the open session and open one for another game', async () => {
    await service.report(report())
    now = new Date('2026-11-26T10:30:00Z')

    await service.report(report({ etiGameId: 'csgo' }))

    const open = await sessions.findOpenByPlayer(await playerId())
    expect(open?.etiGameId).toBe('csgo')
    expect(await sessions.findOpenSummary()).toHaveLength(1)
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('should end the open session for a report without a game and emit updated', async () => {
    await service.report(report())
    listener.mockClear()

    await service.report(report({ etiGameId: '' }))

    expect(await sessions.findOpenByPlayer(await playerId())).toBeUndefined()
    expect(listener).toHaveBeenCalledOnce()
  })

  it('should neither open a session nor emit for a report without a game and none open', async () => {
    await service.report(report({ etiGameId: '' }))

    expect(await sessions.findOpenSummary()).toHaveLength(0)
    expect(listener).not.toHaveBeenCalled()
  })

  it('should emit updated when the name changes during a session', async () => {
    await service.report(report())
    listener.mockClear()

    await service.report(report({ name: 'Anna 2' }))

    expect(listener).toHaveBeenCalledOnce()
    expect((await sessions.findOpenSummary())[0].player).toBe('Anna 2')
  })

  it('should not emit when the name changes without an open session', async () => {
    await service.report(report({ etiGameId: '' }))

    await service.report(report({ etiGameId: '', name: 'Anna 2' }))

    expect(listener).not.toHaveBeenCalled()
  })

  it('should refuse a new machine once 1000 eti players exist', async () => {
    await seedPlayers(EtiPlayerSource.ETI)

    expect(await service.report(report())).toBe(false)

    expect(
      await players.findBySourceKey(EtiPlayerSource.ETI, 'hash-1'),
    ).toBeUndefined()
    expect(listener).not.toHaveBeenCalled()
  }, 60_000)

  it('should still accept a known machine once 1000 eti players exist', async () => {
    await service.report(report())
    await seedPlayers(EtiPlayerSource.ETI)

    expect(await service.report(report({ etiGameId: 'csgo' }))).toBe(true)
  }, 60_000)

  it('should accept a new eti machine while 1000 lanServer players exist', async () => {
    await seedPlayers(EtiPlayerSource.LAN_SERVER)

    expect(await service.report(report())).toBe(true)
  }, 60_000)

  it('endPlayer should end the open session and return false when none is open', async () => {
    await service.report(report())
    const id = await playerId()
    listener.mockClear()

    expect(await service.endPlayer(id)).toBe(true)
    expect(await sessions.findOpenByPlayer(id)).toBeUndefined()
    expect(listener).toHaveBeenCalledOnce()

    expect(await service.endPlayer(id)).toBe(false)
    expect(listener).toHaveBeenCalledOnce()
  })

  it('endGame should end every open session of the game', async () => {
    await service.report(report())
    await service.report(report({ hash: 'hash-2', name: 'Ben' }))
    await service.report(report({ hash: 'hash-3', etiGameId: 'csgo' }))
    listener.mockClear()

    expect(await service.endGame('aoe')).toBe(true)

    const open = await sessions.findOpenSummary()
    expect(open.map((session) => session.etiGameId)).toEqual(['csgo'])
    expect(listener).toHaveBeenCalledOnce()
    expect(await service.endGame('aoe')).toBe(false)
  })

  it('notifyChanged should emit updated', () => {
    service.notifyChanged()

    expect(listener).toHaveBeenCalledOnce()
  })
})

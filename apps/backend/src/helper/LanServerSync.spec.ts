import type { Mock } from 'vitest'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import type { FastifyBaseLogger } from 'fastify'
import { renameSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { eq } from 'drizzle-orm'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  type IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'
import createLanServerDb, {
  type FixtureOptions,
} from '~/tests/lanServer/createLanServerDb'
import etiGameSessionsTable from '../db/schema/independent/etiGameSessions'
import { EtiPlayerSource } from '../db/schema/independent/etiPlayers'
import { LanServerSchemaError } from '../services/lanServer/readLanServerDb'
import LanServerSync from './LanServerSync'

describe('LanServerSync', () => {
  // The sync empties and counts whole tables, so the spec has a database of its own.
  let isolated: IsolatedDatabase
  let players: EtiPlayersTestRepository
  let sessions: EtiGameSessionsTestRepository
  let onChanged: Mock
  let log: { warn: Mock; info: Mock; error: Mock }
  let cutoff: Date | null
  let removers: (() => void)[] = []

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    players = new EtiPlayersTestRepository(isolated.db)
    sessions = new EtiGameSessionsTestRepository(isolated.db)
  }, ISOLATED_DATABASE_TIMEOUT)

  beforeEach(async () => {
    await sessions.deleteAll()
    await players.deleteAll()
    onChanged = vi.fn()
    log = { warn: vi.fn(), info: vi.fn(), error: vi.fn() }
    cutoff = null
  })

  afterEach(() => {
    for (const remove of removers) {
      remove()
    }
    removers = []
  })

  afterAll(async () => {
    await isolated.stop()
  })

  const fixture = (options: FixtureOptions) => {
    const created = createLanServerDb(options)
    removers.push(created.remove)
    return created.path
  }

  const createSync = (path: string) =>
    new LanServerSync(path, {
      players,
      sessions,
      parties: { findLastArchivedAt: () => Promise.resolve(cutoff) },
      log: log as unknown as FastifyBaseLogger,
      onChanged,
    })

  // Writes to the fixture as the lan-server would while LanLoft reads it.
  const write = (path: string, query: string, ...params: SQLInputValue[]) => {
    const db = new DatabaseSync(path)
    try {
      db.prepare(query).run(...params)
    } finally {
      db.close()
    }
  }

  const findSession = async (lanServerSessionId: number) => {
    const [session] = await isolated.db
      .select()
      .from(etiGameSessionsTable)
      .where(eq(etiGameSessionsTable.lanServerSessionId, lanServerSessionId))
    return session
  }

  const allSessions = async () =>
    await isolated.db.select().from(etiGameSessionsTable)

  it('should copy players with their hardware and open sessions, and call onChanged once', async () => {
    const path = fixture({
      players: [
        { uid: 'uid-1', nickname: 'Anna', cpu: 'Ryzen 7', ramGb: 32 },
        { uid: 'uid-2', nickname: 'Bert', gpu: '', ramGb: 0 },
      ],
      sessions: [
        { id: 1, uid: 'uid-1', gameId: 'CSGO' },
        { id: 2, uid: 'uid-2', gameId: 'WC3' },
      ],
    })

    await createSync(path).syncNow()

    const anna = await players.findBySourceKey(
      EtiPlayerSource.LAN_SERVER,
      'uid-1',
    )
    expect(anna).toMatchObject({
      name: 'Anna',
      ip: '10.0.0.1',
      hostname: 'PC-1',
      macAddress: 'aa:bb',
      cpu: 'Ryzen 7',
      gpu: 'gpu',
      ramGb: 32,
      mainboard: 'board',
      osEdition: 'Windows 11',
      firstSeenAt: new Date('2026-11-26T08:00:00Z'),
      lastSeenAt: new Date('2026-11-26T09:00:00Z'),
    })
    const bert = await players.findBySourceKey(
      EtiPlayerSource.LAN_SERVER,
      'uid-2',
    )
    expect(bert?.gpu).toBeNull()
    expect(bert?.ramGb).toBeNull()
    const summary = await sessions.findOpenSummary()
    expect(summary).toHaveLength(2)
    expect(summary).toContainEqual({
      playerId: anna?.id,
      player: 'Anna',
      etiGameId: 'csgo',
    })
    const session = await findSession(1)
    expect(session.startedAt).toEqual(new Date('2026-11-26T08:26:21.634Z'))
    expect(session.endedAt).toBeNull()
    expect(session.durationSeconds).toBeNull()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('should not call onChanged when nothing changed on a second tick', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1' }, { uid: 'uid-2' }],
      sessions: [
        { id: 1, uid: 'uid-1' },
        { id: 2, uid: 'uid-2' },
      ],
    })
    const sync = createSync(path)

    await sync.syncNow()
    await sync.syncNow()

    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(await allSessions()).toHaveLength(2)
  })

  it('should end a session once the lan-server ended it', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1' }],
      sessions: [{ id: 1, uid: 'uid-1' }],
    })
    const sync = createSync(path)
    await sync.syncNow()

    write(
      path,
      'UPDATE game_sessions SET ended_at = ?, duration_s = ? WHERE id = 1',
      '2026-11-26 09:00:00.000000000 +0000 UTC m=+2090.1',
      2018,
    )
    await sync.syncNow()

    const session = await findSession(1)
    expect(session.endedAt).toEqual(new Date('2026-11-26T09:00:00Z'))
    expect(session.durationSeconds).toBe(2018)
    expect(await sessions.findOpenSummary()).toEqual([])
    expect(onChanged).toHaveBeenCalledTimes(2)
  })

  it('should keep a session an admin ended closed while the lan-server still has it open', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1' }],
      sessions: [{ id: 1, uid: 'uid-1' }],
    })
    const sync = createSync(path)
    await sync.syncNow()
    const player = await players.findBySourceKey(
      EtiPlayerSource.LAN_SERVER,
      'uid-1',
    )
    await sessions.endOpenByPlayer(player!.id, new Date('2026-11-26T09:10:00Z'))

    await sync.syncNow()
    await sync.syncNow()

    expect(await sessions.findOpenSummary()).toEqual([])
    expect((await findSession(1)).endedAt).toEqual(
      new Date('2026-11-26T09:10:00Z'),
    )
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('should show only the newest open session of a player with two', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1', nickname: 'Anna' }],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'WC3',
          startedAt: '2026-11-26 08:26:00',
        },
        {
          id: 2,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: '2026-11-26 09:39:00',
        },
      ],
    })
    const sync = createSync(path)

    await sync.syncNow()
    await sync.syncNow()

    const summary = await sessions.findOpenSummary()
    expect(summary).toHaveLength(1)
    expect(summary[0]).toMatchObject({ player: 'Anna', etiGameId: 'rocket' })
    const wc3 = await findSession(1)
    expect(wc3.endedAt).toEqual(new Date('2026-11-26T09:39:00Z'))
    expect(wc3.durationSeconds).toBe(4380)
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('should skip sessions that ended before the last archive and copy one that is still open', async () => {
    cutoff = new Date('2026-11-26T09:00:00Z')
    const path = fixture({
      players: [
        { uid: 'uid-1', lastSeen: '2026-11-26 09:30:00' },
        { uid: 'uid-gone', lastSeen: '2026-11-26 08:30:00' },
      ],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'WC3',
          startedAt: '2026-11-26 08:00:00',
          endedAt: '2026-11-26 08:50:00',
          durationSeconds: 3000,
        },
        {
          id: 2,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: '2026-11-26 08:55:00',
        },
        {
          id: 3,
          uid: 'uid-gone',
          gameId: 'WC3',
          startedAt: '2026-11-26 08:00:00',
          endedAt: '2026-11-26 08:20:00',
          durationSeconds: 1200,
        },
      ],
    })

    await createSync(path).syncNow()

    const copied = await allSessions()
    expect(copied).toHaveLength(1)
    expect(copied[0].lanServerSessionId).toBe(2)
    expect(copied[0].startedAt).toEqual(new Date('2026-11-26T08:55:00Z'))
    expect(
      await players.findBySourceKey(EtiPlayerSource.LAN_SERVER, 'uid-gone'),
    ).toBeUndefined()
  })

  it('should copy a player last seen before the archive whose open session started after it', async () => {
    cutoff = new Date('2026-11-26T09:00:00Z')
    const path = fixture({
      players: [
        { uid: 'uid-1', nickname: 'Anna', lastSeen: '2026-11-26 08:30:00' },
      ],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: '2026-11-26 09:10:00',
        },
      ],
    })

    await createSync(path).syncNow()

    const summary = await sessions.findOpenSummary()
    expect(summary).toHaveLength(1)
    expect(summary[0]).toMatchObject({ player: 'Anna', etiGameId: 'rocket' })
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('should end an old open session that newer ended ones follow at the next start', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1' }],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'WC3',
          startedAt: '2026-11-26 08:00:00',
        },
        {
          id: 2,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: '2026-11-26 08:30:00',
          endedAt: '2026-11-26 08:40:00',
          durationSeconds: 600,
        },
        {
          id: 3,
          uid: 'uid-1',
          gameId: 'CSGO',
          startedAt: '2026-11-26 08:45:00',
          endedAt: '2026-11-26 08:50:00',
          durationSeconds: 300,
        },
      ],
    })

    await createSync(path).syncNow()

    expect(await sessions.findOpenSummary()).toEqual([])
    const wc3 = await findSession(1)
    expect(wc3.endedAt).toEqual(new Date('2026-11-26T08:30:00Z'))
    expect(wc3.durationSeconds).toBe(1800)
  })

  it('should not copy an old open session after an archive when newer sessions before it followed', async () => {
    cutoff = new Date('2026-11-26T09:00:00Z')
    const path = fixture({
      players: [{ uid: 'uid-1', lastSeen: '2026-11-26 09:30:00' }],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'WC3',
          startedAt: '2026-11-26 08:00:00',
        },
        {
          id: 2,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: '2026-11-26 08:30:00',
          endedAt: '2026-11-26 08:40:00',
          durationSeconds: 600,
        },
      ],
    })

    await createSync(path).syncNow()

    expect(await allSessions()).toEqual([])
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('should cut the texts of a player and a game to the length of their columns', async () => {
    const long = 'x'.repeat(300)
    const path = fixture({
      players: [
        {
          uid: 'uid-1',
          nickname: long,
          hostname: long,
          ipAddress: '1'.repeat(60),
          macAddress: long,
          cpu: long,
          gpu: long,
          mainboard: long,
          osEdition: long,
        },
      ],
      sessions: [{ id: 1, uid: 'uid-1', gameId: long }],
    })

    await createSync(path).syncNow()

    expect(log.warn).not.toHaveBeenCalled()
    const player = await players.findBySourceKey(
      EtiPlayerSource.LAN_SERVER,
      'uid-1',
    )
    expect(player).toMatchObject({
      name: 'x'.repeat(191),
      ip: '1'.repeat(45),
      hostname: 'x'.repeat(191),
      macAddress: 'x'.repeat(191),
      cpu: 'x'.repeat(191),
      gpu: 'x'.repeat(191),
      mainboard: 'x'.repeat(191),
      osEdition: 'x'.repeat(191),
    })
    expect((await findSession(1)).etiGameId).toBe('x'.repeat(191))
  })

  it('should skip a player whose uid is longer than its column, with its sessions, and warn once', async () => {
    const path = fixture({
      players: [{ uid: 'u'.repeat(300) }, { uid: 'uid-1', nickname: 'Anna' }],
      sessions: [
        { id: 1, uid: 'u'.repeat(300), gameId: 'WC3' },
        { id: 2, uid: 'uid-1', gameId: 'ROCKET' },
      ],
    })
    const sync = createSync(path)

    await sync.syncNow()
    await sync.syncNow()

    const summary = await sessions.findOpenSummary()
    expect(summary).toHaveLength(1)
    expect(summary[0]).toMatchObject({ player: 'Anna', etiGameId: 'rocket' })
    expect(await allSessions()).toHaveLength(1)
    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.info).not.toHaveBeenCalled()
  })

  it('should warn about unreadable rows once while their count stays the same', async () => {
    const path = fixture({
      players: [
        { uid: 'uid-1', firstSeen: 'not a time' },
        { uid: 'uid-2', nickname: 'Anna' },
      ],
    })
    const sync = createSync(path)

    await sync.syncNow()
    await sync.syncNow()

    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.warn).toHaveBeenCalledWith(
      { skippedRows: 1 },
      'Skipped unreadable rows of the lan-server database',
    )
  })

  it('should copy a skipped session once it became readable, after a later one was copied', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1' }],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: 'not a time',
          endedAt: '2026-11-26 09:00:00',
        },
        {
          id: 2,
          uid: 'uid-1',
          gameId: 'CSGO',
          startedAt: '2026-11-26 10:00:00',
        },
      ],
    })
    const sync = createSync(path)
    await sync.syncNow()
    expect(await findSession(1)).toBeUndefined()

    write(
      path,
      "UPDATE game_sessions SET started_at = '2026-11-26 08:00:00' WHERE id = 1",
    )
    await sync.syncNow()

    expect(await findSession(1)).toMatchObject({ etiGameId: 'rocket' })
    expect(log.info).toHaveBeenCalledWith(
      'The lan-server database has no unreadable rows anymore',
    )
  })

  it('should copy a session whose player row was unreadable once the row is readable, after a later one was copied', async () => {
    const path = fixture({
      players: [
        { uid: 'uid-1', nickname: 'Anna', firstSeen: 'not a time' },
        { uid: 'uid-2', nickname: 'Ben' },
      ],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: '2026-11-26 10:00:00',
        },
        {
          id: 2,
          uid: 'uid-2',
          gameId: 'CSGO',
          startedAt: '2026-11-26 10:00:00',
        },
      ],
    })
    const sync = createSync(path)
    await sync.syncNow()
    expect(await findSession(1)).toBeUndefined()
    expect(await findSession(2)).toBeDefined()

    write(
      path,
      "UPDATE players SET first_seen = '2026-11-26 08:00:00' WHERE uid = 'uid-1'",
    )
    await sync.syncNow()

    expect(await findSession(1)).toMatchObject({ etiGameId: 'rocket' })
  })

  it('should copy a session whose player the lan-server wrote only later', async () => {
    const path = fixture({
      players: [{ uid: 'uid-2', nickname: 'Ben' }],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: '2026-11-26 10:00:00',
        },
        {
          id: 2,
          uid: 'uid-2',
          gameId: 'CSGO',
          startedAt: '2026-11-26 10:00:00',
        },
      ],
    })
    const sync = createSync(path)
    await sync.syncNow()
    expect(await findSession(1)).toBeUndefined()

    write(
      path,
      "INSERT INTO players (uid, nickname, hostname, ip_address, mac_address, cpu, gpu, ram_gb, mainboard, os_edition, first_seen, last_seen) VALUES ('uid-1', 'Anna', '', '', '', '', '', 0, '', '', '2026-11-26 08:00:00', '2026-11-26 10:00:00')",
    )
    await sync.syncNow()

    expect(await findSession(1)).toMatchObject({ etiGameId: 'rocket' })
  })

  it('should keep an open session open when a session with a higher id started before it', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1' }],
      sessions: [
        {
          id: 1,
          uid: 'uid-1',
          gameId: 'ROCKET',
          startedAt: '2026-11-26 08:30:00',
        },
        {
          id: 2,
          uid: 'uid-1',
          gameId: 'WC3',
          startedAt: '2026-11-26 08:00:00',
          endedAt: '2026-11-26 08:10:00',
          durationSeconds: 600,
        },
      ],
    })

    await createSync(path).syncNow()

    const rocket = await findSession(1)
    expect(rocket.endedAt).toBeNull()
    expect(await sessions.findOpenSummary()).toHaveLength(1)
  })

  describe('pause', () => {
    const endedSessionFixture = () =>
      fixture({
        players: [{ uid: 'uid-1', lastSeen: '2026-11-26 09:00:00' }],
        sessions: [
          {
            id: 1,
            uid: 'uid-1',
            gameId: 'WC3',
            startedAt: '2026-11-26 08:00:00',
            endedAt: '2026-11-26 08:50:00',
            durationSeconds: 3000,
          },
        ],
      })

    // What the archive does to the sync's tables: it empties them and moves the cutoff past their sessions.
    const wipe = async () => {
      await sessions.deleteAll()
      await players.deleteAll()
      cutoff = new Date('2026-11-26T10:00:00Z')
    }

    it('should not let a tick started during the paused work bring wiped rows back', async () => {
      const sync = createSync(endedSessionFixture())
      let tick: Promise<void> | undefined

      await sync.pause(async () => {
        tick = sync.syncNow()
        await wipe()
      })
      await tick

      expect(await allSessions()).toEqual([])
      expect(
        await players.findBySourceKey(EtiPlayerSource.LAN_SERVER, 'uid-1'),
      ).toBeUndefined()
    })

    it('should wait for a running tick before the paused work starts', async () => {
      const sync = createSync(endedSessionFixture())

      const tick = sync.syncNow()
      const result = await sync.pause(async () => {
        await wipe()
        return 'archived'
      })
      await tick
      await sync.syncNow()

      expect(result).toBe('archived')
      expect(await allSessions()).toEqual([])
      expect(
        await players.findBySourceKey(EtiPlayerSource.LAN_SERVER, 'uid-1'),
      ).toBeUndefined()
    })

    it('should read the player ids again after the paused work, which may have replaced the players', async () => {
      const sync = createSync(endedSessionFixture())
      await sync.syncNow()
      const before = await players.findBySourceKey(
        EtiPlayerSource.LAN_SERVER,
        'uid-1',
      )

      // What a restore of a backup from the same party does: the same cutoff, the same players under other ids.
      await sync.pause(async () => {
        await sessions.deleteAll()
        await players.deleteAll()
      })
      await sync.syncNow()

      const after = await players.findBySourceKey(
        EtiPlayerSource.LAN_SERVER,
        'uid-1',
      )
      expect(after?.id).toBeDefined()
      expect(after?.id).not.toBe(before?.id)
      expect(await findSession(1)).toMatchObject({ playerId: after?.id })
      expect(log.warn).not.toHaveBeenCalled()
    })

    it('should sync again after the paused work failed', async () => {
      const sync = createSync(endedSessionFixture())

      await expect(
        sync.pause(() => Promise.reject(new Error('archive failed'))),
      ).rejects.toThrow('archive failed')
      await sync.syncNow()

      expect(await allSessions()).toHaveLength(1)
    })
  })

  it('should warn once for a missing file and sync once it exists', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1' }],
      sessions: [{ id: 1, uid: 'uid-1' }],
    })
    renameSync(path, `${path}.away`)
    const sync = createSync(path)

    await sync.syncNow()
    await sync.syncNow()

    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.info).not.toHaveBeenCalled()
    expect(onChanged).not.toHaveBeenCalled()

    renameSync(`${path}.away`, path)
    await sync.syncNow()
    await sync.syncNow()

    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.info).toHaveBeenCalledTimes(1)
    expect(await sessions.findOpenSummary()).toHaveLength(1)
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('should warn once for a schema mismatch and keep running', async () => {
    const path = fixture({
      omitColumn: { table: 'game_sessions', column: 'duration_s' },
    })
    const sync = createSync(path)

    await expect(sync.syncNow()).resolves.toBeUndefined()
    await expect(sync.syncNow()).resolves.toBeUndefined()

    expect(log.warn).toHaveBeenCalledTimes(1)
    expect(log.warn).toHaveBeenCalledWith(
      { err: expect.any(LanServerSchemaError) as LanServerSchemaError },
      expect.any(String),
    )
    expect(onChanged).not.toHaveBeenCalled()
  })

  it("should warn and copy nothing when the source's highest id is below the stored one", async () => {
    const path = fixture({
      players: [{ uid: 'uid-1' }],
      sessions: [{ id: 10, uid: 'uid-1', gameId: 'WC3' }],
    })
    const sync = createSync(path)
    await sync.syncNow()

    // A fresh lan-server database starts its ids at 1 again.
    write(path, 'DELETE FROM game_sessions')
    write(
      path,
      "INSERT INTO game_sessions(id, uid, game_id, started_at, ended_at, duration_s) VALUES (1, 'uid-1', 'ROCKET', '2026-11-26 09:39:00', NULL, 0)",
    )
    await sync.syncNow()
    await sync.syncNow()

    expect(log.warn).toHaveBeenCalledTimes(1)
    const copied = await allSessions()
    expect(copied).toHaveLength(1)
    expect(copied[0].lanServerSessionId).toBe(10)
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  // Stored as game '' the session would hide the player from the page and count as its open session.
  it('should not copy a session without a game', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1', nickname: 'Anna' }],
      sessions: [{ id: 1, uid: 'uid-1', gameId: '' }],
    })

    await createSync(path).syncNow()

    expect(await allSessions()).toEqual([])
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('should write only the players that changed since the last tick', async () => {
    const path = fixture({
      players: [
        { uid: 'uid-1', nickname: 'Anna' },
        { uid: 'uid-2', nickname: 'Bert' },
      ],
      sessions: [{ id: 1, uid: 'uid-1', gameId: 'CSGO' }],
    })
    const sync = createSync(path)
    await sync.syncNow()
    const upsert = vi.spyOn(players, 'upsert')

    write(path, "UPDATE players SET nickname = 'Bertie' WHERE uid = 'uid-2'")
    await sync.syncNow()

    expect(upsert).toHaveBeenCalledOnce()
    expect(upsert.mock.calls[0][0]).toMatchObject({ sourceKey: 'uid-2' })
    expect(await sessions.findOpenSummary()).toHaveLength(1)
    upsert.mockRestore()
  })

  // The archive wipes the players, so an id kept from before it would point nowhere.
  it('should write every player again once the cutoff changed', async () => {
    const path = fixture({
      players: [{ uid: 'uid-1', nickname: 'Anna' }],
      sessions: [{ id: 1, uid: 'uid-1', gameId: 'CSGO' }],
    })
    const sync = createSync(path)
    await sync.syncNow()
    const upsert = vi.spyOn(players, 'upsert')

    cutoff = new Date('2026-11-26T08:30:00Z')
    await sync.syncNow()

    expect(upsert).toHaveBeenCalledOnce()
    upsert.mockRestore()
  })
})

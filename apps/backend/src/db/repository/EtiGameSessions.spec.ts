import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import { eq } from 'drizzle-orm'
import etiGameSessionsTable from '~/src/db/schema/independent/etiGameSessions'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

describe('EtiGameSessionsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let sessions: EtiGameSessionsTestRepository
  let players: EtiPlayersTestRepository
  let games: GamesTestRepository

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    sessions = new EtiGameSessionsTestRepository(drizzleSetup.db)
    players = new EtiPlayersTestRepository(drizzleSetup.db)
    games = new GamesTestRepository(drizzleSetup.db)
  })

  beforeEach(async () => {
    await sessions.deleteAll()
    await players.deleteAll()
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it("should open a session and find it as the player's open one", async () => {
    const player = await players.seedEntry()
    const startedAt = new Date('2026-11-26T10:00:00.123Z')

    const id = await sessions.open(player.id, 'aoe', startedAt)

    const open = await sessions.findOpenByPlayer(player.id)
    expect(open?.id).toBe(id)
    expect(open?.etiGameId).toBe('aoe')
    expect(open?.startedAt).toEqual(startedAt)
    expect(open?.endedAt).toBeNull()
  })

  it('should end the open session with its duration', async () => {
    const player = await players.seedEntry()
    await sessions.open(player.id, 'aoe', new Date('2026-11-26T10:00:00Z'))

    const isEnded = await sessions.endOpenByPlayer(
      player.id,
      new Date('2026-11-26T10:01:30Z'),
    )

    expect(isEnded).toBe(true)
    expect(await sessions.findOpenByPlayer(player.id)).toBeUndefined()
    const [session] = await drizzleSetup.db.select().from(etiGameSessionsTable)
    expect(session.durationSeconds).toBe(90)
    expect(session.endedAt).toEqual(new Date('2026-11-26T10:01:30Z'))
  })

  it('should end every open session of a game and leave other games open', async () => {
    const first = await players.seedEntry()
    const second = await players.seedEntry()
    const third = await players.seedEntry()
    const startedAt = new Date('2026-11-26T10:00:00Z')
    await sessions.open(first.id, 'aoe', startedAt)
    await sessions.open(second.id, 'aoe', startedAt)
    await sessions.open(third.id, 'csgo', startedAt)

    const isEnded = await sessions.endOpenByGame(
      'aoe',
      new Date('2026-11-26T10:05:00Z'),
    )

    expect(isEnded).toBe(true)
    expect(await sessions.findOpenByPlayer(first.id)).toBeUndefined()
    expect(await sessions.findOpenByPlayer(second.id)).toBeUndefined()
    expect(await sessions.findOpenByPlayer(third.id)).toBeDefined()
    expect(
      await sessions.endOpenByGame('aoe', new Date('2026-11-26T10:06:00Z')),
    ).toBe(false)
  })

  it('should list open sessions joined with games case-insensitively', async () => {
    const game = await games.seedEntry({ etiId: 'csgo' })
    const player = await players.seedEntry({ name: 'Anna' })
    await sessions.open(player.id, 'CSGO', new Date())

    const open = await sessions.findOpenWithGameInfo()

    expect(open).toHaveLength(1)
    expect(open[0]).toEqual({
      playerId: player.id,
      player: 'Anna',
      etiGameId: 'CSGO',
      gameName: game.name,
      gamedigId: game.gamedigId,
    })
  })

  it('should not list ended sessions or games unknown to LanLoft', async () => {
    await games.seedEntry({ etiId: 'known' })
    const ended = await players.seedEntry()
    const unknown = await players.seedEntry()
    await sessions.open(ended.id, 'known', new Date('2026-11-26T10:00:00Z'))
    await sessions.endOpenByPlayer(ended.id, new Date('2026-11-26T10:01:00Z'))
    await sessions.open(unknown.id, 'not-a-game', new Date())

    expect(await sessions.findOpenWithGameInfo()).toHaveLength(0)
    const summary = await sessions.findOpenSummary()
    expect(summary).toHaveLength(1)
    expect(summary[0].etiGameId).toBe('not-a-game')
  })
  const lanServerSession = (
    playerId: number,
    lanServerSessionId: number,
    overwrite: Partial<{
      etiGameId: string
      startedAt: Date
      endedAt: Date | null
      durationSeconds: number | null
    }> = {},
  ) => ({
    playerId,
    lanServerSessionId,
    etiGameId: 'WC3',
    startedAt: new Date('2026-11-26T08:26:00Z'),
    endedAt: null,
    durationSeconds: null,
    ...overwrite,
  })

  const findByLanServerId = async (lanServerSessionId: number) => {
    const [session] = await drizzleSetup.db
      .select()
      .from(etiGameSessionsTable)
      .where(eq(etiGameSessionsTable.lanServerSessionId, lanServerSessionId))
    return session
  }

  it('upsertLanServerSessions should insert new sessions and fill the end of a known one', async () => {
    const player = await players.seedEntry()
    await sessions.upsertLanServerSessions([
      lanServerSession(player.id, 1),
      lanServerSession(player.id, 2, {
        etiGameId: 'ROCKET',
        startedAt: new Date('2026-11-26T09:39:00Z'),
      }),
    ])

    await sessions.upsertLanServerSessions([
      lanServerSession(player.id, 1, {
        endedAt: new Date('2026-11-26T09:00:00Z'),
        durationSeconds: 2040,
      }),
    ])

    const first = await findByLanServerId(1)
    expect(first.endedAt).toEqual(new Date('2026-11-26T09:00:00Z'))
    expect(first.durationSeconds).toBe(2040)
    expect(first.startedAt).toEqual(new Date('2026-11-26T08:26:00Z'))
    const second = await findByLanServerId(2)
    expect(second.etiGameId).toBe('ROCKET')
    expect(second.endedAt).toBeNull()
    expect(await sessions.findMaxLanServerSessionId()).toBe(2)
    expect(await sessions.findOpenLanServerSessionIds()).toEqual([2])
  })

  it('upsertLanServerSessions should not reopen a session ended in LanLoft', async () => {
    const player = await players.seedEntry()
    await sessions.upsertLanServerSessions([lanServerSession(player.id, 1)])
    await sessions.endOpenByPlayer(player.id, new Date('2026-11-26T08:30:00Z'))

    await sessions.upsertLanServerSessions([lanServerSession(player.id, 1)])
    await sessions.upsertLanServerSessions([
      lanServerSession(player.id, 1, {
        endedAt: new Date('2026-11-26T09:00:00Z'),
        durationSeconds: 2040,
      }),
    ])

    const session = await findByLanServerId(1)
    expect(session.endedAt).toEqual(new Date('2026-11-26T08:30:00Z'))
    expect(session.durationSeconds).toBe(240)
    expect(await sessions.findOpenLanServerSessionIds()).toEqual([])
  })

  it("endSupersededOpenSessions should end the older open session at the newer one's start", async () => {
    const player = await players.seedEntry()
    const other = await players.seedEntry()
    await sessions.upsertLanServerSessions([
      lanServerSession(player.id, 1),
      lanServerSession(player.id, 2, {
        etiGameId: 'ROCKET',
        startedAt: new Date('2026-11-26T09:39:00Z'),
      }),
      lanServerSession(other.id, 3),
    ])

    const ended = await sessions.endSupersededOpenSessions()

    expect(ended).toBe(1)
    const wc3 = await findByLanServerId(1)
    expect(wc3.endedAt).toEqual(new Date('2026-11-26T09:39:00Z'))
    expect(wc3.durationSeconds).toBe(4380)
    expect((await findByLanServerId(2)).endedAt).toBeNull()
    expect((await findByLanServerId(3)).endedAt).toBeNull()
    expect(await sessions.endSupersededOpenSessions()).toBe(0)
  })

  it('findMaxLanServerSessionId should return 0 without lan-server sessions', async () => {
    const player = await players.seedEntry()
    await sessions.open(player.id, 'aoe', new Date())

    expect(await sessions.findMaxLanServerSessionId()).toBe(0)
  })
})

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import EtiPlayerLinksTestRepository from '~/tests/db/repositories/EtiPlayerLinksTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import { eq } from 'drizzle-orm'
import etiGameSessionsTable from '~/src/db/schema/independent/etiGameSessions'
import createIsolatedDatabase, {
  ISOLATED_DATABASE_TIMEOUT,
  IsolatedDatabase,
} from '~/tests/setup/createIsolatedDatabase'

describe('EtiGameSessionsRepository', () => {
  // The spec empties the eti tables, which would take the players of the other specs along, so it has a database of
  // its own.
  let isolated: IsolatedDatabase
  let sessions: EtiGameSessionsTestRepository
  let players: EtiPlayersTestRepository
  let games: GamesTestRepository
  let users: UsersTestRepository
  let links: EtiPlayerLinksTestRepository
  let permissionGroupId: number
  // the links go with their user
  let userIds: number[] = []

  beforeAll(async () => {
    isolated = await createIsolatedDatabase()
    sessions = new EtiGameSessionsTestRepository(isolated.db)
    players = new EtiPlayersTestRepository(isolated.db)
    games = new GamesTestRepository(isolated.db)
    users = new UsersTestRepository(isolated.db)
    links = new EtiPlayerLinksTestRepository(isolated.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(isolated.db).seedEntry()
    ).id
  }, ISOLATED_DATABASE_TIMEOUT)

  afterEach(async () => {
    for (const id of userIds) {
      await users.deleteEntry(id)
    }
    userIds = []
  })

  beforeEach(async () => {
    await sessions.deleteAll()
    await players.deleteAll()
  })

  afterAll(async () => {
    await isolated.stop()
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
    const [session] = await isolated.db.select().from(etiGameSessionsTable)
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
    const startedAt = new Date('2026-12-14T18:30:00.000Z')
    await sessions.open(player.id, 'CSGO', startedAt)

    const open = await sessions.findOpenWithGameInfo()

    expect(open).toHaveLength(1)
    expect(open[0]).toEqual({
      playerId: player.id,
      player: 'Anna',
      userId: null,
      isLinked: false,
      etiGameId: 'CSGO',
      gameName: game.name,
      gamedigId: game.gamedigId,
      startedAt,
    })
  })

  // Seeds a player in an open session of a known game, linked to a new user
  const seedLinkedPlayer = async (
    user: Parameters<UsersTestRepository['seedEntry']>[0],
  ) => {
    const etiId = `linked-${Math.random()}`
    await games.seedEntry({ etiId })
    const linked = await users.seedEntry({ permissionGroupId, ...user })
    userIds.push(linked.id)
    const player = await players.seedEntry({ name: 'InGame' })
    await links.seedEntry({
      source: player.source,
      sourceKey: player.sourceKey,
      userId: linked.id,
    })
    await sessions.open(player.id, etiId, new Date())
    return { user: linked, player }
  }

  const findPlayer = async (playerId: number) =>
    (await sessions.findOpenWithGameInfo()).find(
      (entry) => entry.playerId === playerId,
    )

  it("should show a linked user's nickname, else their username", async () => {
    const withNickname = await seedLinkedPlayer({
      username: `user-${Math.random()}`,
      nickname: 'Nick',
    })
    const username = `plain-${Math.random()}`
    const withoutNickname = await seedLinkedPlayer({ username })

    expect(await findPlayer(withNickname.player.id)).toMatchObject({
      player: 'Nick',
      userId: withNickname.user.id,
      isLinked: true,
    })
    expect(await findPlayer(withoutNickname.player.id)).toMatchObject({
      player: username,
      userId: withoutNickname.user.id,
    })
    const summary = await sessions.findOpenSummary()
    expect(
      summary.find((entry) => entry.playerId === withNickname.player.id)
        ?.player,
    ).toBe('Nick')
  })

  // A blocked user is hidden everywhere else, so the list neither names them nor ties the chip to them. The link still
  // exists, so staff must still be offered to clear it.
  it('should show the in-game name for a blocked linked user', async () => {
    const blocked = await seedLinkedPlayer({
      username: `blocked-${Math.random()}`,
      status: UserStatus.BLOCKED,
    })

    expect(await findPlayer(blocked.player.id)).toMatchObject({
      player: 'InGame',
      userId: null,
      isLinked: true,
    })
  })

  // Any open session counts for the presence, whatever its game, and a blocked user shows no presence at all
  it('should find the active users whose linked player is in an open session', async () => {
    const playing = await seedLinkedPlayer({ username: `p-${Math.random()}` })
    const blocked = await seedLinkedPlayer({
      username: `b-${Math.random()}`,
      status: UserStatus.BLOCKED,
    })
    const ended = await seedLinkedPlayer({ username: `e-${Math.random()}` })
    await sessions.endOpenByPlayer(ended.player.id, new Date())

    const playingIds = await sessions.findPlayingUserIds()

    expect(playingIds).toEqual([playing.user.id])
    expect(playingIds).not.toContain(blocked.user.id)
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
    const [session] = await isolated.db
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

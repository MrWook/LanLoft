import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import AttendeesRepository from './Attendees'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import SeatingTestRepository from '~/tests/db/repositories/SeatingTest'
import EtiPlayersTestRepository from '~/tests/db/repositories/EtiPlayersTest'
import EtiGameSessionsTestRepository from '~/tests/db/repositories/EtiGameSessionsTest'
import EtiPlayerLinksTestRepository from '~/tests/db/repositories/EtiPlayerLinksTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import type { UsersTable } from '~/src/db/schema/users'

describe('AttendeesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: AttendeesRepository
  let usersRepository: UsersTestRepository
  let seatingRepository: SeatingTestRepository
  let playersRepository: EtiPlayersTestRepository
  let sessionsRepository: EtiGameSessionsTestRepository
  let linksRepository: EtiPlayerLinksTestRepository
  let gamesRepository: GamesTestRepository
  let tournamentRepository: TournamentTestRepository
  let permissionGroupId: number

  // Every test removes what it created
  let userIds: number[] = []
  let planIds: number[] = []
  let tournamentIds: number[] = []
  let playerIds: number[] = []
  let gameNames: string[] = []

  const seedUser = async (overwrite?: Partial<UsersTable>) => {
    const user = await usersRepository.seedEntry({
      permissionGroupId,
      ...overwrite,
    })
    userIds.push(user.id)
    return user
  }

  const seedGame = async (name: string) => {
    const etiId = randomUUID()
    await gamesRepository.seedEntry({ name, etiId })
    gameNames.push(name)
    return { name, etiId }
  }

  const seedPlaying = async (
    name: string,
    etiGameId: string,
    endedAt: Date | null = null,
  ) => {
    const player = await playersRepository.seedEntry({ name })
    playerIds.push(player.id)
    await sessionsRepository.seedEntry({
      playerId: player.id,
      etiGameId,
      endedAt,
    })
    return player
  }

  const linkPlayer = async (
    player: Awaited<ReturnType<EtiPlayersTestRepository['seedEntry']>>,
    userId: number,
  ) => {
    await linksRepository.seedEntry({
      source: player.source,
      sourceKey: player.sourceKey,
      userId,
    })
  }

  const findOne = async (id: number) =>
    (await repository.findAll()).find((entry) => entry.id === id)

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new AttendeesRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    seatingRepository = new SeatingTestRepository(drizzleSetup.db)
    playersRepository = new EtiPlayersTestRepository(drizzleSetup.db)
    sessionsRepository = new EtiGameSessionsTestRepository(drizzleSetup.db)
    linksRepository = new EtiPlayerLinksTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
    tournamentRepository = new TournamentTestRepository(drizzleSetup.db)
    permissionGroupId = (
      await new PermissionGroupsTestRepository(drizzleSetup.db).seedEntry()
    ).id
  })

  afterEach(async () => {
    // The sessions go with their player, the links with their user.
    for (const id of playerIds) {
      await playersRepository.deleteEntry(id)
    }
    for (const name of gameNames) {
      await gamesRepository.deleteEntry(name)
    }
    for (const id of tournamentIds) {
      await tournamentRepository.deleteEntry(id)
    }
    for (const id of planIds) {
      await seatingRepository.deletePlan(id)
    }
    for (const id of userIds) {
      await usersRepository.deleteEntry(id)
    }
    userIds = []
    planIds = []
    tournamentIds = []
    playerIds = []
    gameNames = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  it('should list only active users', async () => {
    const active = await seedUser()
    const registered = await seedUser({ status: UserStatus.REGISTERED })
    const blocked = await seedUser({ status: UserStatus.BLOCKED })
    const deleted = await seedUser({ status: UserStatus.DELETED })

    const ids = (await repository.findAll()).map((entry) => entry.id)

    expect(ids).toContain(active.id)
    expect(ids).not.toContain(registered.id)
    expect(ids).not.toContain(blocked.id)
    expect(ids).not.toContain(deleted.id)
  })

  it('should show the profile fields and the nickname as the display name', async () => {
    const user = await seedUser({
      username: 'attendee-profile',
      nickname: 'Nick',
      clanTag: 'CLN',
      steam: 'steamid',
      discord: 'nick#1',
      battleNet: 'nick#2',
      epic: 'nickepic',
    })

    expect(await findOne(user.id)).toEqual({
      id: user.id,
      displayName: 'Nick',
      username: 'attendee-profile',
      clanTag: 'CLN',
      steam: 'steamid',
      discord: 'nick#1',
      battleNet: 'nick#2',
      epic: 'nickepic',
      seat: null,
      playing: [],
      tournaments: [],
    })
  })

  it('should sort by display name without regard to case', async () => {
    const b = await seedUser({ username: 'sort-x1', nickname: 'sort-b' })
    const a = await seedUser({ username: 'sort-A' })
    const c = await seedUser({ username: 'sort-c' })

    const ids = (await repository.findAll()).map((entry) => entry.id)

    expect(ids.indexOf(a.id)).toBeLessThan(ids.indexOf(b.id))
    expect(ids.indexOf(b.id)).toBeLessThan(ids.indexOf(c.id))
  })

  it('should join the seat of the active plan', async () => {
    const user = await seedUser()
    const other = await seedUser()
    const active = await seatingRepository.seedPlan({
      name: 'attendees active',
      isActive: true,
    })
    planIds.push(active.id)
    const inactive = await seatingRepository.seedPlan({
      name: 'attendees inactive',
    })
    planIds.push(inactive.id)
    const activeTable = await seatingRepository.seedTable(active.id, {
      seats: [{ side: SeatingSide.LEFT, position: 0, label: 'A1' }],
    })
    const inactiveTable = await seatingRepository.seedTable(inactive.id, {
      seats: [{ side: SeatingSide.LEFT, position: 0, label: 'B1' }],
    })
    await seatingRepository.seatUser(activeTable.seatIds[0], user.id)
    await seatingRepository.seatUser(inactiveTable.seatIds[0], other.id)

    expect((await findOne(user.id))?.seat).toEqual({
      id: activeTable.seatIds[0],
      label: 'A1',
    })
    expect((await findOne(other.id))?.seat).toBeNull()
  })

  it("should list the games of a user's linked players", async () => {
    const user = await seedUser({ username: 'eti-linked' })
    const firstGame = await seedGame('Attendees Linked First')
    const secondGame = await seedGame('Attendees Linked Second')
    // a link ties the machine to the user, whatever name its client reports
    const first = await seedPlaying('Laptop', firstGame.etiId)
    const second = await seedPlaying('Desktop', secondGame.etiId)
    await linkPlayer(first, user.id)
    await linkPlayer(second, user.id)

    expect((await findOne(user.id))?.playing.sort()).toEqual([
      'Attendees Linked First',
      'Attendees Linked Second',
    ])
  })

  it('should not match an unlinked player by name', async () => {
    const user = await seedUser({ username: 'eti-unlinked', nickname: 'Unl' })
    const game = await seedGame('Attendees Unlinked')
    await seedPlaying('eti-unlinked', game.etiId)
    await seedPlaying('Unl', game.etiId)

    expect((await findOne(user.id))?.playing).toEqual([])
  })

  it('should list only the games of open sessions', async () => {
    const user = await seedUser({ username: 'eti-open' })
    const openGame = await seedGame('Attendees Open')
    const endedGame = await seedGame('Attendees Ended')
    await linkPlayer(await seedPlaying('eti-open', openGame.etiId), user.id)
    await linkPlayer(
      await seedPlaying('eti-open', endedGame.etiId, new Date()),
      user.id,
    )

    expect((await findOne(user.id))?.playing).toEqual(['Attendees Open'])
  })

  it('should list a game once and leave out unknown games', async () => {
    const user = await seedUser({ username: 'eti-twice' })
    const game = await seedGame('Attendees Twice')
    await linkPlayer(await seedPlaying('eti-twice', game.etiId), user.id)
    await linkPlayer(await seedPlaying('eti-twice', game.etiId), user.id)
    await linkPlayer(await seedPlaying('eti-twice', 'unknown-game'), user.id)

    expect((await findOne(user.id))?.playing).toEqual(['Attendees Twice'])
  })

  // a blocked user is no attendee, so a link of theirs adds nothing to the list
  it('should leave out the linked players of a blocked user', async () => {
    const user = await seedUser({ status: UserStatus.BLOCKED })
    const game = await seedGame('Attendees Blocked')
    await linkPlayer(await seedPlaying('eti-blocked', game.etiId), user.id)

    expect(await findOne(user.id)).toBeUndefined()
  })

  // a draft is not public yet, so it stays out like a finished one
  it('should list open and running tournaments only', async () => {
    const user = await seedUser()
    const statuses = [
      TournamentStatus.DRAFT,
      TournamentStatus.REGISTRATION,
      TournamentStatus.CHECK_IN,
      TournamentStatus.RUNNING,
      TournamentStatus.DONE,
    ]
    for (const status of statuses) {
      const tournament = await tournamentRepository.seedEntry({
        name: `attendees ${status}`,
        status,
      })
      tournamentIds.push(tournament.id)
      await tournamentRepository.seedTeam(tournament.id, undefined, [
        { userId: user.id },
      ])
    }

    const names = (await findOne(user.id))?.tournaments.map((t) => t.name)

    expect(names?.sort()).toEqual([
      'attendees checkIn',
      'attendees registration',
      'attendees running',
    ])
  })
})

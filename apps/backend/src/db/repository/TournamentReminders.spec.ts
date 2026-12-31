import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRemindersTestRepository from '~/tests/db/repositories/TournamentRemindersTest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'

// The columns are datetimes without fractions, so a time to compare with has whole seconds
const now = new Date(Math.floor(Date.now() / 1000) * 1000)
const minutesFromNow = (minutes: number) =>
  new Date(now.getTime() + minutes * 60_000)
const ascending = (ids: readonly number[] | undefined) =>
  [...(ids ?? [])].sort((a, b) => a - b)

describe('TournamentRemindersRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: TournamentRemindersTestRepository
  let tournamentRepository: TournamentTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroupId: number

  // The specs share one database and run in parallel, so every test works with what it created and removes it again,
  // which takes the reminders, teams and members along by cascade.
  let createdTournamentIds: number[] = []
  let createdUserIds: number[] = []

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    createdUserIds.push(user.id)
    return user
  }

  const seedTournament = async (
    startsAt: Date,
    status = TournamentStatus.REGISTRATION,
  ) => {
    const tournament = await tournamentRepository.seedEntry({
      startsAt,
      status,
    })
    createdTournamentIds.push(tournament.id)
    return tournament
  }

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new TournamentRemindersTestRepository(drizzleSetup.db)
    tournamentRepository = new TournamentTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    permissionGroupsRepository = new PermissionGroupsTestRepository(
      drizzleSetup.db,
    )
    permissionGroupId = (await permissionGroupsRepository.seedEntry()).id
  })

  afterEach(async () => {
    for (const id of createdTournamentIds) {
      await tournamentRepository.deleteEntry(id)
    }
    for (const id of createdUserIds) {
      await usersRepository.deleteEntry(id)
    }
    createdTournamentIds = []
    createdUserIds = []
  })

  afterAll(async () => {
    await permissionGroupsRepository.deleteEntry(permissionGroupId)
    await drizzleSetup.stop()
  })

  const dueOf = async (tournamentId: number, lead = 10) =>
    (await repository.findDue(now, lead)).find(
      (due) => due.tournamentId === tournamentId,
    )

  it('sets a reminder and removes it again', async () => {
    const user = await seedUser()
    const tournament = await seedTournament(minutesFromNow(60))

    expect(await repository.set(tournament.id, user.id)).toBe(true)
    expect(await repository.set(tournament.id, user.id)).toBe(true)
    expect(await repository.findForUser(user.id)).toEqual([tournament.id])

    await repository.remove(tournament.id, user.id)
    expect(await repository.findForUser(user.id)).toEqual([])
    expect(await repository.findByTournamentId(tournament.id)).toEqual([])
  })

  it('answers false for a tournament that is gone', async () => {
    const user = await seedUser()
    const tournament = await seedTournament(minutesFromNow(60))
    await tournamentRepository.deleteEntry(tournament.id)

    expect(await repository.set(tournament.id, user.id)).toBe(false)
  })

  it('reminds the setters and the team members', async () => {
    const setter = await seedUser()
    const member = await seedUser()
    const both = await seedUser()
    const tournament = await seedTournament(minutesFromNow(5))
    await tournamentRepository.seedTeam(tournament.id, {}, [
      { userId: member.id },
      { userId: both.id },
      { guestName: 'Guest' },
    ])
    await repository.set(tournament.id, setter.id)
    await repository.set(tournament.id, both.id)

    const due = await dueOf(tournament.id)

    expect(due?.title).toBe(tournament.name)
    expect(due?.start).toEqual(tournament.startsAt)
    expect(ascending(due?.userIds)).toEqual(
      ascending([setter.id, member.id, both.id]),
    )

    await repository.markSent(tournament.id, tournament.startsAt, [
      setter.id,
      member.id,
      both.id,
    ])
    expect(await dueOf(tournament.id)).toBeUndefined()
    // the member's row only remembers the sent start, the user's list leaves it out
    expect(await repository.findForUser(member.id)).toEqual([])
    expect(await repository.findForUser(both.id)).toEqual([tournament.id])
  })

  it('reminds a member who set a reminder once', async () => {
    const member = await seedUser()
    const tournament = await seedTournament(minutesFromNow(5))
    await tournamentRepository.seedTeam(tournament.id, {}, [
      { userId: member.id },
    ])
    await repository.set(tournament.id, member.id)

    expect((await dueOf(tournament.id))?.userIds).toEqual([member.id])
    await repository.markSent(tournament.id, tournament.startsAt, [member.id])

    // turning the reminder off and on again must not send it a second time for the same start
    await repository.remove(tournament.id, member.id)
    expect(await dueOf(tournament.id)).toBeUndefined()
    await repository.set(tournament.id, member.id)
    expect(await dueOf(tournament.id)).toBeUndefined()
  })

  it('reminds again after the start changed', async () => {
    const setter = await seedUser()
    const member = await seedUser()
    const tournament = await seedTournament(minutesFromNow(5))
    await tournamentRepository.seedTeam(tournament.id, {}, [
      { userId: member.id },
    ])
    await repository.set(tournament.id, setter.id)
    await repository.markSent(tournament.id, tournament.startsAt, [
      setter.id,
      member.id,
    ])
    expect(await dueOf(tournament.id)).toBeUndefined()

    await repository.moveTournament(tournament.id, minutesFromNow(8))

    expect(ascending((await dueOf(tournament.id))?.userIds)).toEqual(
      ascending([setter.id, member.id]),
    )
  })

  it('does not remind a draft', async () => {
    const setter = await seedUser()
    const tournament = await seedTournament(
      minutesFromNow(5),
      TournamentStatus.DRAFT,
    )
    await repository.set(tournament.id, setter.id)

    expect(await dueOf(tournament.id)).toBeUndefined()
  })

  it.each([TournamentStatus.RUNNING, TournamentStatus.DONE])(
    'does not remind a tournament that is %s already',
    async (status) => {
      const setter = await seedUser()
      const tournament = await seedTournament(minutesFromNow(5), status)
      await repository.set(tournament.id, setter.id)

      expect(await dueOf(tournament.id)).toBeUndefined()
    },
  )

  it('reminds a tournament whose check-in is open', async () => {
    const setter = await seedUser()
    const tournament = await seedTournament(
      minutesFromNow(5),
      TournamentStatus.CHECK_IN,
    )
    await repository.set(tournament.id, setter.id)

    expect((await dueOf(tournament.id))?.userIds).toEqual([setter.id])
  })

  it('does not remind outside the lead time', async () => {
    const setter = await seedUser()
    const later = await seedTournament(minutesFromNow(11))
    const started = await seedTournament(minutesFromNow(-1))
    await repository.set(later.id, setter.id)
    await repository.set(started.id, setter.id)

    expect(await dueOf(later.id)).toBeUndefined()
    expect(await dueOf(started.id)).toBeUndefined()
    expect(await dueOf(later.id, 15)).toBeDefined()
  })

  it('skips a deleted tournament', async () => {
    const setter = await seedUser()
    const tournament = await seedTournament(minutesFromNow(5))
    await repository.set(tournament.id, setter.id)
    await tournamentRepository.deleteEntry(tournament.id)

    await expect(
      repository.markSent(tournament.id, tournament.startsAt, [setter.id]),
    ).resolves.toBeUndefined()
    expect(await repository.findByTournamentId(tournament.id)).toEqual([])
  })

  it('skips a deleted user when marking', async () => {
    const setter = await seedUser()
    const gone = await seedUser()
    const tournament = await seedTournament(minutesFromNow(5))
    await repository.set(tournament.id, setter.id)
    await usersRepository.deleteEntry(gone.id)

    await repository.markSent(tournament.id, tournament.startsAt, [
      setter.id,
      gone.id,
    ])

    expect(await repository.findByTournamentId(tournament.id)).toEqual([
      {
        tournamentId: tournament.id,
        userId: setter.id,
        sentForStart: tournament.startsAt,
        isImplicit: false,
      },
    ])
  })
})

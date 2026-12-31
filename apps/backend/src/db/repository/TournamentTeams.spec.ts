import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import tournamentTeamMembersTable from '~/src/db/schema/tournament/tournamentTeamMembers'
import TournamentTeamsRepository from './TournamentTeams'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import SeatingTestRepository from '~/tests/db/repositories/SeatingTest'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import type { TournamentsTable } from '~/src/db/schema/tournament/tournaments'
import TournamentError from '~/src/services/tournament/TournamentError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

const OPEN = [TournamentStatus.REGISTRATION, TournamentStatus.CHECK_IN]

describe('TournamentTeamsRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: TournamentTeamsRepository
  let tournamentRepository: TournamentTestRepository
  let usersRepository: UsersTestRepository
  let permissionGroupId: number

  // The specs share one database and run in parallel, so every test works with the tournaments and users it created
  // and removes them again
  let createdTournamentIds: number[] = []
  let createdUserIds: number[] = []

  const seedTournament = async (overwrite?: Partial<TournamentsTable>) => {
    const tournament = await tournamentRepository.seedEntry(overwrite)
    createdTournamentIds.push(tournament.id)
    return tournament
  }

  const seedUser = async () => {
    const user = await usersRepository.seedEntry({ permissionGroupId })
    createdUserIds.push(user.id)
    return user
  }

  const memberIdOf = async (tournamentId: number, userId: number) =>
    (await repository.findMembership(tournamentId, userId))!.memberId

  const expectTournamentError = async (
    promise: Promise<unknown>,
    code: ErrorCodes,
  ) => {
    const error = await promise.then(
      () => null,
      (reason: unknown) => reason,
    )
    expect(error).toBeInstanceOf(TournamentError)
    expect((error as TournamentError).code).toBe(code)
  }

  const newTeam = (
    name: string,
    members: Parameters<
      TournamentTeamsRepository['createTeam']
    >[1]['members'] = [],
  ) => ({ name, status: TournamentTeamStatus.REGISTERED, members })

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new TournamentTeamsRepository(drizzleSetup.db)
    tournamentRepository = new TournamentTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    const permissionGroup = await new PermissionGroupsTestRepository(
      drizzleSetup.db,
    ).seedEntry()
    permissionGroupId = permissionGroup.id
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
    await drizzleSetup.stop()
  })

  describe('findByTournament', () => {
    it('should list the teams by seed with the unseeded ones last, then by creation and id', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const unseededLate = await tournamentRepository.seedTeam(tournament.id, {
        name: 'unseededLate',
        createdAt: new Date('2025-10-10T12:00:00.000Z'),
      })
      const second = await tournamentRepository.seedTeam(tournament.id, {
        name: 'second',
        seed: 2,
      })
      const unseededEarly = await tournamentRepository.seedTeam(tournament.id, {
        name: 'unseededEarly',
        createdAt: new Date('2025-10-10T11:00:00.000Z'),
      })
      const unseededSameTime = await tournamentRepository.seedTeam(
        tournament.id,
        {
          name: 'unseededSameTime',
          createdAt: new Date('2025-10-10T11:00:00.000Z'),
        },
      )
      const first = await tournamentRepository.seedTeam(tournament.id, {
        name: 'first',
        seed: 1,
      })
      await tournamentRepository.seedTeam(other.id, { name: 'foreign' })

      const teams = await repository.findByTournament(tournament.id)

      expect(teams.map((team) => team.id)).toEqual([
        first.id,
        second.id,
        unseededEarly.id,
        unseededSameTime.id,
        unseededLate.id,
      ])
    })

    it('should list the members by when they joined with the username of users and the name of guests', async () => {
      const tournament = await seedTournament({ teamSize: 3 })
      const user = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'someGuest' },
        { userId: user.id },
      ])

      const [found] = await repository.findByTournament(tournament.id)

      expect(found).toMatchObject({
        id: team.id,
        tournamentId: tournament.id,
        name: 'someTeam',
        seed: null,
        status: TournamentTeamStatus.REGISTERED,
      })
      expect(found.members).toEqual([
        {
          id: expect.any(Number) as number,
          userId: null,
          username: null,
          guestName: 'someGuest',
          isCaptain: true,
          joinedAt: new Date('2025-10-10T10:00:00.000Z'),
        },
        {
          id: expect.any(Number) as number,
          userId: user.id,
          username: user.username,
          guestName: null,
          isCaptain: false,
          joinedAt: new Date('2025-10-10T10:00:01.000Z'),
        },
      ])
    })

    it('should list no teams for a tournament without any', async () => {
      const tournament = await seedTournament()

      expect(await repository.findByTournament(tournament.id)).toEqual([])
    })
  })

  describe('captainSeats', () => {
    let seatingRepository: SeatingTestRepository
    let createdPlanIds: number[] = []

    beforeAll(() => {
      seatingRepository = new SeatingTestRepository(drizzleSetup.db)
    })

    afterEach(async () => {
      for (const id of createdPlanIds) {
        await seatingRepository.deletePlan(id)
      }
      createdPlanIds = []
    })

    const seedSeat = async (isActive: boolean, label: string) => {
      const plan = await seatingRepository.seedPlan({ isActive })
      createdPlanIds.push(plan.id)
      const { seatIds } = await seatingRepository.seedTable(plan.id, {
        seats: [{ side: SeatingSide.LEFT, position: 0, label }],
      })
      return seatIds[0]
    }

    it('returns the seat of a seated captain', async () => {
      const tournament = await seedTournament()
      const captain = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
      ])
      const seatId = await seedSeat(true, 'A12')
      await seatingRepository.seatUser(seatId, captain.id)

      const seats = await repository.captainSeats(tournament.id)

      expect(seats.get(team.id)).toEqual({ id: seatId, label: 'A12' })
    })

    it('returns a team with an unseated captain', async () => {
      const tournament = await seedTournament()
      const captain = await seedUser()
      const seated = await seedUser()
      const unseatedTeam = await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'unseated' },
        [{ userId: captain.id }],
      )
      const seatedTeam = await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'seated' },
        [{ userId: seated.id }],
      )
      const seatId = await seedSeat(true, '7')
      await seatingRepository.seatUser(seatId, seated.id)

      const seats = await repository.captainSeats(tournament.id)

      expect(seats.has(unseatedTeam.id)).toBe(false)
      expect(seats.get(seatedTeam.id)).toEqual({ id: seatId, label: '7' })
      expect(
        (await repository.findByTournament(tournament.id)).map(
          (team) => team.id,
        ),
      ).toContain(unseatedTeam.id)
    })

    it('returns null for a guest captain', async () => {
      const tournament = await seedTournament()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'someGuest' },
      ])

      const seats = await repository.captainSeats(tournament.id)

      expect(seats.has(team.id)).toBe(false)
    })

    it('returns null without an active plan', async () => {
      const tournament = await seedTournament()
      const captain = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
      ])

      const seats = await repository.captainSeats(tournament.id)

      expect(seats.has(team.id)).toBe(false)
    })

    it('ignores a seat on an inactive plan', async () => {
      const tournament = await seedTournament()
      const captain = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
      ])
      await seatingRepository.seatUser(await seedSeat(false, 'B3'), captain.id)

      const seats = await repository.captainSeats(tournament.id)

      expect(seats.has(team.id)).toBe(false)
    })

    it('returns null for a team without a captain', async () => {
      const tournament = await seedTournament()
      const member = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: member.id },
      ])
      await seatingRepository.seatUser(await seedSeat(true, 'C1'), member.id)
      // The captain left, the member stays without the flag
      await drizzleSetup.db
        .update(tournamentTeamMembersTable)
        .set({ isCaptain: false })
        .where(eq(tournamentTeamMembersTable.teamId, team.id))
        .execute()

      const seats = await repository.captainSeats(tournament.id)

      expect(seats.has(team.id)).toBe(false)
    })
  })

  describe('findMembership', () => {
    it('should name the team and the member of a user in the tournament', async () => {
      const tournament = await seedTournament()
      const captain = await seedUser()
      const member = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
        { userId: member.id },
      ])

      const membership = await repository.findMembership(
        tournament.id,
        member.id,
      )

      expect(membership).toEqual({
        teamId: team.id,
        memberId: expect.any(Number) as number,
        isCaptain: false,
      })
      expect(
        await repository.findMembership(tournament.id, captain.id),
      ).toMatchObject({ teamId: team.id, isCaptain: true })
    })

    it('should find nothing for a user who is not in the tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const user = await seedUser()
      await tournamentRepository.seedTeam(other.id, {}, [{ userId: user.id }])

      expect(await repository.findMembership(tournament.id, user.id)).toBeNull()
    })
  })

  describe('createTeam', () => {
    it('should make the first member the captain', async () => {
      const tournament = await seedTournament({ teamSize: 3 })
      const first = await seedUser()
      const second = await seedUser()

      const { id } = await repository.createTeam(
        tournament.id,
        newTeam('someTeam', [
          { userId: first.id },
          { guestName: 'someGuest' },
          { userId: second.id },
        ]),
        OPEN,
      )

      const [team] = await repository.findByTournament(tournament.id)
      expect(team).toMatchObject({
        id,
        name: 'someTeam',
        seed: null,
        status: TournamentTeamStatus.REGISTERED,
      })
      expect(
        team.members.map((member) => [
          member.userId,
          member.guestName,
          member.isCaptain,
        ]),
      ).toEqual([
        [first.id, null, true],
        [null, 'someGuest', false],
        [second.id, null, false],
      ])
    })

    it('should store the status of the team', async () => {
      const tournament = await seedTournament()

      await repository.createTeam(
        tournament.id,
        {
          name: 'someTeam',
          status: TournamentTeamStatus.CHECKED_IN,
          members: [{ guestName: 'someGuest' }],
        },
        OPEN,
      )

      const [team] = await repository.findByTournament(tournament.id)
      expect(team.status).toBe(TournamentTeamStatus.CHECKED_IN)
    })

    it('should refuse a second team with the same name in the tournament', async () => {
      const tournament = await seedTournament()
      const user = await seedUser()
      await repository.createTeam(
        tournament.id,
        newTeam('someTeam', [{ guestName: 'someGuest' }]),
        OPEN,
      )

      await expectTournamentError(
        repository.createTeam(
          tournament.id,
          newTeam('someTeam', [{ userId: user.id }]),
          OPEN,
        ),
        ErrorCodes.tournamentTeamNameTaken,
      )

      expect(await repository.findByTournament(tournament.id)).toHaveLength(1)
      expect(await repository.findMembership(tournament.id, user.id)).toBeNull()
    })

    it('should allow the same team name in another tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      await repository.createTeam(tournament.id, newTeam('someTeam'), OPEN)

      await repository.createTeam(other.id, newTeam('someTeam'), OPEN)

      expect(await repository.findByTournament(other.id)).toHaveLength(1)
    })

    it('should refuse a user who is in a team of the tournament already', async () => {
      const tournament = await seedTournament()
      const user = await seedUser()
      await repository.createTeam(
        tournament.id,
        newTeam('first', [{ userId: user.id }]),
        OPEN,
      )

      await expectTournamentError(
        repository.createTeam(
          tournament.id,
          newTeam('second', [{ userId: user.id }]),
          OPEN,
        ),
        ErrorCodes.tournamentAlreadySignedUp,
      )

      const teams = await repository.findByTournament(tournament.id)
      expect(teams.map((team) => team.name)).toEqual(['first'])
    })

    it('should allow a user in the teams of two tournaments', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const user = await seedUser()
      await repository.createTeam(
        tournament.id,
        newTeam('someTeam', [{ userId: user.id }]),
        OPEN,
      )

      await repository.createTeam(
        other.id,
        newTeam('someTeam', [{ userId: user.id }]),
        OPEN,
      )

      expect(await repository.findMembership(other.id, user.id)).not.toBeNull()
    })

    it('should allow guests in several teams and twice in one team', async () => {
      const tournament = await seedTournament({ teamSize: 2 })

      await repository.createTeam(
        tournament.id,
        newTeam('first', [{ guestName: 'a' }, { guestName: 'b' }]),
        OPEN,
      )
      await repository.createTeam(
        tournament.id,
        newTeam('second', [{ guestName: 'a' }]),
        OPEN,
      )

      const teams = await repository.findByTournament(tournament.id)
      expect(teams.map((team) => team.members.length)).toEqual([2, 1])
    })

    it('should refuse a team after the last free place', async () => {
      const tournament = await seedTournament({ maxTeams: 2 })
      await repository.createTeam(tournament.id, newTeam('first'), OPEN)
      await repository.createTeam(tournament.id, newTeam('second'), OPEN)

      await expectTournamentError(
        repository.createTeam(tournament.id, newTeam('third'), OPEN),
        ErrorCodes.tournamentFull,
      )

      expect(await repository.findByTournament(tournament.id)).toHaveLength(2)
    })

    it('should take any number of teams when the tournament has no maximum', async () => {
      const tournament = await seedTournament({ maxTeams: null })

      await repository.createTeam(tournament.id, newTeam('first'), OPEN)
      await repository.createTeam(tournament.id, newTeam('second'), OPEN)
      await repository.createTeam(tournament.id, newTeam('third'), OPEN)

      expect(await repository.findByTournament(tournament.id)).toHaveLength(3)
    })

    it('should refuse more members than the team size', async () => {
      const tournament = await seedTournament({ teamSize: 2 })

      await expectTournamentError(
        repository.createTeam(
          tournament.id,
          newTeam('someTeam', [
            { guestName: 'a' },
            { guestName: 'b' },
            { guestName: 'c' },
          ]),
          OPEN,
        ),
        ErrorCodes.tournamentTeamFull,
      )

      expect(await repository.findByTournament(tournament.id)).toEqual([])
    })

    it('should refuse a tournament whose status is not allowed', async () => {
      const draft = await seedTournament({ status: TournamentStatus.DRAFT })

      await expectTournamentError(
        repository.createTeam(draft.id, newTeam('someTeam'), [
          TournamentStatus.REGISTRATION,
        ]),
        ErrorCodes.tournamentNotOpen,
      )

      expect(await repository.findByTournament(draft.id)).toEqual([])
    })

    it('should refuse a tournament that does not exist', async () => {
      const tournament = await seedTournament()
      await tournamentRepository.deleteEntry(tournament.id)

      await expectTournamentError(
        repository.createTeam(tournament.id, newTeam('someTeam'), OPEN),
        ErrorCodes.notFound,
      )
    })
    // A sign-up that waited on the row of a user being deleted finds the user gone once the deletion commits
    it('should refuse a user who no longer exists', async () => {
      const tournament = await seedTournament()
      const user = await seedUser()
      await usersRepository.deleteEntry(user.id)

      await expectTournamentError(
        repository.createTeam(
          tournament.id,
          newTeam('someTeam', [{ userId: user.id }]),
          OPEN,
        ),
        ErrorCodes.userNotFound,
      )

      expect(await repository.findByTournament(tournament.id)).toEqual([])
    })
  })

  describe('addMember', () => {
    it('should add the member behind the captain', async () => {
      const tournament = await seedTournament()
      const captain = await seedUser()
      const user = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
      ])

      await repository.addMember(
        tournament.id,
        team.id,
        { userId: user.id },
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(
        found.members.map((member) => [member.userId, member.isCaptain]),
      ).toEqual([
        [captain.id, true],
        [user.id, false],
      ])
    })

    it('should add a guest by name', async () => {
      const tournament = await seedTournament()
      const team = await tournamentRepository.seedTeam(tournament.id)

      await repository.addMember(
        tournament.id,
        team.id,
        { guestName: 'someGuest' },
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.members).toMatchObject([
        { userId: null, guestName: 'someGuest', isCaptain: true },
      ])
    })

    it('should refuse a member beyond the team size', async () => {
      const tournament = await seedTournament({ teamSize: 2 })
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'a' },
        { guestName: 'b' },
      ])

      await expectTournamentError(
        repository.addMember(tournament.id, team.id, { guestName: 'c' }, OPEN),
        ErrorCodes.tournamentTeamFull,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.members).toHaveLength(2)
    })

    it('should refuse a user who is in a team of the tournament already', async () => {
      const tournament = await seedTournament({ teamSize: 3 })
      const user = await seedUser()
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'first' },
        [{ userId: user.id }],
      )
      const otherTeam = await tournamentRepository.seedTeam(tournament.id, {
        name: 'second',
      })

      await expectTournamentError(
        repository.addMember(tournament.id, team.id, { userId: user.id }, OPEN),
        ErrorCodes.tournamentAlreadySignedUp,
      )
      await expectTournamentError(
        repository.addMember(
          tournament.id,
          otherTeam.id,
          { userId: user.id },
          OPEN,
        ),
        ErrorCodes.tournamentAlreadySignedUp,
      )
    })

    it('should allow guests next to each other in a team', async () => {
      const tournament = await seedTournament({ teamSize: 3 })
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'a' },
      ])

      await repository.addMember(
        tournament.id,
        team.id,
        { guestName: 'b' },
        OPEN,
      )
      await repository.addMember(
        tournament.id,
        team.id,
        { guestName: 'c' },
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.members.map((member) => member.guestName)).toEqual([
        'a',
        'b',
        'c',
      ])
    })

    it('should refuse a team of another tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const team = await tournamentRepository.seedTeam(other.id)

      await expectTournamentError(
        repository.addMember(
          tournament.id,
          team.id,
          { guestName: 'someGuest' },
          OPEN,
        ),
        ErrorCodes.notFound,
      )
    })

    it('should refuse a tournament whose status is not allowed', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.RUNNING,
      })
      const team = await tournamentRepository.seedTeam(tournament.id)

      await expectTournamentError(
        repository.addMember(
          tournament.id,
          team.id,
          { guestName: 'someGuest' },
          OPEN,
        ),
        ErrorCodes.tournamentNotOpen,
      )
    })

    it('should refuse a user who no longer exists', async () => {
      const tournament = await seedTournament()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'captain' },
      ])
      const user = await seedUser()
      await usersRepository.deleteEntry(user.id)

      await expectTournamentError(
        repository.addMember(tournament.id, team.id, { userId: user.id }, OPEN),
        ErrorCodes.userNotFound,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.members).toHaveLength(1)
    })
  })

  describe('removeMember', () => {
    it('should hand the captain over to the member who joined next', async () => {
      const tournament = await seedTournament({ teamSize: 3 })
      const [captain, second, third] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
        { userId: second.id },
        { userId: third.id },
      ])

      await repository.removeMember(
        tournament.id,
        await memberIdOf(tournament.id, captain.id),
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(
        found.members.map((member) => [member.userId, member.isCaptain]),
      ).toEqual([
        [second.id, true],
        [third.id, false],
      ])
    })

    it('should hand the captain over to a user before a guest who joined earlier', async () => {
      const tournament = await seedTournament({ teamSize: 3 })
      const [captain, third] = [await seedUser(), await seedUser()]
      await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
        { guestName: 'someGuest' },
        { userId: third.id },
      ])

      await repository.removeMember(
        tournament.id,
        await memberIdOf(tournament.id, captain.id),
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(
        found.members.map((member) => [member.guestName, member.isCaptain]),
      ).toEqual([
        ['someGuest', false],
        [null, true],
      ])
    })

    it('should keep the captain when another member leaves', async () => {
      const tournament = await seedTournament({ teamSize: 3 })
      const [captain, second, third] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
        { userId: second.id },
        { userId: third.id },
      ])

      await repository.removeMember(
        tournament.id,
        await memberIdOf(tournament.id, second.id),
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(
        found.members.map((member) => [member.userId, member.isCaptain]),
      ).toEqual([
        [captain.id, true],
        [third.id, false],
      ])
    })

    it('should remove the team with its last member', async () => {
      const tournament = await seedTournament()
      const user = await seedUser()
      const otherUser = await seedUser()
      await tournamentRepository.seedTeam(tournament.id, { name: 'a' }, [
        { userId: user.id },
      ])
      await tournamentRepository.seedTeam(tournament.id, { name: 'b' }, [
        { userId: otherUser.id },
      ])

      await repository.removeMember(
        tournament.id,
        await memberIdOf(tournament.id, user.id),
        OPEN,
      )

      const teams = await repository.findByTournament(tournament.id)
      expect(teams.map((team) => team.name)).toEqual(['b'])
      expect(await repository.findMembership(tournament.id, user.id)).toBeNull()
    })

    it('should check a checked-in team that drops below the minimum team size out again', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.CHECK_IN,
        teamSize: 3,
        minTeamSize: 2,
      })
      const [captain, second] = [await seedUser(), await seedUser()]
      await tournamentRepository.seedTeam(
        tournament.id,
        { status: TournamentTeamStatus.CHECKED_IN },
        [{ userId: captain.id }, { userId: second.id }],
      )

      await repository.removeMember(
        tournament.id,
        await memberIdOf(tournament.id, second.id),
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.status).toBe(TournamentTeamStatus.REGISTERED)
    })

    it('should keep a team checked in that still has the minimum team size', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.CHECK_IN,
        teamSize: 3,
        minTeamSize: 2,
      })
      const [captain, second, third] = [
        await seedUser(),
        await seedUser(),
        await seedUser(),
      ]
      await tournamentRepository.seedTeam(
        tournament.id,
        { status: TournamentTeamStatus.CHECKED_IN },
        [{ userId: captain.id }, { userId: second.id }, { userId: third.id }],
      )

      await repository.removeMember(
        tournament.id,
        await memberIdOf(tournament.id, third.id),
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.status).toBe(TournamentTeamStatus.CHECKED_IN)
    })

    it('should let the user sign up again after leaving', async () => {
      const tournament = await seedTournament()
      const user = await seedUser()
      await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: user.id },
      ])
      await repository.removeMember(
        tournament.id,
        await memberIdOf(tournament.id, user.id),
        OPEN,
      )

      await repository.createTeam(
        tournament.id,
        newTeam('someTeam', [{ userId: user.id }]),
        OPEN,
      )

      expect(
        await repository.findMembership(tournament.id, user.id),
      ).not.toBeNull()
    })

    it('should refuse a member that does not exist or belongs to another tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const user = await seedUser()
      await tournamentRepository.seedTeam(other.id, {}, [{ userId: user.id }])
      const memberId = await memberIdOf(other.id, user.id)

      await expectTournamentError(
        repository.removeMember(tournament.id, memberId, OPEN),
        ErrorCodes.notFound,
      )
      await expectTournamentError(
        repository.removeMember(tournament.id, -1, OPEN),
        ErrorCodes.notFound,
      )

      expect(await repository.findMembership(other.id, user.id)).not.toBeNull()
    })

    it('should refuse a member of another team than the one given', async () => {
      const tournament = await seedTournament()
      const user = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: user.id },
      ])
      const other = await tournamentRepository.seedTeam(tournament.id, {
        name: 'other',
      })
      const memberId = await memberIdOf(tournament.id, user.id)

      await expectTournamentError(
        repository.removeMember(tournament.id, memberId, OPEN, other.id),
        ErrorCodes.notFound,
      )
      expect(
        await repository.findMembership(tournament.id, user.id),
      ).not.toBeNull()

      await repository.removeMember(tournament.id, memberId, OPEN, team.id)
      expect(await repository.findMembership(tournament.id, user.id)).toBeNull()
    })

    it('should refuse a kick by a user who is not the captain of the team', async () => {
      const tournament = await seedTournament()
      const captain = await seedUser()
      const member = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
        { userId: member.id },
      ])
      const memberId = await memberIdOf(tournament.id, member.id)

      await expectTournamentError(
        repository.removeMember(
          tournament.id,
          memberId,
          OPEN,
          team.id,
          member.id,
        ),
        ErrorCodes.accessDenied,
      )
      expect(
        await repository.findMembership(tournament.id, member.id),
      ).not.toBeNull()

      await repository.removeMember(
        tournament.id,
        memberId,
        OPEN,
        team.id,
        captain.id,
      )
      expect(
        await repository.findMembership(tournament.id, member.id),
      ).toBeNull()
    })

    it('should refuse a tournament whose status is not allowed', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.RUNNING,
      })
      const user = await seedUser()
      await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: user.id },
      ])

      await expectTournamentError(
        repository.removeMember(
          tournament.id,
          await memberIdOf(tournament.id, user.id),
          OPEN,
        ),
        ErrorCodes.tournamentNotOpen,
      )

      expect(
        await repository.findMembership(tournament.id, user.id),
      ).not.toBeNull()
    })
  })

  describe('updateTeam', () => {
    it('should rename the team', async () => {
      const tournament = await seedTournament()
      const team = await tournamentRepository.seedTeam(tournament.id)

      await repository.updateTeam(
        tournament.id,
        team.id,
        { name: 'renamed' },
        OPEN,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.name).toBe('renamed')
    })

    it('should refuse a rename by a user who is not the captain of the team', async () => {
      const tournament = await seedTournament()
      const captain = await seedUser()
      const member = await seedUser()
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { userId: captain.id },
        { userId: member.id },
      ])

      await expectTournamentError(
        repository.updateTeam(
          tournament.id,
          team.id,
          { name: 'renamed' },
          OPEN,
          member.id,
        ),
        ErrorCodes.accessDenied,
      )

      await repository.updateTeam(
        tournament.id,
        team.id,
        { name: 'renamed' },
        OPEN,
        captain.id,
      )
      const [found] = await repository.findByTournament(tournament.id)
      expect(found.name).toBe('renamed')
    })

    it('should change nothing without a change', async () => {
      const tournament = await seedTournament()
      const team = await tournamentRepository.seedTeam(tournament.id)

      await repository.updateTeam(tournament.id, team.id, {}, OPEN)

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.name).toBe('someTeam')
    })

    it('should refuse the name of another team of the tournament', async () => {
      const tournament = await seedTournament()
      const team = await tournamentRepository.seedTeam(tournament.id, {
        name: 'first',
      })
      await tournamentRepository.seedTeam(tournament.id, { name: 'second' })

      await expectTournamentError(
        repository.updateTeam(tournament.id, team.id, { name: 'second' }, OPEN),
        ErrorCodes.tournamentTeamNameTaken,
      )

      const teams = await repository.findByTournament(tournament.id)
      expect(teams.map((entry) => entry.name).sort()).toEqual([
        'first',
        'second',
      ])
    })

    it('should refuse a team of another tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const team = await tournamentRepository.seedTeam(other.id)

      await expectTournamentError(
        repository.updateTeam(
          tournament.id,
          team.id,
          { name: 'renamed' },
          OPEN,
        ),
        ErrorCodes.notFound,
      )

      const [found] = await repository.findByTournament(other.id)
      expect(found.name).toBe('someTeam')
    })

    it('should refuse a tournament whose status is not allowed', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.DONE,
      })
      const team = await tournamentRepository.seedTeam(tournament.id)

      await expectTournamentError(
        repository.updateTeam(
          tournament.id,
          team.id,
          { name: 'renamed' },
          OPEN,
        ),
        ErrorCodes.tournamentNotOpen,
      )
    })
  })

  describe('setCheckedIn', () => {
    it('should refuse to check in a team below the minimum team size', async () => {
      const tournament = await seedTournament({ teamSize: 3, minTeamSize: 2 })
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'a' },
      ])

      await expectTournamentError(
        repository.setCheckedIn(tournament.id, team.id, true, OPEN),
        ErrorCodes.tournamentTeamIncomplete,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.status).toBe(TournamentTeamStatus.REGISTERED)
    })

    it('should check in a team with the minimum team size and check it out again', async () => {
      const tournament = await seedTournament({ teamSize: 3, minTeamSize: 2 })
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'a' },
        { guestName: 'b' },
      ])

      await repository.setCheckedIn(tournament.id, team.id, true, OPEN)
      expect((await repository.findByTournament(tournament.id))[0].status).toBe(
        TournamentTeamStatus.CHECKED_IN,
      )

      await repository.setCheckedIn(tournament.id, team.id, false, OPEN)
      expect((await repository.findByTournament(tournament.id))[0].status).toBe(
        TournamentTeamStatus.REGISTERED,
      )
    })

    it('should check a team out even below the minimum team size', async () => {
      const tournament = await seedTournament({ teamSize: 3, minTeamSize: 2 })
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { status: TournamentTeamStatus.CHECKED_IN },
        [{ guestName: 'a' }],
      )

      await repository.setCheckedIn(tournament.id, team.id, false, OPEN)

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.status).toBe(TournamentTeamStatus.REGISTERED)
    })

    it('should refuse a member who was removed before the change, and leave the team checked in', async () => {
      const tournament = await seedTournament({ teamSize: 3, minTeamSize: 1 })
      const captain = await seedUser()
      const member = await seedUser()
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { status: TournamentTeamStatus.CHECKED_IN },
        [{ userId: captain.id }, { userId: member.id }],
      )
      await repository.removeMember(
        tournament.id,
        await memberIdOf(tournament.id, member.id),
        OPEN,
      )

      await expectTournamentError(
        repository.setCheckedIn(tournament.id, team.id, false, OPEN, member.id),
        ErrorCodes.tournamentNotSignedUp,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.status).toBe(TournamentTeamStatus.CHECKED_IN)
    })

    it('should let a member of the team check it out', async () => {
      const tournament = await seedTournament({ teamSize: 3, minTeamSize: 1 })
      const captain = await seedUser()
      const member = await seedUser()
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { status: TournamentTeamStatus.CHECKED_IN },
        [{ userId: captain.id }, { userId: member.id }],
      )

      await repository.setCheckedIn(
        tournament.id,
        team.id,
        false,
        OPEN,
        member.id,
      )

      const [found] = await repository.findByTournament(tournament.id)
      expect(found.status).toBe(TournamentTeamStatus.REGISTERED)
    })

    it('should refuse a team of another tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const team = await tournamentRepository.seedTeam(other.id, {}, [
        { guestName: 'a' },
      ])

      await expectTournamentError(
        repository.setCheckedIn(tournament.id, team.id, true, OPEN),
        ErrorCodes.notFound,
      )
    })

    it('should refuse a tournament whose status is not allowed', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.REGISTRATION,
      })
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'a' },
      ])

      await expectTournamentError(
        repository.setCheckedIn(tournament.id, team.id, true, [
          TournamentStatus.CHECK_IN,
        ]),
        ErrorCodes.tournamentNotOpen,
      )
    })
  })

  describe('removeTeam', () => {
    it('should remove the team with its members and leave the others', async () => {
      const tournament = await seedTournament()
      const user = await seedUser()
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'a' },
        [{ userId: user.id }],
      )
      await tournamentRepository.seedTeam(tournament.id, { name: 'b' })

      await repository.removeTeam(tournament.id, team.id, OPEN)

      const teams = await repository.findByTournament(tournament.id)
      expect(teams.map((entry) => entry.name)).toEqual(['b'])
      expect(await repository.findMembership(tournament.id, user.id)).toBeNull()
    })

    it('should refuse a team of another tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const team = await tournamentRepository.seedTeam(other.id)

      await expectTournamentError(
        repository.removeTeam(tournament.id, team.id, OPEN),
        ErrorCodes.notFound,
      )

      expect(await repository.findByTournament(other.id)).toHaveLength(1)
    })

    it('should refuse a tournament whose status is not allowed', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.RUNNING,
      })
      const team = await tournamentRepository.seedTeam(tournament.id)

      await expectTournamentError(
        repository.removeTeam(tournament.id, team.id, OPEN),
        ErrorCodes.tournamentNotOpen,
      )

      expect(await repository.findByTournament(tournament.id)).toHaveLength(1)
    })
  })

  describe('setSeeds', () => {
    it('should seed the given teams in order and clear the others', async () => {
      const tournament = await seedTournament()
      const a = await tournamentRepository.seedTeam(tournament.id, {
        name: 'a',
      })
      const b = await tournamentRepository.seedTeam(tournament.id, {
        name: 'b',
      })
      const c = await tournamentRepository.seedTeam(tournament.id, {
        name: 'c',
        seed: 1,
      })
      const d = await tournamentRepository.seedTeam(tournament.id, {
        name: 'd',
        seed: 2,
      })

      await repository.setSeeds(tournament.id, [b.id, a.id], OPEN)

      const teams = await repository.findByTournament(tournament.id)
      expect(teams.map((team) => [team.id, team.seed])).toEqual([
        [b.id, 1],
        [a.id, 2],
        [c.id, null],
        [d.id, null],
      ])
    })

    it('should clear every seed for an empty list', async () => {
      const tournament = await seedTournament()
      await tournamentRepository.seedTeam(tournament.id, { seed: 1 })

      await repository.setSeeds(tournament.id, [], OPEN)

      const [team] = await repository.findByTournament(tournament.id)
      expect(team.seed).toBeNull()
    })

    it('should refuse a team of another tournament and change nothing', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const own = await tournamentRepository.seedTeam(tournament.id, {
        seed: 1,
      })
      const foreign = await tournamentRepository.seedTeam(other.id, {
        name: 'foreign',
      })

      await expectTournamentError(
        repository.setSeeds(tournament.id, [own.id, foreign.id], OPEN),
        ErrorCodes.paramsInvalid,
      )

      const [team] = await repository.findByTournament(tournament.id)
      expect(team.seed).toBe(1)
      expect((await repository.findByTournament(other.id))[0].seed).toBeNull()
    })

    it('should refuse a team given twice', async () => {
      const tournament = await seedTournament()
      const team = await tournamentRepository.seedTeam(tournament.id)

      await expectTournamentError(
        repository.setSeeds(tournament.id, [team.id, team.id], OPEN),
        ErrorCodes.paramsInvalid,
      )
    })

    it('should refuse a tournament whose status is not allowed', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.RUNNING,
      })
      const team = await tournamentRepository.seedTeam(tournament.id)

      await expectTournamentError(
        repository.setSeeds(tournament.id, [team.id], OPEN),
        ErrorCodes.tournamentNotOpen,
      )
    })
  })

  describe('at the same time', () => {
    // transactions on their own connections, the shared client has a single one
    let pool: Pool
    let poolRepository: TournamentTeamsRepository

    beforeAll(() => {
      pool = mysql.createPool({
        host: process.env.TEST_DB_HOST!,
        port: Number(process.env.TEST_DB_PORT),
        user: process.env.TEST_DB_USER!,
        password: process.env.TEST_DB_PASSWORD!,
        database: process.env.TEST_DB_NAME!,
        connectionLimit: 4,
      })
      poolRepository = new TournamentTeamsRepository(drizzle({ client: pool }))
    })

    afterAll(async () => {
      await pool.end()
    })

    const rejectionCodes = (results: PromiseSettledResult<unknown>[]) =>
      results.flatMap((result) =>
        result.status === 'rejected'
          ? [(result.reason as TournamentError).code]
          : [],
      )

    it('should take only one team for the last free place', async () => {
      const tournament = await seedTournament({ maxTeams: 1 })

      const results = await Promise.allSettled([
        poolRepository.createTeam(tournament.id, newTeam('first'), OPEN),
        poolRepository.createTeam(tournament.id, newTeam('second'), OPEN),
        poolRepository.createTeam(tournament.id, newTeam('third'), OPEN),
      ])

      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(1)
      expect(rejectionCodes(results)).toEqual([
        ErrorCodes.tournamentFull,
        ErrorCodes.tournamentFull,
      ])
      expect(await repository.findByTournament(tournament.id)).toHaveLength(1)
    })

    it('should take only one member for the last free place of a team', async () => {
      const tournament = await seedTournament({ teamSize: 2 })
      const team = await tournamentRepository.seedTeam(tournament.id, {}, [
        { guestName: 'captain' },
      ])

      const results = await Promise.allSettled([
        poolRepository.addMember(
          tournament.id,
          team.id,
          { guestName: 'a' },
          OPEN,
        ),
        poolRepository.addMember(
          tournament.id,
          team.id,
          { guestName: 'b' },
          OPEN,
        ),
        poolRepository.addMember(
          tournament.id,
          team.id,
          { guestName: 'c' },
          OPEN,
        ),
      ])

      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(1)
      expect(rejectionCodes(results)).toEqual([
        ErrorCodes.tournamentTeamFull,
        ErrorCodes.tournamentTeamFull,
      ])
      const [found] = await repository.findByTournament(tournament.id)
      expect(found.members).toHaveLength(2)
    })

    it('should sign a user up only once', async () => {
      const tournament = await seedTournament()
      const user = await seedUser()

      const results = await Promise.allSettled([
        poolRepository.createTeam(
          tournament.id,
          newTeam('first', [{ userId: user.id }]),
          OPEN,
        ),
        poolRepository.createTeam(
          tournament.id,
          newTeam('second', [{ userId: user.id }]),
          OPEN,
        ),
      ])

      expect(rejectionCodes(results)).toEqual([
        ErrorCodes.tournamentAlreadySignedUp,
      ])
      expect(await repository.findByTournament(tournament.id)).toHaveLength(1)
    })
  })
})

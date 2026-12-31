import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import GamesTestRepository from '~/tests/db/repositories/GamesTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import type { TournamentsTable } from '~/src/db/schema/tournament/tournaments'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import TournamentError from '~/src/services/tournament/TournamentError'

describe('TournamentRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: TournamentTestRepository
  let gamesRepository: GamesTestRepository

  // The specs share one database and run in parallel, so every test looks only at the tournaments it created and
  // removes them again
  let createdTournamentIds: number[] = []
  let createdGameNames: string[] = []

  const seedTournament = async (overwrite?: Partial<TournamentsTable>) => {
    const tournament = await repository.seedEntry(overwrite)
    createdTournamentIds.push(tournament.id)
    return tournament
  }

  const ownRows = <T extends { id: number }>(rows: T[]) =>
    rows.filter((row) => createdTournamentIds.includes(row.id))

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new TournamentTestRepository(drizzleSetup.db)
    gamesRepository = new GamesTestRepository(drizzleSetup.db)
  })

  afterEach(async () => {
    for (const id of createdTournamentIds) {
      await repository.deleteEntry(id)
    }
    for (const name of createdGameNames) {
      await gamesRepository.deleteEntry(name)
    }
    createdTournamentIds = []
    createdGameNames = []
  })

  afterAll(async () => {
    await drizzleSetup.stop()
  })

  describe('findAll', () => {
    it('should leave out the drafts unless asked for them', async () => {
      const draft = await seedTournament({ status: TournamentStatus.DRAFT })
      const open = await seedTournament({
        status: TournamentStatus.REGISTRATION,
      })
      const done = await seedTournament({ status: TournamentStatus.DONE })

      const withoutDrafts = ownRows(await repository.findAll(false))
      const withDrafts = ownRows(await repository.findAll(true))

      expect(withoutDrafts.map((entry) => entry.id)).toEqual([open.id, done.id])
      expect(withDrafts.map((entry) => entry.id)).toEqual([
        draft.id,
        open.id,
        done.id,
      ])
    })

    it('should order by the start and then by the id', async () => {
      const late = await seedTournament({
        startsAt: new Date('2025-10-12T18:00:00.000Z'),
      })
      const early = await seedTournament({
        startsAt: new Date('2025-10-10T18:00:00.000Z'),
      })
      const sameStart = await seedTournament({
        startsAt: new Date('2025-10-10T18:00:00.000Z'),
      })

      const tournaments = ownRows(await repository.findAll(true))

      expect(tournaments.map((entry) => entry.id)).toEqual([
        early.id,
        sameStart.id,
        late.id,
      ])
    })

    it('should count the teams of every tournament', async () => {
      const empty = await seedTournament()
      const twoTeams = await seedTournament()
      const oneTeam = await seedTournament()
      await repository.seedTeam(twoTeams.id, { name: 'a' }, [
        { guestName: 'a1' },
        { guestName: 'a2' },
      ])
      await repository.seedTeam(twoTeams.id, { name: 'b' }, [
        { guestName: 'b1' },
      ])
      await repository.seedTeam(oneTeam.id, { name: 'a' })

      const tournaments = ownRows(await repository.findAll(true))

      const counts = Object.fromEntries(
        tournaments.map((entry) => [entry.id, entry.teamCount]),
      )
      expect(counts).toEqual({
        [empty.id]: 0,
        [twoTeams.id]: 2,
        [oneTeam.id]: 1,
      })
    })

    it('should name the ETI id of the game', async () => {
      const game = await gamesRepository.seedEntry({ etiId: 'someEtiId' })
      createdGameNames.push(game.name)
      const withGame = await seedTournament({ gameName: game.name })
      const withoutGame = await seedTournament()

      const tournaments = ownRows(await repository.findAll(true))

      expect(
        tournaments.find((entry) => entry.id === withGame.id),
      ).toMatchObject({ gameName: game.name, gameEtiId: 'someEtiId' })
      expect(
        tournaments.find((entry) => entry.id === withoutGame.id),
      ).toMatchObject({ gameName: null, gameEtiId: null })
    })
  })

  describe('listForTimetable', () => {
    it('leaves out a draft', async () => {
      const draft = await seedTournament({ status: TournamentStatus.DRAFT })
      const open = await seedTournament({ status: TournamentStatus.CHECK_IN })
      const done = await seedTournament({ status: TournamentStatus.DONE })

      const tournaments = ownRows(await repository.listForTimetable())

      expect(tournaments.map(({ id }) => id).sort()).toEqual(
        [open.id, done.id].sort(),
      )
      expect(tournaments.map(({ id }) => id)).not.toContain(draft.id)
    })

    it('hands out the fields the timetable needs', async () => {
      const tournament = await seedTournament({
        name: 'LAN Cup',
        startsAt: new Date('2026-11-21T18:00:00.000Z'),
        updatedAt: new Date('2026-11-20T09:00:00.123Z'),
      })

      const [row] = ownRows(await repository.listForTimetable())

      expect(row).toEqual({
        id: tournament.id,
        name: 'LAN Cup',
        startsAt: new Date('2026-11-21T18:00:00.000Z'),
        status: TournamentStatus.REGISTRATION,
        gameName: null,
        updatedAt: new Date('2026-11-20T09:00:00.123Z'),
      })
    })
  })

  describe('create and findById', () => {
    it('should keep the settings as an object', async () => {
      const { id } = await repository.create({
        name: 'someTournament',
        mode: TournamentMode.GROUPS_PLAYOFFS,
        status: TournamentStatus.DRAFT,
        teamSize: 3,
        minTeamSize: 2,
        maxTeams: 16,
        startsAt: new Date('2025-10-10T18:00:00.000Z'),
        description: 'someDescription',
        rules: 'someRules',
        settings: {
          groupCount: 4,
          matchSize: null,
          pointsPerRank: [5, 3, 1],
        },
        createdAt: new Date('2025-10-10T10:00:00.000Z'),
        updatedAt: new Date('2025-10-10T10:00:00.000Z'),
      })
      createdTournamentIds.push(id)

      expect(await repository.findById(id)).toEqual({
        id,
        name: 'someTournament',
        gameName: null,
        gameEtiId: null,
        mode: TournamentMode.GROUPS_PLAYOFFS,
        status: TournamentStatus.DRAFT,
        teamSize: 3,
        minTeamSize: 2,
        maxTeams: 16,
        startsAt: new Date('2025-10-10T18:00:00.000Z'),
        description: 'someDescription',
        rules: 'someRules',
        settings: { groupCount: 4, matchSize: null, pointsPerRank: [5, 3, 1] },
        createdAt: new Date('2025-10-10T10:00:00.000Z'),
        updatedAt: new Date('2025-10-10T10:00:00.000Z'),
        streamMatchId: null,
      })
    })

    it('should name the ETI id of the game of the tournament', async () => {
      const game = await gamesRepository.seedEntry({ etiId: 'someEtiId' })
      createdGameNames.push(game.name)
      const tournament = await seedTournament({ gameName: game.name })

      expect(await repository.findById(tournament.id)).toMatchObject({
        gameName: game.name,
        gameEtiId: 'someEtiId',
      })
    })

    it('should refuse a game that is gone as gameDoesNotExists', async () => {
      const error = await repository
        .create({
          name: 'someTournament',
          gameName: `gone-${crypto.randomUUID()}`,
          mode: TournamentMode.SINGLE_ELIMINATION,
          status: TournamentStatus.DRAFT,
          teamSize: 1,
          minTeamSize: 1,
          maxTeams: 8,
          startsAt: new Date('2026-11-21T18:00:00.000Z'),
          description: '',
          rules: '',
          settings: {},
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .then(
          () => null,
          (reason: unknown) => reason,
        )

      expect(error).toBeInstanceOf(TournamentError)
      expect(error).toMatchObject({ code: ErrorCodes.gameDoesNotExists })
    })

    it('should find no tournament that does not exist', async () => {
      const tournament = await seedTournament()
      await repository.deleteEntry(tournament.id)

      expect(await repository.findById(tournament.id)).toBeNull()
    })
  })

  describe('update', () => {
    it('should store what compute returns from the current tournament', async () => {
      const tournament = await seedTournament({
        settings: { bestOf: 3 },
      })

      const updated = await repository.update(tournament.id, (current) => ({
        name: `${current.name} renamed`,
        settings: { ...current.settings, rounds: 5 },
      }))

      expect(updated).toBe(true)
      expect(await repository.findById(tournament.id)).toMatchObject({
        name: 'someTournament renamed',
        settings: { bestOf: 3, rounds: 5 },
      })
    })

    it('should store nothing when every value compute returns is undefined', async () => {
      const tournament = await seedTournament()

      const updated = await repository.update(tournament.id, () => ({
        name: undefined,
        settings: undefined,
      }))

      expect(updated).toBe(true)
      expect(await repository.findById(tournament.id)).toMatchObject({
        name: 'someTournament',
        settings: {},
      })
    })

    it('should change nothing when compute throws', async () => {
      const tournament = await seedTournament()

      await expect(
        repository.update(tournament.id, () => {
          throw new Error('refused')
        }),
      ).rejects.toThrow('refused')

      expect(await repository.findById(tournament.id)).toMatchObject({
        name: 'someTournament',
      })
    })

    it('should refuse a game that is gone as gameDoesNotExists', async () => {
      const tournament = await seedTournament()

      await expect(
        repository.update(tournament.id, () => ({
          gameName: `gone-${crypto.randomUUID()}`,
        })),
      ).rejects.toMatchObject({ code: ErrorCodes.gameDoesNotExists })
    })

    it('should return false for a tournament that does not exist', async () => {
      const tournament = await seedTournament()
      await repository.deleteEntry(tournament.id)

      expect(await repository.update(tournament.id, () => ({}))).toBe(false)
    })

    describe('of a tournament with sign-ups', () => {
      // Three teams, the largest of them with three members
      const seedSignedUp = async () => {
        const tournament = await seedTournament({ teamSize: 4, maxTeams: 8 })
        await repository.seedTeam(tournament.id, { name: 'a' }, [
          { guestName: 'a1' },
          { guestName: 'a2' },
          { guestName: 'a3' },
        ])
        await repository.seedTeam(tournament.id, { name: 'b' }, [
          { guestName: 'b1' },
        ])
        await repository.seedTeam(tournament.id, { name: 'c' })
        return tournament
      }

      const refusalOf = async (promise: Promise<unknown>) => {
        const error = await promise.then(
          () => null,
          (reason: unknown) => reason,
        )
        expect(error).toBeInstanceOf(TournamentError)
        return (error as TournamentError).code
      }

      it.each([
        ['fewer teams than have signed up', { maxTeams: 2 }],
        ['smaller teams than the largest one', { teamSize: 2 }],
      ])('should refuse %s and change nothing', async (_name, changes) => {
        const tournament = await seedSignedUp()

        expect(
          await refusalOf(
            repository.update(tournament.id, () => ({
              name: 'renamed',
              ...changes,
            })),
          ),
        ).toBe(ErrorCodes.tournamentLimitBelowSignUps)
        expect(await repository.findById(tournament.id)).toMatchObject({
          name: 'someTournament',
          teamSize: 4,
          maxTeams: 8,
        })
      })

      it.each([
        ['as many teams as have signed up', { maxTeams: 3 }],
        ['no limit of teams', { maxTeams: null }],
        ['teams as large as the largest one', { teamSize: 3 }],
      ])('should allow %s', async (_name, changes) => {
        const tournament = await seedSignedUp()

        expect(await repository.update(tournament.id, () => changes)).toBe(true)
        expect(await repository.findById(tournament.id)).toMatchObject(changes)
      })
    })
  })

  describe('setStatus', () => {
    it('should change the status from one of the given ones', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.REGISTRATION,
      })

      const changed = await repository.setStatus(
        tournament.id,
        [TournamentStatus.DRAFT, TournamentStatus.REGISTRATION],
        TournamentStatus.CHECK_IN,
      )

      expect(changed).toBe(true)
      expect(await repository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.CHECK_IN,
      })
    })

    it('should keep a tournament that is in the new status already', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.REGISTRATION,
      })

      const changed = await repository.setStatus(
        tournament.id,
        [TournamentStatus.DRAFT, TournamentStatus.REGISTRATION],
        TournamentStatus.REGISTRATION,
      )

      expect(changed).toBe(true)
    })

    it('should answer false for an open sign-up when the open sign-up is not a given status', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.REGISTRATION,
      })

      const changed = await repository.setStatus(
        tournament.id,
        [TournamentStatus.DRAFT, TournamentStatus.CHECK_IN],
        TournamentStatus.REGISTRATION,
      )

      expect(changed).toBe(false)
    })

    it('should change nothing from a status that is not one of the given ones', async () => {
      const tournament = await seedTournament({
        status: TournamentStatus.RUNNING,
      })

      const changed = await repository.setStatus(
        tournament.id,
        [TournamentStatus.DRAFT],
        TournamentStatus.REGISTRATION,
      )

      expect(changed).toBe(false)
      expect(await repository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.RUNNING,
      })
    })
  })

  describe('remove', () => {
    it('should remove the tournament with its teams and members', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      await repository.seedTeam(tournament.id, { name: 'a' }, [
        { guestName: 'a1' },
      ])
      await repository.seedTeam(other.id, { name: 'a' }, [{ guestName: 'a1' }])

      expect(await repository.remove(tournament.id)).toBe(true)

      expect(await repository.findById(tournament.id)).toBeNull()
      const remaining = ownRows(await repository.findAll(true))
      expect(remaining.map((entry) => [entry.id, entry.teamCount])).toEqual([
        [other.id, 1],
      ])
    })

    it('should return false for a tournament that does not exist', async () => {
      const tournament = await seedTournament()
      await repository.deleteEntry(tournament.id)

      expect(await repository.remove(tournament.id)).toBe(false)
    })
  })
})

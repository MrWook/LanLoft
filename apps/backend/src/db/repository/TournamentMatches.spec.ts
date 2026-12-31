import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import mysql, { type Pool } from 'mysql2/promise'
import { drizzle } from 'drizzle-orm/mysql2'
import TournamentMatchesRepository, {
  type StoredMatch,
} from './TournamentMatches'
import TournamentTestRepository from '~/tests/db/repositories/TournamentTest'
import UsersTestRepository from '~/tests/db/repositories/UsersTest'
import PermissionGroupsTestRepository from '~/tests/db/repositories/PermissionGroupsTest'
import GameServersTestRepository from '~/tests/db/repositories/GameServersTest'
import getDrizzleClient, { DrizzleSetup } from '~/tests/setup/getDrizzleClient'
import type { TournamentsTable } from '~/src/db/schema/tournament/tournaments'
import TournamentError from '~/src/services/tournament/TournamentError'
import { ErrorCodes } from '~/src/fastify/errors/customErrors'
import {
  confirmResult,
  disputeResult,
  reportResult,
  resetTournament,
  setResult,
  startTournament,
} from '~/src/services/tournament/stateChanges'
import { cloneMatches } from '~/src/services/tournament/settle'
import TournamentFinishedWebhook from '~/src/services/webhooks/TournamentFinishedWebhook'
import type { WebhookEvent } from '~/src/services/webhooks/formatPayload'
import { WebhookEventKind } from '@repo/shared/src/api/admin/settings/webhooks.schema'
import type {
  EngineMatch,
  StateChange,
  TournamentState,
} from '~/src/services/tournament/types'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

const { BRACKET, GROUP, PLAYOFFS } = TournamentMatchStage
const { PENDING, READY, REPORTED, DISPUTED, DONE } = TournamentMatchStatus

const never = () => 0

// The times the changes happen at, so that a stored timestamp shows which change wrote it
const at = (minute: number) => new Date(Date.UTC(2025, 9, 10, 17, minute, 0))
const START = at(0)
const REPORT = at(10)
const CONFIRM = at(20)

describe('TournamentMatchesRepository', () => {
  let drizzleSetup: DrizzleSetup
  let repository: TournamentMatchesRepository
  let tournamentRepository: TournamentTestRepository
  let usersRepository: UsersTestRepository
  let gameServersRepository: GameServersTestRepository
  let permissionGroupsRepository: PermissionGroupsTestRepository
  let permissionGroupId: number

  // The specs share one database and run in parallel, so every test works with the rows it created and removes
  // them again
  let createdTournamentIds: number[] = []
  let createdUserIds: number[] = []
  let createdGameServerIds: number[] = []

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

  const seedGameServer = async () => {
    const server = await gameServersRepository.seedEntry()
    createdGameServerIds.push(server.id)
    return server
  }

  interface SeededTeam {
    id: number
    seed: number
    userIds: number[]
  }

  // A tournament in registration with teams of the given number of users, seeded 1 to teamCount
  const seedTeams = async (
    teamCount: number,
    memberCount = 1,
    overwrite?: Partial<TournamentsTable>,
  ) => {
    const tournament = await seedTournament({
      teamSize: memberCount,
      minTeamSize: memberCount,
      ...overwrite,
    })
    const teams: SeededTeam[] = []

    for (let seed = 1; seed <= teamCount; seed += 1) {
      const users = []
      for (let member = 0; member < memberCount; member += 1) {
        users.push(await seedUser())
      }
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { name: `team ${seed}`, seed },
        users.map((user) => ({ userId: user.id })),
      )
      teams.push({ id: team.id, seed, userIds: users.map((user) => user.id) })
    }

    return { tournament, teams }
  }

  // A started tournament
  const seedRunning = async (
    teamCount: number,
    memberCount = 1,
    overwrite?: Partial<TournamentsTable>,
  ) => {
    const seeded = await seedTeams(teamCount, memberCount, overwrite)

    await repository.applyChange(
      seeded.tournament.id,
      (state) => startTournament(state, never),
      START,
    )

    return seeded
  }

  const bySlot = (match: StoredMatch) =>
    [...match.teams].sort((a, b) => a.slot - b.slot)

  const userOf = (teams: SeededTeam[], teamId: number, member = 0) =>
    teams.find((team) => team.id === teamId)!.userIds[member]

  // The first team of the match reports 2:1 for itself
  const reportFirstWins = (
    teams: SeededTeam[],
    match: StoredMatch,
    now: Date,
    tournamentId: number,
  ) => {
    const [first, second] = bySlot(match)

    return repository.applyChange(
      tournamentId,
      (state) =>
        reportResult(state, match.key, userOf(teams, first.teamId), [
          { teamId: first.teamId, score: 2, rank: null },
          { teamId: second.teamId, score: 1, rank: null },
        ]),
      now,
    )
  }

  const placeOf = (match: {
    stage: string
    group: number | null
    round: number
    position: number
  }) =>
    `${match.stage}:${match.group ?? 'none'}:${match.round}:${match.position}`

  // The stored matches are what the change produced: per place the same status, slots, teams and, as the place of
  // the match they point to, the same links
  const expectStoredAs = (produced: EngineMatch[], stored: StoredMatch[]) => {
    const storedAt = new Map(stored.map((match) => [placeOf(match), match]))
    const producedByKey = new Map(produced.map((match) => [match.key, match]))
    const linked = (key: string | null) =>
      key === null ? null : storedAt.get(placeOf(producedByKey.get(key)!))!.key

    expect(stored).toHaveLength(produced.length)
    for (const match of produced) {
      expect(storedAt.get(placeOf(match)), placeOf(match)).toMatchObject({
        status: match.status,
        isBye: match.isBye,
        nextKey: linked(match.nextKey),
        nextSlot: match.nextSlot,
        loserNextKey: linked(match.loserNextKey),
        loserNextSlot: match.loserNextSlot,
        placeFrom: match.placeFrom,
        reportedByTeamId: match.reportedByTeamId,
        teams: [...match.teams].sort(
          (a, b) => a.slot - b.slot || a.teamId - b.teamId,
        ),
      })
    }
  }

  const newMatch = (overwrite: Partial<EngineMatch>): EngineMatch => ({
    key: 'new:extra',
    stage: TournamentMatchStage.THIRD_PLACE,
    group: null,
    round: 1,
    position: 0,
    status: PENDING,
    isBye: false,
    nextKey: null,
    nextSlot: null,
    loserNextKey: null,
    loserNextSlot: null,
    placeFrom: null,
    reportedByTeamId: null,
    teams: [],
    ...overwrite,
  })

  // The change fails with a plain error that names the problem, and neither it nor the status it would have set
  // is stored
  const expectRefusedAndUnchanged = async (
    tournamentId: number,
    change: (state: TournamentState) => StateChange,
    message: RegExp,
  ) => {
    const before = await repository.findByTournament(tournamentId)

    const error = await repository
      .applyChange(
        tournamentId,
        (state) => ({ ...change(state), status: TournamentStatus.DONE }),
        CONFIRM,
      )
      .then(
        () => null,
        (reason: unknown) => reason,
      )

    expect(error).toBeInstanceOf(Error)
    expect(error).not.toBeInstanceOf(TournamentError)
    expect((error as Error).message).toMatch(message)
    expect(await repository.findByTournament(tournamentId)).toEqual(before)
    expect(await tournamentRepository.findById(tournamentId)).toMatchObject({
      status: TournamentStatus.RUNNING,
    })
  }

  const findMatch = async (tournamentId: number, id: number) => {
    const match = (await repository.findByTournament(tournamentId)).find(
      (candidate) => candidate.id === id,
    )
    expect(match).toBeDefined()
    return match!
  }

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

  beforeAll(async () => {
    drizzleSetup = await getDrizzleClient()
    repository = new TournamentMatchesRepository(drizzleSetup.db)
    tournamentRepository = new TournamentTestRepository(drizzleSetup.db)
    usersRepository = new UsersTestRepository(drizzleSetup.db)
    gameServersRepository = new GameServersTestRepository(drizzleSetup.db)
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
    for (const id of createdGameServerIds) {
      await gameServersRepository.deleteEntry(id)
    }
    createdTournamentIds = []
    createdUserIds = []
    createdGameServerIds = []
  })

  afterAll(async () => {
    await permissionGroupsRepository.deleteEntry(permissionGroupId)
    await drizzleSetup.stop()
  })

  describe('findByTournament', () => {
    it('should list the matches by stage, group, round and position with their teams by slot', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const teamB = await tournamentRepository.seedTeam(tournament.id, {
        name: 'b',
      })
      const teamA = await tournamentRepository.seedTeam(tournament.id, {
        name: 'a',
      })
      const playoffs = await tournamentRepository.seedMatch(tournament.id, {
        stage: PLAYOFFS,
        round: 1,
      })
      const groupTwo = await tournamentRepository.seedMatch(tournament.id, {
        stage: GROUP,
        group: 2,
      })
      const groupOneLate = await tournamentRepository.seedMatch(tournament.id, {
        stage: GROUP,
        group: 1,
        round: 2,
      })
      const groupOneSecond = await tournamentRepository.seedMatch(
        tournament.id,
        { stage: GROUP, group: 1, round: 1, position: 1 },
      )
      const groupOneFirst = await tournamentRepository.seedMatch(
        tournament.id,
        { stage: GROUP, group: 1, round: 1, position: 0 },
        [
          { teamId: teamA.id, slot: 1, score: 1, rank: 2 },
          { teamId: teamB.id, slot: 0, score: 3, rank: 1 },
        ],
      )
      const bracket = await tournamentRepository.seedMatch(tournament.id)
      await tournamentRepository.seedMatch(other.id)

      const matches = await repository.findByTournament(tournament.id)

      expect(matches.map((match) => match.id)).toEqual([
        bracket.id,
        groupOneFirst.id,
        groupOneSecond.id,
        groupOneLate.id,
        groupTwo.id,
        playoffs.id,
      ])
      expect(matches[1].teams).toEqual([
        { teamId: teamB.id, slot: 0, score: 3, rank: 1 },
        { teamId: teamA.id, slot: 1, score: 1, rank: 2 },
      ])
      expect(matches[0].teams).toEqual([])
    })

    it('should give a match its key, links, timestamps and server', async () => {
      const tournament = await seedTournament()
      const team = await tournamentRepository.seedTeam(tournament.id)
      const server = await seedGameServer()
      const final = await tournamentRepository.seedMatch(tournament.id, {
        round: 2,
      })
      const loserMatch = await tournamentRepository.seedMatch(tournament.id, {
        round: 2,
        position: 1,
      })
      const semi = await tournamentRepository.seedMatch(
        tournament.id,
        {
          status: REPORTED,
          isBye: false,
          nextMatchId: final.id,
          nextSlot: 1,
          loserNextMatchId: loserMatch.id,
          loserNextSlot: 0,
          placeFrom: 3,
          reportedByTeamId: team.id,
          reportedAt: REPORT,
          finishedAt: CONFIRM,
          gameServerId: server.id,
        },
        [{ teamId: team.id }],
      )

      const stored = await findMatch(tournament.id, semi.id)

      expect(stored).toEqual({
        id: semi.id,
        key: String(semi.id),
        stage: BRACKET,
        group: null,
        round: 1,
        position: 0,
        status: REPORTED,
        isBye: false,
        nextKey: String(final.id),
        nextSlot: 1,
        loserNextKey: String(loserMatch.id),
        loserNextSlot: 0,
        placeFrom: 3,
        reportedByTeamId: team.id,
        reportedAt: REPORT,
        finishedAt: CONFIRM,
        server: {
          id: server.id,
          ip: server.ip,
          port: server.port,
          gamedigId: server.gamedigId,
        },
        teams: [{ teamId: team.id, slot: 0, score: null, rank: null }],
      })
      const storedFinal = await findMatch(tournament.id, final.id)
      expect(storedFinal.nextKey).toBeNull()
      expect(storedFinal.server).toBeNull()
    })

    it('should list no matches for a tournament without any', async () => {
      const tournament = await seedTournament()

      expect(await repository.findByTournament(tournament.id)).toEqual([])
    })
  })

  describe('applyChange resolving the matches that became ready', () => {
    it('should resolve the ids of the matches a start made ready, and none for a report', async () => {
      const { tournament, teams } = await seedTeams(4)

      const readyOnStart = await repository.applyChange(
        tournament.id,
        (state) => startTournament(state, never),
        START,
      )

      const matches = await repository.findByTournament(tournament.id)
      const semis = matches.filter((match) => match.round === 1)
      expect(readyOnStart.sort((a, b) => a - b)).toEqual(
        semis.map((semi) => semi.id).sort((a, b) => a - b),
      )
      expect(
        await reportFirstWins(teams, semis[0], REPORT, tournament.id),
      ).toEqual([])
    })

    it('should resolve the id of the final once both semi finals are confirmed', async () => {
      const { tournament, teams } = await seedRunning(4)
      const [firstSemi, secondSemi, final] = await repository.findByTournament(
        tournament.id,
      )
      const confirmSecondTeam = async (semi: StoredMatch) => {
        await reportFirstWins(teams, semi, REPORT, tournament.id)
        const [, second] = bySlot(semi)

        return await repository.applyChange(
          tournament.id,
          (state) =>
            confirmResult(state, semi.key, userOf(teams, second.teamId)),
          CONFIRM,
        )
      }

      expect(await confirmSecondTeam(firstSemi)).toEqual([])
      expect(await confirmSecondTeam(secondSemi)).toEqual([final.id])
    })
  })

  describe('applyChange sending a finished tournament to the webhooks', () => {
    // A webhook of a change by user 7 whose deliveries land in a list, the events the hook enqueued and the users it
    // named as their cause
    const webhookOf = (
      enqueue: (event: WebhookEvent) => Promise<number> = () =>
        Promise.resolve(1),
    ) => {
      const events: WebhookEvent[] = []
      const causes: (number | null)[] = []
      const wake = vi.fn()
      const log = { warn: vi.fn() }
      const webhook = new TournamentFinishedWebhook({
        deliveries: {
          enqueue: async (_transaction, event, causedBy) => {
            events.push(event)
            causes.push(causedBy)
            return await enqueue(event)
          },
        },
        actorId: 7,
        wake,
        log,
      })
      return { webhook, events, causes, wake, log }
    }

    // The admin sets the result of the match, the first team of it wins
    const firstWins = async (
      tournamentId: number,
      match: StoredMatch,
      webhook: TournamentFinishedWebhook,
      winner = 0,
    ) => {
      const sorted = bySlot(match)
      return await repository.applyChange(
        tournamentId,
        (state) =>
          setResult(
            state,
            match.key,
            sorted.map((team, index) => ({
              teamId: team.teamId,
              score: index === winner ? 2 : 0,
              rank: null,
            })),
          ),
        CONFIRM,
        webhook.afterChange,
      )
    }

    const roundOf = async (tournamentId: number, round: number) =>
      (await repository.findByTournament(tournamentId)).filter(
        (match) => match.round === round,
      )

    // The semi finals and the final of four teams, each won by the team in the first slot
    const playOut = async (
      tournamentId: number,
      webhook: TournamentFinishedWebhook,
    ) => {
      for (const semi of await roundOf(tournamentId, 1)) {
        await firstWins(tournamentId, semi, webhook)
      }
      const [final] = await roundOf(tournamentId, 2)
      await firstWins(tournamentId, final, webhook)
      return final
    }

    const nameOf = (teams: SeededTeam[], teamId: number) =>
      `team ${teams.find((team) => team.id === teamId)!.seed}`

    it('enqueues the top 3 when the tournament is done', async () => {
      const { tournament, teams } = await seedRunning(4)
      const { webhook, events, causes, wake } = webhookOf()
      const semis = await roundOf(tournament.id, 1)
      const losers = semis.map((semi) => bySlot(semi)[1].teamId)

      const final = await playOut(tournament.id, webhook)
      const [champion, runnerUp] = bySlot(
        await findMatch(tournament.id, final.id),
      )

      expect(events).toHaveLength(1)
      // the user who finished it, so a simulated one enqueues nothing
      expect(causes).toEqual([7])
      const [event] = events
      expect(event).toMatchObject({
        kind: WebhookEventKind.TOURNAMENT_FINISHED,
        name: tournament.name,
        gameName: null,
        mode: TournamentMode.SINGLE_ELIMINATION,
      })
      // the two losers of the semi finals share the third place, in the order of the standings
      const top =
        event.kind === WebhookEventKind.TOURNAMENT_FINISHED ? event.top : []
      expect(top.slice(0, 2)).toEqual([
        { place: 1, teamName: nameOf(teams, champion.teamId) },
        { place: 2, teamName: nameOf(teams, runnerUp.teamId) },
      ])
      expect(top.slice(2)).toHaveLength(2)
      expect(top.slice(2)).toEqual(
        expect.arrayContaining(
          losers.map((teamId) => ({
            place: 3,
            teamName: nameOf(teams, teamId),
          })),
        ),
      )
      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.DONE,
      })
      expect(wake).not.toHaveBeenCalled()

      webhook.wakeIfEnqueued()

      expect(wake).toHaveBeenCalledOnce()
    })

    it('enqueues the top 3 of a round robin by its league table', async () => {
      const { tournament, teams } = await seedRunning(4, 1, {
        mode: TournamentMode.ROUND_ROBIN,
      })
      const { webhook, events } = webhookOf()
      const seedOf = (teamId: number) =>
        teams.find((team) => team.id === teamId)!.seed

      // Every match is won by the team with the better seed, so the seeds are the places
      for (;;) {
        const ready = (await repository.findByTournament(tournament.id)).find(
          (match) => match.status === READY,
        )
        if (!ready) {
          break
        }
        const sorted = bySlot(ready)
        const winner =
          seedOf(sorted[0].teamId) < seedOf(sorted[1].teamId) ? 0 : 1
        await firstWins(tournament.id, ready, webhook, winner)
      }

      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.DONE,
      })
      expect(events).toEqual([
        expect.objectContaining({
          kind: WebhookEventKind.TOURNAMENT_FINISHED,
          mode: TournamentMode.ROUND_ROBIN,
          top: [
            { place: 1, teamName: 'team 1' },
            { place: 2, teamName: 'team 2' },
            { place: 3, teamName: 'team 3' },
          ],
        }) as unknown,
      ])
    })

    it('enqueues once per finish', async () => {
      const { tournament } = await seedRunning(4)
      const { webhook, events } = webhookOf()
      const final = await playOut(tournament.id, webhook)

      // A correction of the final keeps the tournament done
      await firstWins(
        tournament.id,
        await findMatch(tournament.id, final.id),
        webhook,
        1,
      )
      expect(events).toHaveLength(1)

      // A change that reopens it, and the final finishes it again
      await repository.applyChange(
        tournament.id,
        (state) => ({
          status: TournamentStatus.RUNNING,
          matches: cloneMatches(state.matches).map((match) =>
            match.key === final.key
              ? {
                  ...match,
                  status: READY,
                  teams: match.teams.map((team) => ({
                    ...team,
                    score: null,
                    rank: null,
                  })),
                }
              : match,
          ),
        }),
        at(30),
        webhook.afterChange,
      )
      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.RUNNING,
      })
      expect(events).toHaveLength(1)

      await firstWins(
        tournament.id,
        await findMatch(tournament.id, final.id),
        webhook,
      )

      expect(events).toHaveLength(2)
    })

    it('enqueues nothing for a settle that does not finish', async () => {
      const { tournament } = await seedRunning(4)
      const { webhook, events, wake } = webhookOf()
      const [semi] = await roundOf(tournament.id, 1)

      await firstWins(tournament.id, semi, webhook)
      webhook.wakeIfEnqueued()

      expect(events).toEqual([])
      expect(wake).not.toHaveBeenCalled()
    })

    it('should keep the result when enqueueing fails', async () => {
      const { tournament } = await seedRunning(4)
      const failure = new Error('Deadlock found')
      const { webhook, events, wake, log } = webhookOf(() =>
        Promise.reject(failure),
      )

      const final = await playOut(tournament.id, webhook)
      webhook.wakeIfEnqueued()

      expect(events).toHaveLength(1)
      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.DONE,
      })
      expect(await findMatch(tournament.id, final.id)).toMatchObject({
        status: DONE,
      })
      expect(log.warn).toHaveBeenCalledExactlyOnceWith(
        { err: failure, tournamentId: tournament.id },
        expect.any(String),
      )
      expect(wake).not.toHaveBeenCalled()
    })

    it('should not wake the sender when no webhook receives the event', async () => {
      const { tournament } = await seedRunning(4)
      const { webhook, events, wake } = webhookOf(() => Promise.resolve(0))

      await playOut(tournament.id, webhook)
      webhook.wakeIfEnqueued()

      expect(events).toHaveLength(1)
      expect(wake).not.toHaveBeenCalled()
    })
  })

  describe('findMemberUserIds', () => {
    it('should resolve the users of every team, each once and without guests', async () => {
      const tournament = await seedTournament({ teamSize: 2, minTeamSize: 1 })
      const user = await seedUser()
      const other = await seedUser()
      await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'with a guest', seed: 1 },
        [{ userId: user.id }, { guestName: 'Guest' }],
      )
      await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'other', seed: 2 },
        [{ userId: other.id }],
      )

      const userIds = await tournamentRepository.findMemberUserIds(
        tournament.id,
      )

      expect(userIds.sort((a, b) => a - b)).toEqual(
        [user.id, other.id].sort((a, b) => a - b),
      )
    })
  })

  describe('findMatchUserIds', () => {
    it('should resolve the users of both teams of a match', async () => {
      const { tournament, teams } = await seedRunning(4, 2)
      const [semi] = await repository.findByTournament(tournament.id)

      const userIds = await tournamentRepository.findMatchUserIds([semi.id])

      expect(userIds.sort((a, b) => a - b)).toEqual(
        semi.teams
          .flatMap(
            (team) => teams.find(({ id }) => id === team.teamId)!.userIds,
          )
          .sort((a, b) => a - b),
      )
      expect(userIds).toHaveLength(4)
    })

    it('should skip the guests, who have no account', async () => {
      const tournament = await seedTournament({ teamSize: 2, minTeamSize: 1 })
      const user = await seedUser()
      const other = await seedUser()
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'with a guest', seed: 1 },
        [{ userId: user.id }, { guestName: 'Guest' }],
      )
      const otherTeam = await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'without a guest', seed: 2 },
        [{ userId: other.id }],
      )
      await repository.applyChange(
        tournament.id,
        (state) => startTournament(state, never),
        START,
      )
      const [match] = await repository.findByTournament(tournament.id)
      expect(match.teams.map((entry) => entry.teamId).sort()).toEqual(
        [team.id, otherTeam.id].sort(),
      )

      const userIds = await tournamentRepository.findMatchUserIds([match.id])

      expect(userIds.sort((a, b) => a - b)).toEqual(
        [user.id, other.id].sort((a, b) => a - b),
      )
    })

    it('should resolve the users of several matches, each once', async () => {
      const { tournament, teams } = await seedRunning(4)
      const semis = (await repository.findByTournament(tournament.id)).filter(
        (match) => match.round === 1,
      )

      const userIds = await tournamentRepository.findMatchUserIds([
        ...semis.map((semi) => semi.id),
        semis[0].id,
      ])

      expect(userIds.sort((a, b) => a - b)).toEqual(
        teams.flatMap((team) => team.userIds).sort((a, b) => a - b),
      )
    })

    it('should resolve nothing for no matches', async () => {
      expect(await tournamentRepository.findMatchUserIds([])).toEqual([])
    })
  })

  describe('applyChange', () => {
    it('should store a started single elimination tournament with its links, seeds and status', async () => {
      const { tournament, teams } = await seedTeams(4)
      let produced: StateChange | undefined

      await repository.applyChange(
        tournament.id,
        (state) => {
          produced = startTournament(state, never)
          return produced
        },
        START,
      )

      const matches = await repository.findByTournament(tournament.id)
      expectStoredAs(produced!.matches!, matches)
      expect(matches).toHaveLength(3)
      const [firstSemi, secondSemi, final] = matches
      expect(
        [firstSemi, secondSemi, final].map((match) => match.round),
      ).toEqual([1, 1, 2])
      expect(matches.map((match) => match.key)).toEqual(
        matches.map((match) => String(match.id)),
      )
      for (const semi of [firstSemi, secondSemi]) {
        expect(semi.status).toBe(READY)
        expect(semi.nextKey).toBe(String(final.id))
        expect(semi.reportedAt).toBeNull()
        expect(semi.finishedAt).toBeNull()
        expect(semi.teams).toHaveLength(2)
      }
      expect(firstSemi.nextSlot).not.toBe(secondSemi.nextSlot)
      expect(
        [...firstSemi.teams, ...secondSemi.teams]
          .map((team) => team.teamId)
          .sort((a, b) => a - b),
      ).toEqual(teams.map((team) => team.id).sort((a, b) => a - b))
      expect(final.status).toBe(PENDING)
      expect(final.nextKey).toBeNull()
      expect(final.teams).toEqual([])

      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.RUNNING,
      })
      expect(
        (await tournamentRepository.findTeamRows(tournament.id)).map((team) => [
          team.id,
          team.status,
          team.seed,
        ]),
      ).toEqual(
        teams.map((team) => [team.id, TournamentTeamStatus.PLAYING, team.seed]),
      )
    })

    it('should store a bye as a finished match from the time of the change', async () => {
      const { tournament } = await seedTeams(3)

      await repository.applyChange(
        tournament.id,
        (state) => startTournament(state, never),
        START,
      )

      const matches = await repository.findByTournament(tournament.id)
      const byes = matches.filter((match) => match.isBye)
      expect(byes).toHaveLength(1)
      expect(byes[0]).toMatchObject({ status: DONE, finishedAt: START })
      for (const match of matches.filter((candidate) => !candidate.isBye)) {
        expect(match.finishedAt).toBeNull()
      }
    })

    it('should give the change the state as it is stored', async () => {
      const tournament = await seedTournament({
        mode: TournamentMode.GROUPS_PLAYOFFS,
        status: TournamentStatus.CHECK_IN,
        teamSize: 2,
        minTeamSize: 2,
        settings: { groupCount: 3 },
      })
      const user = await seedUser()
      const team = await tournamentRepository.seedTeam(
        tournament.id,
        { seed: 4, status: TournamentTeamStatus.CHECKED_IN },
        [{ userId: user.id }, { guestName: 'someGuest' }],
      )
      const match = await tournamentRepository.seedMatch(
        tournament.id,
        { status: READY },
        [{ teamId: team.id }],
      )
      let seen: unknown

      await repository.applyChange(
        tournament.id,
        (state) => {
          seen = state
          return {}
        },
        START,
      )

      expect(seen).toEqual({
        mode: TournamentMode.GROUPS_PLAYOFFS,
        status: TournamentStatus.CHECK_IN,
        settings: resolveTournamentSettings(TournamentMode.GROUPS_PLAYOFFS, {
          groupCount: 3,
        }),
        minTeamSize: 2,
        teams: [
          {
            id: team.id,
            status: TournamentTeamStatus.CHECKED_IN,
            seed: 4,
            memberUserIds: [user.id, null],
          },
        ],
        matches: [
          {
            key: String(match.id),
            stage: BRACKET,
            group: null,
            round: 1,
            position: 0,
            status: READY,
            isBye: false,
            nextKey: null,
            nextSlot: null,
            loserNextKey: null,
            loserNextSlot: null,
            placeFrom: null,
            reportedByTeamId: null,
            teams: [{ teamId: team.id, slot: 0, score: null, rank: null }],
          },
        ],
      })
      expect(await tournamentRepository.findMatchRows(tournament.id)).toEqual([
        expect.objectContaining({ id: match.id, status: READY }),
      ])
    })

    it('should reject with the error of the change and store nothing', async () => {
      const { tournament } = await seedTeams(4)
      const error = new TournamentError(ErrorCodes.tournamentNotOpen)

      await expect(
        repository.applyChange(
          tournament.id,
          () => {
            throw error
          },
          START,
        ),
      ).rejects.toBe(error)

      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.REGISTRATION,
      })
      expect(await repository.findByTournament(tournament.id)).toEqual([])
    })

    it('should refuse a change of the engine that is not allowed and store nothing', async () => {
      const { tournament } = await seedTeams(1)

      await expectTournamentError(
        repository.applyChange(
          tournament.id,
          (state) => startTournament(state, never),
          START,
        ),
        ErrorCodes.tournamentNotEnoughTeams,
      )

      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.REGISTRATION,
      })
      expect(
        (await tournamentRepository.findTeamRows(tournament.id)).map(
          (team) => team.status,
        ),
      ).toEqual([TournamentTeamStatus.REGISTERED])
    })

    it('should roll everything back and rethrow when storing fails', async () => {
      const { tournament, teams } = await seedRunning(4)
      const [semi] = await repository.findByTournament(tournament.id)
      const failure = new Error('someFailure')

      // The status is written first, the unknown team that reported fails the foreign key afterwards
      const error = await repository
        .applyChange(
          tournament.id,
          (state) => ({
            status: TournamentStatus.DONE,
            teams: [
              {
                id: teams[0].id,
                status: TournamentTeamStatus.NOT_STARTED,
                seed: null,
              },
            ],
            matches: state.matches.map((match) =>
              match.key === semi.key
                ? {
                    ...match,
                    status: REPORTED,
                    reportedByTeamId: 2_000_000_000,
                  }
                : match,
            ),
          }),
          REPORT,
        )
        .then(
          () => null,
          (reason: unknown) => reason,
        )
      expect(error).toBeInstanceOf(Error)
      expect(error).not.toBeInstanceOf(TournamentError)

      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.RUNNING,
      })
      expect(
        (await tournamentRepository.findTeamRows(tournament.id)).map(
          (team) => team.status,
        ),
      ).toEqual(Array(4).fill(TournamentTeamStatus.PLAYING))
      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: READY,
        reportedByTeamId: null,
      })

      await expect(
        repository.applyChange(
          tournament.id,
          () => {
            throw failure
          },
          REPORT,
        ),
      ).rejects.toBe(failure)
    })

    it('should reject with notFound for a tournament that does not exist', async () => {
      const tournament = await seedTournament()
      await tournamentRepository.deleteEntry(tournament.id)

      await expectTournamentError(
        repository.applyChange(tournament.id, () => ({}), START),
        ErrorCodes.notFound,
      )
    })

    it('should store a reported result at the time of the report and a confirmed one at the time of the confirmation', async () => {
      const { tournament, teams } = await seedRunning(4)
      const semi = (await repository.findByTournament(tournament.id))[0]
      const [first, second] = bySlot(semi)

      await reportFirstWins(teams, semi, REPORT, tournament.id)

      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: REPORTED,
        reportedByTeamId: first.teamId,
        reportedAt: REPORT,
        finishedAt: null,
        teams: [
          { teamId: first.teamId, slot: first.slot, score: 2, rank: 1 },
          { teamId: second.teamId, slot: second.slot, score: 1, rank: 2 },
        ],
      })

      await repository.applyChange(
        tournament.id,
        (state) => confirmResult(state, semi.key, userOf(teams, second.teamId)),
        CONFIRM,
      )

      const matches = await repository.findByTournament(tournament.id)
      expect(matches.find((match) => match.id === semi.id)).toMatchObject({
        status: DONE,
        reportedAt: REPORT,
        finishedAt: CONFIRM,
        teams: [
          { teamId: first.teamId, slot: first.slot, score: 2, rank: 1 },
          { teamId: second.teamId, slot: second.slot, score: 1, rank: 2 },
        ],
      })
      const final = matches.find((match) => match.round === 2)!
      expect(final.teams).toEqual([
        {
          teamId: first.teamId,
          slot: semi.nextSlot,
          score: null,
          rank: null,
        },
      ])
      expect(final.status).toBe(PENDING)
    })

    it('should store a new report of the reporting team at the time of the new report', async () => {
      const { tournament, teams } = await seedRunning(4)
      const semi = (await repository.findByTournament(tournament.id))[0]
      const [first, second] = bySlot(semi)

      await reportFirstWins(teams, semi, REPORT, tournament.id)
      await repository.applyChange(
        tournament.id,
        (state) =>
          reportResult(state, semi.key, userOf(teams, first.teamId), [
            { teamId: first.teamId, score: 5, rank: null },
            { teamId: second.teamId, score: 4, rank: null },
          ]),
        CONFIRM,
      )

      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: REPORTED,
        reportedAt: CONFIRM,
        teams: [
          { teamId: first.teamId, score: 5, rank: 1 },
          { teamId: second.teamId, score: 4, rank: 2 },
        ],
      })
    })

    it('should keep the time of the report through a dispute and clear it when the match is ready again', async () => {
      const { tournament, teams } = await seedRunning(4)
      const semi = (await repository.findByTournament(tournament.id))[0]
      const [, second] = bySlot(semi)

      await reportFirstWins(teams, semi, REPORT, tournament.id)
      await repository.applyChange(
        tournament.id,
        (state) => disputeResult(state, semi.key, userOf(teams, second.teamId)),
        CONFIRM,
      )

      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: DISPUTED,
        reportedAt: REPORT,
        finishedAt: null,
      })

      await repository.applyChange(
        tournament.id,
        (state) => ({
          matches: state.matches.map((match) =>
            match.key === semi.key
              ? { ...match, status: READY, reportedByTeamId: null }
              : match,
          ),
        }),
        at(30),
      )

      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: READY,
        reportedAt: null,
        finishedAt: null,
      })
    })

    it('should clear the finish time when a match leaves done', async () => {
      const { tournament, teams } = await seedRunning(4)
      const semi = (await repository.findByTournament(tournament.id))[0]
      const [, second] = bySlot(semi)
      await reportFirstWins(teams, semi, REPORT, tournament.id)
      await repository.applyChange(
        tournament.id,
        (state) => confirmResult(state, semi.key, userOf(teams, second.teamId)),
        CONFIRM,
      )

      await repository.applyChange(
        tournament.id,
        (state) => ({
          matches: cloneMatches(state.matches).map((match) =>
            match.key === semi.key
              ? { ...match, status: PENDING, teams: [] }
              : match,
          ),
        }),
        at(30),
      )

      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: PENDING,
        reportedAt: null,
        finishedAt: null,
        teams: [],
      })
    })

    it('should store the result an admin sets as finished without a report', async () => {
      const { tournament } = await seedRunning(4)
      const semi = (await repository.findByTournament(tournament.id))[0]
      const [first, second] = bySlot(semi)

      await repository.applyChange(
        tournament.id,
        (state) =>
          setResult(state, semi.key, [
            { teamId: first.teamId, score: 0, rank: null },
            { teamId: second.teamId, score: 3, rank: null },
          ]),
        CONFIRM,
      )

      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: DONE,
        reportedAt: null,
        finishedAt: CONFIRM,
      })
      const final = (await repository.findByTournament(tournament.id)).find(
        (match) => match.round === 2,
      )!
      expect(final.teams.map((team) => team.teamId)).toEqual([second.teamId])
    })

    it('should keep the time of the report when an admin sets the result of a reported match', async () => {
      const { tournament, teams } = await seedRunning(4)
      const semi = (await repository.findByTournament(tournament.id))[0]
      const [first, second] = bySlot(semi)
      await reportFirstWins(teams, semi, REPORT, tournament.id)

      await repository.applyChange(
        tournament.id,
        (state) =>
          setResult(state, semi.key, [
            { teamId: first.teamId, score: 0, rank: null },
            { teamId: second.teamId, score: 3, rank: null },
          ]),
        CONFIRM,
      )

      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: DONE,
        reportedAt: REPORT,
        finishedAt: CONFIRM,
        teams: [
          { teamId: first.teamId, score: 0, rank: 2 },
          { teamId: second.teamId, score: 3, rank: 1 },
        ],
      })
    })

    it('should delete all matches and their teams on a reset and keep the seeds', async () => {
      const { tournament, teams } = await seedRunning(4)
      const matchIds = (await repository.findByTournament(tournament.id)).map(
        (match) => match.id,
      )

      await repository.applyChange(tournament.id, resetTournament, CONFIRM)

      expect(await repository.findByTournament(tournament.id)).toEqual([])
      expect(await tournamentRepository.findMatchRows(tournament.id)).toEqual(
        [],
      )
      expect(await tournamentRepository.findMatchTeamRows(matchIds)).toEqual([])
      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        status: TournamentStatus.CHECK_IN,
      })
      expect(
        (await tournamentRepository.findTeamRows(tournament.id)).map((team) => [
          team.status,
          team.seed,
        ]),
      ).toEqual(
        teams.map((team) => [TournamentTeamStatus.CHECKED_IN, team.seed]),
      )
    })

    it('should register an incomplete team and delete an empty one on a reset', async () => {
      const { tournament, teams } = await seedRunning(4, 2)
      const [complete, incomplete, empty, other] = teams
      await usersRepository.deleteEntry(incomplete.userIds[1])
      await usersRepository.deleteEntry(empty.userIds[0])
      await usersRepository.deleteEntry(empty.userIds[1])

      await repository.applyChange(tournament.id, resetTournament, CONFIRM)

      expect(
        (await tournamentRepository.findTeamRows(tournament.id)).map((team) => [
          team.id,
          team.status,
        ]),
      ).toEqual([
        [complete.id, TournamentTeamStatus.CHECKED_IN],
        [incomplete.id, TournamentTeamStatus.REGISTERED],
        [other.id, TournamentTeamStatus.CHECKED_IN],
      ])
    })

    it('should draw the playoffs again after a correction of a group result and link the new matches', async () => {
      const { tournament } = await seedRunning(6, 1, {
        mode: TournamentMode.GROUPS_PLAYOFFS,
        settings: { groupCount: 2 },
      })
      const groupMatches = (
        await repository.findByTournament(tournament.id)
      ).filter((match) => match.stage === GROUP)
      expect(groupMatches).toHaveLength(6)
      const winFirst = (match: StoredMatch) => {
        const [first, second] = bySlot(match)

        return (state: TournamentState) =>
          setResult(state, match.key, [
            { teamId: first.teamId, score: 2, rank: null },
            { teamId: second.teamId, score: 1, rank: null },
          ])
      }
      for (const match of groupMatches) {
        await repository.applyChange(tournament.id, winFirst(match), CONFIRM)
      }

      const drawn = await repository.findByTournament(tournament.id)
      const playoffs = drawn.filter((match) => match.stage === PLAYOFFS)
      expect(playoffs).toHaveLength(3)
      const playoffIds = playoffs.map((match) => match.id)
      const playoffFinal = playoffs.find((match) => match.round === 2)!
      for (const semi of playoffs.filter((match) => match.round === 1)) {
        expect(semi.nextKey).toBe(String(playoffFinal.id))
        expect(semi.teams).toHaveLength(2)
      }

      // The loser of the first group now wins it: the semi finals are drawn again
      const [first, second] = bySlot(groupMatches[0])
      let produced: StateChange | undefined
      await repository.applyChange(
        tournament.id,
        (state) => {
          produced = setResult(state, groupMatches[0].key, [
            { teamId: first.teamId, score: 0, rank: null },
            { teamId: second.teamId, score: 5, rank: null },
          ])
          return produced
        },
        at(30),
      )

      const corrected = await repository.findByTournament(tournament.id)
      // The change removed the playoffs and drew them again, which is what is stored, teams and links by place
      expect(
        produced!.matches!.filter((match) => match.key.startsWith('new:')),
      ).toHaveLength(3)
      expectStoredAs(produced!.matches!, corrected)
      const redrawn = corrected.filter((match) => match.stage === PLAYOFFS)
      expect(redrawn).toHaveLength(3)
      expect(redrawn.filter((match) => playoffIds.includes(match.id))).toEqual(
        [],
      )
      const redrawnFinal = redrawn.find((match) => match.round === 2)!
      for (const semi of redrawn.filter((match) => match.round === 1)) {
        expect(semi.nextKey).toBe(String(redrawnFinal.id))
        expect(semi.status).toBe(READY)
        expect(semi.teams).toHaveLength(2)
      }
      expect(
        corrected
          .filter((match) => match.stage === GROUP)
          .map((match) => match.id),
      ).toEqual(groupMatches.map((match) => match.id))
      expect(
        corrected.find((match) => match.id === groupMatches[0].id)!.teams,
      ).toEqual([
        { teamId: first.teamId, slot: first.slot, score: 0, rank: 2 },
        { teamId: second.teamId, slot: second.slot, score: 5, rank: 1 },
      ])
      // Nothing of the old playoffs is left, neither the matches nor their teams
      const stored = await tournamentRepository.findMatchRows(tournament.id)
      expect(stored.map((match) => match.id).sort((a, b) => a - b)).toEqual(
        corrected.map((match) => match.id).sort((a, b) => a - b),
      )
      expect(await tournamentRepository.findMatchTeamRows(playoffIds)).toEqual(
        [],
      )
    })

    it('should set the links of created matches to each other, new ones and stored ones', async () => {
      const { tournament } = await seedRunning(4)
      const [firstSemi, secondSemi, final] = await repository.findByTournament(
        tournament.id,
      )

      // A third place match is created, fed by the losers of both semi finals, and the final is kept
      await repository.applyChange(
        tournament.id,
        (state) => ({
          matches: [
            ...state.matches.map((match) =>
              match.round === 1
                ? {
                    ...match,
                    loserNextKey: 'new:thirdPlace:0:1:0',
                    loserNextSlot: 0,
                  }
                : match,
            ),
            {
              key: 'new:thirdPlace:0:1:0',
              stage: TournamentMatchStage.THIRD_PLACE,
              group: null,
              round: 1,
              position: 0,
              status: PENDING,
              isBye: false,
              nextKey: final.key,
              nextSlot: 1,
              loserNextKey: null,
              loserNextSlot: null,
              placeFrom: 3,
              reportedByTeamId: null,
              teams: [],
            },
          ],
        }),
        START,
      )

      const matches = await repository.findByTournament(tournament.id)
      const thirdPlace = matches.find(
        (match) => match.stage === TournamentMatchStage.THIRD_PLACE,
      )!
      expect(thirdPlace).toMatchObject({
        status: PENDING,
        nextKey: final.key,
        nextSlot: 1,
        placeFrom: 3,
        loserNextKey: null,
      })
      for (const semi of [firstSemi, secondSemi]) {
        expect(matches.find((match) => match.id === semi.id)).toMatchObject({
          nextKey: final.key,
          loserNextKey: thirdPlace.key,
          loserNextSlot: 0,
        })
      }
    })
  })

  describe('applyChange with matches that do not fit', () => {
    it('should store a change that mutates the state it gets', async () => {
      const { tournament } = await seedRunning(4)
      const semi = (await repository.findByTournament(tournament.id))[0]

      await repository.applyChange(
        tournament.id,
        (state) => {
          state.matches[0].status = DISPUTED
          return { matches: state.matches }
        },
        CONFIRM,
      )

      expect(await findMatch(tournament.id, semi.id)).toMatchObject({
        status: DISPUTED,
      })
    })

    it('should refuse a new match on the place of a kept one', async () => {
      const { tournament } = await seedRunning(4)

      await expectRefusedAndUnchanged(
        tournament.id,
        (state) => ({
          matches: [
            ...state.matches,
            newMatch({ stage: BRACKET, round: 1, position: 0 }),
          ],
        }),
        /More than one match is at bracket:none:1:0/,
      )
    })

    it('should refuse two new matches on the same place', async () => {
      const { tournament } = await seedRunning(4)

      await expectRefusedAndUnchanged(
        tournament.id,
        (state) => ({
          matches: [
            ...state.matches,
            newMatch({ key: 'new:a' }),
            newMatch({ key: 'new:b' }),
          ],
        }),
        /More than one match is at thirdPlace:none:1:0/,
      )
    })

    it('should refuse a new match that is not stored at the place it was created with', async () => {
      const { tournament } = await seedRunning(4)

      // A position that is not a whole number is rounded by the column
      await expectRefusedAndUnchanged(
        tournament.id,
        (state) => ({
          matches: [...state.matches, newMatch({ position: 6.5 })],
        }),
        /Match new:extra was not stored as created/,
      )
    })

    it('should refuse a link to a stored match that the change removes', async () => {
      const { tournament } = await seedRunning(4)
      const [, , final] = await repository.findByTournament(tournament.id)

      await expectRefusedAndUnchanged(
        tournament.id,
        (state) => ({
          matches: state.matches
            .filter((match) => match.key !== final.key)
            .map((match) =>
              match.round === 1
                ? { ...match, nextSlot: 1 - match.nextSlot! }
                : match,
            ),
        }),
        new RegExp(`Match ${final.key} is not part of the change`),
      )
    })

    it('should refuse a link to a stored match that does not exist', async () => {
      const { tournament } = await seedRunning(4)

      await expectRefusedAndUnchanged(
        tournament.id,
        (state) => ({
          matches: state.matches.map((match, index) =>
            index === 0 ? { ...match, nextKey: '2000000000' } : match,
          ),
        }),
        /Match 2000000000 is not part of the change/,
      )
    })

    it('should refuse a link to a new match that the change does not create', async () => {
      const { tournament } = await seedRunning(4)

      await expectRefusedAndUnchanged(
        tournament.id,
        (state) => ({
          matches: [
            ...state.matches,
            newMatch({ nextKey: 'new:missing', nextSlot: 0 }),
          ],
        }),
        /Match new:missing is not part of the change/,
      )
    })
  })

  describe('setGameServer', () => {
    it('should set and clear the server of a match of the tournament', async () => {
      const tournament = await seedTournament()
      const server = await seedGameServer()
      const match = await tournamentRepository.seedMatch(tournament.id)

      expect(
        await repository.setGameServer(tournament.id, match.id, server.id),
      ).toBe(true)
      expect((await findMatch(tournament.id, match.id)).server).toEqual({
        id: server.id,
        ip: server.ip,
        port: server.port,
        gamedigId: server.gamedigId,
      })

      // Setting the same server again still finds the match
      expect(
        await repository.setGameServer(tournament.id, match.id, server.id),
      ).toBe(true)

      expect(
        await repository.setGameServer(tournament.id, match.id, null),
      ).toBe(true)
      expect((await findMatch(tournament.id, match.id)).server).toBeNull()
    })

    it('should not touch a match of another tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const server = await seedGameServer()
      const foreign = await tournamentRepository.seedMatch(other.id)

      expect(
        await repository.setGameServer(tournament.id, foreign.id, server.id),
      ).toBe(false)

      expect((await findMatch(other.id, foreign.id)).server).toBeNull()
    })

    it('should return false for a match that does not exist', async () => {
      const tournament = await seedTournament()
      const match = await tournamentRepository.seedMatch(tournament.id)
      await tournamentRepository.deleteEntry(tournament.id)

      expect(
        await repository.setGameServer(tournament.id, match.id, null),
      ).toBe(false)
    })
  })

  describe('setStreamMatch', () => {
    it('should mark a match of the tournament and clear the mark', async () => {
      const tournament = await seedTournament()
      const match = await tournamentRepository.seedMatch(tournament.id)

      expect(await repository.setStreamMatch(tournament.id, match.id)).toBe(
        true,
      )
      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        streamMatchId: match.id,
      })
      // Marking the same match again still finds the tournament
      expect(await repository.setStreamMatch(tournament.id, match.id)).toBe(
        true,
      )

      expect(await repository.setStreamMatch(tournament.id, null)).toBe(true)
      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        streamMatchId: null,
      })
    })

    it('should refuse a match of another tournament', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const foreign = await tournamentRepository.seedMatch(other.id)

      expect(await repository.setStreamMatch(tournament.id, foreign.id)).toBe(
        false,
      )
      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        streamMatchId: null,
      })
    })

    it('should return false for a tournament that does not exist', async () => {
      const tournament = await seedTournament()
      await tournamentRepository.deleteEntry(tournament.id)

      expect(await repository.setStreamMatch(tournament.id, null)).toBe(false)
    })

    it('should clear the stream match when the tournament is reset', async () => {
      const { tournament } = await seedRunning(4)
      const [first] = await repository.findByTournament(tournament.id)
      await repository.setStreamMatch(tournament.id, first.id)

      await repository.applyChange(tournament.id, resetTournament, CONFIRM)

      expect(await tournamentRepository.findById(tournament.id)).toMatchObject({
        streamMatchId: null,
      })
    })

    it('should remove a tournament whose match is marked', async () => {
      const tournament = await seedTournament()
      const match = await tournamentRepository.seedMatch(tournament.id)
      await repository.setStreamMatch(tournament.id, match.id)

      expect(await tournamentRepository.remove(tournament.id)).toBe(true)
      expect(await tournamentRepository.findById(tournament.id)).toBeNull()
    })
  })

  describe('removing a tournament', () => {
    it('should leave nothing of its teams, members, matches and match teams', async () => {
      const tournament = await seedTournament()
      const other = await seedTournament()
      const user = await seedUser()
      const teamA = await tournamentRepository.seedTeam(
        tournament.id,
        { name: 'a' },
        [{ userId: user.id }, { guestName: 'someGuest' }],
      )
      const teamB = await tournamentRepository.seedTeam(tournament.id, {
        name: 'b',
      })
      const final = await tournamentRepository.seedMatch(tournament.id, {
        round: 2,
      })
      const semi = await tournamentRepository.seedMatch(
        tournament.id,
        {
          status: REPORTED,
          nextMatchId: final.id,
          nextSlot: 0,
          loserNextMatchId: final.id,
          loserNextSlot: 1,
          reportedByTeamId: teamA.id,
          reportedAt: REPORT,
        },
        [
          { teamId: teamA.id, score: 2, rank: 1 },
          { teamId: teamB.id, score: 1, rank: 2 },
        ],
      )
      const otherTeam = await tournamentRepository.seedTeam(other.id, {
        name: 'a',
      })
      const otherMatch = await tournamentRepository.seedMatch(
        other.id,
        { reportedByTeamId: otherTeam.id },
        [{ teamId: otherTeam.id }],
      )
      const matchIds = [final.id, semi.id]

      expect(await tournamentRepository.remove(tournament.id)).toBe(true)

      expect(await tournamentRepository.findById(tournament.id)).toBeNull()
      expect(await tournamentRepository.findTeamRows(tournament.id)).toEqual([])
      expect(await tournamentRepository.findMemberRows(tournament.id)).toEqual(
        [],
      )
      expect(await tournamentRepository.findMatchRows(tournament.id)).toEqual(
        [],
      )
      expect(await tournamentRepository.findMatchTeamRows(matchIds)).toEqual([])
      expect(await tournamentRepository.findMatchRows(other.id)).toEqual([
        expect.objectContaining({
          id: otherMatch.id,
          reportedByTeamId: otherTeam.id,
        }),
      ])
      expect(
        await tournamentRepository.findMatchTeamRows([otherMatch.id]),
      ).toHaveLength(1)
    })
  })

  describe('at the same time', () => {
    // transactions on their own connections, the shared client has a single one
    let pool: Pool
    let poolRepository: TournamentMatchesRepository

    beforeAll(() => {
      pool = mysql.createPool({
        host: process.env.TEST_DB_HOST!,
        port: Number(process.env.TEST_DB_PORT),
        user: process.env.TEST_DB_USER!,
        password: process.env.TEST_DB_PASSWORD!,
        database: process.env.TEST_DB_NAME!,
        connectionLimit: 4,
      })
      poolRepository = new TournamentMatchesRepository(
        drizzle({ client: pool }),
      )
    })

    afterAll(async () => {
      await pool.end()
    })

    it('should apply a result once when two members of the other team confirm it at the same time', async () => {
      const { tournament, teams } = await seedRunning(4, 2)
      const semi = (await repository.findByTournament(tournament.id))[0]
      const [first, second] = bySlot(semi)
      await reportFirstWins(teams, semi, REPORT, tournament.id)

      const results = await Promise.allSettled([
        poolRepository.applyChange(
          tournament.id,
          (state) =>
            confirmResult(state, semi.key, userOf(teams, second.teamId, 0)),
          CONFIRM,
        ),
        poolRepository.applyChange(
          tournament.id,
          (state) =>
            confirmResult(state, semi.key, userOf(teams, second.teamId, 1)),
          CONFIRM,
        ),
      ])

      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(1)
      const rejected = results.filter((result) => result.status === 'rejected')
      expect(rejected).toHaveLength(1)
      expect(rejected[0].reason).toBeInstanceOf(TournamentError)
      expect((rejected[0].reason as TournamentError).code).toBe(
        ErrorCodes.tournamentMatchNotReady,
      )
      const matches = await repository.findByTournament(tournament.id)
      expect(matches.find((match) => match.id === semi.id)).toMatchObject({
        status: DONE,
        finishedAt: CONFIRM,
      })
      const final = matches.find((match) => match.round === 2)!
      expect(final.teams).toEqual([
        {
          teamId: first.teamId,
          slot: semi.nextSlot,
          score: null,
          rank: null,
        },
      ])
    })

    it('should let an admin result and a confirmation of the same match at the same moment run one after the other', async () => {
      const { tournament, teams } = await seedRunning(4, 2)
      const semi = (await repository.findByTournament(tournament.id))[0]
      const [first, second] = bySlot(semi)
      await reportFirstWins(teams, semi, REPORT, tournament.id)

      const results = await Promise.allSettled([
        poolRepository.applyChange(
          tournament.id,
          (state) =>
            confirmResult(state, semi.key, userOf(teams, second.teamId)),
          CONFIRM,
        ),
        poolRepository.applyChange(
          tournament.id,
          (state) =>
            setResult(state, semi.key, [
              { teamId: first.teamId, score: 1, rank: null },
              { teamId: second.teamId, score: 2, rank: null },
            ]),
          CONFIRM,
        ),
      ])

      // Whichever came first, the other saw its result: the confirmation was refused or the admin corrected it. The
      // admin's result stands and the final holds only its winner, never the winner of the reported result as well.
      expect(
        results.filter((result) => result.status === 'fulfilled').length,
      ).toBeGreaterThanOrEqual(1)
      const matches = await repository.findByTournament(tournament.id)
      const stored = matches.find((match) => match.id === semi.id)!
      expect(stored.status).toBe(DONE)
      expect(stored.teams.find((team) => team.rank === 1)!.teamId).toBe(
        second.teamId,
      )
      const final = matches.find((match) => match.round === 2)!
      expect(final.teams.map((team) => team.teamId)).toEqual([second.teamId])
    })
  })
})

import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository, {
  type TournamentListRow,
} from '../../../db/repository/Tournament'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import UsersRepository from '../../../db/repository/Users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import { tournamentOf, userOf } from '../../../../tests/tournament/engine'
import {
  storedMatches,
  storedTeams,
  storedTournament,
} from '../../../../tests/tournament/stored'
import currentTournamentsRoute from './current.route'
import detailsRoute from './details.route'
import listTournamentsRoute from './list.route'
import type { CurrentTournamentsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/currentTournaments.schema'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(currentTournamentsRoute, { prefix: '/tournaments' })
  await app.ready()
  return app
}

const engine = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)

const listRow = (
  overrides: Partial<TournamentListRow> = {},
): TournamentListRow => ({
  ...storedTournament({ id: 1, name: 'LAN Cup' }),
  gameEtiId: null,
  teamCount: 4,
  ...overrides,
})

const mockData = (rows: TournamentListRow[], tournament = engine) => {
  const findAllMock = vi
    .spyOn(TournamentRepository.prototype, 'findAll')
    .mockResolvedValue(rows)
  const findTeamsMock = vi
    .spyOn(TournamentTeamsRepository.prototype, 'findByTournament')
    .mockImplementation(async (id) =>
      storedTeams(tournament, id).map((team) => ({
        ...team,
        tournamentId: id,
      })),
    )
  const findMatchesMock = vi
    .spyOn(TournamentMatchesRepository.prototype, 'findByTournament')
    .mockResolvedValue(storedMatches(tournament))

  return { findAllMock, findTeamsMock, findMatchesMock }
}

const cookieOf = (
  app: Awaited<ReturnType<typeof setupApp>>,
  userId: number,
) => {
  // The route reads the user again, so the session needs the stored user as well
  vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
    username: 'user1',
    status: UserStatus.ACTIVE,
    permissionGroupId: 2,
    isSuper: false,
    mustChangePassword: false,
    passwordChangedAt: null,
  })
  return {
    authorization: app.jwt.sign(
      {
        userId,
        username: `user${userId}`,
        permissionGroupId: 2,
        isSuper: false,
      },
      { expiresIn: '3d' },
    ),
  }
}

describe('GET /gaming/tournaments/current', () => {
  it('should be public', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(currentTournamentsRoute, { prefix: '/tournaments' })

    expect(routes).toContainEqual({
      method: 'GET',
      config: { name: 'tournamentCurrent', isPermissionNeeded: false },
    })
  })

  it('should show a visitor the live matches and no own ones', async () => {
    mockData([listRow()])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/current',
    })

    expect(response.statusCode).toBe(200)
    const { ownMatches, liveMatches } =
      response.json<CurrentTournamentsPayloadSchema>()
    expect(ownMatches).toEqual([])
    expect(liveMatches).toHaveLength(2)
    expect(liveMatches[0]).toEqual({
      tournamentId: 1,
      tournamentName: 'LAN Cup',
      matchId: 1,
      stage: TournamentMatchStage.BRACKET,
      group: null,
      round: 1,
      roundCount: 2,
      hasGrandFinal: false,
      status: TournamentMatchStatus.READY,
      server: null,
      teams: [
        {
          teamId: 101,
          name: 'Team 101',
          score: null,
          rank: null,
          isOwn: false,
        },
        {
          teamId: 104,
          name: 'Team 104',
          score: null,
          rank: null,
          isOwn: false,
        },
      ],
    })
  })

  it('should tell the rounds of the bracket and that a grand final follows it in a double elimination', async () => {
    mockData(
      [listRow({ mode: TournamentMode.DOUBLE_ELIMINATION })],
      tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 4),
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/current',
    })

    expect(response.statusCode).toBe(200)
    expect(
      response.json<CurrentTournamentsPayloadSchema>().liveMatches,
    ).toEqual([
      expect.objectContaining({
        stage: TournamentMatchStage.BRACKET,
        round: 1,
        roundCount: 2,
        hasGrandFinal: true,
      }),
      expect.objectContaining({
        stage: TournamentMatchStage.BRACKET,
        round: 1,
        roundCount: 2,
        hasGrandFinal: true,
      }),
    ])
  })

  it('should show a logged in user their next match and mark their team in the live ones', async () => {
    mockData([listRow()])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/current',
      cookies: cookieOf(app, userOf(104)),
    })

    expect(response.statusCode).toBe(200)
    const { ownMatches, liveMatches } =
      response.json<CurrentTournamentsPayloadSchema>()
    expect(ownMatches).toHaveLength(1)
    expect(ownMatches[0]).toMatchObject({ tournamentId: 1, matchId: 1 })
    expect(
      ownMatches[0].teams.map((team: { teamId: number; isOwn: boolean }) => [
        team.teamId,
        team.isOwn,
      ]),
    ).toEqual([
      [101, false],
      [104, true],
    ])
    expect(
      liveMatches.flatMap(
        (match: { teams: { teamId: number; isOwn: boolean }[] }) =>
          match.teams.filter((team) => team.isOwn).map((team) => team.teamId),
      ),
    ).toEqual([104])
  })

  it('should load the teams and matches of the running tournaments only', async () => {
    const { findAllMock, findTeamsMock, findMatchesMock } = mockData([
      listRow({ id: 1, status: TournamentStatus.REGISTRATION }),
      listRow({ id: 2, name: 'Second' }),
      listRow({ id: 3, status: TournamentStatus.DONE }),
    ])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/current',
    })

    expect(findAllMock).toHaveBeenCalledWith(false)
    expect(findTeamsMock).toHaveBeenCalledTimes(1)
    expect(findTeamsMock).toHaveBeenCalledWith(2)
    expect(findMatchesMock).toHaveBeenCalledTimes(1)
    expect(findMatchesMock).toHaveBeenCalledWith(2)
    expect(
      response
        .json()
        .liveMatches.map(
          (match: { tournamentName: string }) => match.tournamentName,
        ),
    ).toEqual(['Second', 'Second'])
  })

  it('should answer with empty lists when nothing is running', async () => {
    mockData([listRow({ status: TournamentStatus.DONE })])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/current',
    })

    expect(response.json()).toEqual({ ownMatches: [], liveMatches: [] })
  })

  it('should treat a forged token like a visitor', async () => {
    mockData([listRow()])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/current',
      cookies: { authorization: 'not-a-token' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<CurrentTournamentsPayloadSchema>().ownMatches).toEqual(
      [],
    )
  })

  it('should not be taken for the details of a tournament next to the other routes', async () => {
    mockData([listRow()])
    const findByIdMock = vi.spyOn(TournamentRepository.prototype, 'findById')
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    await registerJwt(app)
    app.register(listTournamentsRoute, { prefix: '/tournaments' })
    app.register(currentTournamentsRoute, { prefix: '/tournaments' })
    app.register(detailsRoute, { prefix: '/tournaments' })
    await app.ready()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/current',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toHaveProperty('liveMatches')
    expect(findByIdMock).not.toHaveBeenCalled()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import {
  TournamentMatchStage,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import PermissionsRepository from '../../../db/repository/Permissions'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import UsersRepository from '../../../db/repository/Users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import {
  find,
  play,
  tournamentOf,
  userOf,
} from '../../../../tests/tournament/engine'
import {
  storedMatches,
  storedTeams,
  storedTournament,
} from '../../../../tests/tournament/stored'
import type { TournamentsTable } from '../../../db/schema/tournament/tournaments'
import type { EngineTournament } from '../../../services/tournament/types'
import detailsRoute from './details.route'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(detailsRoute, { prefix: '/tournaments' })
  await app.ready()
  return app
}

const engine = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)

const mockTournament = (
  overrides: Partial<TournamentsTable> = {},
  played: EngineTournament = engine,
) => {
  const findByIdMock = vi
    .spyOn(TournamentRepository.prototype, 'findById')
    .mockResolvedValue({
      ...storedTournament({ id: 3, ...overrides }),
      gameEtiId: 'q3',
    })
  const findTeamsMock = vi
    .spyOn(TournamentTeamsRepository.prototype, 'findByTournament')
    .mockResolvedValue(storedTeams(played, 3))
  const findMatchesMock = vi
    .spyOn(TournamentMatchesRepository.prototype, 'findByTournament')
    .mockResolvedValue(storedMatches(played))
  const captainSeatsMock = vi
    .spyOn(TournamentTeamsRepository.prototype, 'captainSeats')
    .mockResolvedValue(new Map())

  return { findByIdMock, findTeamsMock, findMatchesMock, captainSeatsMock }
}

const cookieOf = (
  app: Awaited<ReturnType<typeof setupApp>>,
  userId: number,
  isSuper = false,
) => {
  // The route reads the user again, so the session needs the stored user as well
  vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
    username: 'user1',
    status: UserStatus.ACTIVE,
    permissionGroupId: 2,
    isSuper: isSuper,
    mustChangePassword: false,
    passwordChangedAt: null,
  })
  return {
    authorization: app.jwt.sign(
      {
        userId,
        username: `user${userId}`,
        permissionGroupId: 2,
        isSuper,
      },
      { expiresIn: '3d' },
    ),
  }
}

describe('GET /gaming/tournaments/:id', () => {
  it('should be public', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(detailsRoute, { prefix: '/tournaments' })

    expect(routes).toContainEqual({
      method: 'GET',
      config: { name: 'tournamentDetails', isPermissionNeeded: false },
    })
  })

  it('should answer 404 for an unknown tournament', async () => {
    vi.spyOn(TournamentRepository.prototype, 'findById').mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
    })

    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({ code: 'notFound' })
  })

  it('should answer 404 for a draft to a visitor and not load its teams', async () => {
    const { findTeamsMock, findMatchesMock } = mockTournament({
      status: TournamentStatus.DRAFT,
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
    })

    expect(response.statusCode).toBe(404)
    expect(findTeamsMock).not.toHaveBeenCalled()
    expect(findMatchesMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for a draft to a user without the permission to edit', async () => {
    mockTournament({ status: TournamentStatus.DRAFT })
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
      cookies: cookieOf(app, 5),
    })

    expect(response.statusCode).toBe(404)
  })

  it('should show a draft to a super user', async () => {
    mockTournament({ status: TournamentStatus.DRAFT })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
      cookies: cookieOf(app, 5, true),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<TournamentDetails>().tournament).toMatchObject({
      id: 3,
      status: TournamentStatus.DRAFT,
    })
  })

  it('should show a draft to a user with the permission to edit', async () => {
    mockTournament({ status: TournamentStatus.DRAFT })
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'tournamentEdit',
      permissionGroupId: 2,
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
      cookies: cookieOf(app, 5),
    })

    expect(response.statusCode).toBe(200)
  })

  it('should show a running tournament to a visitor with its standings and no own team', async () => {
    const { findByIdMock, findTeamsMock, findMatchesMock } = mockTournament()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
    })

    expect(response.statusCode).toBe(200)
    expect(findByIdMock).toHaveBeenCalledWith(3)
    expect(findTeamsMock).toHaveBeenCalledWith(3)
    expect(findMatchesMock).toHaveBeenCalledWith(3)
    const details = response.json<TournamentDetails>()
    expect(details.tournament).toMatchObject({
      id: 3,
      name: 'LAN Cup',
      gameEtiId: 'q3',
      startsAt: '2019-11-22T14:00:00.000Z',
    })
    expect(details.tournament.settings).toMatchObject({
      matchSize: 2,
      pointsPerRank: [10, 8, 6, 5, 4, 3, 2, 1],
    })
    expect(details.teams).toHaveLength(4)
    expect(details.matches).toHaveLength(3)
    expect(details.standings).toHaveLength(4)
    expect(details.standings[0]).toMatchObject({
      teamId: 101,
      place: null,
      roundValues: null,
      points: null,
    })
    expect(details.groups).toEqual([])
    expect(details.ownTeamId).toBeNull()
    expect(details.streamMatchId).toBeNull()
  })

  it('should send the match marked as on stream', async () => {
    mockTournament({ streamMatchId: 2 })
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/tournaments/3' })

    expect(response.json<TournamentDetails>().streamMatchId).toBe(2)
  })

  it('should send the seat of the captain of each team and null for the others', async () => {
    const { captainSeatsMock } = mockTournament()
    captainSeatsMock.mockResolvedValue(new Map([[101, { id: 42, label: '7' }]]))
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
    })

    expect(response.statusCode).toBe(200)
    expect(captainSeatsMock).toHaveBeenCalledWith(3)
    const { teams } = response.json<TournamentDetails>()
    expect(teams.map((team) => team.captainSeat)).toEqual([
      { id: 42, label: '7' },
      null,
      null,
      null,
    ])
  })

  it('should send the points and rounds of the standings of a free for all', async () => {
    const start = tournamentOf(TournamentMode.FFA_RANK_POINTS, 4)
    const played = play(
      start,
      find(start, TournamentMatchStage.ROUND, 1, 0).key,
      [1, 2, 3, 4],
    )
    mockTournament({ mode: TournamentMode.FFA_RANK_POINTS }, played)
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
    })

    expect(response.statusCode).toBe(200)
    const { standings } = response.json<TournamentDetails>()
    expect(standings).toHaveLength(4)
    expect(standings[0]).toMatchObject({
      place: 1,
      points: 10,
      roundValues: [10, null, null],
    })
  })

  it('should tell the logged in user their team', async () => {
    mockTournament()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/3',
      cookies: cookieOf(app, userOf(102)),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<TournamentDetails>().ownTeamId).toBe(102)
  })

  it('should refuse an id that is not a number', async () => {
    const { findByIdMock } = mockTournament()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })
})

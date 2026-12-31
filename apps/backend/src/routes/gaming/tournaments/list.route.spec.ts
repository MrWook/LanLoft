import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import {
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import PermissionsRepository from '../../../db/repository/Permissions'
import TournamentRepository, {
  type TournamentListRow,
} from '../../../db/repository/Tournament'
import UsersRepository from '../../../db/repository/Users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import { storedTournament } from '../../../../tests/tournament/stored'
import listTournamentsRoute from './list.route'
import type { ListTournamentsPayloadSchema } from '@repo/shared/src/api/gaming/tournaments/listTournaments.schema'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(listTournamentsRoute, { prefix: '/tournaments' })
  await app.ready()
  return app
}

const row: TournamentListRow = {
  ...storedTournament({
    id: 3,
    name: 'LAN Cup',
    gameName: 'Quake',
    status: TournamentStatus.REGISTRATION,
    teamSize: 2,
    maxTeams: 8,
  }),
  gameEtiId: 'q3',
  teamCount: 5,
}

const cookieOf = (
  app: Awaited<ReturnType<typeof setupApp>>,
  isSuper: boolean,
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
        userId: 5,
        username: 'user1',
        permissionGroupId: 2,
        isSuper,
      },
      { expiresIn: '3d' },
    ),
  }
}

describe('GET /gaming/tournaments', () => {
  it('should be public', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(listTournamentsRoute, { prefix: '/tournaments' })

    expect(routes).toContainEqual({
      method: 'GET',
      config: { name: 'tournamentList', isPermissionNeeded: false },
    })
  })

  it('should list the tournaments as a plain array without the drafts for a visitor', async () => {
    const findAllMock = vi
      .spyOn(TournamentRepository.prototype, 'findAll')
      .mockResolvedValue([row])
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/tournaments' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      {
        id: 3,
        name: 'LAN Cup',
        gameName: 'Quake',
        gameEtiId: 'q3',
        mode: TournamentMode.SINGLE_ELIMINATION,
        status: TournamentStatus.REGISTRATION,
        startsAt: '2019-11-22T14:00:00.000Z',
        teamSize: 2,
        maxTeams: 8,
        teamCount: 5,
        matchSize: 2,
      },
    ])
    expect(findAllMock).toHaveBeenCalledWith(false)
  })

  it.each([
    [
      'a free for all of everyone in one match',
      TournamentMode.FFA_SCORE,
      {},
      null,
    ],
    [
      'a free for all of heats',
      TournamentMode.FFA_RANK_POINTS,
      { matchSize: 4 },
      4,
    ],
    [
      'an elimination of matches of three',
      TournamentMode.SINGLE_ELIMINATION,
      { matchSize: 3 },
      3,
    ],
    ['a round robin', TournamentMode.ROUND_ROBIN, { matchSize: 4 }, 2],
  ])(
    'should tell how many teams a match of %s has',
    async (_name, mode, settings, matchSize) => {
      vi.spyOn(TournamentRepository.prototype, 'findAll').mockResolvedValue([
        { ...row, mode, settings },
      ])
      const app = await setupApp()

      const response = await app.inject({ method: 'GET', url: '/tournaments' })

      expect(response.json<ListTournamentsPayloadSchema>()[0].matchSize).toBe(
        matchSize,
      )
    },
  )

  it('should list a tournament without a game or a team limit', async () => {
    vi.spyOn(TournamentRepository.prototype, 'findAll').mockResolvedValue([
      { ...row, gameName: null, gameEtiId: null, maxTeams: null },
    ])
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/tournaments' })

    expect(response.json<ListTournamentsPayloadSchema>()[0]).toMatchObject({
      gameName: null,
      gameEtiId: null,
      maxTeams: null,
    })
  })

  it('should include the drafts for a super user', async () => {
    const findAllMock = vi
      .spyOn(TournamentRepository.prototype, 'findAll')
      .mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments',
      cookies: cookieOf(app, true),
    })

    expect(response.statusCode).toBe(200)
    expect(findAllMock).toHaveBeenCalledWith(true)
  })

  it('should include the drafts for a user with the permission to edit tournaments', async () => {
    const findAllMock = vi
      .spyOn(TournamentRepository.prototype, 'findAll')
      .mockResolvedValue([])
    const findPermissionMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue({
        id: 9,
        routeName: 'tournamentEdit',
        permissionGroupId: 2,
      })
    const app = await setupApp()

    await app.inject({
      method: 'GET',
      url: '/tournaments',
      cookies: cookieOf(app, false),
    })

    expect(findPermissionMock).toHaveBeenCalledWith(2, 'tournamentEdit')
    expect(findAllMock).toHaveBeenCalledWith(true)
  })

  it('should leave the drafts out for a user without the permission', async () => {
    const findAllMock = vi
      .spyOn(TournamentRepository.prototype, 'findAll')
      .mockResolvedValue([])
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    const app = await setupApp()

    await app.inject({
      method: 'GET',
      url: '/tournaments',
      cookies: cookieOf(app, false),
    })

    expect(findAllMock).toHaveBeenCalledWith(false)
  })

  it('should treat a forged token like a visitor', async () => {
    const findAllMock = vi
      .spyOn(TournamentRepository.prototype, 'findAll')
      .mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/tournaments',
      cookies: { authorization: 'not-a-token' },
    })

    expect(response.statusCode).toBe(200)
    expect(findAllMock).toHaveBeenCalledWith(false)
  })
})

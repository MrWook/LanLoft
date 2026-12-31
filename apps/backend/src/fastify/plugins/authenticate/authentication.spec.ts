import { afterEach, describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import PermissionsRepository from '../../../db/repository/Permissions'
import UsersRepository from '../../../db/repository/Users'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import { setSessionEpoch } from './sessionEpoch'
import authenticationPlugin, {
  PASSWORD_CHANGE_ROUTE_NAME,
} from './authentication'
import type { FastifyJWT } from '@fastify/jwt'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setupApp = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  await app.register(authenticationPlugin)

  app.get(
    '/public',
    { config: { name: 'publicRoute', isPermissionNeeded: false } },
    async () => ({ ok: true }),
  )
  app.get(
    '/protected',
    { config: { name: 'protectedRoute', isPermissionNeeded: true } },
    async (request) => ({ ok: true, user: request.user }),
  )
  app.get(
    '/shared',
    {
      config: {
        name: 'sharedRoute',
        isPermissionNeeded: true,
        alsoGrantedBy: ['otherRoute'],
      },
    },
    async () => ({ ok: true }),
  )
  app.post(
    '/super',
    {
      config: {
        name: 'superRoute',
        isPermissionNeeded: true,
        isSuperOnly: true,
      },
    },
    async () => ({ ok: true }),
  )
  app.post(
    '/write',
    { config: { name: 'writeRoute', isPermissionNeeded: true } },
    async () => ({ ok: true }),
  )
  app.delete(
    '/view-as',
    {
      config: {
        name: 'viewAsGroup',
        isPermissionNeeded: true,
        isViewAsExempt: true,
      },
    },
    async () => ({ ok: true }),
  )
  app.put(
    '/password',
    { config: { name: PASSWORD_CHANGE_ROUTE_NAME, isPermissionNeeded: true } },
    async () => ({ ok: true }),
  )
  await app.ready()
  return app
}

const mockStoredUser = ({
  status = UserStatus.ACTIVE,
  username = 'user1',
  permissionGroupId = 2,
  isSuper = false,
  mustChangePassword = false,
  passwordChangedAt = null as Date | null,
} = {}) =>
  vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
    status,
    username,
    permissionGroupId,
    isSuper,
    mustChangePassword,
    passwordChangedAt,
  })

// passwordChangedAt as the login puts it into the token, in seconds; undefined for a token from before the claim
const signToken = (
  app: Awaited<ReturnType<typeof setupApp>>,
  isSuper = false,
  passwordChangedAt?: number | null,
) =>
  app.jwt.sign({
    userId: 1,
    username: 'user1',
    permissionGroupId: 2,
    isSuper,
    ...(passwordChangedAt === undefined ? {} : { passwordChangedAt }),
  })

describe('authentication plugin', () => {
  it('should let anyone access routes without permission requirement', async () => {
    const findRoutePermissionMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/public' })

    expect(response.statusCode).toBe(200)
    expect(findRoutePermissionMock).not.toHaveBeenCalled()
  })

  it('should reject protected routes without a token', async () => {
    const findRoutePermissionMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/protected' })

    expect(response.statusCode).toBe(401)
    expect(findRoutePermissionMock).not.toHaveBeenCalled()
  })

  it('should reject protected routes with a token signed by another secret', async () => {
    const app = await setupApp()
    const otherApp = await setupFastify()
    otherApp.decorate('config', {
      ...createTestConfig(),
      APP_JWT_SECRET: 'other-secret',
    })
    await registerJwt(otherApp)
    const forgedToken = otherApp.jwt.sign({
      userId: 1,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: true,
    })

    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      cookies: { authorization: forgedToken },
    })

    expect(response.statusCode).toBe(401)
  })

  it('should allow protected routes when the group has the permission', async () => {
    const findRoutePermissionMock = vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockResolvedValue({
        id: 1,
        routeName: 'protectedRoute',
        permissionGroupId: 2,
      })
    mockStoredUser()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      cookies: { authorization: signToken(app) },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ ok: true })
    expect(findRoutePermissionMock).toHaveBeenCalledWith(2, 'protectedRoute')
  })

  it('should deny protected routes when the group lacks the permission', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    mockStoredUser()
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      cookies: { authorization: signToken(app) },
    })

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().message).toBe(
      'Your are not allowed to use this route',
    )
  })

  it('should allow super users without an explicit permission', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    mockStoredUser({ isSuper: true })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/protected',
      cookies: { authorization: signToken(app, true) },
    })

    expect(response.statusCode).toBe(200)
  })

  describe('a route another permission also grants', () => {
    const holding = (routeName: string) =>
      vi
        .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
        .mockImplementation(async (permissionGroupId, name) =>
          name === routeName ? { id: 1, routeName, permissionGroupId } : null,
        )

    it('should allow it to a group that holds only the other permission', async () => {
      const findRoutePermissionMock = holding('otherRoute')
      mockStoredUser()
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/shared',
        cookies: { authorization: signToken(app) },
      })

      expect(response.statusCode).toBe(200)
      expect(findRoutePermissionMock).toHaveBeenCalledWith(2, 'sharedRoute')
      expect(findRoutePermissionMock).toHaveBeenCalledWith(2, 'otherRoute')
    })

    it('should deny it to a group that holds neither', async () => {
      holding('unrelatedRoute')
      mockStoredUser()
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/shared',
        cookies: { authorization: signToken(app) },
      })

      expect(response.statusCode).toBe(403)
    })
  })

  describe('a route only a super user may call', () => {
    it('should deny it to a group that holds its permission', async () => {
      vi.spyOn(
        PermissionsRepository.prototype,
        'findRoutePermission',
      ).mockResolvedValue({
        id: 1,
        routeName: 'superRoute',
        permissionGroupId: 2,
      })
      mockStoredUser()
      const app = await setupApp()

      const response = await app.inject({
        method: 'POST',
        url: '/super',
        cookies: { authorization: signToken(app) },
      })

      expect(response.statusCode).toBe(403)
    })

    it('should allow it to a super user', async () => {
      mockStoredUser({ isSuper: true })
      const app = await setupApp()

      const response = await app.inject({
        method: 'POST',
        url: '/super',
        cookies: { authorization: signToken(app, true) },
      })

      expect(response.statusCode).toBe(200)
    })

    it('should still send a super user who must change the password to the password change', async () => {
      mockStoredUser({ isSuper: true, mustChangePassword: true })
      const app = await setupApp()

      const response = await app.inject({
        method: 'POST',
        url: '/super',
        cookies: { authorization: signToken(app, true) },
      })

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe('passwordChangeRequired')
    })
  })

  // the token keeps what was true at the login, for days
  describe('the stored user', () => {
    it.each([UserStatus.BLOCKED, UserStatus.REGISTERED, UserStatus.DELETED])(
      'should end the session of a %s user',
      async (status) => {
        const findRoutePermissionMock = vi.spyOn(
          PermissionsRepository.prototype,
          'findRoutePermission',
        )
        mockStoredUser({ status })
        const app = await setupApp()

        const response = await app.inject({
          method: 'GET',
          url: '/protected',
          cookies: { authorization: signToken(app, true) },
        })

        expect(response.statusCode).toBe(401)
        expect(response.json<ErrorBody>().code).toBe('authenticationNeeded')
        expect(findRoutePermissionMock).not.toHaveBeenCalled()
      },
    )

    it('should end the session of a deleted user', async () => {
      vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue(null)
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/protected',
        cookies: { authorization: signToken(app) },
      })

      expect(response.statusCode).toBe(401)
    })

    it('should check the permissions of the group the user is in now', async () => {
      const findRoutePermissionMock = vi
        .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
        .mockResolvedValue({
          id: 1,
          routeName: 'protectedRoute',
          permissionGroupId: 7,
        })
      mockStoredUser({ permissionGroupId: 7 })
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/protected',
        cookies: { authorization: signToken(app) },
      })

      expect(response.statusCode).toBe(200)
      expect(findRoutePermissionMock).toHaveBeenCalledWith(7, 'protectedRoute')
      expect(response.json<{ user: FastifyJWT['user'] }>().user).toMatchObject({
        userId: 1,
        permissionGroupId: 7,
        isSuper: false,
      })
    })

    it('should hand the routes the name the user has now', async () => {
      vi.spyOn(
        PermissionsRepository.prototype,
        'findRoutePermission',
      ).mockResolvedValue({
        id: 1,
        routeName: 'protectedRoute',
        permissionGroupId: 2,
      })
      mockStoredUser({ username: 'renamed' })
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/protected',
        cookies: { authorization: signToken(app) },
      })

      expect(response.json<{ user: FastifyJWT['user'] }>().user).toMatchObject({
        username: 'renamed',
      })
    })

    it('should not take the super user from the token alone', async () => {
      vi.spyOn(
        PermissionsRepository.prototype,
        'findRoutePermission',
      ).mockResolvedValue(null)
      mockStoredUser({ isSuper: false })
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/protected',
        cookies: { authorization: signToken(app, true) },
      })

      expect(response.statusCode).toBe(403)
    })
  })

  describe('a password changed since the login', () => {
    const changedAt = new Date('2026-11-03T12:00:00Z')
    const changedAtSeconds = changedAt.getTime() / 1000

    const requestWith = async (
      token: (app: Awaited<ReturnType<typeof setupApp>>) => string,
    ) => {
      vi.spyOn(
        PermissionsRepository.prototype,
        'findRoutePermission',
      ).mockResolvedValue({
        id: 1,
        routeName: 'protectedRoute',
        permissionGroupId: 2,
      })
      const app = await setupApp()
      return app.inject({
        method: 'GET',
        url: '/protected',
        cookies: { authorization: token(app) },
      })
    }

    it('should end the session of a token from before the change', async () => {
      mockStoredUser({ passwordChangedAt: changedAt })

      const response = await requestWith((app) =>
        signToken(app, false, changedAtSeconds - 60),
      )

      expect(response.statusCode).toBe(401)
      expect(response.json<ErrorBody>().code).toBe('authenticationNeeded')
    })

    it('should end the session of a token from before the first change', async () => {
      mockStoredUser({ passwordChangedAt: changedAt })

      const response = await requestWith((app) => signToken(app, false, null))

      expect(response.statusCode).toBe(401)
    })

    it('should end the session of a token from before the claim once the password changed', async () => {
      mockStoredUser({ passwordChangedAt: changedAt })

      const response = await requestWith((app) => signToken(app))

      expect(response.statusCode).toBe(401)
    })

    it('should keep the session of a token issued with the current password', async () => {
      mockStoredUser({ passwordChangedAt: changedAt })

      const response = await requestWith((app) =>
        signToken(app, false, changedAtSeconds),
      )

      expect(response.statusCode).toBe(200)
    })

    // the sessions from before the deploy that added the claim stay until the password changes
    it('should keep the session of a token from before the claim while the password is unchanged', async () => {
      mockStoredUser()

      const response = await requestWith((app) => signToken(app))

      expect(response.statusCode).toBe(200)
    })
  })

  describe('a user who has to change the password', () => {
    it('should refuse every other route, even to a super user', async () => {
      const findRoutePermissionMock = vi.spyOn(
        PermissionsRepository.prototype,
        'findRoutePermission',
      )
      mockStoredUser({ isSuper: true, mustChangePassword: true })
      const app = await setupApp()

      const response = await app.inject({
        method: 'GET',
        url: '/protected',
        cookies: { authorization: signToken(app, true) },
      })

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe('passwordChangeRequired')
      expect(findRoutePermissionMock).not.toHaveBeenCalled()
    })

    it('should open the password change whatever the group holds', async () => {
      vi.spyOn(
        PermissionsRepository.prototype,
        'findRoutePermission',
      ).mockResolvedValue(null)
      mockStoredUser({ mustChangePassword: true })
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/password',
        cookies: { authorization: signToken(app) },
      })

      expect(response.statusCode).toBe(200)
    })

    it('should leave the password change to the group once the password is changed', async () => {
      vi.spyOn(
        PermissionsRepository.prototype,
        'findRoutePermission',
      ).mockResolvedValue(null)
      mockStoredUser()
      const app = await setupApp()

      const response = await app.inject({
        method: 'PUT',
        url: '/password',
        cookies: { authorization: signToken(app) },
      })

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe('accessDenied')
    })
  })

  describe('session epoch', () => {
    afterEach(() => {
      setSessionEpoch(null)
    })

    const requestWithEpoch = async (sessionEpoch?: string) => {
      const app = await setupApp()
      return app.inject({
        method: 'GET',
        url: '/protected',
        cookies: {
          authorization: app.jwt.sign({
            userId: 1,
            username: 'user1',
            permissionGroupId: 2,
            isSuper: true,
            ...(sessionEpoch === undefined ? {} : { sessionEpoch }),
          }),
        },
      })
    }

    it('should end the session of a token from before the last restore', async () => {
      const findSessionMock = mockStoredUser({ isSuper: true })
      setSessionEpoch('after-restore')

      const response = await requestWithEpoch('before-restore')

      expect(response.statusCode).toBe(401)
      expect(response.json<ErrorBody>().code).toBe('authenticationNeeded')
      expect(findSessionMock).not.toHaveBeenCalled()
    })

    it('should end the session of a token without an epoch once one is loaded', async () => {
      mockStoredUser({ isSuper: true })
      setSessionEpoch('current')

      const response = await requestWithEpoch()

      expect(response.statusCode).toBe(401)
    })

    it('should keep the session of a token with the current epoch', async () => {
      mockStoredUser({ isSuper: true })
      setSessionEpoch('current')

      const response = await requestWithEpoch('current')

      expect(response.statusCode).toBe(200)
    })
  })
})

describe('authentication plugin while viewing as a group', () => {
  const VIEWED_GROUP_ID = 7

  // Who holds what: the admin's own group 2 and the viewed group 7
  const holding = (held: Partial<Record<number, readonly string[]>>) =>
    vi
      .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
      .mockImplementation(async (groupId, routeName) =>
        held[groupId]?.includes(routeName)
          ? { id: 1, routeName, permissionGroupId: groupId }
          : null,
      )

  const viewedGroup = () =>
    vi
      .spyOn(PermissionGroupsRepository.prototype, 'findById')
      .mockResolvedValue({ id: VIEWED_GROUP_ID, name: 'crew' })

  const asViewer = (
    app: Awaited<ReturnType<typeof setupApp>>,
    isSuper = false,
  ) =>
    app.jwt.sign({
      userId: 1,
      username: 'user1',
      permissionGroupId: 2,
      isSuper,
      viewAsGroupId: VIEWED_GROUP_ID,
    })

  const call = (
    app: Awaited<ReturnType<typeof setupApp>>,
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    token: string,
  ) => app.inject({ method, url, cookies: { authorization: token } })

  it('refuses a route the group holds and the admin does not', async () => {
    mockStoredUser()
    viewedGroup()
    holding({ 2: ['viewAsGroup'], [VIEWED_GROUP_ID]: ['protectedRoute'] })
    const app = await setupApp()

    const response = await call(app, 'GET', '/protected', asViewer(app))

    expect(response.statusCode).toBe(403)
  })

  it('allows a write the group and the admin hold', async () => {
    mockStoredUser()
    viewedGroup()
    holding({
      2: ['viewAsGroup', 'writeRoute'],
      [VIEWED_GROUP_ID]: ['writeRoute'],
    })
    const app = await setupApp()

    const response = await call(app, 'POST', '/write', asViewer(app))

    expect(response.statusCode).toBe(200)
  })

  it('refuses a write the group lacks', async () => {
    mockStoredUser()
    viewedGroup()
    holding({ 2: ['viewAsGroup', 'writeRoute'], [VIEWED_GROUP_ID]: [] })
    const app = await setupApp()

    const response = await call(app, 'POST', '/write', asViewer(app))

    expect(response.statusCode).toBe(403)
  })

  it('refuses without viewAsGroup with 403', async () => {
    mockStoredUser()
    holding({ 2: ['protectedRoute'] })
    const app = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/view-as',
      cookies: { authorization: signToken(app) },
    })

    expect(response.statusCode).toBe(403)
  })

  it('exits the view with a group that holds nothing', async () => {
    mockStoredUser()
    viewedGroup()
    holding({ 2: ['viewAsGroup'], [VIEWED_GROUP_ID]: [] })
    const app = await setupApp()

    const response = await call(app, 'DELETE', '/view-as', asViewer(app))

    expect(response.statusCode).toBe(200)
  })

  it('refuses a super-only route, even for a super user', async () => {
    mockStoredUser({ isSuper: true })
    viewedGroup()
    holding({ [VIEWED_GROUP_ID]: [] })
    const app = await setupApp()

    const response = await call(app, 'POST', '/super', asViewer(app, true))

    expect(response.statusCode).toBe(403)
  })

  it('gives a super user exactly what the viewed group holds', async () => {
    mockStoredUser({ isSuper: true })
    viewedGroup()
    holding({ [VIEWED_GROUP_ID]: ['writeRoute'] })
    const app = await setupApp()
    const token = asViewer(app, true)

    const allowed = await call(app, 'POST', '/write', token)
    const refused = await call(app, 'GET', '/protected', token)

    expect(allowed.statusCode).toBe(200)
    expect(refused.statusCode).toBe(403)
  })

  it('drops the view when the admin loses the permission', async () => {
    mockStoredUser()
    viewedGroup()
    holding({ 2: ['protectedRoute'], [VIEWED_GROUP_ID]: [] })
    const app = await setupApp()

    const response = await call(app, 'GET', '/protected', asViewer(app))

    // the group holds nothing, so only the real permissions can let this through
    expect(response.statusCode).toBe(200)
    expect(
      response.json<{ user: { viewAs: unknown } }>().user.viewAs,
    ).toBeNull()
  })

  it('drops the view when the group is deleted', async () => {
    mockStoredUser()
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(null)
    holding({ 2: ['viewAsGroup', 'protectedRoute'] })
    const app = await setupApp()

    const response = await call(app, 'GET', '/protected', asViewer(app))

    expect(response.statusCode).toBe(200)
    expect(
      response.json<{ user: { viewAs: unknown } }>().user.viewAs,
    ).toBeNull()
  })
})

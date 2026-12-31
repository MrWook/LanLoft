import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import pluginRoutes from '@fastify/routes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import PermissionsRepository from '../../../db/repository/Permissions'
import setupFastify from '../../../../tests/setup/setupFastify'
import createPermissionGroupRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async ({ isSuper = true } = {}) => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 1,
      username: 'staff',
      permissionGroupId: 1,
      isSuper,
      exp: new Date(),
    }
  })
  await app.register(pluginRoutes)
  app.register(createPermissionGroupRoute, { prefix: '/permission-groups' })
  app.post(
    '/timetable',
    { config: { name: 'timetableCreate', isPermissionNeeded: true } },
    async () => 'ok',
  )
  app.get(
    '/timetable',
    { config: { name: 'timetableList', isPermissionNeeded: false } },
    async () => 'ok',
  )
  // like the board routes, whose handlers check boardModerate
  app.put(
    '/timetable',
    {
      config: {
        name: 'timetableEdit',
        isPermissionNeeded: true,
        checkedPermissions: ['timetableModerate'],
      },
    },
    async () => 'ok',
  )
  await app.ready()
  return app
}

const inject = async (payload: object) => {
  const app = await setupApp()
  return await app.inject({
    method: 'POST',
    url: '/permission-groups',
    payload,
  })
}

describe('POST /admin/permission-groups', () => {
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(createPermissionGroupRoute, {
      prefix: '/permission-groups',
    })

    expect(routes).toEqual([
      {
        method: 'POST',
        config: {
          name: 'permissionGroupsCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.PERMISSION_GROUPS],
        },
      },
    ])
  })

  it('should create the group with the trimmed name and each permission once', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(null)
    const createMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'create')
      .mockResolvedValue({ id: 5 })

    const response = await inject({
      name: ' Helpers ',
      routeNames: [
        'timetableCreate',
        'permissionGroupsCreate',
        'timetableCreate',
      ],
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 5 })
    expect(createMock).toHaveBeenCalledWith({ name: 'Helpers' }, [
      'timetableCreate',
      'permissionGroupsCreate',
    ])
  })

  it('should grant a permission that a route checks by name', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(null)
    const createMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'create')
      .mockResolvedValue({ id: 5 })

    const response = await inject({
      name: 'Moderators',
      routeNames: ['timetableModerate'],
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith({ name: 'Moderators' }, [
      'timetableModerate',
    ])
  })

  it('should not create a second group of the same name', async () => {
    const findByNameMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'findByName')
      .mockResolvedValue({ id: 3, name: 'Helpers' })
    const createMock = vi.spyOn(PermissionGroupsRepository.prototype, 'create')

    const response = await inject({ name: ' Helpers ', routeNames: [] })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupAlreadyExists')
    expect(findByNameMock).toHaveBeenCalledWith('Helpers')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should refuse a name another request took meanwhile', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(null)
    vi.spyOn(PermissionGroupsRepository.prototype, 'create').mockRejectedValue(
      Object.assign(new Error("Duplicate entry 'Helpers' for key 'name'"), {
        code: 'ER_DUP_ENTRY',
      }),
    )

    const response = await inject({ name: 'Helpers', routeNames: [] })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupAlreadyExists')
  })

  it.each([
    ['a route everybody may call', 'timetableList'],
    ['an unknown route', 'timetableNuke'],
  ])('should not grant %s', async (_, routeName) => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(null)
    const createMock = vi.spyOn(PermissionGroupsRepository.prototype, 'create')

    const response = await inject({
      name: 'Helpers',
      routeNames: ['timetableCreate', routeName],
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('paramsInvalid')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject a blank name', async () => {
    const createMock = vi.spyOn(PermissionGroupsRepository.prototype, 'create')

    const response = await inject({ name: '   ', routeNames: [] })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  describe('requested by a member of a group', () => {
    const injectAsMember = async (routeNames: string[]) => {
      vi.spyOn(
        PermissionsRepository.prototype,
        'findHeldRouteNames',
      ).mockResolvedValue(['permissionGroupsCreate'])
      vi.spyOn(
        PermissionGroupsRepository.prototype,
        'findByName',
      ).mockResolvedValue(null)
      const app = await setupApp({ isSuper: false })
      return await app.inject({
        method: 'POST',
        url: '/permission-groups',
        payload: { name: 'Helpers', routeNames },
      })
    }

    it('should not grant a permission the own group lacks', async () => {
      const createMock = vi.spyOn(
        PermissionGroupsRepository.prototype,
        'create',
      )

      const response = await injectAsMember(['timetableCreate'])

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe('permissionNotHeld')
      expect(createMock).not.toHaveBeenCalled()
    })

    it('should grant the permissions of the own group', async () => {
      const createMock = vi
        .spyOn(PermissionGroupsRepository.prototype, 'create')
        .mockResolvedValue({ id: 5 })

      const response = await injectAsMember(['permissionGroupsCreate'])

      expect(response.statusCode).toBe(200)
      expect(createMock).toHaveBeenCalled()
    })
  })
})

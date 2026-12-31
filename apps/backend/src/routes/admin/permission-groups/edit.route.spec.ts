import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import pluginRoutes from '@fastify/routes'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import PermissionsRepository from '../../../db/repository/Permissions'
import setupFastify from '../../../../tests/setup/setupFastify'
import PermissionGroupChangedError from '../../../services/permissionGroups/PermissionGroupChangedError'
import editPermissionGroupRoute from './edit.route'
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
  app.register(editPermissionGroupRoute, { prefix: '/permission-groups' })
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
  await app.ready()
  return app
}

// what the dialog was opened with, which the repository compares under its lock
const loaded = { name: 'Helpers', routeNames: ['timetableCreate'] }

const inject = async (payload: object, url = '/permission-groups/5') => {
  const app = await setupApp()
  return await app.inject({
    method: 'PUT',
    url,
    payload: { loaded, ...payload },
  })
}

const helpers = { id: 5, name: 'Helpers' }

describe('PUT /admin/permission-groups/:id', () => {
  // the permissions the group holds before the change, the requester's own group (1) holds none
  beforeEach(() => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findHeldRouteNames',
    ).mockImplementation(async (groupId) =>
      groupId === 5 ? ['timetableCreate'] : [],
    )
  })

  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(editPermissionGroupRoute)

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'permissionGroupsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.PERMISSIONS,
            LiveUpdateTopic.PERMISSION_GROUPS,
          ],
        },
      },
    ])
  })

  it('should rename the group and replace its grantable permissions', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(helpers)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(null)
    const updateMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await inject({
      name: ' Orga ',
      routeNames: ['timetableCreate', 'timetableCreate'],
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(
      5,
      { name: 'Orga' },
      ['timetableCreate'],
      ['permissionGroupsEdit', 'timetableCreate'],
      loaded,
    )
  })

  it('should fail for an unknown group', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(null)
    const updateMock = vi.spyOn(PermissionGroupsRepository.prototype, 'update')

    const response = await inject({ name: 'Orga', routeNames: [] })

    expect(response.statusCode).toBe(404)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should fail for a group deleted after it was read', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(helpers)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(null)
    vi.spyOn(PermissionGroupsRepository.prototype, 'update').mockResolvedValue(
      false,
    )

    const response = await inject({ name: 'Orga', routeNames: [] })

    expect(response.statusCode).toBe(404)
  })

  it('should refuse a name another request took meanwhile', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(helpers)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(null)
    vi.spyOn(PermissionGroupsRepository.prototype, 'update').mockRejectedValue(
      Object.assign(new Error("Duplicate entry 'Orga' for key 'name'"), {
        code: 'ER_DUP_ENTRY',
      }),
    )

    const response = await inject({ name: 'Orga', routeNames: [] })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupAlreadyExists')
  })

  it('should refuse a group that changed since the dialog was loaded', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(helpers)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(null)
    vi.spyOn(PermissionGroupsRepository.prototype, 'update').mockRejectedValue(
      new PermissionGroupChangedError(),
    )

    const response = await inject({ name: 'Orga', routeNames: [] })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupChanged')
  })

  it('should refuse an edit without the loaded group', async () => {
    const app = await setupApp()
    const response = await app.inject({
      method: 'PUT',
      url: '/permission-groups/5',
      payload: { name: 'Orga', routeNames: [] },
    })

    expect(response.statusCode).toBe(400)
  })

  it('should not take the name of another group', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(helpers)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue({ id: 6, name: 'Orga' })
    const updateMock = vi.spyOn(PermissionGroupsRepository.prototype, 'update')

    const response = await inject({ name: 'Orga', routeNames: [] })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupAlreadyExists')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should let the group keep its name in another case', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(helpers)
    // the collation compares names case-insensitively, so the group finds itself
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(helpers)
    const updateMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await inject({ name: 'helpers', routeNames: [] })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(
      5,
      { name: 'helpers' },
      [],
      ['permissionGroupsEdit', 'timetableCreate'],
      loaded,
    )
  })

  it.each([
    ['a route everybody may call', 'timetableList'],
    ['an unknown route', 'timetableNuke'],
  ])('should not grant %s', async (_, routeName) => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(helpers)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(helpers)
    const updateMock = vi.spyOn(PermissionGroupsRepository.prototype, 'update')

    const response = await inject({ name: 'Helpers', routeNames: [routeName] })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('paramsInvalid')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should change what the attendee group may do', async () => {
    const attendees = { id: 2, name: 'user' }
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(attendees)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(attendees)
    const updateMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await inject(
      { name: ' user ', routeNames: ['timetableCreate'] },
      '/permission-groups/2',
    )

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(
      2,
      { name: 'user' },
      ['timetableCreate'],
      ['permissionGroupsEdit', 'timetableCreate'],
      loaded,
    )
  })

  it.each(['attendees', 'User'])(
    'should not rename the attendee group to %s',
    async (name) => {
      vi.spyOn(
        PermissionGroupsRepository.prototype,
        'findById',
      ).mockResolvedValue({ id: 2, name: 'user' })
      vi.spyOn(
        PermissionGroupsRepository.prototype,
        'findByName',
      ).mockResolvedValue(null)
      const updateMock = vi.spyOn(
        PermissionGroupsRepository.prototype,
        'update',
      )

      const response = await inject(
        { name, routeNames: [] },
        '/permission-groups/2',
      )

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('permissionGroupProtected')
      expect(updateMock).not.toHaveBeenCalled()
    },
  )

  it('should not rename a predefined group, not even in its case', async () => {
    const tournaments = { id: 6, name: 'tournaments' }
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(tournaments)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(tournaments)
    const updateMock = vi.spyOn(PermissionGroupsRepository.prototype, 'update')

    const response = await inject(
      { name: 'Tournaments', routeNames: [] },
      '/permission-groups/6',
    )

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupProtected')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should keep the name of a predefined group while changing its permissions', async () => {
    const tournaments = { id: 6, name: 'tournaments' }
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(tournaments)
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findByName',
    ).mockResolvedValue(tournaments)
    const updateMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await inject(
      { name: 'tournaments', routeNames: ['timetableCreate'] },
      '/permission-groups/6',
    )

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(
      6,
      { name: 'tournaments' },
      ['timetableCreate'],
      ['permissionGroupsEdit', 'timetableCreate'],
      loaded,
    )
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    )

    const response = await inject(
      { name: 'Orga', routeNames: [] },
      '/permission-groups/abc',
    )

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })

  describe('requested by a member of a group', () => {
    const injectAsMember = async (routeNames: string[]) => {
      vi.spyOn(
        PermissionGroupsRepository.prototype,
        'findById',
      ).mockResolvedValue(helpers)
      vi.spyOn(
        PermissionGroupsRepository.prototype,
        'findByName',
      ).mockResolvedValue(null)
      const app = await setupApp({ isSuper: false })
      return await app.inject({
        method: 'PUT',
        url: '/permission-groups/5',
        payload: { name: 'Helpers', routeNames, loaded },
      })
    }

    it('should not grant a permission the own group lacks', async () => {
      const updateMock = vi.spyOn(
        PermissionGroupsRepository.prototype,
        'update',
      )

      const response = await injectAsMember([
        'timetableCreate',
        'permissionGroupsEdit',
      ])

      expect(response.statusCode).toBe(403)
      expect(response.json<ErrorBody>().code).toBe('permissionNotHeld')
      expect(updateMock).not.toHaveBeenCalled()
    })

    it('should let the group keep what it holds already', async () => {
      const updateMock = vi
        .spyOn(PermissionGroupsRepository.prototype, 'update')
        .mockResolvedValue(true)

      const response = await injectAsMember(['timetableCreate'])

      expect(response.statusCode).toBe(200)
      expect(updateMock).toHaveBeenCalled()
    })
  })
})

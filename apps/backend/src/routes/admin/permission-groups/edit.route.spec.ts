import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import pluginRoutes from '@fastify/routes'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import setupFastify from '../../../../tests/setup/setupFastify'
import editPermissionGroupRoute from './edit.route'

const setupApp = async () => {
  const app = await setupFastify()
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

const inject = async (payload: object, url = '/permission-groups/5') => {
  const app = await setupApp()
  return await app.inject({ method: 'PUT', url, payload })
}

const helpers = { id: 5, name: 'Helpers' }

describe('PUT /admin/permission-groups/:id', () => {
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
        config: { name: 'permissionGroupsEdit', isPermissionNeeded: true },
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
      .mockResolvedValue()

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
    expect(response.json().code).toBe('permissionGroupAlreadyExists')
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
      .mockResolvedValue()

    const response = await inject({ name: 'helpers', routeNames: [] })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(
      5,
      { name: 'helpers' },
      [],
      ['permissionGroupsEdit', 'timetableCreate'],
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
    expect(response.json().code).toBe('paramsInvalid')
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
      .mockResolvedValue()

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
      expect(response.json().code).toBe('permissionGroupProtected')
      expect(updateMock).not.toHaveBeenCalled()
    },
  )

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
})

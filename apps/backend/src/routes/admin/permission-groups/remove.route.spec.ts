import { describe, expect, it, vi } from 'vitest'
import { type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import PermissionGroupsRepository from '../../../db/repository/PermissionGroups'
import setupFastify from '../../../../tests/setup/setupFastify'
import removePermissionGroupRoute from './remove.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const inject = async (url: string) => {
  const app = await setupFastify()
  app.register(removePermissionGroupRoute, { prefix: '/permission-groups' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /admin/permission-groups/:id', () => {
  it('should need a permission', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(removePermissionGroupRoute)

    expect(routes).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'permissionGroupsDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.PERMISSION_GROUPS],
        },
      },
    ])
  })

  it('should remove a group without users', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue({ id: 5, name: 'Helpers' })
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'countUsers',
    ).mockResolvedValue(0)
    const removeMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await inject('/permission-groups/5')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(5)
  })

  it('should answer 404 when another request removed the group since the read', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue({ id: 5, name: 'Helpers' })
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'countUsers',
    ).mockResolvedValue(0)
    vi.spyOn(PermissionGroupsRepository.prototype, 'remove').mockResolvedValue(
      false,
    )

    const response = await inject('/permission-groups/5')

    expect(response.statusCode).toBe(404)
  })

  it('should fail for an unknown group', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue(null)
    const removeMock = vi.spyOn(PermissionGroupsRepository.prototype, 'remove')

    const response = await inject('/permission-groups/5')

    expect(response.statusCode).toBe(404)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should not remove a group that still has users', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue({ id: 5, name: 'Helpers' })
    const countUsersMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'countUsers')
      .mockResolvedValue(1)
    const removeMock = vi.spyOn(PermissionGroupsRepository.prototype, 'remove')

    const response = await inject('/permission-groups/5')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupInUse')
    expect(countUsersMock).toHaveBeenCalledWith(5)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer permissionGroupInUse when a user moved into the group after the count', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue({ id: 5, name: 'Helpers' })
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'countUsers',
    ).mockResolvedValue(0)
    vi.spyOn(PermissionGroupsRepository.prototype, 'remove').mockRejectedValue(
      Object.assign(new Error('referenced'), {
        code: 'ER_ROW_IS_REFERENCED_2',
      }),
    )

    const response = await inject('/permission-groups/5')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupInUse')
  })

  it('should not remove the attendee group, even without users', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue({ id: 2, name: 'user' })
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'countUsers',
    ).mockResolvedValue(0)
    const removeMock = vi.spyOn(PermissionGroupsRepository.prototype, 'remove')

    const response = await inject('/permission-groups/2')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupProtected')
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should not remove the admin group, even without users', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue({ id: 1, name: 'admin' })
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'countUsers',
    ).mockResolvedValue(0)
    const removeMock = vi.spyOn(PermissionGroupsRepository.prototype, 'remove')

    const response = await inject('/permission-groups/1')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupProtected')
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should not remove the admin group under another case', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue({ id: 1, name: 'Admin' })
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'countUsers',
    ).mockResolvedValue(0)
    const removeMock = vi.spyOn(PermissionGroupsRepository.prototype, 'remove')

    const response = await inject('/permission-groups/1')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('permissionGroupProtected')
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should remove an empty predefined staff group', async () => {
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    ).mockResolvedValue({ id: 7, name: 'servers' })
    vi.spyOn(
      PermissionGroupsRepository.prototype,
      'countUsers',
    ).mockResolvedValue(0)
    const removeMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await inject('/permission-groups/7')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(7)
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(
      PermissionGroupsRepository.prototype,
      'findById',
    )

    const response = await inject('/permission-groups/abc')

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })
})

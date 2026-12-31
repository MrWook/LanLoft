import { describe, expect, it, vi } from 'vitest'
import { PermissionGroupsTable } from '../db/schema/permissionGroups'
import PermissionGroupsRepository from '../db/repository/PermissionGroups.js'
import setupFastify from '../../tests/setup/setupFastify'
import typeListRoute from './typeList.route'

//TODO make repostiory tests with a test repository like in mcp to seed some data
describe('GET /types', () => {
  it('should return permission groups successfully', async () => {
    const mockPermissionGroups: PermissionGroupsTable[] = [
      {
        id: 1,
        name: 'admin',
      },
      {
        id: 2,
        name: 'user',
      },
    ]

    const findAllMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'findAll')
      .mockResolvedValue(mockPermissionGroups)
    const app = await setupFastify()
    app.register(typeListRoute)
    const response = await app.inject({
      method: 'GET',
      url: '/types',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload.permissionGroups).toEqual(mockPermissionGroups)
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })

  it('should handle database errors appropriately', async () => {
    const findAllMock = vi
      .spyOn(PermissionGroupsRepository.prototype, 'findAll')
      .mockRejectedValue(new Error('Database error'))

    const app = await setupFastify()
    app.register(typeListRoute)
    const response = await app.inject({
      method: 'GET',
      url: '/types',
    })

    expect(response.statusCode).toBe(500)
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })
})

import { describe, expect, it, vi } from 'vitest'
import { FastifyInstance } from 'fastify'
import { TypeListPayloadSchema } from '@repo/shared/src/api/typeList.schema'
import { PermissionGroupsTable } from '@repo/shared/src/db/schema/permissionGroups'
import createServer from '../../src/server'
import PermissionGroupsRepository from '../../src/db/repository/PermissionGroups.js'

// Mock the PermissionGroups repository
vi.mock('../../src/db/repository/PermissionGroups.js', () => {
  return {
    default: vi.fn(),
  }
})

describe('GET /types', () => {
  let app: FastifyInstance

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

    // Setup mock implementation before creating server
    const mockFindAll = vi.fn().mockResolvedValue(mockPermissionGroups)
    vi.mocked(PermissionGroupsRepository).mockReturnValue({
      findAll: mockFindAll,
    } as any)

    app = await createServer()

    const response = await app.inject({
      method: 'GET',
      url: '/api/types',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload.permissionGroups).toEqual(mockPermissionGroups)
    expect(mockFindAll).toHaveBeenCalledTimes(1)
  })

  it('should handle database errors appropriately', async () => {
    // Setup mock implementation before creating server
    const mockFindAll = vi.fn().mockRejectedValue(new Error('Database error'))
    vi.mocked(PermissionGroupsRepository).mockReturnValue({
      findAll: mockFindAll,
    } as any)

    app = await createServer()

    const response = await app.inject({
      method: 'GET',
      url: '/api/types',
    })

    expect(response.statusCode).toBe(500)
    expect(mockFindAll).toHaveBeenCalledTimes(1)
  })
})

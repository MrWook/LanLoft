import { describe, expect, it, vi } from 'vitest'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import PermissionsRepository from '../../../db/repository/Permissions'
import findRequestUser from './findRequestUser'
import holdsPermission from './holdsPermission'

vi.mock('./findRequestUser')

const request = {} as FastifyRequest

// The route list as @fastify/routes keeps it: the options of each method per url
const fastifyWith = (routes?: Map<string, object[]>) =>
  ({
    db: {},
    routes,
    hasDecorator: (name: string) => name === 'routes' && routes !== undefined,
  }) as unknown as FastifyInstance

const restaurantsRoutes = new Map([
  [
    '/api/general/food-runs/restaurants',
    [
      {
        method: 'GET',
        url: '/api/general/food-runs/restaurants',
        config: {
          name: 'foodRunsHost',
          isPermissionNeeded: true,
          alsoGrantedBy: ['restaurantsManage'],
        },
      },
    ],
  ],
])

const asUser = (isSuper = false) => {
  vi.mocked(findRequestUser).mockResolvedValue({
    userId: 5,
    permissionGroupId: 2,
    isSuper,
  })
}

const holding = (...names: string[]) =>
  vi
    .spyOn(PermissionsRepository.prototype, 'findRoutePermission')
    .mockImplementation(async (groupId, routeName) =>
      names.includes(routeName)
        ? { id: 1, routeName, permissionGroupId: groupId }
        : null,
    )

describe('holdsPermission', () => {
  it('should hold nothing for a guest', async () => {
    vi.mocked(findRequestUser).mockResolvedValue(null)

    await expect(
      holdsPermission(fastifyWith(), request, 'foodRunsHost'),
    ).resolves.toBe(false)
  })

  it('should hold every permission for a super user', async () => {
    asUser(true)
    holding()

    await expect(
      holdsPermission(fastifyWith(), request, 'foodRunsHost'),
    ).resolves.toBe(true)
  })

  it('should hold a permission the group holds', async () => {
    asUser()
    const findRoutePermissionMock = holding('foodRunsHost')

    await expect(
      holdsPermission(fastifyWith(restaurantsRoutes), request, 'foodRunsHost'),
    ).resolves.toBe(true)
    expect(findRoutePermissionMock).toHaveBeenCalledWith(2, 'foodRunsHost')
  })

  it('should hold a permission through one that also grants its routes', async () => {
    asUser()
    holding('restaurantsManage')

    await expect(
      holdsPermission(fastifyWith(restaurantsRoutes), request, 'foodRunsHost'),
    ).resolves.toBe(true)
  })

  it('should not hold a permission the group holds neither of', async () => {
    asUser()
    holding('rulesCreate')

    await expect(
      holdsPermission(fastifyWith(restaurantsRoutes), request, 'foodRunsHost'),
    ).resolves.toBe(false)
  })
})

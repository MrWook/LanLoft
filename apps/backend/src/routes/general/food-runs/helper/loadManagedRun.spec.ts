import type { FastifyRequest } from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import FoodRunRepository from '../../../../db/repository/FoodRuns'
import PermissionsRepository from '../../../../db/repository/Permissions'
import { readAudit } from '../../../../services/auditLog/auditContext'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { ATTENDEE } from '../../../../../tests/tournament/routeHarness'
import { OTHER_ATTENDEE, foodRun } from '../../../../../tests/foodRuns/fixtures'
import type { RequestUser } from './canManageFoodRun'
import loadManagedRun from './loadManagedRun'

const load = async (user: RequestUser) => {
  const fastify = await setupFastify()
  const request = {} as FastifyRequest
  const run = loadManagedRun(fastify, request, user, 4, 'foodRunsStatus')
  return { run, request }
}

describe('loadManagedRun', () => {
  it('should return the run to its host without marking the request as staff', async () => {
    const getMock = vi
      .spyOn(FoodRunRepository.prototype, 'get')
      .mockResolvedValue(foodRun())
    const findPermissionMock = vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    )

    const { run, request } = await load(ATTENDEE)

    await expect(run).resolves.toEqual(foodRun())
    expect(getMock).toHaveBeenCalledWith(4)
    expect(findPermissionMock).not.toHaveBeenCalled()
    expect(readAudit(request)).toBeUndefined()
  })

  // The routes belong to the attendees, so the staff view would miss a manager acting on someone else's run
  it('should mark a manager who is not the host as staff with the run as target', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue({
      id: 9,
      routeName: 'foodRunsManage',
      permissionGroupId: 2,
    })

    const { run, request } = await load(OTHER_ATTENDEE)

    await expect(run).resolves.toEqual(foodRun())
    expect(readAudit(request)).toMatchObject({ targetId: 4, scope: 'staff' })
  })

  // A run whose host was deleted has nobody to match, so whoever manages it does so as staff
  it('should mark a super user on a run without host as staff', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(
      foodRun({ host: null }),
    )

    const { run, request } = await load({ ...ATTENDEE, isSuper: true })

    await expect(run).resolves.toEqual(foodRun({ host: null }))
    expect(readAudit(request)).toMatchObject({ targetId: 4, scope: 'staff' })
  })

  it('should refuse someone who may not manage the run', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)

    const { run, request } = await load(OTHER_ATTENDEE)

    await expect(run).rejects.toMatchObject({
      statusCode: 403,
      code: 'accessDenied',
    })
    expect(readAudit(request)).toBeUndefined()
  })

  it('should refuse a visitor', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(foodRun())

    const { run } = await load(null)

    await expect(run).rejects.toMatchObject({
      statusCode: 403,
      code: 'accessDenied',
    })
  })

  it('should answer a run that does not exist with not found', async () => {
    vi.spyOn(FoodRunRepository.prototype, 'get').mockResolvedValue(null)

    const { run } = await load(ATTENDEE)

    await expect(run).rejects.toMatchObject({
      statusCode: 404,
      code: 'notFound',
    })
  })
})
